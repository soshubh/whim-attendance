package online.whimsaas.attendance;

import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** Public, data-only design updates. Never send the account cookie here. */
final class DesignFeed {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final SharedPreferences cache;
    private final NativeCalendar calendar;
    private boolean active, busy;
    private String tag = "";

    DesignFeed(NativeCalendar calendar) {
        this.calendar = calendar;
        cache = calendar.a.getSharedPreferences("design_v1", 0);
    }

    JSONObject cached() {
        try {
            JSONObject data = new JSONObject(cache.getString("body", "{}"));
            if (valid(data)) return data;
        } catch (Exception ignored) {}
        return null;
    }

    private static boolean size(JSONObject obj, String key, int min, int max) {
        int n = obj.optInt(key, -1);
        return n >= min && n <= max;
    }

    static boolean valid(JSONObject data) {
        try {
            JSONObject c = data.getJSONObject("calendar");
            if (data.getInt("schema") != 1 || !(c.get("showSummary") instanceof Boolean)
                || !size(c,"dateSize",10,16) || !size(c,"chipSize",8,12)
                || !size(c,"weekdaySize",9,12) || !size(data,"spacing",4,24)
                || !size(data,"radius",0,24) || !size(data,"fieldHeight",36,56)
                || !size(data,"chipHeight",14,24)) return false;
            for (String key : new String[]{"present","departure","leave","remote"})
                if (!data.getJSONObject("status").getString(key).matches("#[0-9a-fA-F]{6}")) return false;
            JSONObject colors = data.getJSONObject("colors");
            if (!colors.has("Black") || !colors.has("White")) return false;
            for (java.util.Iterator<String> keys=colors.keys();keys.hasNext();)
                if (!colors.getJSONArray(keys.next()).getString(0).matches("#[0-9a-fA-F]{6}")) return false;
            for (String key : new String[]{"noise","speed","lines","motion","borders","frost"})
                if (!size(data.getJSONObject("limits"),key,1,200) ||
                    !size(data.getJSONObject("defaults"),key,0,data.getJSONObject("limits").getInt(key))) return false;
            return true;
        } catch (Exception invalid) { return false; }
    }

    void resume() { active=true; poll(); }
    void pause() { active=false; main.removeCallbacksAndMessages(null); busy=false; }
    void close() { pause(); worker.shutdownNow(); }

    private void poll() {
        if (!active || busy) return;
        busy=true;
        final String previous=tag;
        worker.execute(()->{
            HttpURLConnection http=null;
            try {
                http=(HttpURLConnection)new URL(Delivery.SITE+"/api/design").openConnection();
                http.setInstanceFollowRedirects(false);
                http.setConnectTimeout(5000);
                http.setReadTimeout(5000);
                http.setUseCaches(false);
                if (!previous.isEmpty()) http.setRequestProperty("If-None-Match",previous);
                if (http.getResponseCode()!=200) return;
                String version=http.getHeaderField("ETag");
                ByteArrayOutputStream buffer=new ByteArrayOutputStream();
                try(InputStream stream=http.getInputStream()){
                    byte[] chunk=new byte[4096];
                    int count;
                    while((count=stream.read(chunk))!=-1){
                        if(buffer.size()+count>32768)return;
                        buffer.write(chunk,0,count);
                    }
                }
                String body=buffer.toString(StandardCharsets.UTF_8.name());
                JSONObject next=new JSONObject(body);
                if(!valid(next))return;
                main.post(()->{
                    if(!active || !calendar.a.hasWindowFocus())return;
                    tag=version==null?"":version;
                    cache.edit().putString("body",body).apply();
                    calendar.updateDesign(next);
                });
            } catch(Exception ignored) {
                // Retain the last validated document during outages.
            } finally {
                if(http!=null)http.disconnect();
                main.post(()->{
                    busy=false;
                    if(active)main.postDelayed(this::poll,15000);
                });
            }
        });
    }
}
