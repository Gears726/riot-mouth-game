#!/usr/bin/env python3
"""Build the Android release from the existing Riot Mouth V13.1.1 repository.
Run: python3 riotmouth-v140-build.py [--source .] [--output android-release]
Does not edit the developer build or overwrite source assets.
"""
import argparse, base64, hashlib, json, re, shutil, zipfile
from pathlib import Path

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--source',default='.')
p.add_argument('--output',default='android-release')
args=p.parse_args()
src=Path(args.source).resolve()
out=Path(args.output).resolve()
if out==src or out in src.parents:
    raise SystemExit('Choose a separate output folder.')
game=out/'app/src/main/assets/game'
game.mkdir(parents=True,exist_ok=True)
BASE='riotmouth-v129-career.html'
INTRO='riotmouth-v1311-play.html'
SCRIPTS=['riotmouth-combat-audio-v2.js','riotmouth-combat-visuals-v1.js','riotmouth-environment-visuals-v1.js','riotmouth-enemy-ai-v1.js','riotmouth-survival-v1.js','riotmouth-boss-rush-v1.js','riotmouth-career-v1.js','riotmouth-festival-sky-v1.js','riotmouth-final-polish-v1.js']
ASSETS=['riotmouth-soundtrack-v1.zip','riotmouth-bar-restored.webp','riotmouth-v65-maniac.webp']
missing=[f for f in [BASE,INTRO,*SCRIPTS,*ASSETS] if not (src/f).is_file()]
if missing:raise SystemExit('Missing existing game uploads: '+', '.join(missing))
def read(name):return (src/name).read_text(encoding='utf-8')
def put(path,content):
    dest=out/path;dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(content,encoding='utf-8')
def rep(s,a,b,label=None):
    if s.count(a)!=1:raise ValueError('Unexpected source for '+(label or a[:90])+': '+str(s.count(a)))
    return s.replace(a,b,1)
def sub(s,pattern,replacement,label,flags=0):
    s,n=re.subn(pattern,replacement,s,flags=flags)
    if n!=1:raise ValueError('Unexpected source for '+label+': '+str(n))
    return s
def drop(s,start,end,label):
    i=s.find(start)
    if i<0:raise ValueError('Missing '+label)
    j=s.find(end,i+len(start))
    if j<0:raise ValueError('Missing end '+label)
    return s[:i]+s[j:]
