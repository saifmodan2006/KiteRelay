package org.kiterelay.field;

import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;

final class Gateway {
    final String origin;
    private String cookie;
    private String token;
    private volatile boolean cancelled;
    private volatile HttpsURLConnection connection;

    Gateway(String link) {
        URI u = URI.create(link.trim());
        String host = u.getHost();
        int port = u.getPort();
        if (!"https".equals(u.getScheme()) || host == null || u.getUserInfo() != null
                || u.getQuery() != null || u.getFragment() != null
                || !(u.getPath().isEmpty() || u.getPath().equals("/"))) throw new IllegalArgumentException();
        boolean relay = host.matches("[a-z0-9-]+\\.trycloudflare\\.com") && port == -1;
        boolean local = host.matches("(10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.)[0-9.]+") && port == 8443;
        boolean test = BuildConfig.DEBUG && host.equals("127.0.0.1") && port == 8444;
        if (!relay && !local && !test) throw new IllegalArgumentException();
        origin = "https://" + host + (port == -1 ? "" : ":" + port);
    }

    private JSONObject post(String action, JSONObject body, boolean cleanup) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection)new URL(origin + "/api/" + action).openConnection();
        try {
            connection = c;
            if (!cleanup && cancelled) throw new InterruptedIOException();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(7000);
            c.setReadTimeout(7000);
            c.setUseCaches(false);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type","application/json");
            c.setRequestProperty("Origin",origin);
            if (cookie != null) c.setRequestProperty("Cookie",cookie);
            byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(payload.length);
            try (OutputStream out = c.getOutputStream()) {
                if (!cleanup && cancelled) throw new InterruptedIOException();
                out.write(payload);
            }
            if (c.getResponseCode() != 200) throw new IOException();
            if ("login".equals(action)) {
                String value = c.getHeaderField("Set-Cookie");
                if (value == null) throw new IOException();
                cookie = value.split(";",2)[0];
                if (!cookie.matches("__Host-kr_field=[A-Za-z0-9_-]{43}")) throw new IOException();
            }
            try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                return new JSONObject(in.readLine());
            }
        } finally {
            connection = null;
            c.disconnect();
        }
    }

    void begin(String name, String password) throws Exception {
        JSONObject user = post("login",new JSONObject().put("name",name.toLowerCase(Locale.ROOT)).put("password",password),false);
        if (!"volunteer".equals(user.getString("role"))) throw new IOException();
        JSONObject grant = post("consent",new JSONObject().put("background",true),false);
        token = grant.getString("consent");
        if (!grant.optBoolean("background") || token.isEmpty()) throw new IOException();
    }

    void send(double lon, double lat, float accuracy, long time) throws Exception {
        JSONArray geo = new JSONArray().put(Math.round(lon*1000)/1000d).put(Math.round(lat*1000)/1000d);
        post("position",new JSONObject().put("consent",token).put("geo",geo)
            .put("accuracy",accuracy).put("timestamp",time/1000d),false);
    }

    void cancel() {
        cancelled = true;
        HttpsURLConnection c = connection;
        if (c != null) new Thread(c::disconnect).start();
    }

    void withdraw() {
        if (cookie == null) return;
        try {
            if (token != null) post("stop",new JSONObject().put("consent",token),true);
        } catch (Exception ignored) { }
        try { post("logout",new JSONObject(),true); } catch (Exception ignored) { }
        cookie = token = null;
    }
}
