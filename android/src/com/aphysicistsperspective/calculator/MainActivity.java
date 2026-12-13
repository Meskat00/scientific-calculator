package com.aphysicistsperspective.calculator;

import android.app.Activity;
import android.os.Bundle;
import android.view.Window;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.Charset;
import java.util.HashMap;
import java.util.Map;

/**
 * A Physicist's Perspective Scientific Calculator for Android. Shows the
 * built web app, which ships inside the APK under assets/www, in a WebView.
 * Pages load from https://appassets.androidplatform.net/ (a host reserved for
 * this purpose that never reaches the network): every request for it is
 * answered from the APK, and nothing else is fetched, so the app works offline.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final Charset UTF8 = Charset.forName("UTF-8");
    // Fits the calculator into the screen's height so no scrolling is needed.
    private static final String FIT_STYLE =
        "<style>main{padding:10px 8px 12px}.calc{max-width:min(420px,calc((100vh - 26px) * 380 / 830))}</style>";

    private static final Map<String, String> TYPES = new HashMap<String, String>();
    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("mjs", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("png", "image/png");
        TYPES.put("json", "application/json");
        TYPES.put("webmanifest", "application/manifest+json");
        TYPES.put("woff2", "font/woff2");
    }

    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.setStatusBarColor(0xFF1F2228);
        w.setNavigationBarColor(0xFF1F2228);

        web = new WebView(this);
        web.setBackgroundColor(0xFFE9E7E2);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new LocalClient());
        setContentView(web);

        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private final class LocalClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            if (!HOST.equals(req.getUrl().getHost())) return notFound(); // nothing leaves the phone
            String path = req.getUrl().getPath();
            if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
            if (path.equals("/sw.js") || path.contains("..")) return notFound(); // files are already in the APK
            try {
                byte[] body = read(getAssets().open("www" + path));
                String ext = path.substring(path.lastIndexOf('.') + 1);
                String type = TYPES.containsKey(ext) ? TYPES.get(ext) : "application/octet-stream";
                if (path.equals("/index.html")) {
                    body = new String(body, UTF8).replace("</head>", FIT_STYLE + "</head>").getBytes(UTF8);
                }
                WebResourceResponse r = new WebResourceResponse(type, "UTF-8", new ByteArrayInputStream(body));
                Map<String, String> headers = new HashMap<String, String>();
                headers.put("Cache-Control", "no-cache");
                headers.put("Access-Control-Allow-Origin", "https://" + HOST);
                r.setResponseHeaders(headers);
                return r;
            } catch (IOException e) {
                return notFound();
            }
        }

        @Override
        @SuppressWarnings("deprecation") // the request form needs API 24; this one works on all
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            // Stay on the app's own pages; there are no outside links to follow.
            return !HOST.equals(android.net.Uri.parse(url).getHost());
        }
    }

    private static WebResourceResponse notFound() {
        WebResourceResponse r = new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
        r.setStatusCodeAndReasonPhrase(404, "Not Found");
        return r;
    }

    private static byte[] read(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } finally {
            in.close();
        }
    }
}
