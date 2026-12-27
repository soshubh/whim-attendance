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
    @Test public void calendarModesAndOverlaps() throws Exception {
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
    @Test public void officeAndDialogs() {
        activity.showOffice();
        assertNotNull(find(activity.root,"My office"));
        screen.settings();
        screen.day(LocalDate.now());
        screen.add(LocalDate.now());
    }
}
