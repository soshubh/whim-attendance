package online.whimsaas.attendance;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.location.LocationManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.text.InputType;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import com.google.android.gms.location.*;
import com.google.android.gms.tasks.CancellationTokenSource;
import java.util.UUID;
import java.text.DateFormat;
import java.util.Date;

public class MainActivity extends Activity {
    static final int ORANGE=0xffff4c00, INK=0xff171717, MUTED=0xff575757, PAPER=0xfff6f6f5, WHITE=Color.WHITE;
    static final int GAP=16, PAD=24, ROUND=20;
    private SharedPreferences prefs;
    private WebView web;
    private ScrollView automation;
    private LinearLayout form;
    private Button calendarTab, officeTab;
    private EditText link;
    private TextView summary, position;
    private CancellationTokenSource locating;
    private boolean registering;
    private final SharedPreferences.OnSharedPreferenceChangeListener updates=(p,key)->refresh();

    int dp(int n) { return Math.round(n*getResources().getDisplayMetrics().density); }
    GradientDrawable surface(int color,int radius) {
        GradientDrawable d=new GradientDrawable();
        d.setColor(color); d.setCornerRadius(dp(radius)); return d;
    }
    LinearLayout column(int pad) {
        LinearLayout v=new LinearLayout(this);
        v.setOrientation(LinearLayout.VERTICAL);
        v.setPadding(dp(pad),dp(pad),dp(pad),dp(pad)); return v;
    }
    void add(LinearLayout parent,View v,int gap) {
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);
        lp.topMargin=dp(gap); parent.addView(v,lp);
    }
    TextView text(LinearLayout parent,String value,int size,boolean bold) {
        TextView t=new TextView(this);
        t.setText(value); t.setTextSize(size); t.setTextColor(bold?INK:MUTED);
        t.setLineSpacing(dp(2),1);
        if(bold)t.setTypeface(Typeface.DEFAULT_BOLD);
        add(parent,t,parent.getChildCount()==0?0:8); return t;
    }
    Button button(String title,boolean primary,View.OnClickListener onClick) {
        Button b=new Button(this); b.setAllCaps(false); b.setText(title); b.setTextSize(15);
        b.setTypeface(Typeface.DEFAULT_BOLD); b.setMinHeight(dp(52));
        b.setBackground(surface(primary?ORANGE:PAPER,32)); b.setTextColor(primary?WHITE:INK);
        b.setOnClickListener(onClick); return b;
    }
    LinearLayout card(String title) {
        LinearLayout c=column(GAP); c.setBackground(surface(WHITE,ROUND));
        add(form,c,GAP); text(c,title,18,true); return c;
    }
    void message(String s){ Toast.makeText(this,s,Toast.LENGTH_LONG).show(); }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs=OfficeFence.prefs(this);
        LinearLayout root=column(0); root.setBackgroundColor(WHITE);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        FrameLayout content=new FrameLayout(this);
        root.addView(content,new LinearLayout.LayoutParams(-1,0,1));
        web=new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !trusted(req.getUrl());
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError error) {
                if(req.isForMainFrame()) message("Calendar unavailable. Tap Calendar to retry.");
            }
        });
        content.addView(web);
        automation=new ScrollView(this); automation.setBackgroundColor(PAPER);
        form=column(PAD); automation.addView(form); content.addView(automation);
        LinearLayout nav=column(8); nav.setOrientation(LinearLayout.HORIZONTAL);
        calendarTab=button("Calendar",false,v->showWeb("/attendance"));
        officeTab=button("Automation",false,v->{showOffice();refresh();});
        for(Button b:new Button[]{calendarTab,officeTab}) {
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);
            lp.setMargins(dp(4),0,dp(4),0); nav.addView(b,lp);
        }
        root.addView(nav); setContentView(root);
        showOffice(); refresh();
        prefs.registerOnSharedPreferenceChangeListener(updates);
        Delivery.schedule(this);
        if(prefs.getBoolean("active",false)) showWeb("/attendance");
    }

    boolean trusted(Uri uri) {
        return "https".equals(uri.getScheme()) && "attendance.whimsaas.online".equals(uri.getHost())
            && (uri.getPort()==-1 || uri.getPort()==443) && uri.getUserInfo()==null;
    }
    void tabs(boolean office) {
        automation.setVisibility(office?View.VISIBLE:View.GONE);
        web.setVisibility(office?View.GONE:View.VISIBLE);
        for(Button b:new Button[]{calendarTab,officeTab}) {
            boolean chosen=office==(b==officeTab);
            b.setSelected(chosen); b.setBackground(surface(chosen?INK:WHITE,32)); b.setTextColor(chosen?WHITE:MUTED);
        }
    }
    void showWeb(String path) { tabs(false); web.loadUrl(Delivery.SITE+path); }
    void showOffice() {
        tabs(true); form.removeAllViews(); link=null; position=null;
        text(form,"WHIM  /  ATTENDANCE",12,true).setTextColor(ORANGE);
        text(form,"Office automation",28,true);
        summary=text(form,"",15,false);
        boolean active=prefs.getBoolean("active",false);
        boolean linked=prefs.contains("token");
        if(!linked) {
            LinearLayout account=card("1   Connect your account");
            text(account,"Sign in, complete setup and copy your arrival link. Return to Automation and paste it below.",15,false);
            add(account,button("Open WHIM setup",false,v->showWeb("/setup")),GAP);
            link=new EditText(this); link.setHint("Paste arrival link"); link.setSingleLine(true);
            link.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
            link.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO); link.setSaveEnabled(false);
            link.setTextSize(16); link.setTextColor(INK); link.setHintTextColor(MUTED);
            add(account,link,8);
        }
        LinearLayout office=card(linked?"Office location":"2   Set your office");
        position=text(office,"",15,false);
        if(!active) {
            add(office,button("Use my current location",false,v->locate()),GAP);
            add(office,button("Enter coordinates",false,v->coordinates()),8);
            int[] sizes={100,150,200,300,500};
            RadioGroup radii=new RadioGroup(this);
            for(int n:sizes) {
                RadioButton b=new RadioButton(this); b.setText(n+" metres"+(n==150?"  ·  Recommended":""));
                b.setTextColor(INK); b.setMinHeight(dp(44)); b.setId(View.generateViewId()); radii.addView(b);
                b.setChecked(n==prefs.getInt("radius",150));
                b.setOnCheckedChangeListener((v,checked)->{if(checked)prefs.edit().putInt("radius",n).apply();});
            }
            add(office,radii,8);
        }
        LinearLayout privacy=card("Automatic check-in and out");
        text(privacy,"WHIM uses precise location in the background, even when closed. Your office stays on this phone. WHIM receives your shortcut token, IN or OUT and the time. Starting inside the office can check you in immediately.",14,false);
        text(privacy,"Pausing stops new events. Queued events still sync. Signing out of the calendar does not pause automation.",14,false);
        add(privacy,button(active?"Pause automation":"Enable automation",true,v->{
            if(active){OfficeFence.pause(this);showOffice();refresh();} else enable();
        }),GAP);
        if(linked)add(form,button("Disconnect and clear this phone",false,v->new AlertDialog.Builder(this)
            .setTitle("Disconnect WHIM?").setMessage("Remove your saved location, account link and unsent events from this phone?")
            .setNegativeButton("Cancel",null).setPositiveButton("Disconnect",(d,i)->{
                Delivery.disconnect(this);CookieManager.getInstance().removeAllCookies(null);
                WebStorage.getInstance().deleteAllData(); web.loadUrl("about:blank");web.clearHistory();
                showOffice();refresh();
            }).show()),GAP);
    }
    void refresh() {
        if(summary==null)return;
        boolean active=prefs.getBoolean("active",false);
        int count=Delivery.queue(prefs).size();
        String last=prefs.contains("time")?"\nLast "+prefs.getString("last","")+" · "+DateFormat.getDateTimeInstance(3,3).format(new Date(prefs.getLong("time",0))):"";
        summary.setText((active?"Active":"Off")+(count>0?"  ·  "+count+" pending":"")+last+"\n"+prefs.getString("notice",""));
        if(position!=null)position.setText(prefs.contains("lat")?
            prefs.getString("lat","")+", "+prefs.getString("lng","")+"  ·  "+prefs.getInt("radius",150)+" m":
            "At the office, save your current position or enter the office latitude and longitude.");
    }
    void savePosition(double lat,double lng){
        if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw new IllegalArgumentException();
        if(prefs.getBoolean("active",false))return;
        prefs.edit().putString("lat",Double.toString(lat)).putString("lng",Double.toString(lng)).remove("last").remove("time").apply();
    }
    void coordinates(){
        LinearLayout fields=column(PAD);
        EditText lat=new EditText(this), lng=new EditText(this);
        lat.setHint("Latitude");lng.setHint("Longitude");
        for(EditText f:new EditText[]{lat,lng}){
            f.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_SIGNED|InputType.TYPE_NUMBER_FLAG_DECIMAL);
            f.setText(prefs.getString(f==lat?"lat":"lng",""));add(fields,f,8);
        }
        new AlertDialog.Builder(this).setTitle("Office coordinates").setView(fields).setNegativeButton("Cancel",null)
            .setPositiveButton("Save",(d,i)->{try{savePosition(Double.parseDouble(lat.getText().toString()),Double.parseDouble(lng.getText().toString()));}
            catch(IllegalArgumentException e){message("Check latitude and longitude.");}}).show();
    }
    boolean precise(int action){
        if(OfficeFence.precise(this))return true;
        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},action);
        return false;
    }
    @android.annotation.SuppressLint("MissingPermission")
    void locate(){
        if(!precise(1))return;
        if(locating!=null)locating.cancel();
        locating=new CancellationTokenSource();
        message("Finding your office…");
        LocationServices.getFusedLocationProviderClient(this).getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY,locating.getToken())
            .addOnSuccessListener(this,l->{
                if(l==null||l.getAccuracy()>100)message("No precise fix. Try outside or enter coordinates.");
                else savePosition(l.getLatitude(),l.getLongitude());
            }).addOnFailureListener(this,e->message("Check location settings and Google Play services."));
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(!OfficeFence.precise(this)||code==3&&!OfficeFence.allowed(this)){settings();return;}
        if(code==1)locate();else enable();
    }
    void settings(){
        new AlertDialog.Builder(this).setTitle("Allow background location")
            .setMessage("Open Permissions → Location. Select Allow all the time and enable precise location. Return here and tap Enable automation.")
            .setNegativeButton("Cancel",null).setPositiveButton("Open settings",(d,i)->startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())))).show();
    }
    void enable(){
        if(registering)return;
        String token=prefs.getString("token","");
        if(token.isEmpty()){
            Uri uri=Uri.parse(link.getText().toString().trim());
            if(!trusted(uri)||uri.getPath()==null||!uri.getPath().matches("/[io]/[A-Za-z0-9]{24}/?")){
                link.setError("Paste your WHIM arrival or departure URL.");return;
            }
            token=uri.getLastPathSegment();
        }
        if(!prefs.contains("lat")){message("Save your office location first.");return;}
        if(!precise(2))return;
        if(!OfficeFence.allowed(this)){
            if(Build.VERSION.SDK_INT==29)requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION},3);
            else settings();
            return;
        }
        if(Build.VERSION.SDK_INT>=28&&!getSystemService(LocationManager.class).isLocationEnabled()){
            message("Turn on location and try again.");startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));return;
        }
        registering=true;
        String generation=UUID.randomUUID().toString();
        prefs.edit().putString("token",token).putString("generation",generation).putBoolean("active",true).remove("notice").apply();
        showOffice();refresh();
        OfficeFence.register(this).addOnCompleteListener(task->{
            registering=false;
            if(!generation.equals(prefs.getString("generation","")))return;
            if(!task.isSuccessful()){
                prefs.edit().putBoolean("active",false).putString("notice","Registration failed. Check location and Google Play services.").apply();
                showOffice();refresh();
            }else{Delivery.schedule(this);message("Office automation enabled");}
        });
    }
    @Override protected void onResume(){
        super.onResume();
        if(prefs.getBoolean("active",false)&&!OfficeFence.allowed(this)){
            OfficeFence.pause(this);showOffice();
        }
        refresh();
    }
    @Override public void onBackPressed(){
        if(web.getVisibility()==View.VISIBLE&&web.canGoBack())web.goBack();
        else if(web.getVisibility()==View.VISIBLE){showOffice();refresh();}
        else super.onBackPressed();
    }
    @Override protected void onDestroy(){
        prefs.unregisterOnSharedPreferenceChangeListener(updates);
        if(locating!=null)locating.cancel();
        web.destroy();super.onDestroy();
    }
}