# Strict mechanical modifications to the exact tested core.
s=read(BASE)
s=rep(s,'V12.9</span>','V14.0</span>','base version')
marker='<script defer src="riotmouth-career-v1.js"></script>'
s=rep(s,marker,marker+''.join('<script defer src="'+f+'"></script>' for f in SCRIPTS[-2:]),'patch script order')
s=sub(s,r'<details id="devTools"[^>]*>.*?</details>','','development menu',re.S)
s=sub(s,r'<h3>TESTING</h3><div class="rmPauseActions"><button id="testHealthToggle".*?</div>','','pause testing row',re.S)
s=rep(s,'let TEST_INFINITE_HEALTH = true;','const TEST_INFINITE_HEALTH = false;')
s=rep(s,'let SHOW_LAYOUT_TEST = false;','const SHOW_LAYOUT_TEST = false;')
s=rep(s,'SHOW_LAYOUT_TEST=layout;','')
s=rep(s,"document.getElementById('devTools').open=false;",'')
s=drop(s,"document.querySelector('#recover').onclick=",'refreshContinue();','all level preview launch handlers')
s=drop(s,'function syncMenuHealth(){','function syncMuteSetting(){','test-health toggles')
# Harmless compatibility functions are retained for existing module wrappers;
# there is no mutable cheat and no DOM elements to invoke one.
s=rep(s,'function syncMuteSetting(){','function syncMenuHealth(){}\nfunction toggleTestHealth(){}\nfunction syncMuteSetting(){')
s=rep(s,"el('testHealthToggle').onclick=el('menuHealth').onclick=toggleTestHealth;",'')
s=rep(s,"const showTools=level===6&&playing;\nel('execPhase3Btn').style.display=showTools&&wave===6&&showPreviewSession&&!SHOW_LAYOUT_TEST?'block':'none';\nel('showGuideBtn').style.display=showTools?'block':'none';\n",'')
s=rep(s,"el('showGuideBtn').textContent=showFloorGuide?'HIDE FLOOR GUIDE':'SHOW FLOOR GUIDE';",'')
s=drop(s,"el('execPhase3Btn').onclick=",'function returnMainMenu(){','boss phase and guide handlers')
# Remove visible test-health HUD branch, not the normal health bar.
s=rep(s,"if(TEST_INFINITE_HEALTH){g.save();g.font='bold 13px Arial';g.fillStyle='#ffd447';g.fillText('TEST • ∞ HP',230,50);g.restore();}",'')
# App always uses bundled soundtrack; no game network access. Keep the Jukebox
# and its user-initiated custom-import pathway and existing audio settings.
s=s.replace('Soundtrack pack not loaded. Upload the ZIP beside the game or import it below.','Soundtrack unavailable. Restart the app or import a soundtrack ZIP below.')
# Preserve the exact intro logo, then the original comic loader. Inject at
# parse time instead of re-fetching the 25 MB game through the web launcher.
intro=read(INTRO)
style=re.search(r'<style>(.*?)</style>',intro,re.S).group(1)
studio_css=style[style.index('#studioSplash{'):style.index('#gameLoading{')]
studio_css=studio_css.replace('z-index:10;','z-index:300;')
studio_markup=re.search(r'<section id="studioSplash".*?</section>',intro,re.S).group(0)
intro_script=re.search(r'<script>(.*?)</script>',intro,re.S).group(1)
impact= intro_script[intro_script.index(' let sounded=false;'):intro_script.index(' const reduced=')]
studio_js="""<script>
(function(){
 const splash=document.getElementById('studioSplash');
 """+impact+"""
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 let finished=false,timer=null;
 const studioDone=new Promise(resolve=>{
   function finish(gesture){
     if(finished)return;finished=true;clearTimeout(timer);
     if(gesture)void impact();
     splash.classList.add('out');
     setTimeout(()=>{splash.hidden=true;resolve();},reduced?0:220);
   }
   splash.addEventListener('click',()=>finish(true));
   timer=setTimeout(()=>finish(false),reduced?1400:2780);
   try{if(navigator.userActivation?.hasBeenActive||navigator.getAutoplayPolicy?.('audiocontext')==='allowed')void impact();}catch(_){}
 });
 window.RMStudioDone=studioDone;
})();
</script>"""
s=rep(s,'</head><body>','<style>'+studio_css+'\n#studioSplash[hidden]{display:none!important}#skipStudio{border-radius:2px;height:auto;width:auto;color:#aaaeb5;background:none}</style></head><body>'+studio_markup+studio_js,'native studio intro')
s=rep(s,"window.addEventListener('load',()=>{setTimeout(finish,1350);},{once:true});","window.addEventListener('load',()=>{Promise.resolve(window.RMStudioDone).then(()=>setTimeout(finish,1350));},{once:true});",'custom loader sequencing')
# Challenge mode practice is a cheat shortcut, not the legitimate tutorial.
# Force ranked finite-health mode even if a caller tries to pass practice:true.
for name,kind in [('riotmouth-survival-v1.js','sv'),('riotmouth-boss-rush-v1.js','br')]:
    a=read(name)
    a=rep(a,"practice:!!$('"+kind+"Practice').checked",'practice:false')
    a=rep(a,'practice:!!opts.practice','practice:false')
    a=sub(a,rf'<label class="{kind}Check"><input id="{kind}Practice" type="checkbox">INFINITE HEALTH PRACTICE \(UNRANKED\)</label>','','challenge practice UI')
    a=rep(a,"$('"+kind+"Practice').onchange=",'')
    a=rep(a,"$('testHealthToggle').onclick=$('menuHealth').onclick=toggleTestHealth;",'')
    # Remove all writes to the immutable health constant.
    a,n=re.subn(r'TEST_INFINITE_HEALTH\s*=\s*[^;]+;','',a)
    if n!=3:raise ValueError('Unexpected challenge health writes in '+name+': '+str(n))
    a,n=re.subn(r"\$\('(?:testHealthToggle|execPhase3Btn|showGuideBtn)'\)\.style\.display=[^;]+;",'',a)
    if n!=3:raise ValueError('Unexpected challenge test controls: '+name+' '+str(n))
    put('app/src/main/assets/game/'+name,a)
