package online.whimsaas.attendance;

import android.annotation.SuppressLint;
import android.location.Location;
import android.os.*;
import com.google.android.gms.common.api.ResolvableApiException;
import com.google.android.gms.location.*;

final class OfficeLocation {
    private final MainActivity screen;
    private final FusedLocationProviderClient provider;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private LocationCallback callback;
    private int generation;
    private Location best;
    private final Runnable deadline = () -> finish("No accurate position yet. Try near a window or pin your office on the map.");
    private final LocationRequest request = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 2000)
        .setMinUpdateIntervalMillis(1000).setMaxUpdateAgeMillis(15000)
        .setDurationMillis(30000).setWaitForAccurateLocation(false).build();

    OfficeLocation(MainActivity screen) {
        this.screen = screen;
        provider = LocationServices.getFusedLocationProviderClient(screen);
    }

    void cancel() {
        generation++;
        handler.removeCallbacks(deadline);
        if (callback != null) provider.removeLocationUpdates(callback);
        callback = null;
        best = null;
    }

    void start(boolean allowPrompt) {
        cancel();
        int run = generation;
        screen.locationStatus("Checking location settings…",true);
        LocationServices.getSettingsClient(screen)
            .checkLocationSettings(new LocationSettingsRequest.Builder().addLocationRequest(request).setAlwaysShow(true).build())
            .addOnSuccessListener(settings -> { if (run == generation) listen(run); })
            .addOnFailureListener(error -> {
                if (run != generation) return;
                if (allowPrompt && error instanceof ResolvableApiException resolution) {
                    try {
                        resolution.startResolutionForResult(screen, MainActivity.LOCATION_SETTINGS);
                        return;
                    } catch (android.content.IntentSender.SendIntentException ignored) {}
                }
                finish("Enable Location and Google Location Accuracy in Settings, then try again.");
                if (allowPrompt) screen.openLocationSettings();
            });
    }

    @SuppressLint("MissingPermission")
    private void listen(int run) {
        if (!OfficeFence.precise(screen)) { finish("Allow precise location and try again."); return; }
        screen.locationStatus("Finding your office… This can take 30 seconds.",true);
        callback = new LocationCallback() {
            @Override public void onLocationResult(LocationResult result) {
                if (run != generation) return;
                for (Location fix : result.getLocations()) {
                    long age = SystemClock.elapsedRealtimeNanos() - fix.getElapsedRealtimeNanos();
                    if (age < 0 || age > 30000000000L || !fix.hasAccuracy() || fix.getAccuracy() <= 0) continue;
                    if (best == null || fix.getAccuracy() < best.getAccuracy()) best = fix;
                }
                if (best == null) return;
                if (best.getAccuracy() <= 30) finish("");
                else screen.locationStatus("Improving accuracy… Currently ±" + Math.round(best.getAccuracy()) + " m",true);
            }
        };
        handler.postDelayed(deadline,30000);
        try {
            provider.requestLocationUpdates(request,callback,Looper.getMainLooper())
                .addOnFailureListener(e -> {
                    if (run == generation) finish("Location unavailable. Check Google Play services and precise location.");
                });
        } catch (SecurityException denied) { finish("Allow precise location and try again."); }
    }

    private void finish(String failure) {
        Location fix = best;
        cancel();
        if (fix != null && fix.getAccuracy() <= Math.min(100,OfficeFence.prefs(screen).getInt("radius",150)/2)) {
            screen.savePosition(fix.getLatitude(),fix.getLongitude());
            screen.locationStatus("Office saved · accurate to ±" + Math.round(fix.getAccuracy()) + " m",false);
        } else {
            screen.locationStatus(fix == null ? failure : "Accuracy is only ±" + Math.round(fix.getAccuracy()) +
                " m. Move outdoors and retry, or pin your office on the map.",false);
        }
    }
}
