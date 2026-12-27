package online.whimsaas.attendance;

import android.content.SharedPreferences;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.JSONObject;

final class Account {
    private static SharedPreferences storage;
    static void init(SharedPreferences prefs) { storage=prefs; }
    static String cookie() { return storage.getString("whim_session",""); }
    static void clear() { storage.edit().clear().apply(); }
    static final class SignedOut extends IOException {}

    static JSONObject request(String path,String method,JSONObject data) throws Exception {
        return send(path,method,data,cookie());
    }
    static JSONObject send(String path,String method,JSONObject data,String session) throws Exception {
        HttpURLConnection http=(HttpURLConnection)new URL(Delivery.SITE+path).openConnection();
        try {
            http.setInstanceFollowRedirects(false);
            http.setUseCaches(false);
            http.setConnectTimeout(10000);
            http.setReadTimeout(20000);
            http.setRequestMethod(method);
            http.setRequestProperty("Cookie",path.endsWith("/code")?storage.getString("whim_challenge",""):session);
            http.setRequestProperty("X-WHIM-Client","android");
            if(data!=null){
                http.setRequestProperty("Content-Type","application/json");
                http.setDoOutput(true);
                try(OutputStream out=http.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
            }
            int status=http.getResponseCode();
            if(status==401 || status==403 && path.endsWith("/state"))throw new SignedOut();
            if(path.equals("/logout") && status/100==3)return new JSONObject();
            boolean ok=status/100==2;
            StringBuilder body=new StringBuilder();
            InputStream stream=ok?http.getInputStream():http.getErrorStream();
            if(stream==null)throw new IOException("Service unavailable");
            try(Reader in=new InputStreamReader(stream,StandardCharsets.UTF_8)){
                char[] chunk=new char[8192]; int n;
                while((n=in.read(chunk))!=-1){
                    if(body.length()+n>4000000)throw new IOException("Response too large");
                    body.append(chunk,0,n);
                }
            }
            JSONObject result=new JSONObject(body.toString());
            if(!ok)throw new IOException(result.optString("error","Request failed"));
            if(path.endsWith("/code")){
                String name=data.has("token")?"whim_session":"whim_challenge";
                for(Map.Entry<String,List<String>> entry:http.getHeaderFields().entrySet()){
                    if(!"set-cookie".equalsIgnoreCase(entry.getKey()))continue;
                    for(String value:entry.getValue()){
                        String pair=value.split(";",2)[0];
                        if(pair.matches(name+"=[a-f0-9]{48,64}")){
                            storage.edit().putString(name,pair).apply();
                            return result;
                        }
                    }
                }
                throw new IOException("Sign-in session unavailable");
            }
            return result;
        }finally{http.disconnect();}
    }

    static String connect(String session) throws Exception {
        JSONObject state=send("/api/get-access/state","GET",null,session);
        if("name".equals(state.optString("next")))return "";
        String token=state.optString("automationToken","");
        if(!token.matches("[A-Za-z0-9]{24}"))throw new IOException("Automation unavailable");
        if("setup".equals(state.optString("next")))send("/api/setup/complete","POST",new JSONObject(),session);
        return token;
    }
}
