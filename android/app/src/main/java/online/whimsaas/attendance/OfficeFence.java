package online.whimsaas.attendance;

import android.Manifest;
import android.app.PendingIntent;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.android.gms.location.*;
import com.google.android.gms.tasks.Task;
import java.util.UUID;

public class OfficeFence extends BroadcastReceiver {
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("office", Context.MODE_PRIVATE);
    }

    static boolean precise(Context c) {
        return c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean allowed(Context c) {
        return precise(c) && (Build.VERSION.SDK_INT < 29 ||
            c.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED);
    }

    private static PendingIntent events(Context c) {
        return PendingIntent.getBroadcast(c, 1, new Intent(c, OfficeFence.class).setAction("online.whimsaas.FENCE"),
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
    }

    @android.annotation.SuppressLint("MissingPermission")
    static Task<Void> register(Context c) {
        SharedPreferences p = prefs(c);
        if (!allowed(c)) throw new SecurityException();
        Geofence fence = new Geofence.Builder()
            .setRequestId(p.getString("generation", ""))
            .setCircularRegion(Double.parseDouble(p.getString("lat","0")), Double.parseDouble(p.getString("lng","0")), p.getInt("radius",150))
            .setExpirationDuration(Geofence.NEVER_EXPIRE)
            .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER | Geofence.GEOFENCE_TRANSITION_EXIT)
            .build();
        GeofencingRequest request = new GeofencingRequest.Builder().addGeofence(fence)
            .setInitialTrigger(GeofencingRequest.INITIAL_TRIGGER_ENTER).build();
        return LocationServices.getGeofencingClient(c).addGeofences(request, events(c));
    }

    static void pause(Context c) {
        prefs(c).edit().putBoolean("active",false).remove("generation").apply();
        LocationServices.getGeofencingClient(c).removeGeofences(events(c));
    }

    @Override public void onReceive(Context c, Intent intent) {
        SharedPreferences p = prefs(c);
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) ||
            Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            Delivery.schedule(c);
            if (!p.getBoolean("active",false)) return;
            if (!allowed(c)) { p.edit().putBoolean("active",false).apply(); return; }
            PendingResult pending = goAsync();
            try {
                register(c).addOnCompleteListener(result -> {
                    if (!result.isSuccessful()) p.edit().putBoolean("active",false).apply();
                    pending.finish();
                });
            } catch (RuntimeException e) {
                p.edit().putBoolean("active",false).apply();
                pending.finish();
            }
            return;
        }
        if (!p.getBoolean("active",false) || !allowed(c)) return;
        GeofencingEvent event = GeofencingEvent.fromIntent(intent);
        if (event == null) return;
        if (event.hasError()) {
            p.edit().putBoolean("active",false).putString("notice","Location unavailable. Enable location and restart automation.").apply();
            return;
        }
        if (event.getTriggeringGeofences() == null) return;
        int transition = event.getGeofenceTransition();
        if (transition != Geofence.GEOFENCE_TRANSITION_ENTER && transition != Geofence.GEOFENCE_TRANSITION_EXIT) return;
        for (Geofence fence : event.getTriggeringGeofences()) {
            if (!fence.getRequestId().equals(p.getString("generation",""))) continue;
            String type = transition == Geofence.GEOFENCE_TRANSITION_ENTER ? "IN" : "OUT";
            if (type.equals(p.getString("last",""))) return;
            long now = System.currentTimeMillis();
            p.edit().putString("last",type).putLong("time",now)
                .putString("pending."+now+"."+UUID.randomUUID(),type).commit();
            Delivery.schedule(c);
            return;
        }
    }
}
