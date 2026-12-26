package online.whimsaas.attendance;

import android.app.job.*;
import android.content.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.TreeSet;
import org.json.JSONObject;

public class Delivery extends JobService {
    static final String SITE = "https://attendance.whimsaas.online";
    private static final int JOB = 421;
    private Thread worker;

    static TreeSet<String> queue(SharedPreferences p) {
        TreeSet<String> result = new TreeSet<>();
        for (String k : p.getAll().keySet()) if (k.startsWith("pending.")) result.add(k);
        return result;
    }

    static void schedule(Context c) {
        if (queue(OfficeFence.prefs(c)).isEmpty()) return;
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(JOB,new ComponentName(c, Delivery.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
            .setBackoffCriteria(30000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());
    }

    static void disconnect(Context c) {
        OfficeFence.pause(c);
        c.getSystemService(JobScheduler.class).cancel(JOB);
        OfficeFence.prefs(c).edit().clear().apply();
    }

    @Override public boolean onStartJob(JobParameters params) {
        worker = new Thread(() -> {
            boolean retry;
            try { retry = deliver(); }
            catch (Exception e) { retry = true; }
            if (!Thread.currentThread().isInterrupted()) jobFinished(params,retry);
        });
        worker.start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (worker != null) worker.interrupt();
        return true;
    }

    private boolean deliver() throws Exception {
        SharedPreferences p = OfficeFence.prefs(this);
        String token = p.getString("token","");
        if (token.isEmpty()) return false;
        for (String k : queue(p)) {
            if (Thread.currentThread().isInterrupted() || !token.equals(p.getString("token",""))) return false;
            long timestamp = Long.parseLong(k.split("[.]")[1]);
            byte[] body = new JSONObject().put("token",token).put("event",p.getString(k,""))
                .put("timestamp",Instant.ofEpochMilli(timestamp).toString()).put("eventId",k.substring(k.lastIndexOf('.')+1))
                .toString().getBytes(StandardCharsets.UTF_8);
            HttpURLConnection connection = (HttpURLConnection)new URL(SITE+"/api/shortcut/log").openConnection();
            try {
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(15000);
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Content-Type","application/json");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(body.length);
                try (java.io.OutputStream out = connection.getOutputStream()) { out.write(body); }
                int status = connection.getResponseCode();
                if (!token.equals(p.getString("token",""))) return false;
                if (status == 429 || status >= 500) return true;
                if (status != 200 || connection.getContentType() == null || !connection.getContentType().contains("application/json")) {
                    OfficeFence.pause(this);
                    p.edit().putString("notice","Sync paused ("+status+"). Check your account and reconnect your shortcut.").apply();
                    return false;
                }
                try (java.io.BufferedReader in = new java.io.BufferedReader(new java.io.InputStreamReader(connection.getInputStream(),StandardCharsets.UTF_8))) {
                    if (!new JSONObject(in.readLine()).optBoolean("accepted")) return true;
                }
                p.edit().remove(k).remove("notice").commit();
            } finally { connection.disconnect(); }
        }
        return false;
    }
}
