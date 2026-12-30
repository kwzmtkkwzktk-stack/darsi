package sbs.dleneiq.campus;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.webkit.CookieManager;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.regex.*;
import javax.net.ssl.HttpsURLConnection;

final class Books {
    private final Activity host;
    private boolean busy;
    Books(Activity activity){host=activity;}
    private void message(String text){Toast.makeText(host,text,Toast.LENGTH_LONG).show();}
    static boolean isBook(Uri uri){
        return LocalAssets.at(uri,LocalAssets.LIVE) && uri.getEncodedPath()!=null &&
            uri.getEncodedPath().matches("/api/booklets/file/[a-f0-9]{24}");
    }
    private File[] list(){
        File[] files=BookProvider.folder(host).listFiles(file->file.isFile() && file.getName().matches(BookProvider.ID));
        if(files==null)return new File[0];
        Arrays.sort(files,(a,b)->Long.compare(b.lastModified(),a.lastModified()));
        return files;
    }
    void show() {
        File[] files=list();
        AlertDialog.Builder dialog=new AlertDialog.Builder(host).setTitle("ملفاتي").setNegativeButton("إغلاق",null);
        if(files.length==0) dialog.setMessage("افتح «الملازم» مع اتصال بالإنترنت، وسجّل دخولك واضغط تنزيل. تظهر هنا ملفات PDF وWord التي تحفظها من المنصّة.");
        else {
            String[] names=new String[files.length];
            for(int i=0;i<files.length;i++) names[i]=BookProvider.title(host,files[i])+"\n"+
                    android.text.format.Formatter.formatShortFileSize(host,files[i].length());
            dialog.setItems(names,(d,index)->options(files[index]));
        }
        dialog.show();
    }
    private void options(File file){
        new AlertDialog.Builder(host).setTitle(BookProvider.title(host,file))
            .setMessage("نسخة محفوظة في «ملفاتي» على هذا الجهاز.")
            .setPositiveButton("فتح", (d,i)->open(file)).setNegativeButton("إغلاق",null)
            .setNeutralButton("حذف", (d,i)->new AlertDialog.Builder(host).setTitle("حذف النسخة من الجهاز؟")
            .setMessage("تبقى الملزمة على الموقع.").setNegativeButton("إلغاء",null)
            .setPositiveButton("حذف",(dd,ii)->{
                if(file.delete())BookProvider.titles(host).edit().remove(file.getName()).apply();
                else message("تعذّر حذف الملف");
                show();
            }).show()).show();
    }
    private void open(File f){
        Uri uri=Uri.parse("content://"+BookProvider.AUTH+"/"+f.getName());
        Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,BookProvider.type(f.getName()))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{
            host.startActivity(intent);
        }catch(ActivityNotFoundException ex){message("افتح الملف بتطبيق يدعم PDF أو Word على هاتفك.");}
    }
    void offer(Uri uri){
        if(!isBook(uri))return;
        String id=uri.getLastPathSegment();
        for(File f:list()) if(f.getName().startsWith(id+".")){ options(f);return; }
        if(busy){message("انتظر حتى يكتمل تنزيل الملزمة.");return;}
        new AlertDialog.Builder(host).setTitle("تنزيل الملزمة؟")
            .setMessage("تُحفظ في «ملفاتي» وتبقى متاحة على هذا الجهاز بدون نت حتى بعد تسجيل الخروج. يمكنك حذفها في أي وقت.")
            .setNegativeButton("إلغاء",null).setPositiveButton("تنزيل",(d,i)->download(id)).show();
    }
    static String filename(String header, String ext,String id) {
        String raw="ملزمة "+id.substring(0,6);
        if(header!=null){
            Matcher match=Pattern.compile("filename\\*=UTF-8''([^;]+)",Pattern.CASE_INSENSITIVE).matcher(header);
            if(match.find()) raw=Uri.decode(match.group(1));
        }
        String base=raw.replaceFirst("(?i)\\.(pdf|docx?)$","").replaceAll("[^\\p{L}\\p{M}\\p{N} ._-]"," ").trim();
        if(base.isEmpty())base="ملزمة";
        return base.substring(0,Math.min(base.length(),100))+"."+ext;
    }
    @SuppressWarnings("deprecation") private void download(String id) {
        final String endpoint=LocalAssets.SITE+"api/booklets/file/"+id+"?download=1";
        final String cookie=CookieManager.getInstance().getCookie(endpoint);
        final ProgressDialog progress=new ProgressDialog(host);
        progress.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
        progress.setMessage("تنزيل الملزمة إلى «ملفاتي»");
        progress.setMax(100);
        progress.setCancelable(false);
        progress.show();
        busy=true;
        new Thread(()->{
            HttpsURLConnection http=null;
            File tmp=null,done=null;
            try{
                http=(HttpsURLConnection)new URL(endpoint).openConnection();
                http.setConnectTimeout(20000);http.setReadTimeout(40000);
                http.setInstanceFollowRedirects(false);http.setUseCaches(false);
                http.setRequestProperty("Accept-Encoding","identity");
                if(cookie!=null)http.setRequestProperty("Cookie",cookie);
                if(http.getResponseCode()!=200)throw new IOException();
                long length=http.getContentLengthLong(),maximum=31L*1024*1024;
                if(length>maximum)throw new IOException();
                File dir=BookProvider.folder(host);
                if(!dir.isDirectory() && !dir.mkdirs())throw new IOException();
                tmp=File.createTempFile("book",".part",dir);
                String ext;
                try(BufferedInputStream in=new BufferedInputStream(http.getInputStream());
                    FileOutputStream out=new FileOutputStream(tmp)){
                    in.mark(12);
                    int a=in.read(),b=in.read(),c=in.read(),d=in.read();
                    in.reset();
                    if(a=='%' && b=='P' && c=='D' && d=='F')ext="pdf";
                    else if(a=='P'&&b=='K'&&c==3&&d==4)ext="docx";
                    else if(a==208&&b==207&&c==17&&d==224)ext="doc";
                    else throw new IOException();
                    byte[] buf=new byte[32768];int n,prev=-1;long size=0;
                    while((n=in.read(buf))!=-1){
                        size+=n;if(size>maximum)throw new IOException();
                        out.write(buf,0,n);
                        int percent=length>0?(int)(size*100/length):0;
                        if(percent!=prev){
                            prev=percent;
                            host.runOnUiThread(()->{if(progress.isShowing())progress.setProgress(percent);});
                        }
                    }
                    if(size==0||(length>=0&&length!=size))throw new IOException();
                }
                File dest=new File(dir,id+"."+ext);
                if(!tmp.renameTo(dest))throw new IOException();
                BookProvider.titles(host).edit().putString(dest.getName(),
                    filename(http.getHeaderField("Content-Disposition"),ext,id)).apply();
                done=dest;
            }catch(Exception e){/* Do not expose account information in logs. */}
            finally{
                if(http!=null)http.disconnect();
                if(tmp!=null&&tmp.exists())tmp.delete();
                final File file=done;
                host.runOnUiThread(()->{
                    busy=false;if(host.isDestroyed()||host.isFinishing())return;
                    progress.dismiss();
                    if(file!=null) options(file);
                    else message("تعذّر تنزيل الملزمة. تحقّق من تسجيل الدخول والاتصال والمساحة المتوفرة.");
                });
            }
        },"SaveBook").start();
    }
}
