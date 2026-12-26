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

import android.view.*;
import android.webkit.*;
import android.widget.*;
import com.google.android.gms.location.*;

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
    static final int LOCATION_SETTINGS=20, PRECISE_SETTINGS=21, BACKGROUND_SETTINGS=22, DEVICE_SETTINGS=23;
    private TextView locationNote;
    private Button locateButton, enableButton;
    private OfficeLocation finder;
    private boolean finding, connecting, waitingForOffice;
    private String connectedSession="";
    private int connectionId;
    private TextView summary, position;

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
        finder=new OfficeLocation(this);
        LinearLayout root=column(0); root.setBackgroundColor(WHITE);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        FrameLayout content=new FrameLayout(this);
        root.addView(content,new LinearLayout.LayoutParams(-1,0,1));
        web=new WebView(this);
        web.getSettings().setUserAgentString(web.getSettings().getUserAgentString()+" WHIMAndroid/"+BuildConfig.VERSION_NAME);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView view,String url,Bitmap icon) {
                Uri target=Uri.parse(url);
                if(trusted(target) && "/setup".equals(target.getPath()))openOffice();
            }
            @Override public void doUpdateVisitedHistory(WebView v,String url,boolean reload) {
                visit(url);
            }
            @Override public void onPageFinished(WebView v,String url) {
                // Older deployments still render the iPhone action in the shared calendar.
                if (url != null && trusted(Uri.parse(url))) {
                    v.evaluateJavascript("(()=>{if(document.getElementById('whim-android'))return;"+
                        "const style=document.createElement('style');style.id='whim-android';"+
                        "style.textContent='.app-dashboard-identity-actions button[aria-label=\"Open setup panel\"],.app-setup-surface{display:none!important}';"+
                        "document.head.appendChild(style)})()",null);
                }
                visit(url);
            }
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
        officeTab=button("Office",false,v->openOffice());
        for(Button b:new Button[]{calendarTab,officeTab}) {
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);
            lp.setMargins(dp(4),0,dp(4),0); nav.addView(b,lp);
        }
        root.addView(nav); setContentView(root);
        showOffice(); refresh();
        prefs.registerOnSharedPreferenceChangeListener(updates);
        Delivery.schedule(this);
        if(Account.cookie().isEmpty()) {
            if(prefs.getBoolean("active",false))OfficeFence.pause(this);
            showWeb("/get-access");
        }
        else if(prefs.getBoolean("active",false)) showWeb("/attendance");
        else openOffice();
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
    void showWeb(String path) {
        finder.cancel(); finding=false;
        waitingForOffice=false;
        tabs(false); web.loadUrl(Delivery.SITE+path);
    }

    private void visit(String url) {
        if(url==null || isDestroyed())return;
        Uri uri=Uri.parse(url);
        if(!trusted(uri))return;
        String path=uri.getPath();
        if(path==null)return;
        if(path.equals("/logout") || (path.equals("/get-access") && Account.cookie().isEmpty())){
            connectionId++; connecting=false; connectedSession="";
            if(prefs.getBoolean("active",false))OfficeFence.pause(this);
            return;
        }
        if(path.equals("/setup") || path.equals("/attendance") || path.startsWith("/attendance/")){
            if(path.equals("/setup") || (!prefs.contains("lat") && connectedSession.isEmpty()))openOffice();
            else connect();
        }
    }

    void openOffice(){
        waitingForOffice=true;
        showOffice();refresh();
        connect();
    }

    void connect(){
        String session=Account.cookie();
        if(session.isEmpty() || connecting || session.equals(connectedSession))return;
        if(!connectedSession.isEmpty() && prefs.getBoolean("active",false))OfficeFence.pause(this);
        connectedSession="";
        connecting=true;
        int id=++connectionId;
        if(waitingForOffice){showOffice();refresh();}
        new Thread(()->{
            String value=null;
            boolean expired=false;
            try { value=Account.connect(session); }
            catch(Account.SignedOut e){expired=true;}
            catch(Exception ignored){}
            final String token=value;
            final boolean signedOut=expired;
            runOnUiThread(()->{
                if(isDestroyed() || connectionId!=id)return;
                connecting=false;
                if(!session.equals(Account.cookie())){if(waitingForOffice)openOffice();return;}
                if(signedOut || "".equals(token)){
                    if(prefs.getBoolean("active",false))OfficeFence.pause(this);
                    if(signedOut)CookieManager.getInstance().setCookie(Delivery.SITE,"whim_session=; Path=/; Secure; HttpOnly; Max-Age=0");
                    if(waitingForOffice)showWeb("/get-access");
                    return;
                }
                boolean conflict=token!=null && prefs.contains("token") && !token.equals(prefs.getString("token",""));
                if(conflict){
                    OfficeFence.pause(this);
                    prefs.edit().putString("notice","A different account is linked. Disconnect before switching.").apply();
                    waitingForOffice=true;
                }else if(token!=null){
                    prefs.edit().putString("token",token).remove("notice").apply();
                    connectedSession=session;
                }
                if(waitingForOffice){showOffice();refresh();}
            });
        },"whim-account").start();
    }

    void showOffice() {
        tabs(true); form.removeAllViews(); position=null;locationNote=null;locateButton=null;enableButton=null;
        text(form,getString(R.string.app_name),12,true).setTextColor(ORANGE);
        text(form,"My office",28,true);
        summary=text(form,"",15,false);
        boolean active=prefs.getBoolean("active",false);
        boolean linked=prefs.contains("token");
        boolean ready=linked && !connectedSession.isEmpty() && connectedSession.equals(Account.cookie());
        if(!ready){
            if(connecting && !linked){
                summary.setText("Loading your office…");
                return;
            }
            LinearLayout account=card(connecting?"Loading your office…":"Sign-in required");
            if(!connecting){
                boolean signIn=Account.cookie().isEmpty();
                text(account,signIn?"Sign in to use automatic attendance.":"Check your connection and try again.",15,false);
                add(account,button(signIn?"Sign in":"Retry connection",true,v->{
                    if(signIn)showWeb("/get-access");else openOffice();
                }),GAP);
            }
            if(!linked)return;
        }
        LinearLayout office=card("Office location");
        position=text(office,"",15,false);
        if(!active) {
            locateButton=button("Use my current location",false,v->locate());
            add(office,locateButton,GAP);
            locationNote=text(office,"",14,false);
            locationNote.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
            locationStatus(finding?"Finding your office…":"",finding);
            add(office,button(prefs.contains("lat")?"Adjust pin on map":"Pin on map",false,v->pickOffice()),8);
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
        text(privacy,"Allow precise location all the time to check in when you arrive and check out when you leave. Your phone sends the event and time to WHIM. Starting inside the office can check you in immediately.",14,false);
        text(privacy,"Pausing stops new events. Queued events still sync. Signing out pauses automation.",14,false);
        enableButton=button(active?"Pause automation":"Enable automation",true,v->{
            if(active){OfficeFence.pause(this);showOffice();refresh();} else enable();
        });
        enableButton.setEnabled(active || (ready && !finding));
        add(privacy,enableButton,GAP);
        if(linked)add(form,button("Disconnect and clear this phone",false,v->new AlertDialog.Builder(this)
            .setTitle("Disconnect WHIM?").setMessage("Remove your saved location, account link and unsent events from this phone?")
            .setNegativeButton("Cancel",null).setPositiveButton("Disconnect",(d,i)->{
                connectionId++; connecting=false; connectedSession="";finder.cancel(); finding=false;
                Delivery.disconnect(this);CookieManager.getInstance().removeAllCookies(done->showWeb("/get-access"));
                WebStorage.getInstance().deleteAllData(); web.loadUrl("about:blank");web.clearHistory();
                showOffice();refresh();
            }).show()),GAP);
    }
    void refresh() {
        if(summary==null)return;
        if(connecting && !prefs.contains("token")){summary.setText("Loading your office…");return;}
        boolean active=prefs.getBoolean("active",false);
        int count=Delivery.queue(prefs).size();
        String last=prefs.contains("time")?"\nLast "+prefs.getString("last","")+" · "+DateFormat.getDateTimeInstance(3,3).format(new Date(prefs.getLong("time",0))):"";
        summary.setText((active?"Active":"Off")+(count>0?"  ·  "+count+" pending":"")+last+"\n"+prefs.getString("notice",""));
        if(position!=null)position.setText(prefs.contains("lat")?
            "Office saved  ·  "+prefs.getInt("radius",150)+" m radius":
            "Use your current location or pin your office on the map.");
    }
    void savePosition(double lat,double lng){
        if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw new IllegalArgumentException();
        if(prefs.getBoolean("active",false))return;
        prefs.edit().putString("lat",Double.toString(lat)).putString("lng",Double.toString(lng)).remove("last").remove("time").apply();
    }
    private OfficeMap picker;
    void pickOffice(){
        finder.cancel();
        locationStatus("",false);
        picker=new OfficeMap(this);
        picker.setOnDismissListener(dialog->picker=null);
        picker.show();
    }
    boolean precise(int action){
        if(OfficeFence.precise(this))return true;
        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},action);
        return false;
    }
    void locationStatus(String value,boolean busy){
        finding=busy;
        if(locationNote!=null){
            locationNote.setText(value);
            locationNote.setVisibility(value.isEmpty()?View.GONE:View.VISIBLE);
        }
        if(locateButton!=null)locateButton.setEnabled(!busy);
        if(enableButton!=null)enableButton.setEnabled(!busy && !connectedSession.isEmpty());
    }
    void locate(){
        if(precise(1))finder.start(true);
    }
    void openLocationSettings(){
        startActivityForResult(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS),DEVICE_SETTINGS);
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==LOCATION_SETTINGS && result!=RESULT_OK){
            locationStatus("Location is off. Turn it on to save this office.",false);
        }else if(code==LOCATION_SETTINGS || code==DEVICE_SETTINGS || code==PRECISE_SETTINGS){
            if(OfficeFence.precise(this))finder.start(false);
            else locationStatus("Enable precise location in app permissions.",false);
        }else if(code==BACKGROUND_SETTINGS && OfficeFence.allowed(this))enable();
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(!OfficeFence.precise(this)||code==3&&!OfficeFence.allowed(this)){settings(code==1);return;}
        if(code==1)locate();else enable();
    }
    void settings(boolean foreground){
        new AlertDialog.Builder(this).setTitle(foreground?"Allow precise location":"Allow background location")
            .setMessage(foreground?"Under Permissions → Location, allow access while using the app and turn on precise location.":
                "Under Permissions → Location, select Allow all the time and enable precise location. Automation will start when you return.")
            .setNegativeButton("Cancel",null).setPositiveButton("Open settings",(d,i)->
                startActivityForResult(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName())),
                    foreground?PRECISE_SETTINGS:BACKGROUND_SETTINGS)).show();
    }
    void enable(){
        if(registering||finding)return;
        if(connectedSession.isEmpty()||!connectedSession.equals(Account.cookie())){openOffice();return;}
        if(!prefs.contains("lat")){message("Save your office location first.");return;}
        if(!precise(2))return;
        if(!OfficeFence.allowed(this)){
            if(Build.VERSION.SDK_INT==29)requestPermissions(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION},3);
            else settings(false);
            return;
        }
        if(Build.VERSION.SDK_INT>=28&&!getSystemService(LocationManager.class).isLocationEnabled()){
            message("Turn on location and try again.");startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));return;
        }
        registering=true;
        String generation=UUID.randomUUID().toString();
        prefs.edit().putString("generation",generation).putBoolean("active",true).remove("notice").apply();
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
        else if(web.getVisibility()==View.VISIBLE){openOffice();}
        else super.onBackPressed();
    }
    @Override protected void onDestroy(){
        prefs.unregisterOnSharedPreferenceChangeListener(updates);
        finder.cancel();connectionId++;
        if(picker!=null)picker.dismiss();
        web.destroy();super.onDestroy();
    }
}
