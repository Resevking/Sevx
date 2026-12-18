package app.arbora;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.provider.Settings;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Arbora als App: zeigt die Seite aus assets/www unter einer festen https-Adresse,
 *  damit localStorage, Ton und Dark Mode wie im Browser funktionieren – ganz ohne Internet.
 *  Randlos (Android 15/16): Die Systemleisten liegen über dem Rahmen, der Inhalt wird um sie herum eingerückt. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private WebView web;
    private FrameLayout rahmen;
    private OnBackInvokedCallback zurueck;
    private boolean zurueckAktiv = false;
    /** Großansicht: Inhalt geht bis an den Rand, nur der Kamera-Abstand wird der Seite gemeldet. */
    private volatile boolean vollbildAn = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Melder.kanaele(this);
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            w.setAttributes(lp);
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            if (Build.VERSION.SDK_INT >= 28) {
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                w.setAttributes(lp);
            }
        }

        rahmen = new FrameLayout(this);
        try {
            web = new WebView(this);
        } catch (Exception e) {
            // WebView fehlt oder wird gerade aktualisiert
            Toast.makeText(this, R.string.webview_fehlt, Toast.LENGTH_LONG).show();
            finish();
            return;
        }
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
                if (p.contains("..")) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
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

            /** Stürzt die Anzeige ab, startet Arbora sie neu, statt mit abzustürzen. */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view == web && web != null) {
                    rahmen.removeView(web);
                    web.destroy();
                    web = null;
                }
                recreate();
                return true;
            }
        });
        web.addJavascriptInterface(new Bruecke(), "FokusApp");
        rahmen.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        rahmen.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            @SuppressWarnings("deprecation")
            public WindowInsets onApplyWindowInsets(View v, WindowInsets in) {
                if (Build.VERSION.SDK_INT >= 30) {
                    if (vollbildAn) {
                        v.setPadding(0, 0, 0, 0);
                        Insets k = in.getInsets(WindowInsets.Type.displayCutout());
                        randMelden(k.top, k.right);
                        return WindowInsets.CONSUMED;
                    }
                    Insets b = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    Insets ime = in.getInsets(WindowInsets.Type.ime());
                    v.setPadding(b.left, b.top, b.right, Math.max(b.bottom, ime.bottom));
                    return WindowInsets.CONSUMED;
                }
                if (vollbildAn) {
                    v.setPadding(0, 0, 0, 0);
                    int oben = 0, rechts = 0;
                    if (Build.VERSION.SDK_INT >= 28 && in.getDisplayCutout() != null) { oben = in.getDisplayCutout().getSafeInsetTop(); rechts = in.getDisplayCutout().getSafeInsetRight(); }
                    randMelden(oben, rechts);
                    return in.consumeSystemWindowInsets();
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

    /** Gibt der Seite den Abstand zur Kamera-Aussparung (in CSS-Pixeln) als --rand-oben / --rand-rechts. */
    private void randMelden(int obenPx, int rechtsPx) {
        if (web == null) return;
        float d = getResources().getDisplayMetrics().density;
        String js = "document.documentElement.style.setProperty('--rand-oben','" + Math.round(obenPx / d) + "px');"
                + "document.documentElement.style.setProperty('--rand-rechts','" + Math.round(rechtsPx / d) + "px');";
        web.evaluateJavascript(js, null);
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

        /** Großansicht: Status- und Navigationsleiste aus- oder einblenden (Wischen zeigt sie kurz). */
        @JavascriptInterface
        public void vollbild(final boolean an) {
            runOnUiThread(new Runnable() {
                @Override @SuppressWarnings("deprecation")
                public void run() {
                    vollbildAn = an;
                    if (!an) randMelden(0, 0);
                    if (Build.VERSION.SDK_INT >= 30) {
                        WindowInsetsController ic = getWindow().getInsetsController();
                        if (ic == null) return;
                        if (an) {
                            ic.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                            ic.hide(WindowInsets.Type.systemBars());
                        } else ic.show(WindowInsets.Type.systemBars());
                    } else {
                        View d = getWindow().getDecorView();
                        int basis = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
                        int hell = d.getSystemUiVisibility() & (View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                        d.setSystemUiVisibility(basis | hell | (an ? (View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY) : 0));
                    }
                    if (rahmen != null) rahmen.requestApplyInsets();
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
            Melder.endeGemeldet = false;
            Melder.planEnde = (long) ende; Melder.planTitel = laufTitel; Melder.planText = laufText;
            Melder.nm(ctx).cancel(Melder.ENDE);
            Melder.laufend(ctx, (long) ende, laufTitel, laufText);
            Melder.stellen(ctx, (long) ende, endTitel, endText);
        }

        /** Strenger Modus: App verlassen – sofort warnen, der Ende-Wecker gilt nicht mehr. */
        @JavascriptInterface
        public void warnen(String titel, String text) {
            if (isChangingConfigurations()) return;   // nur Drehen/Designwechsel, kein Verlassen
            Melder.wegStellen(ctx);
            Melder.melden(ctx, titel, text);
        }

        /** Runde vorbei: aufräumen; ist die App gerade im Hintergrund, Ergebnis melden. */
        @JavascriptInterface
        public void beenden(boolean ok, String titel, String text) {
            Melder.wegStellen(ctx);
            Melder.planEnde = 0;
            Melder.nm(ctx).cancel(Melder.LAUF);
            if (Melder.vorne || titel == null || titel.isEmpty()) Melder.nm(ctx).cancel(Melder.ENDE);
            else if (!(ok && Melder.endeGemeldet)) Melder.melden(ctx, titel, text);
        }

        @JavascriptInterface
        public boolean kannMelden() { return Melder.erlaubt(ctx); }

        /** Öffnet die Android-Einstellungen für Arboras Benachrichtigungen. */
        @JavascriptInterface
        public void einstellungen() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
                    } catch (Exception e) { }
                }
            });
        }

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

    /** Erst onStop heißt „App verlassen“: Ein Erlaubnis-Dialog oder Designwechsel pausiert nur, das zählt nicht. */
    @Override
    protected void onStop() {
        super.onStop();
        if (isChangingConfigurations()) return;
        Melder.vorne = false;
        if (web != null) web.onPause();
    }

    @Override
    protected void onStart() {
        super.onStart();
        Melder.vorne = true;
        if (web != null) web.onResume();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] rechte, int[] ergebnis) {
        super.onRequestPermissionsResult(code, rechte, ergebnis);
        boolean ja = ergebnis.length > 0 && ergebnis[0] == PackageManager.PERMISSION_GRANTED;
        if (ja && Melder.planEnde > System.currentTimeMillis()) Melder.laufend(this, Melder.planEnde, Melder.planTitel, Melder.planText);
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
