package app.fokuswald;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Fokuswald als App: zeigt die Seite aus assets/www unter einer festen https-Adresse,
 *  damit localStorage, Ton und Dark Mode wie im Browser funktionieren – ganz ohne Internet.
 *  Randlos (Android 15/16): Die Systemleisten liegen über dem Rahmen, der Inhalt wird um sie herum eingerückt. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private WebView web;
    private FrameLayout rahmen;
    private OnBackInvokedCallback zurueck;
    private boolean zurueckAktiv = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Melder.kanaele(this);
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) w.setDecorFitsSystemWindows(false);
        else w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);

        rahmen = new FrameLayout(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOST.equals(u.getHost())) {
                    // Keine Verbindungen nach außen: alles Nötige liegt in der App.
                    return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", null, new ByteArrayInputStream(new byte[0]));
                }
                String p = u.getPath();
                if (p == null || p.isEmpty() || p.equals("/")) p = "/index.html";
                if (p.contains("..")) return null;
                try {
                    InputStream in = getAssets().open("www" + p);
                    String m = mime(p);
                    return new WebResourceResponse(m, m.startsWith("text/") ? "utf-8" : null, in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) return false;
                if ("https".equals(u.getScheme()) || "http".equals(u.getScheme()) || "mailto".equals(u.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                }
                return true;
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                zurueckPruefen();
            }
        });
        web.addJavascriptInterface(new Bruecke(), "FokusApp");
        rahmen.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        rahmen.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            @SuppressWarnings("deprecation")
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                if (Build.VERSION.SDK_INT >= 30) {
                    Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    Insets ime = in.getInsets(WindowInsets.Type.ime());
                    v.setPadding(b.left, b.top, b.right, Math.max(b.bottom, ime.bottom));
                    return WindowInsets.CONSUMED;
                }
                v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
                return in.consumeSystemWindowInsets();
            }
        });
        setContentView(rahmen);
        boolean nacht = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        farbeSetzen(nacht ? 0xFF11564F : 0xFFEEF9F5);

        if (Build.VERSION.SDK_INT >= 33) {
            zurueck = new OnBackInvokedCallback() {
                @Override public void onBackInvoked() {
                    if (web != null && web.canGoBack()) web.goBack();
                    zurueckPruefen();
                }
            };
        }
        web.loadUrl(START);
    }

    /** Zurück-Geste: Solange die Seite eine Ansicht zurück kann, fängt die App sie ab; sonst übernimmt Android (Schließen-Animation). */
    private void zurueckPruefen() {
        if (Build.VERSION.SDK_INT < 33 || zurueck == null || web == null) return;
        boolean soll = web.canGoBack();
        if (soll == zurueckAktiv) return;
        if (soll) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, zurueck);
        else getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(zurueck);
        zurueckAktiv = soll;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {   // nur bis Android 12
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @SuppressWarnings("deprecation")
    private void farbeSetzen(int c) {
        if (rahmen != null) rahmen.setBackgroundColor(c);
        getWindow().getDecorView().setBackgroundColor(c);
        boolean hell = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000 > 140;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ic = getWindow().getInsetsController();
            if (ic != null) {
                int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                ic.setSystemBarsAppearance(hell ? m : 0, m);
            }
        } else {
            View d = getWindow().getDecorView();
            int f = d.getSystemUiVisibility();
            int m = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            d.setSystemUiVisibility(hell ? (f | m) : (f & ~m));
        }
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

    /** Wird von der Seite als window.FokusApp aufgerufen (nur von den eigenen Seiten der App). */
    private class Bruecke {
        private final Context ctx = getApplicationContext();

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
            final int c;
            try { c = Color.parseColor(hex); } catch (Exception e) { return; }
            runOnUiThread(new Runnable() { @Override public void run() { farbeSetzen(c); } });
        }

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

        @JavascriptInterface
        public String version() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
        }

        /** Android 13+: Erlaubnis für Benachrichtigungen erfragen (im Zusammenhang: beim ersten Start eines Timers). */
        @JavascriptInterface
        public void erlauben() {
            if (Build.VERSION.SDK_INT < 33) return;
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
            runOnUiThread(new Runnable() {
                @Override public void run() { requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 1); }
            });
        }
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
        if (Build.VERSION.SDK_INT >= 33 && zurueckAktiv && zurueck != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(zurueck);
            zurueckAktiv = false;
        }
        if (web != null) {
            rahmen.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
