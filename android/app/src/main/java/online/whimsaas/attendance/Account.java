package online.whimsaas.attendance;

import android.webkit.CookieManager;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.regex.*;
import org.json.JSONObject;

final class Account {
    private static final Pattern SESSION = Pattern.compile("(?:^|;\\s*)(whim_session=[a-f0-9]{64})(?:;|$)");
    private static final Pattern ARRIVAL = Pattern.compile(Pattern.quote(Delivery.SITE) + "/i/([A-Za-z0-9]{24})(?![A-Za-z0-9])");

    static String cookie() {
        String all = CookieManager.getInstance().getCookie(Delivery.SITE + "/");
        Matcher match = SESSION.matcher(all == null ? "" : all);
        return match.find() ? match.group(1) : "";
    }

    static final class SignedOut extends IOException {}

    private static String request(String path, String session, boolean post) throws IOException {
        HttpURLConnection http = (HttpURLConnection)new URL(Delivery.SITE + path).openConnection();
        try {
            http.setInstanceFollowRedirects(false);
            http.setUseCaches(false);
            http.setConnectTimeout(10000);
            http.setReadTimeout(20000);
            http.setRequestProperty("Cookie", session);
            http.setRequestProperty("X-WHIM-Client", "android");
            if (post) {
                http.setRequestMethod("POST");
                http.setRequestProperty("Content-Type","application/json");
                http.setDoOutput(true);
                try (OutputStream out = http.getOutputStream()) { out.write(new byte[]{123,125}); }
            }
            int status = http.getResponseCode();
            if (status == 401 || status == 403 || status == 307) throw new SignedOut();
            if (status != 200) throw new IOException("WHIM request failed");
            try (Reader in = new InputStreamReader(http.getInputStream(),StandardCharsets.UTF_8)) {
                StringBuilder body = new StringBuilder();
                char[] chunk = new char[8192];
                int n;
                while ((n = in.read(chunk)) != -1) {
                    if (body.length() + n > 2000000) throw new IOException("Unexpected response size");
                    body.append(chunk,0,n);
                }
                return body.toString();
            }
        } finally { http.disconnect(); }
    }

    static String connect(String session) throws Exception {
        JSONObject state = new JSONObject(request("/api/get-access/state", session, false));
        String next = state.getString("next");
        if ("name".equals(next)) return "";
        if (!"dashboard".equals(next) && !"setup".equals(next)) throw new IOException("Unsupported account");
        String token = state.has("automationToken") ? state.optString("automationToken","") : legacyToken(session);
        if (!token.matches("[A-Za-z0-9]{24}")) throw new IOException("Inactive automation");
        if ("setup".equals(next) && !new JSONObject(request("/api/setup/complete",session,true)).getBoolean("ok"))
            throw new IOException("Setup incomplete");
        return token;
    }

    // Compatibility with the deployed website before the Android JSON response.
    private static String legacyToken(String session) throws IOException {
        String html = request("/setup", session, false);
        Matcher match = ARRIVAL.matcher(html);
        if (!match.find()) throw new IOException("Office link unavailable");
        String token = match.group(1);
        if (!html.contains(Delivery.SITE + "/o/" + token)) throw new IOException("Inconsistent office links");
        return token;
    }
}
