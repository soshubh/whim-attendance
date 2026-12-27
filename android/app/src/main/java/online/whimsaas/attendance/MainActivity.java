package online.whimsaas.attendance;

import android.Manifest;
import org.json.JSONObject;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.location.LocationManager;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;

import android.view.*;

import android.widget.*;
import com.google.android.gms.location.*;

import java.util.UUID;
import java.text.DateFormat;
import java.util.Date;

public class MainActivity extends Activity {
    static int ORANGE=0xffff4c00, INK=0xff171717, MUTED=0xff575757, PAPER=0xfff6f6f5, WHITE=Color.WHITE;
    static final int GAP=16, PAD=24, ROUND=4;
    private SharedPreferences prefs;
    private NativeCalendar calendar;
    LinearLayout root, nav;
    int edge;
    Typeface face=Typeface.DEFAULT;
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

    private boolean registering, officeUnavailable;
    private final SharedPreferences.OnSharedPreferenceChangeListener updates=(p,key)->refresh();

    int dp(int n) { return Math.round(n*getResources().getDisplayMetrics().density); }
    GradientDrawable surface(int color,int radius) {
        GradientDrawable d=new GradientDrawable();
        d.setStroke(dp(1),edge); d.setColor(color); d.setCornerRadius(dp(radius)); return d;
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
        t.setTypeface(face,bold?Typeface.BOLD:Typeface.NORMAL);
        add(parent,t,parent.getChildCount()==0?0:8); return t;
    }
    Button button(String title,boolean primary,View.OnClickListener onClick) {
        Button b=new Button(this); b.setAllCaps(false); b.setText(title); b.setTextSize(15);
        b.setTypeface(face,Typeface.BOLD); b.setMinHeight(dp(52));
        b.setBackground(surface(primary?ORANGE:PAPER,ROUND)); b.setTextColor(primary?WHITE:INK);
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
        Account.init(getSharedPreferences("native_account",MODE_PRIVATE));
        root=column(0); root.setBackgroundColor(WHITE);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        FrameLayout content=new FrameLayout(this);
        root.addView(content,new LinearLayout.LayoutParams(-1,0,1));
        // NativeCalendar applies the initial palette to both screens.
        automation=new ScrollView(this);
        form=column(PAD);
        automation.addView(form);
        content.addView(automation);
        calendar=new NativeCalendar(this);
        content.addView(calendar.view);
        nav=column(6); nav.setOrientation(LinearLayout.HORIZONTAL);
        calendarTab=button("Calendar",false,v->openCalendar());
        officeTab=button("Office",false,v->openOffice());
        for(Button b:new Button[]{calendarTab,officeTab}) {
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);
            lp.setMargins(dp(4),0,dp(4),0); nav.addView(b,lp);
        }
        root.addView(nav); setContentView(root);
        showOffice(); refresh();
        prefs.registerOnSharedPreferenceChangeListener(updates);
        Delivery.schedule(this);
        if(Account.cookie().isEmpty() && prefs.getBoolean("active",false))OfficeFence.pause(this);
        openCalendar();
    }

    void openCalendar(){
        finder.cancel(); finding=false; waitingForOffice=false;
        tabs(false);
        calendar.start();
    }
    void expired(){
        connectionId++; connecting=false; connectedSession="";
        if(prefs.getBoolean("active",false))OfficeFence.pause(this);
        finder.cancel();
        if(picker!=null)picker.dismiss();
        Account.clear(); openCalendar();
    }
    void applyPalette(int paper,int ink,int border,Typeface font){
        PAPER=WHITE=paper; INK=ORANGE=ink; edge=border; face=font;
        MUTED=(ink&0xffffff)|0xc0000000;
        root.setBackgroundColor(paper); automation.setBackgroundColor(paper);
        getWindow().getDecorView().setSystemUiVisibility(ink==Color.BLACK?
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR:0);
        getWindow().setStatusBarColor(paper); getWindow().setNavigationBarColor(paper);
    }
    void tabs(boolean office) {
        nav.setVisibility(office?View.VISIBLE:View.GONE);
        automation.setVisibility(office?View.VISIBLE:View.GONE);
        calendar.view.setVisibility(office?View.GONE:View.VISIBLE);
        for(Button b:new Button[]{calendarTab,officeTab}) {
            boolean chosen=office==(b==officeTab);
            b.setSelected(chosen); b.setBackground(surface(chosen?INK:WHITE,ROUND)); b.setTextColor(chosen?WHITE:MUTED);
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
            JSONObject office=token==null||token.isEmpty()?null:OfficeSync.fetch(session);
            final boolean signedOut=expired;
            runOnUiThread(()->{
                if(isDestroyed() || connectionId!=id)return;
                connecting=false;
                if(!session.equals(Account.cookie())){if(waitingForOffice)openOffice();return;}
                if(signedOut || "".equals(token)){
                    if(prefs.getBoolean("active",false))OfficeFence.pause(this);
                    if(signedOut)expired(); else openCalendar();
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
                    boolean restored=OfficeSync.restore(prefs,token,office);
                    if(prefs.contains("pendingOffice"))syncOffice();
                    officeUnavailable=office==null;
                    if(officeUnavailable)prefs.edit().putString("notice","Account office unavailable. Retry sync when connected.").apply();
                    if(restored && prefs.getBoolean("resumeOffice",false) && !prefs.getBoolean("active",false)){
                        if(OfficeFence.allowed(this) && (Build.VERSION.SDK_INT<28 ||
                            getSystemService(LocationManager.class).isLocationEnabled())){
                            enable();
                        }else{
                            waitingForOffice=true;
                            prefs.edit().putString("notice","Office restored. Enable automation to finish location access.").apply();
                        }
                    }
                }
                if(waitingForOffice){showOffice();refresh();}
            });
        },"whim-account").start();
    }

    void syncOffice(){
        String session=connectedSession;
        OfficeSync.save(prefs,session,()->{
            if(isDestroyed()||!session.equals(connectedSession))return;
            if(!prefs.contains("pendingOffice") && officeUnavailable){
                officeUnavailable=false;
                prefs.edit().remove("notice").apply();
            }
            if(automation.isShown() && !finding){showOffice();refresh();}
            if(prefs.contains("pendingOffice"))message("Office saved on phone. Retry account sync in Office setup.");
        });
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
                    if(signIn)openCalendar();else openOffice();
                }),GAP);
            }
            if(linked)add(form,button("Disconnect and clear this phone",false,v->disconnect()),GAP);
            return;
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
                b.setTextColor(INK); b.setMinHeight(dp(44)); b.setId(View.generateViewId()); b.setTextColor(INK); radii.addView(b);
                b.setChecked(n==prefs.getInt("radius",150));
                b.setOnCheckedChangeListener((v,checked)->{if(checked){prefs.edit().putInt("radius",n).apply();syncOffice();}});
            }
            add(office,radii,8);
        }
        boolean syncing=prefs.getBoolean("syncOffice",false);
        text(office,syncing?"Your office pin, radius and automation preference sync with your account.":
            "Save your office pin, radius and automation preference to restore them after signing in on another phone.",14,false);
        if(!syncing||prefs.contains("pendingOffice")){
            add(office,button(syncing?"Retry account sync":"Save office to account",false,v->{
                if(!prefs.contains("lat")){message("Choose your office first.");return;}
                if(!syncing)prefs.edit().putBoolean("syncOffice",true).putBoolean("resumeOffice",active).apply();
                v.setEnabled(false);syncOffice();
            }),GAP);
        }
        if(officeUnavailable && !connecting)add(office,button("Refresh account settings",false,v->{
            connectedSession="";connect();
        }),GAP);
        LinearLayout privacy=card("Automatic check-in and out");
        text(privacy,"Allow precise location all the time to check in when you arrive and check out when you leave. Your phone sends the event and time to WHIM. Starting inside the office can check you in immediately.",14,false);
        text(privacy,"Pausing stops new events. Queued events still sync. Signing out pauses automation.",14,false);
        enableButton=button(active?"Pause automation":"Enable automation",true,v->{
            if(active){
                OfficeFence.pause(this);
                prefs.edit().putBoolean("resumeOffice",false).apply();
                syncOffice();showOffice();refresh();
            } else if(!syncing && prefs.contains("lat")){
                new AlertDialog.Builder(this).setTitle("Save office to your account?")
                    .setMessage("Sync this pin, radius and automation preference so WHIM can restore them after sign-in.")
                    .setNegativeButton("This phone only",(dialog,which)->enable())
                    .setPositiveButton("Save to account",(dialog,which)->{
                        prefs.edit().putBoolean("syncOffice",true).putBoolean("resumeOffice",false).apply();
                        syncOffice();enable();
                    }).show();
            } else enable();
        });
        enableButton.setEnabled(active || (ready && !finding));
        add(privacy,enableButton,GAP);
        if(linked)add(form,button("Disconnect and clear this phone",false,v->disconnect()),GAP);
    }
    void disconnect(){
        new AlertDialog.Builder(this)
            .setTitle("Disconnect WHIM?").setMessage("Remove your saved location, account link and unsent events from this phone?")
            .setNegativeButton("Cancel",null).setPositiveButton("Disconnect",(d,i)->{
                connectionId++; connecting=false; connectedSession="";finder.cancel(); finding=false;
                Delivery.disconnect(this);calendar.logout();
            }).show();
    }
    void refresh() {
        if(summary==null)return;
        if(connecting && !prefs.contains("token")){summary.setText("Loading your office…");return;}
        boolean active=prefs.getBoolean("active",false);
        int count=Delivery.queue(prefs).size();
        String last=prefs.contains("time")?"\nLast "+prefs.getString("last","")+" · "+DateFormat.getDateTimeInstance(3,3).format(new Date(prefs.getLong("time",0))):"";
        summary.setText((active?"Active":"Off")+(count>0?"  ·  "+count+" pending":"")+last+"\n"+prefs.getString("notice",""));
        if(connectedSession.isEmpty()){summary.setText(prefs.getString("notice",""));return;}
        if(position!=null)position.setText(prefs.contains("lat")?
            "Office saved  ·  "+prefs.getInt("radius",150)+" m radius":
            "Use your current location or pin your office on the map.");
    }
    void savePosition(double lat,double lng){
        if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw new IllegalArgumentException();
        if(prefs.getBoolean("active",false)||connectedSession.isEmpty()||!connectedSession.equals(Account.cookie()))return;
        prefs.edit().putString("lat",Double.toString(lat)).putString("lng",Double.toString(lng)).remove("last").remove("time").apply();
        syncOffice();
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
        if(waitingForOffice){showOffice();refresh();}
        OfficeFence.register(this).addOnCompleteListener(task->{
            registering=false;
            if(!generation.equals(prefs.getString("generation","")))return;
            if(!task.isSuccessful()){
                prefs.edit().putBoolean("active",false).putString("notice","Registration failed. Check location and Google Play services.").apply();
                showOffice();refresh();
            }else{
                if(!prefs.getBoolean("resumeOffice",false)){
                    prefs.edit().putBoolean("resumeOffice",true).apply();
                    syncOffice();
                }
                Delivery.schedule(this);message("Office automation enabled");
            }
        });
    }
    @Override protected void onPause(){
        calendar.feed.pause();
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();
        calendar.feed.resume();
        if(calendar.view.isShown())calendar.resume();
        if(!connectedSession.isEmpty()&&prefs.getBoolean("active",false)&&!OfficeFence.allowed(this)){
            OfficeFence.pause(this);showOffice();
        }
        refresh();
    }
    @Override public void onBackPressed(){
        if(automation.getVisibility()==View.VISIBLE)openCalendar();
        else super.onBackPressed();
    }
    @Override protected void onDestroy(){
        prefs.unregisterOnSharedPreferenceChangeListener(updates);
        finder.cancel();connectionId++;
        if(picker!=null)picker.dismiss();
        calendar.close();super.onDestroy();
    }
}
