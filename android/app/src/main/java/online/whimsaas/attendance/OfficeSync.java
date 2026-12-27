package online.whimsaas.attendance;

import android.content.SharedPreferences;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;

final class OfficeSync {
    private static final String PATH="/api/settings/office";
    // Keep edits ordered across activity recreation. Only a matching account can restore.
    private static final ExecutorService writes=Executors.newSingleThreadExecutor();
    static JSONObject fetch(String session) {
        try {
            return Account.send(PATH,"GET",null,session);
        } catch(Exception unavailable) {
            return null;
        }
    }

    static boolean restore(SharedPreferences prefs,String token,JSONObject response) {
        if(!token.equals(prefs.getString("token","")) || prefs.contains("pendingOffice"))return false;
        JSONObject saved=response==null?null:response.optJSONObject("office");
        if(saved==null)return false;
        double lat=saved.optDouble("lat"), lng=saved.optDouble("lng");
        int radius=saved.optInt("radius");
        if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||
            !(radius==100||radius==150||radius==200||radius==300||radius==500))return false;
        boolean changed=!Double.toString(lat).equals(prefs.getString("lat","")) ||
            !Double.toString(lng).equals(prefs.getString("lng","")) || radius!=prefs.getInt("radius",150);
        boolean enabled=saved.optBoolean("enabled");
        // Never change a registered fence underneath the running service.
        if(prefs.getBoolean("active",false) && (changed||!enabled))return false;
        SharedPreferences.Editor edit=prefs.edit().putString("lat",Double.toString(lat))
            .putString("lng",Double.toString(lng)).putInt("radius",radius)
            .putBoolean("syncOffice",true).putBoolean("resumeOffice",enabled);
        if(changed)edit.remove("last").remove("time");
        edit.apply();
        return true;
    }

    static void save(SharedPreferences prefs,String session,Runnable finished) {
        String token=prefs.getString("token","");
        if(session.isEmpty() || !session.equals(Account.cookie()) || token.isEmpty() ||
            !prefs.contains("lat") || !prefs.getBoolean("syncOffice",false))return;
        String revision=java.util.UUID.randomUUID().toString();
        prefs.edit().putString("pendingOffice",revision).apply();
        String lat=prefs.getString("lat",""), lng=prefs.getString("lng","");
        int radius=prefs.getInt("radius",150);
        boolean enabled=prefs.getBoolean("resumeOffice",false);
        android.os.Handler main=new android.os.Handler(android.os.Looper.getMainLooper());
        writes.execute(()->{
            if(!revision.equals(prefs.getString("pendingOffice","")))return;
            boolean success=false;
            try {
                JSONObject data=new JSONObject().put("lat",Double.parseDouble(lat)).put("lng",Double.parseDouble(lng))
                    .put("radius",radius).put("enabled",enabled);
                success=Account.send(PATH,"PUT",data,session).optBoolean("saved");
            } catch(Exception unavailable) { /* Keep local changes for retry on reconnect. */ }
            boolean saved=success;
            main.post(()->{
                if(!token.equals(prefs.getString("token",""))||!revision.equals(prefs.getString("pendingOffice","")))return;
                if(saved)prefs.edit().remove("pendingOffice").apply();
                finished.run();
            });
        });
    }
}