a=read('riotmouth-career-v1.js')
a=rep(a,"$('testHealthToggle').onclick=$('menuHealth').onclick=toggleTestHealth;",'')
a=rep(a,'Ranked fights only. Switch infinite health OFF for campaign achievements. Practice and level previews do not count.','Campaign, Survival and Boss Rush achievements. Combat tutorial does not count.')
put('app/src/main/assets/game/riotmouth-career-v1.js',a)
# Keep tutorial real and unranked, and prevent it from overwriting saves.
# Pause the original game on background or screen-lock; preserve checkpoint.
lifecycle="""
<script>
window.RMAndroidPause=function(){try{if(playing&&!paused)setPause(true);clearKeys();}catch(_){}};
window.RMAndroidBack=function(){
 try{
  if(!document.getElementById('studioSplash').hidden){document.getElementById('studioSplash').click();return 'handled';}
  if(!document.getElementById('rmLoading').hidden)return 'handled';
  const menuOpen=menu.style.display!=='none';
  const modalBefore=[...document.querySelectorAll('[role="dialog"]')].some(x=>!x.hidden&&getComputedStyle(x).display!=='none'&&getComputedStyle(x).visibility!=='hidden');
  const wasBusy=playing||paused||helpOpen||jbOpen||cinemaDone||modalBefore;
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  if(wasBusy||playing||paused||helpOpen||jbOpen||cinemaDone||!menuOpen)return 'handled';
  const modal=[...document.querySelectorAll('[role="dialog"]')].some(x=>!x.hidden&&getComputedStyle(x).display!=='none'&&getComputedStyle(x).visibility!=='hidden');
  if(modal)return 'handled';
  return 'menu';
 }catch(_){return 'handled';}
};
</script>
"""
s=rep(s,'</body></html>',lifecycle+'</body></html>')
put('app/src/main/assets/game/index.html',s)
for name in [*SCRIPTS,*ASSETS]:
    if name in ['riotmouth-survival-v1.js','riotmouth-boss-rush-v1.js','riotmouth-career-v1.js']:continue
    shutil.copyfile(src/name,game/name)
# Check packaged soundtrack and assets without altering a single song.
with zipfile.ZipFile(game/'riotmouth-soundtrack-v1.zip') as z:
    assert set(z.namelist())=={f'rm-{i:02d}.mp3' for i in range(1,7)}
    assert z.testzip() is None
