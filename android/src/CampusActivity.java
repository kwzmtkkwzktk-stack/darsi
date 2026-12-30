package sbs.dleneiq.campus;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.net.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;

public final class CampusActivity extends Activity {
    private static final int CAMERA=21, SELECT=22, EXPORT=23;
    private LocalAssets assets;
    private Books books;
    private LinearLayout frame,bar;
    private ProgressBar loading;
    private WebView local, online;
    private Reader reader;
    private WebChromeClient.CustomViewCallback fullCallback;
    private View fullScreen;
    private ValueCallback<Uri[]> chooser;
    private PermissionRequest camera;
    private String exportFile, pendingPage="";
    private boolean live;
    private final GoogleLogin signIn = new GoogleLogin();
    private Button website;
    private int dp(int x){return (int)(x*getResources().getDisplayMetrics().density+0.5f);}
    private void say(String message){ Toast.makeText(this,message,Toast.LENGTH_LONG).show(); }
    private WebView current(){return live?online:local;}
    private Button barButton(String title){
        Button b=new Button(this,null,android.R.attr.borderlessButtonStyle);
        b.setAllCaps(false);b.setTextSize(13);b.setText(title);b.setTextColor(0xff363aaf);
        b.setPadding(dp(4),0,dp(4),0);b.setMinWidth(0);b.setMinimumWidth(0);
        bar.addView(b,new LinearLayout.LayoutParams(0,dp(44),1));
        return b;
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        assets=new LocalAssets(getAssets()); books=new Books(this);
        frame=new LinearLayout(this);
        frame.setOrientation(LinearLayout.VERTICAL);
        frame.setBackgroundColor(Color.WHITE);
        frame.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        setContentView(frame);
        if(Build.VERSION.SDK_INT>=35){
            frame.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets i=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return WindowInsets.CONSUMED;
            });
            frame.requestApplyInsets();
        }
        bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER_VERTICAL);bar.setBackgroundColor(0xffeff2ff);
        frame.addView(bar,new LinearLayout.LayoutParams(-1,dp(44)));
        barButton("دراسة بدون نت").setOnClickListener(v->home());
        barButton("ملفاتي").setOnClickListener(v->books.show());
        website=barButton("فتح بالمتصفح");
        website.setOnClickListener(v->external(Uri.parse(LocalAssets.SITE)));
        bar.setVisibility(View.GONE);
        loading=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        frame.addView(loading,new LinearLayout.LayoutParams(-1,dp(3)));
        loading.setVisibility(View.GONE);
        if(saved!=null)exportFile=saved.getString("export");
        if(saved!=null && saved.getBoolean("reader"))simple(true);
        else openPortal();
    }
    private void openPortal(){
        if(reader!=null){
            reader.stop();frame.removeView(reader);reader=null;
        }
        if(local!=null){
            local.setVisibility(View.VISIBLE);local.onResume();return;
        }
        try{
            if(WebView.getCurrentWebViewPackage()==null){simple(true);return;}
            local=createBrowser(false);
            local.loadUrl(LocalAssets.ROOT);
        }catch(RuntimeException|LinkageError unavailable){
            if(local!=null){frame.removeView(local);local.destroy();local=null;}
            simple(true);
        }
    }
    private void simple(boolean recovery){
        if(reader!=null || isFinishing() || isDestroyed())return;
        if(local!=null){local.onPause();local.setVisibility(View.GONE);}
        reader=new Reader(this,recovery,this::openPortal,books::show,()->external(Uri.parse(LocalAssets.SITE)));
        frame.addView(reader,new LinearLayout.LayoutParams(-1,0,1));
    }
    private void rendererLost(WebView w) {
        if(isDestroyed() || (local!=w && online!=w))return;
        boolean active=w==current();
        if(active){
            camera=null;chooser=null;
            if(fullScreen!=null){
                ((ViewGroup)fullScreen.getParent()).removeView(fullScreen);fullScreen=null;fullCallback=null;
            }
        }
        frame.removeView(w);
        if(w==online){signIn.cancel();
            online=null; live=false;bar.setVisibility(View.GONE);loading.setVisibility(View.GONE);
        }else local=null;
        w.destroy();
        // A renderer can be shared. Let the callbacks for all its views complete first.
        frame.post(()->{
            if(isFinishing() || isDestroyed() || live || reader!=null)return;
            if(local==null)simple(true);
            else {local.setVisibility(View.VISIBLE);local.onResume();say("تعذّر عرض الموقع. تقدر تتابع الدراسة على جهازك.");}
        });
    }
    @Override protected void onSaveInstanceState(Bundle state){
        super.onSaveInstanceState(state);
        state.putString("export",exportFile);
        state.putBoolean("reader",reader!=null);
    }
    @SuppressWarnings("deprecation")
    private WebView createBrowser(boolean remote) {
        WebView web=new WebView(this);
        web.setBackgroundColor(0xfff4f6fc);
        web.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setGeolocationEnabled(false);
        s.setCacheMode(remote?WebSettings.LOAD_DEFAULT:WebSettings.LOAD_NO_CACHE);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        if(remote)signIn.attach(this,web);
        web.setWebViewClient(new PageClient(remote));
        web.setWebChromeClient(new Chrome(remote));
        web.setDownloadListener((url,agent,disposition,type,len)->{
            if(current()!=web)return;
            Uri u=Uri.parse(url);
            if(remote && Books.isBook(u))books.offer(u);
            else if(LocalAssets.at(u,remote?LocalAssets.LIVE:LocalAssets.HOST)&&LocalAssets.videoPath(u.getPath())!=null)export(u);
            else if(remote)external(u);
        });
        frame.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        return web;
    }
    private void external(Uri u){
        if(!"https".equals(u.getScheme()) || u.getHost()==null || LocalAssets.at(u,LocalAssets.HOST))return;
        try{startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));}
        catch(ActivityNotFoundException ex){say("تعذّر فتح الرابط في المتصفّح.");}
    }
    private boolean connected(){
        ConnectivityManager cm=getSystemService(ConnectivityManager.class);
        NetworkCapabilities n=cm.getNetworkCapabilities(cm.getActiveNetwork());
        return n!=null && n.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }
    private void showSite(Uri u) {
        if(!LocalAssets.at(u,LocalAssets.LIVE))return;
        if(!connected()){say("ماكو اتصال بالإنترنت. تقدر تواصل الدراسة من جهازك.");return;}
        cancelPermission();
        if(online==null)online=createBrowser(true);
        local.onPause();local.setVisibility(View.GONE);
        live=true;bar.setVisibility(View.VISIBLE);
        online.setVisibility(View.VISIBLE);online.onResume();
        String fragment=u.getFragment();
        pendingPage=fragment!=null && fragment.matches("home|community(/(news|saved))?|requests|library")?fragment:"";
        loading.setVisibility(View.VISIBLE);
        online.loadUrl(pendingPage.isEmpty()?u.toString():LocalAssets.SITE+"index.html#account");
    }
    private void home(){
        if(!live)return;
        cancelPermission();
        if(fullScreen!=null)hideFull();
        signIn.cancel();online.stopLoading();online.onPause();online.setVisibility(View.GONE);
        frame.removeView(online);online.destroy();online=null;
        live=false;bar.setVisibility(View.GONE);loading.setVisibility(View.GONE);
        if(local!=null){local.setVisibility(View.VISIBLE);local.onResume();}
        else simple(true);
        CookieManager.getInstance().flush();
    }
    private void failed(WebView w) {
        if(w!=online || !live || isFinishing() || isDestroyed())return;
        home();say("تعذّر فتح الموقع حالياً. الدراسة المحفوظة على الجهاز متاحة.");
    }
    private final class PageClient extends WebViewClient {
        final boolean remote;
        PageClient(boolean onlinePage){remote=onlinePage;}
        @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail info){
            rendererLost(w);return true;
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req) {
            Uri u=req.getUrl();
            if(!remote && LocalAssets.at(u,LocalAssets.HOST))return assets.open(req);
            if(!remote || LocalAssets.at(u,LocalAssets.HOST))
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            return null;
        }
        @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){
            if(!req.isForMainFrame())return false;
            if(w!=current())return true;
            Uri u=req.getUrl();
            if(LocalAssets.at(u,LocalAssets.HOST)){
                if(remote) return true;
                String path=u.getPath();
                if("/simple".equals(path)){simple(false);return true;}
                if("/my-books".equals(path)){books.show();return true;}
                if(LocalAssets.videoPath(path)!=null){export(u);return true;}
                return false;
            }
            if(LocalAssets.at(u,LocalAssets.LIVE)){
                if(!remote){showSite(u);return true;}
                if(Books.isBook(u)){books.offer(u);return true;}
                if(LocalAssets.videoPath(u.getPath())!=null){export(u);return true;}
                return false;
            }
            if(remote && "accounts.google.com".equalsIgnoreCase(u.getHost())) {
                signIn.show(w);
                say("اختر حساب Google من زر الدخول داخل التطبيق.");
                return true;
            }
            if(req.hasGesture())external(u);
            return true;
        }
        @Override public void onPageStarted(WebView w,String url,Bitmap icon){
            if(remote)signIn.cancel();
            if(camera!=null && w==current())cancelPermission();
        }
        @Override public void onPageFinished(WebView w,String url) {
            if(remote && live && w==online) {
                Uri uri=Uri.parse(url);
                if(!LocalAssets.at(uri,LocalAssets.LIVE))return;
                loading.setVisibility(View.GONE);
                if("/index.html".equals(uri.getPath()) || "/".equals(uri.getPath()))signIn.show(w);
                if("/ibn_alhaytham_student_portal.html".equals(uri.getPath())&&!pendingPage.isEmpty()){
                    String section=pendingPage;pendingPage="";
                    w.evaluateJavascript("sessionStorage.setItem('ih.intro.7','1');location.replace('#"+section+"')",null);
                }else if("/index.html".equals(uri.getPath())){
                    w.evaluateJavascript("sessionStorage.setItem('ih.intro.7','1')",null);
                }
            }
        }
        @Override public void onReceivedError(WebView w,WebResourceRequest req,WebResourceError e) {
            if(remote && req.isForMainFrame())w.post(()->failed(w));
        }
        @Override public void onReceivedHttpError(WebView w,WebResourceRequest req,WebResourceResponse r){
            if(remote && req.isForMainFrame() && r.getStatusCode()>=400)w.post(()->failed(w));
        }
    }
    private boolean cameraAllowed(PermissionRequest request) {
        if(current()==null || current().getUrl()==null)return false;
        Uri here=Uri.parse(current().getUrl());
        String host=live?LocalAssets.LIVE:LocalAssets.HOST;
        return LocalAssets.at(request.getOrigin(),host) && LocalAssets.at(here,host) &&
               ("/hand".equals(here.getPath())||"/hand.html".equals(here.getPath())) &&
               Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
    }
    private void cancelPermission(){
        if(camera!=null){camera.deny();camera=null;}
    }
    private void finishPermission(){
        PermissionRequest pending=camera;camera=null;
        if(pending==null)return;
        if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED && cameraAllowed(pending))
            pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else pending.deny();
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grantResults) {
        super.onRequestPermissionsResult(request,permissions,grantResults);
        if(request==CAMERA)finishPermission();
    }
    private final class Chrome extends WebChromeClient{
        final boolean remote;
        Chrome(boolean remote){this.remote=remote;}
        @Override public void onPermissionRequest(PermissionRequest request){
            if(live!=remote || !cameraAllowed(request)){request.deny();return;}
            cancelPermission();camera=request;
            if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)finishPermission();
            else requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA);
        }
        @Override public void onPermissionRequestCanceled(PermissionRequest request){if(camera==request)camera=null;}
        @Override public void onProgressChanged(WebView w,int progress){
            if(w==online&&live){loading.setProgress(progress);loading.setVisibility(progress<100?View.VISIBLE:View.GONE);}
        }
        @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> value,FileChooserParams params){
            if(!remote||!live||online!=w||!LocalAssets.at(Uri.parse(w.getUrl()),LocalAssets.LIVE))return false;
            if(chooser!=null)chooser.onReceiveValue(null);
            chooser=value;
            boolean admin=Uri.parse(w.getUrl()).getPath().startsWith("/admin-booklets");
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
            if(admin)intent.setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
            else intent.setType("image/*");
            try{startActivityForResult(intent,SELECT);}catch(ActivityNotFoundException e){value.onReceiveValue(null);chooser=null;}
            return true;
        }
        @Override public void onShowCustomView(View view,CustomViewCallback callback){
            if(fullScreen!=null){callback.onCustomViewHidden();return;}
            fullScreen=view;fullCallback=callback;
            addContentView(view,new ViewGroup.LayoutParams(-1,-1));
        }
        @Override public void onHideCustomView(){hideFull();}
    }
    private void hideFull(){
        if(fullScreen==null)return;
        ((ViewGroup)fullScreen.getParent()).removeView(fullScreen);fullScreen=null;
        fullCallback.onCustomViewHidden();fullCallback=null;
    }
    private void export(Uri u) {
        String path=LocalAssets.videoPath(u.getPath());
        if(path==null||exportFile!=null)return;
        exportFile=path;
        Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("video/mp4").addCategory(Intent.CATEGORY_OPENABLE);
        save.putExtra(Intent.EXTRA_TITLE,"Ibn-Alhaytham-"+new File(path).getName());
        try{startActivityForResult(save,EXPORT);}
        catch(ActivityNotFoundException e){exportFile=null;say("تعذّر فتح مدير الملفات.");}
    }
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        Uri target=result==RESULT_OK && data!=null ? data.getData():null;
        boolean valid=target!=null && "content".equals(target.getScheme()) && !BookProvider.AUTH.equals(target.getAuthority());
        if(code==SELECT && chooser!=null){
            chooser.onReceiveValue(valid && live?new Uri[]{target}:null);
            chooser=null;
        }
        if(code==EXPORT && exportFile!=null){
            final String path=exportFile;exportFile=null;
            if(!valid || !path.equals(LocalAssets.videoPath("/"+path)))return;
            new Thread(()->{
                try(InputStream in=getAssets().open("www/"+path);
                    OutputStream out=getContentResolver().openOutputStream(target,"w")){
                    if(out==null)throw new IOException();
                    byte[] buffer=new byte[65536];int n;
                    while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
                    out.flush();
                }catch(Exception e){runOnUiThread(()->say("تعذّر حفظ الفيديو. تحقّق من المساحة المتاحة."));return;}
                runOnUiThread(()->say("تم حفظ الفيديو في المكان الذي اخترته."));
            },"SaveFilm").start();
        }
    }
    @Override public void onBackPressed(){
        if(fullScreen!=null){hideFull();return;}
        if(reader!=null){
            if(!reader.back()){if(local!=null)openPortal();else finish();}
            return;
        }
        WebView w=current();
        if(w==null){finish();return;}
        w.evaluateJavascript("(function(){const d=document.querySelector('dialog[open]');if(d){const e=new Event('cancel',{cancelable:true});if(d.dispatchEvent(e)&&d.open)d.close();return true;}"+
            "const pause=document.querySelector('#pause:not([hidden]):enabled');if(pause){pause.click();return true;}return false;})()",value->{
            if(w!=current()||isDestroyed()||"true".equals(value))return;
            if(w.canGoBack())w.goBack();
            else if(live)home();
            else finish();
        });
    }
    @Override protected void onPause(){
        if(reader!=null)reader.pause();else if(current()!=null)current().onPause();
        super.onPause();
    }
    @Override protected void onResume(){super.onResume();if(reader==null&&current()!=null)current().onResume();}
    @Override protected void onDestroy(){
        if(reader!=null)reader.stop();
        cancelPermission();
        if(chooser!=null)chooser.onReceiveValue(null);
        if(fullScreen!=null)hideFull();
        if(frame!=null)frame.removeAllViews();
        signIn.cancel();if(online!=null)online.destroy();
        if(local!=null)local.destroy();
        super.onDestroy();
    }
}
