package sbs.dleneiq.campus;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.util.*;
import java.util.regex.*;

/** Only the five bundled student pages and public teaching assets are readable here. */
final class LocalAssets {
    static final String HOST = "appassets.androidplatform.net";
    static final String ROOT = "https://" + HOST + "/";
    static final String LIVE = "darsi-ziay.onrender.com";
    static final String SITE = "https://" + LIVE + "/";
    final AssetManager manager;

    LocalAssets(AssetManager manager) { this.manager = manager; }

    static boolean at(Uri uri, String host) {
        return uri != null && "https".equals(uri.getScheme()) && host.equals(uri.getEncodedAuthority());
    }
    static String videoPath(String path) {
        if (path == null) return null;
        if (path.startsWith("/export/")) path = path.substring(7);
        if ("/download/microscope.mp4".equals(path)) return "assets/bio/microscope.mp4";
        if (path.matches("/assets/(experiments|bio)/[a-z0-9_-]+\\.mp4")) return path.substring(1);
        return null;
    }
    private static String assetPath(String path) {
        if (path==null || path.contains("..") || path.contains("//")) return null;
        if (path.matches("/(index(\\.html)?)?")) return "ibn_alhaytham_student_portal.html";
        if (path.matches("/(biology|hand|experiments|shield|ibn_alhaytham_student_portal)(\\.html)?"))
            return path.substring(1)+(path.endsWith(".html")?"":".html");
        if (path.matches("/assets/[a-zA-Z0-9_./-]+")) return path.substring(1);
        return null;
    }
    static String mime(String file) {
        String ext=file.substring(file.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
        switch(ext) {
            case "html":return "text/html";
            case "js":return "application/javascript";
            case "css":return "text/css";
            case "json":return "application/json";
            case "txt":return "text/plain";
            case "vtt":return "text/vtt";
            case "wasm":return "application/wasm";
            case "woff2":return "font/woff2";
            case "svg":return "image/svg+xml";
            case "webp":return "image/webp";
            case "png":return "image/png";
            case "jpg":return "image/jpeg";
            case "mp4":return "video/mp4";
            case "webm":return "video/webm";
            default:return "application/octet-stream";
        }
    }
    private static WebResourceResponse error(int status, String reason, long length) {
        Map<String,String> headers = new HashMap<>();
        if(status==416) headers.put("Content-Range","bytes */"+length);
        return new WebResourceResponse("text/plain","UTF-8",status,reason,headers,new ByteArrayInputStream(new byte[0]));
    }
    @SuppressWarnings("resource") // WebView owns and closes the returned response stream.
    WebResourceResponse open(WebResourceRequest request) {
        String file=assetPath(request.getUrl().getPath());
        boolean head="HEAD".equals(request.getMethod());
        if(file==null || (!head && !"GET".equals(request.getMethod()))) return error(404,"Not Found",0);
        InputStream in=null;
        try {
            in=manager.open("www/"+file,AssetManager.ACCESS_RANDOM);
            // Android AssetInputStream reports the precise remaining uncompressed length.
            long length=in.available(), from=0, to=length-1;
            String type=mime(file), range=null;
            Map<String,String> headers=new HashMap<>();
            headers.put("Content-Type",type);
            headers.put("X-Content-Type-Options","nosniff");
            headers.put("Cache-Control","no-store");
            if(type.equals("text/html")) headers.put("Content-Security-Policy",
                "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "+
                "connect-src 'self' blob:; media-src 'self' blob:; img-src 'self' data: blob:; worker-src 'self' blob:; "+
                "frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
            if(type.startsWith("video/")) {
                headers.put("Accept-Ranges","bytes");
                for(Map.Entry<String,String> item: request.getRequestHeaders().entrySet())
                    if("range".equalsIgnoreCase(item.getKey())) range=item.getValue();
            }
            if(range!=null) {
                Matcher m=Pattern.compile("bytes=([0-9]{0,16})-([0-9]{0,16})").matcher(range.trim());
                if(!m.matches() || (m.group(1).isEmpty() && m.group(2).isEmpty())) {
                    in.close();return error(416,"Range Not Satisfiable",length);
                }
                if(m.group(1).isEmpty()) from=Math.max(0,length-Long.parseLong(m.group(2)));
                else {
                    from=Long.parseLong(m.group(1));
                    if(!m.group(2).isEmpty()) to=Math.min(to, Long.parseLong(m.group(2)));
                }
                if(to<from || from>=length){in.close();return error(416,"Range Not Satisfiable",length);}
                headers.put("Content-Range","bytes "+from+"-"+to+"/"+length);
                for (long left=from;left>0;) {
                    long n=in.skip(left);
                    if(n<=0) throw new EOFException();
                    left-=n;
                }
            }
            long count=to-from+1;
            headers.put("Content-Length",Long.toString(count));
            if(head) {in.close();in=new ByteArrayInputStream(new byte[0]);}
            else if(range!=null) in=new Slice(in,count);
            String encoding=(type.startsWith("text/") || type.endsWith("javascript") || type.endsWith("json") || type.endsWith("xml"))?"UTF-8":null;
            return new WebResourceResponse(type,encoding,range==null?200:206,range==null?"OK":"Partial Content",headers,in);
        } catch(IOException ex){
            if(in!=null) try{in.close();}catch(IOException ignored){}
            return error(404,"Not Found",0);
        }
    }
    static final class Slice extends FilterInputStream {
        long remaining;
        Slice(InputStream input,long length){super(input);remaining=length;}
        @Override public int read() throws IOException {
            if(remaining<=0)return -1;
            int n=in.read(); if(n>=0) remaining--; return n;
        }
        @Override public int read(byte[] b,int off,int len) throws IOException {
            if(len==0)return 0;
            if(remaining<=0)return -1;
            int n=in.read(b,off,(int)Math.min(len,remaining));
            if(n>0)remaining-=n;return n;
        }
        @Override public int available() throws IOException{return (int)Math.min(remaining,in.available());}
        @Override public long skip(long count) throws IOException{
            long n=in.skip(Math.min(remaining,count));remaining-=n;return n;
        }
    }
}
