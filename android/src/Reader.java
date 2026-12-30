package sbs.dleneiq.campus;

import android.app.Activity;
import android.graphics.*;
import android.graphics.drawable.*;
import android.net.Uri;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import org.json.*;

/** Lightweight study mode. It also works when the system WebView is unavailable. */
final class Reader extends ScrollView {
    private static final int INK=0xff182443,BLUE=0xff424bc7,GREEN=0xff087a66,MUTED=0xff505f79;
    private final Activity host;
    private final LinearLayout pane;
    private final Runnable restore,books,site;
    private final boolean recovery;
    private JSONObject index;
    private VideoView player;
    private Runnable previous;
    private int dp(int d){return Math.round(d*getResources().getDisplayMetrics().density);}

    Reader(Activity a,boolean failed,Runnable restore,Runnable books,Runnable site) {
        super(a);
        this.host=a;this.recovery=failed;this.restore=restore;this.books=books;this.site=site;
        setLayoutDirection(LAYOUT_DIRECTION_RTL);
        setFillViewport(true);
        setBackgroundColor(0xfff1f4fb);
        pane=new LinearLayout(host);
        pane.setOrientation(LinearLayout.VERTICAL);
        pane.setPadding(dp(18),dp(12),dp(18),dp(32));
        addView(pane,new ScrollView.LayoutParams(-1,-2));
        try(InputStream input=host.getAssets().open("www/native.json");
            ByteArrayOutputStream copy=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192]; int read;
            while((read=input.read(buf))!=-1)copy.write(buf,0,read);
            index=new JSONObject(copy.toString("UTF-8"));
        }catch(IOException|JSONException e){index=null;}
        main();
    }
    private GradientDrawable card(int color) {
        GradientDrawable bg=new GradientDrawable();
        bg.setCornerRadius(dp(16));bg.setColor(color);return bg;
    }
    private void add(View view,int height){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,height);
        lp.topMargin=dp(9);pane.addView(view,lp);
    }
    private TextView label(String title,int size,int color,boolean bold){
        TextView v=new TextView(host);v.setText(title);v.setTextSize(size);v.setTextColor(color);
        v.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        v.setTextDirection(TEXT_DIRECTION_RTL);v.setLineSpacing(dp(2),1.08f);
        if(bold)v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }
    private void note(String s){
        TextView v=label(s,15,MUTED,false);v.setTextIsSelectable(true);
        v.setPadding(dp(4),dp(3),dp(4),dp(5));add(v,-2);
    }
    private Button action(String text,int color,Runnable run) {
        Button b=new Button(host,null,android.R.attr.borderlessButtonStyle);
        b.setText(text);b.setTextSize(16);b.setAllCaps(false);
        b.setTextDirection(TEXT_DIRECTION_RTL);b.setTextColor(color==BLUE?Color.WHITE:color);
        b.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        b.setTypeface(Typeface.DEFAULT_BOLD);b.setPadding(dp(16),dp(12),dp(16),dp(12));
        b.setMinHeight(dp(54));
        b.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x342e3db9),
                card(color==BLUE?BLUE:Color.WHITE),null));
        b.setOnClickListener(v->run.run());add(b,-2);
        return b;
    }
    void stop(){
        if(player!=null){player.stopPlayback();player=null;}
    }
    void pause(){if(player!=null)player.pause();}
    boolean back(){
        if(previous==null)return false;
        previous.run();
        return true;
    }
    private void page(String title,Runnable back){
        stop();pane.removeAllViews();previous=back;
        if(back!=null)action("رجوع",GREEN,back);
        add(label(title,23,INK,true),-2);
        post(()->scrollTo(0,0));
    }
    private void main(){
        page("كيمياء ابن الهيثم",null);
        FrameLayout cover=new FrameLayout(host);
        cover.setBackground(card(0xff172c50));cover.setClipToOutline(true);
        try(InputStream img=host.getAssets().open("www/assets/baghdad-lab.webp")){
            ImageView pic=new ImageView(host); pic.setScaleType(ImageView.ScaleType.CENTER_CROP);
            pic.setImageBitmap(BitmapFactory.decodeStream(img));
            cover.addView(pic,new FrameLayout.LayoutParams(-1,-1));
        }catch(IOException ignored){}
        TextView title=label("جامعة بغداد  ·  قسم الكيمياء\nدروسك متاحة بدون إنترنت",17,Color.WHITE,true);
        title.setGravity(Gravity.START|Gravity.BOTTOM);title.setPadding(dp(16),0,dp(16),dp(16));
        title.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x15112244,0xf4101b42}));
        cover.addView(title,new FrameLayout.LayoutParams(-1,-1));add(cover,dp(134));
        if(recovery)note("فتحنا عارض الدروس المبسّط لأن الواجهة التفاعلية توقّفت. إذا تكرّر هذا، حدّث Android System WebView.");
        action(recovery?"إعادة فتح المنصّة التفاعلية":"العودة إلى المنصّة التفاعلية",BLUE,restore);
        if(index!=null){
            action("التجارب   ·   ٢٠ فيديو",GREEN,()->list("experiments","التجارب"));
            action("الأحياء   ·   ٧ دروس",INK,()->list("videos","الأحياء"));
            action("بطاقات الجزيئات   ·   ٦٤ جزيئًا",GREEN,()->list("molecules","الجزيئات"));
            action("اختبر نفسك   ·   ٦٠ سؤالًا",INK,()->quiz(0,0));
            action("جدول المحاضرات",GREEN,()->list("timetable","الجدول الأسبوعي"));
        }
        action("فيلم القسم",INK,()->play("أثر الضوء","assets/department-mobile.mp4","قسم الكيمياء  ·  جامعة بغداد",this::main));
        action("الملازم المحفوظة",GREEN,books);
        action("فتح الموقع عبر الإنترنت",INK,site);
    }
    private void list(String key,String title){
        page(title,this::main);JSONArray all=index.optJSONArray(key);
        for(int i=0;i<all.length();i++){
            JSONObject item=all.optJSONObject(i);
            String name=item.optString("name"),body=item.optString("info"),path=item.optString("path");
            action(name,INK,()->{
                if(!path.isEmpty())play(name,path,body,()->list(key,title));
                else {page(name,()->list(key,title));note(body);}
            });
        }
    }
    private void play(String name,String path,String body,Runnable back){
        page(name,back);
        VideoView v=new VideoView(host);player=v;
        FrameLayout box=new FrameLayout(host);box.setBackgroundColor(Color.BLACK);
        box.addView(v,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
        add(box,Math.min(dp(380),getResources().getDisplayMetrics().heightPixels/2));
        MediaController controls=new MediaController(host);
        v.setMediaController(controls);
        v.setOnErrorListener((video,what,extra)->{
            if(player==v)note("تعذّر عرض هذا الفيديو على الجهاز. يمكنك قراءة الشرح هنا.");
            return true;
        });
        v.setVideoURI(Uri.parse("content://"+BookProvider.AUTH+"/"+path));v.start();
        note(body);
    }
    private void quiz(int i,int score){
        JSONArray bank=index.optJSONArray("questions");
        if(i>=bank.length()){
            page("نتيجتك  "+score+"  من  "+bank.length(),this::main);
            action("إعادة الاختبار",BLUE,()->quiz(0,0));return;
        }
        JSONObject q=bank.optJSONObject(i);JSONArray choices=q.optJSONArray("options");
        page("سؤال  "+(i+1)+"  من  "+bank.length(),this::main);
        add(label(q.optString("ask"),18,INK,true),-2);
        ArrayList<Button> answers=new ArrayList<>();
        for(int n=0;n<choices.length();n++){
            String option=choices.optString(n),correct=q.optString("answer");
            answers.add(action(option,INK,()->{
                for(Button b:answers){
                    b.setEnabled(false);
                    if(correct.contentEquals(b.getText()))b.setTextColor(GREEN);
                }
                boolean ok=correct.equals(option);
                add(label(ok?"إجابة صحيحة":"الإجابة الصحيحة هي "+correct,17,ok?GREEN:0xffac4923,true),-2);
                note(q.optString("why"));
                action(i+1==bank.length()?"عرض النتيجة":"السؤال التالي",BLUE,()->quiz(i+1,score+(ok?1:0)));
                post(()->fullScroll(FOCUS_DOWN));
            }));
        }
    }
}
