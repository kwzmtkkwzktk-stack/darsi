package sbs.dleneiq.campus;

import android.content.*;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Only an explicitly selected downloaded document can be opened by another reader. */
public final class BookProvider extends ContentProvider {
    static final String AUTH="sbs.dleneiq.campus.book";
    static final String ID="[0-9a-f]{24}\\.(pdf|doc|docx)";
    static File folder(Context context) { return new File(context.getFilesDir(),"booklets"); }
    static SharedPreferences titles(Context c) { return c.getSharedPreferences("bookTitles",Context.MODE_PRIVATE); }
    static String title(Context c,File f){return titles(c).getString(f.getName(),f.getName());}
    static String type(String file){
        return file.endsWith(".pdf")?"application/pdf":file.endsWith(".docx")?
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/msword";
    }
    private File match(Uri uri) {
        String name=uri.getLastPathSegment();
        if(!AUTH.equals(uri.getAuthority()) || uri.getPathSegments().size()!=1 || name==null || !name.matches(ID))
            throw new IllegalArgumentException();
        return new File(folder(getContext()),name);
    }
    @Override public boolean onCreate(){return true;}
    private String video(Uri uri) {
        if(!AUTH.equals(uri.getAuthority()))return null;
        if("/assets/department-mobile.mp4".equals(uri.getPath()))return "assets/department-mobile.mp4";
        return LocalAssets.videoPath(uri.getPath());
    }
    @Override public String getType(Uri uri){return video(uri)==null?type(match(uri).getName()):"video/mp4";}
    @Override public AssetFileDescriptor openAssetFile(Uri uri,String mode) throws FileNotFoundException {
        String path=video(uri);
        if(path==null)return super.openAssetFile(uri,mode);
        if(!"r".equals(mode))throw new FileNotFoundException();
        try{return getContext().getAssets().openFd("www/"+path);}
        catch(IOException e){throw new FileNotFoundException();}
    }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        if(!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(match(uri),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order){
        File file=match(uri);
        if(projection==null) projection=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor cursor=new MatrixCursor(projection);
        if(file.isFile()){
            MatrixCursor.RowBuilder row=cursor.newRow();
            for(String column:projection){
                if(OpenableColumns.DISPLAY_NAME.equals(column))row.add(title(getContext(),file));
                else if(OpenableColumns.SIZE.equals(column))row.add(file.length());
                else row.add(null);
            }
        }
        return cursor;
    }
    @Override public int delete(Uri u,String selection,String[] args){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues values,String selection,String[] args){throw new UnsupportedOperationException();}
    @Override public Uri insert(Uri u,ContentValues values){throw new UnsupportedOperationException();}
}