# Root Gradle configuration: pinned and no external runtime dependencies.
put('settings.gradle',"""pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }
rootProject.name = 'RiotMouth'
include ':app'
""")
put('build.gradle',"""plugins { id 'com.android.application' version '8.7.3' apply false }
""")
put('gradle.properties','org.gradle.jvmargs=-Xmx2g -Dfile.encoding=UTF-8\nandroid.useAndroidX=true\n')
put('app/build.gradle',"""plugins { id 'com.android.application' }
android {
    namespace 'com.dmfrickstudios.riotmouth'
    compileSdk 35
    defaultConfig {
        applicationId 'com.dmfrickstudios.riotmouth'
        minSdk 23
        targetSdk 35
        versionCode 14000
        versionName '14.0'
    }
    signingConfigs {
        release {
            storeFile file(System.getenv('RM_KEYSTORE') ?: 'missing-keystore.jks')
            storePassword System.getenv('RM_STORE_PASSWORD') ?: ''
            keyAlias System.getenv('RM_KEY_ALIAS') ?: 'riotmouth'
            keyPassword System.getenv('RM_KEY_PASSWORD') ?: ''
        }
    }
    buildTypes {
        release {
            minifyEnabled false
            debuggable false
            signingConfig signingConfigs.release
        }
    }
    androidResources { noCompress += ['zip', 'webp', 'mp3'] }
}
""")
put('app/src/main/AndroidManifest.xml',"""<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="Riot Mouth" android:icon="@drawable/riotmouth_icon" android:allowBackup="false" android:usesCleartextTraffic="false" android:hardwareAccelerated="true" android:theme="@style/GameTheme">
        <activity android:name=".MainActivity" android:exported="true" android:screenOrientation="fullSensor" android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|keyboard|uiMode|density|smallestScreenSize" android:resizeableActivity="true">
            <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
        </activity>
    </application>
</manifest>
""")
put('app/src/main/res/values/styles.xml',"""<resources>
    <style name="GameTheme" parent="android:style/Theme.Material.NoActionBar">
        <item name="android:windowBackground">#08090b</item>
        <item name="android:windowActionModeOverlay">true</item>
        <item name="android:windowNoTitle">true</item>
        <item name="android:colorAccent">#C83529</item>
        <item name="android:navigationBarColor">#08090b</item>
        <item name="android:statusBarColor">#08090b</item>
    </style>
</resources>
""")
put('app/src/main/java/com/dmfrickstudios/riotmouth/MainActivity.java',r'''package com.dmfrickstudios.riotmouth;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.util.*;

public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final String HOME="https://"+HOST+"/index.html";
    private static final int PICK_FILE=819;
    private WebView web;
    private FrameLayout root;
    private ValueCallback<Uri[]> fileCallback;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root=new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(8,9,11));
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(8,9,11));
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        // HTTPS-style asset origin; all responses are from inside this APK.
        // There is intentionally no INTERNET permission or external JS bridge.
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r) {
                return !isLocal(r.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r) {
                Uri uri=r.getUrl();
                if("blob".equals(uri.getScheme()) || "data".equals(uri.getScheme()))return null;
                if(!isLocal(uri))return failure(403,"Forbidden");
                String path=uri.getPath();
                if(path==null||!path.matches("/[A-Za-z0-9._-]+")||path.contains(".."))return failure(404,"Not Found");
                try {
                    String name=path.substring(1);
                    String mime=name.endsWith(".html")?"text/html":name.endsWith(".js")?"application/javascript":name.endsWith(".zip")?"application/zip":name.endsWith(".webp")?"image/webp":"application/octet-stream";
                    String encoding=mime.startsWith("text/")||mime.equals("application/javascript")?"UTF-8":null;
                    InputStream data=getAssets().open("game/"+name,AssetManager.ACCESS_STREAMING);
                    Map<String,String> headers=new HashMap<>();
                    headers.put("Cache-Control","no-store");
                    return new WebResourceResponse(mime,encoding,200,"OK",headers,data);
                } catch(IOException e){return failure(404,"Not Found");}
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if(fileCallback!=null)fileCallback.onReceiveValue(null);
                fileCallback=cb;
                try{startActivityForResult(params.createIntent(),PICK_FILE);return true;}
                catch(Exception e){fileCallback=null;cb.onReceiveValue(null);return true;}
            }
            @Override public void onShowCustomView(View v,CustomViewCallback cb){
                if(fullscreenView!=null){cb.onCustomViewHidden();return;}
                fullscreenView=v;fullscreenCallback=cb;web.setVisibility(View.GONE);
                root.addView(v,new FrameLayout.LayoutParams(-1,-1));immersive();
            }
            @Override public void onHideCustomView(){leaveFullscreen();}
        });
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        if(Build.VERSION.SDK_INT>=28){
            root.setOnApplyWindowInsetsListener((v,insets)->{
                android.view.DisplayCutout c=insets.getDisplayCutout();
                if(c!=null)root.setPadding(c.getSafeInsetLeft(),c.getSafeInsetTop(),c.getSafeInsetRight(),c.getSafeInsetBottom());
                else root.setPadding(0,0,0,0);
                return insets;
            });
        }
        immersive();
        web.loadUrl(HOME);
    }
    private static boolean isLocal(Uri u){return "https".equals(u.getScheme())&&HOST.equals(u.getHost())&&(u.getPort()==-1||u.getPort()==443);}
    private static WebResourceResponse failure(int code,String title){return new WebResourceResponse("text/plain","UTF-8",code,title,Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
    private void leaveFullscreen(){
        if(fullscreenView==null)return;
        root.removeView(fullscreenView);fullscreenView=null;web.setVisibility(View.VISIBLE);
        if(fullscreenCallback!=null)fullscreenCallback.onCustomViewHidden();
        fullscreenCallback=null;immersive();
    }
    private void immersive(){
        Window w=getWindow();
        if(Build.VERSION.SDK_INT>=30){
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c=w.getInsetsController();
            if(c!=null){c.hide(WindowInsets.Type.systemBars());c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);}
        }else{
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }
    @Override public void onWindowFocusChanged(boolean has){super.onWindowFocusChanged(has);if(has)immersive();}
    @Override protected void onPause(){
        if(web!=null){web.evaluateJavascript("window.RMAndroidPause&&window.RMAndroidPause()",null);web.onPause();}
        super.onPause();
    }
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();immersive();}
    @Override public void onBackPressed(){
        if(fullscreenView!=null){leaveFullscreen();return;}
        if(web==null){super.onBackPressed();return;}
        web.evaluateJavascript("window.RMAndroidBack?window.RMAndroidBack():'handled'",r->{
            if("\"menu\"".equals(r)&&!isFinishing())new AlertDialog.Builder(this).setTitle("Exit Riot Mouth?").setMessage("Your campaign checkpoint is saved.").setNegativeButton("Keep playing",(d,w)->immersive()).setPositiveButton("Exit",(d,w)->finish()).show();
        });
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        if(req==PICK_FILE&&fileCallback!=null){ValueCallback<Uri[]> cb=fileCallback;fileCallback=null;cb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));}
        immersive();
    }
    @Override protected void onDestroy(){
        if(fileCallback!=null){fileCallback.onReceiveValue(null);fileCallback=null;}
        if(web!=null){web.stopLoading();root.removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}
''')
# App icon created from original game title art, embedded below.
icon=out/'app/src/main/res/drawable-nodpi/riotmouth_icon.png'
icon.parent.mkdir(parents=True,exist_ok=True)
icon.write_bytes(base64.b64decode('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'))
# Static release gate.
for path in game.glob('*.js'):
    t=path.read_text()
    assert not re.search(r'\$\([\'"](?:menuHealth|testHealthToggle|showGuideBtn|execPhase3Btn|svPractice|brPractice)[\'"]\)',t),path.name
assert not any('id="'+x+'"' in s for x in ['devTools','menuHealth','testHealthToggle','execPhase3Btn','showGuideBtn','showExplore','showTest','execTest','barTest'])
assert 'const TEST_INFINITE_HEALTH = false;' in s and 'const SHOW_LAYOUT_TEST = false;' in s
assert 'id="rmLoading"' in s and 'id="studioSplash"' in s
assert all((game/x).is_file() for x in [*SCRIPTS,*ASSETS])
with (out/'asset-manifest.json').open('w') as f:json.dump({x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in game.iterdir()},f,indent=2)
print('V14.0 release project generated:',out)
print('All seven levels, original intro, six soundtrack songs and nine game patches packaged. No developer UI or infinite-health mode.')
