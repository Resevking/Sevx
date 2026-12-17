package app.fokuswald;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Fokuswald als App: zeigt die Seite aus assets/www unter einer festen https-Adresse,
 *  damit localStorage, Ton und Dark Mode wie im Browser funktionieren – ganz ohne Internet. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Melder.kanaele(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOST.equals(u.getHost())) {
                    // Keine Verbindungen nach außen: alles Nötige liegt in der App.
                    return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                }
                String p = u.getPath();
                if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
                if (p.contains("..")) return null;
                try {
                    InputStream in = getAssets().open("www" + p);
                    return new WebResourceResponse(mime(p), mime(p).startsWith("text/") ? "utf-8" : null, in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri u = Uri.parse(url);
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
        });
        web.addJavascriptInterface(new Bruecke(), "FokusApp");
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }

    /** Wird von der Seite als window.FokusApp aufgerufen. */
    private class Bruecke {
        private final Context ctx = getApplicationContext();

        /** Timer läuft: Countdown in der Leiste und Wecker fürs Ende. */
        @JavascriptInterface
        public void planen(double ende, String laufTitel, String laufText, String endTitel, String endText) {
            Melder.nm(ctx).cancel(Melder.ENDE);
            Melder.laufend(ctx, (long) ende, laufTitel, laufText);
            Melder.stellen(ctx, (long) ende, endTitel, endText);
        }

        /** Strenger Modus: App verlassen – sofort warnen, der Ende-Wecker gilt nicht mehr. */
        @JavascriptInterface
        public void warnen(String titel, String text) {
            Melder.wegStellen(ctx);
            Melder.melden(ctx, titel, text);
        }

        /** Runde vorbei: aufräumen; ist die App gerade im Hintergrund, Ergebnis melden. */
        @JavascriptInterface
        public void beenden(boolean ok, String titel, String text) {
            Melder.wegStellen(ctx);
            Melder.nm(ctx).cancel(Melder.LAUF);
            if (Melder.vorne || titel == null || titel.isEmpty()) Melder.nm(ctx).cancel(Melder.ENDE);
            else Melder.melden(ctx, titel, text);
        }

        @JavascriptInterface
        public boolean kannMelden() { return true; }

        /** Android 13+: Erlaubnis für Benachrichtigungen erfragen. */
        @JavascriptInterface
        public void erlauben() {
            if (Build.VERSION.SDK_INT < 33) return;
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED) return;
            runOnUiThread(new Runnable() {
                @Override public void run() { requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1); }
            });
        }

        @JavascriptInterface
        public void wach(final boolean an) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (an) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void farbe(final String hex) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    int c;
                    try { c = Color.parseColor(hex); } catch (Exception e) { return; }
                    Window w = getWindow();
                    w.setStatusBarColor(c);
                    w.setNavigationBarColor(c);
                    w.getDecorView().setBackgroundColor(c);
                    boolean hell = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000 > 140;
                    View d = w.getDecorView();
                    int f = d.getSystemUiVisibility();
                    f = hell ? (f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) : (f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
                    d.setSystemUiVisibility(f);
                }
            });
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        Melder.vorne = false;
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Melder.vorne = true;
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
