package online.whimsaas.attendance;

import static org.junit.Assert.*;
import android.view.*;
import android.widget.*;
import java.time.LocalDate;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.android.controller.ActivityController;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class AttendanceTest {
    ActivityController<MainActivity> controller;
    MainActivity activity;
    NativeCalendar screen;

    @Before public void launch() {
        controller = Robolectric.buildActivity(MainActivity.class).create().start();
        activity = controller.get();
        screen = new NativeCalendar(activity);
    }
    @After public void close() {
        screen.close();
        controller.stop().destroy();
    }
    TextView find(View v, String label) {
        if (v instanceof TextView && label.contentEquals(((TextView)v).getText())) return (TextView)v;
        if (v instanceof ViewGroup) {
            ViewGroup group=(ViewGroup)v;
            for (int i=0;i<group.getChildCount();i++){
                TextView match=find(group.getChildAt(i),label);
                if(match!=null)return match;
            }
        }
        return null;
    }
    @Test public void coldStartAndValidation() {
        TextView submit=find(activity.root,"Send code");
        assertNotNull(submit);
        submit.performClick();
        assertTrue(submit.isEnabled());
        assertEquals(View.GONE,activity.nav.getVisibility());
    }
    @Test public void pendingVerificationAndProfile() {
        activity.getSharedPreferences("native_account",0).edit().putString("email","test@example.test")
            .putString("whim_challenge","test").putLong("expires",System.currentTimeMillis()+60000).apply();
        screen.start();
        assertNotNull(find(screen.view,"Check your email"));
        assertNotNull(find(screen.view,"Resend code"));
        screen.login("",true);
        assertNotNull(find(screen.view,"Continue"));
    }
    @Test public void calendarVisibleBeforeNetworkAndAfterFailure(){
        screen.render();
        assertNotNull(find(screen.view,"LAST 7 DAYS"));
        assertTrue(find(screen.view,"Calendar").performClick());
        screen.focus=LocalDate.of(2026,12,1);
        screen.render();
        assertNotNull(find(screen.view,"December 2026"));
        assertTrue(find(screen.view,"›").performClick());
        assertNotNull(find(screen.view,"January 2027"));
        screen.failed=true;
        screen.render();
        assertNotNull(find(screen.view,"January 2027"));
        assertNotNull(find(screen.view,"Couldn’t load records · Retry"));
    }
    @Test public void calendarModesAndOverlaps() throws Exception {
        screen.today=false;
        screen.ready=true;
        screen.focus=LocalDate.of(2028,2,29);
        screen.rules=new JSONArray("[{weekday:2,weeks:[5]}]");
        screen.days.put(screen.focus,java.util.Arrays.asList(new JSONObject("{event_type:'WFH'}"),
            new JSONObject("{event_type:'LEAVE',leave_category:'Casual Leave'}")));
        assertEquals(3,screen.records(screen.focus).size());
        for(String range:new String[]{"Month","Day","Week","Year"}){
            screen.range=range;
            screen.render();
            assertNotNull(find(screen.view,"Today"));
        }
        screen.range="Month";screen.activity=true;screen.render();
        assertNotNull(find(screen.view,"Casual Leave"));
        assertNotNull(find(screen.view,"Weekly Off"));
        assertNotNull(find(screen.view,"WFH"));
    }
    @Test public void openOfficePickerAndEditAddressTwice() {
        for(int i=0;i<2;i++){
            OfficeMap dialog=new OfficeMap(activity);
            dialog.show();
            View root=dialog.getWindow().getDecorView();
            assertNotNull(find(root,"Pin your office"));
            android.widget.AutoCompleteTextView address=addressField(root);
            assertNotNull(address);
            address.setText("Office");
            address.setText("");
            assertFalse(find(root,"Save office").isEnabled());
            dialog.dismiss();
        }
    }
    android.widget.AutoCompleteTextView addressField(View item) {
        if(item instanceof android.widget.AutoCompleteTextView)return (android.widget.AutoCompleteTextView)item;
        if(item instanceof ViewGroup){
            ViewGroup group=(ViewGroup)item;
            for(int i=0;i<group.getChildCount();i++){
                android.widget.AutoCompleteTextView match=addressField(group.getChildAt(i));
                if(match!=null)return match;
            }
        }
        return null;
    }
    @Test public void officeAndDialogs() {
        activity.showOffice();
        assertNotNull(find(activity.root,"My office"));
        screen.settings();
        screen.day(LocalDate.now());
        screen.add(LocalDate.now());
    }

    @Test public void restoresOfficeWithoutGrantingPermissionsOrStartingFence() throws Exception {
        android.content.SharedPreferences prefs=OfficeFence.prefs(activity);
        prefs.edit().clear().putString("token","mine").apply();
        JSONObject response=new JSONObject().put("office",new JSONObject()
            .put("lat",12.75).put("lng",-45.5).put("radius",300).put("enabled",true));
        assertFalse(OfficeSync.restore(prefs,"other",response));
        assertFalse(prefs.contains("lat"));
        assertTrue(OfficeSync.restore(prefs,"mine",response));
        assertEquals("12.75",prefs.getString("lat",""));
        assertEquals("-45.5",prefs.getString("lng",""));
        assertEquals(300,prefs.getInt("radius",0));
        assertTrue(prefs.getBoolean("resumeOffice",false));
        assertFalse(prefs.contains("active"));
        assertFalse(OfficeFence.allowed(activity));
        response.getJSONObject("office").put("enabled",false);
        assertTrue(OfficeSync.restore(prefs,"mine",response));
        assertFalse(prefs.getBoolean("resumeOffice",true));
    }

    @Test public void preservesLocalOfficeWhenOfflineInvalidOrPending() throws Exception {
        android.content.SharedPreferences prefs=OfficeFence.prefs(activity);
        prefs.edit().clear().putString("token","mine").putString("lat","5.0").apply();
        JSONObject response=new JSONObject().put("office",new JSONObject()
            .put("lat",95).put("lng",0).put("radius",150).put("enabled",true));
        assertFalse(OfficeSync.restore(prefs,"mine",null));
        assertFalse(OfficeSync.restore(prefs,"mine",response));
        response.getJSONObject("office").put("lat",12);
        prefs.edit().putString("pendingOffice","change").apply();
        assertFalse(OfficeSync.restore(prefs,"mine",response));
        assertEquals("5.0",prefs.getString("lat",""));
    }
}
