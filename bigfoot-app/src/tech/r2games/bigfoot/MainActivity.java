package tech.r2games.bigfoot;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/**
 * Bigfoot-Jagd als App: zeigt das Spiel vom eigenen Server im Vollbild. So ist es immer auf dem neuesten Stand.
 * Ohne Internet, oder wenn der Server nicht antwortet, springt die mitgelieferte Fassung ein. Sie läuft unter derselben
 * Adresse, darum bleibt es derselbe Spielstand.
 */
public class MainActivity extends Activity {
  static final String HOST = "bigfoot.r2games.tech", START = "https://" + HOST + "/";
  static final int GEDULD = 12000, NOCHMAL = 60000;

  private final Handler uhr = new Handler(Looper.getMainLooper());
  private FrameLayout rahmen;
  private WebView web;
  private volatile boolean ohneNetz;
  private boolean da;
  private long versucht;
  private ConnectivityManager netz;
  private final ConnectivityManager.NetworkCallback netzRuf = new ConnectivityManager.NetworkCallback() {
    @Override public void onAvailable(Network n) { uhr.postDelayed(() -> wiederOnline(false), 1500); }
  };

  @Override protected void onCreate(Bundle alt) {
    super.onCreate(alt);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams p = getWindow().getAttributes();
      p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(p);
    }
    netz = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
    rahmen = new FrameLayout(this);
    rahmen.setBackgroundColor(getColor(R.color.wald));
    setContentView(rahmen);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      /* Im Vollbild schiebt Android die Tastatur einfach über das Spiel. Darum machen wir selbst Platz. */
      rahmen.setOnApplyWindowInsetsListener((v, i) -> {
        v.setPadding(0, 0, 0, i.getInsets(WindowInsets.Type.ime()).bottom);
        return new WindowInsets.Builder(i).setInsets(WindowInsets.Type.ime(), Insets.NONE).build();
      });
    }
    vollbild();
    webBauen();
    laden(getIntent());
    netz.registerDefaultNetworkCallback(netzRuf);
    /* Ab Android 13 meldet das System die Zurück-Geste auf diesem Weg */
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::zurueck);
  }

  private void webBauen() {
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); // nur in der Test-Variante
    web = new WebView(this);
    web.setBackgroundColor(Color.TRANSPARENT);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100);
    s.setSupportZoom(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setGeolocationEnabled(false);
    s.setUserAgentString(s.getUserAgentString() + " BigfootApp/1");
    web.addJavascriptInterface(new Bruecke(), "BigfootApp");
    web.setWebViewClient(new Seite());
    rahmen.addView(web, new FrameLayout.LayoutParams(-1, -1));
  }

  /* ---------- Laden: vom Server, sonst die mitgelieferte Fassung ---------- */
  private void laden(Intent i) {
    String ziel = START;
    Uri u = i == null ? null : i.getData();
    if (u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost())) {
      String code = u.getQueryParameter("lobby");
      if (code != null && code.length() < 24) ziel += "?lobby=" + Uri.encode(code);
    }
    ohneNetz = !verbunden();
    holen(ziel);
  }
  private void holen(String ziel) {
    da = false;
    versucht = System.currentTimeMillis();
    uhr.removeCallbacksAndMessages(null);
    if (!ohneNetz) uhr.postDelayed(() -> { if (!da) offline(); }, GEDULD);
    web.loadUrl(ziel);
  }
  private void offline() {
    if (ohneNetz) return;
    ohneNetz = true;
    web.stopLoading();
    holen(START);
  }
  private boolean verbunden() {
    Network n = netz.getActiveNetwork();
    NetworkCapabilities k = n == null ? null : netz.getNetworkCapabilities(n);
    return k != null && k.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
  }
  /** Zurück zum Server, sobald es wieder geht. Von selbst nur aus dem Hauptmenü, nie mitten in der Jagd. */
  private void wiederOnline(boolean gewollt) {
    if (!ohneNetz || web == null || !verbunden()) return;
    if (gewollt) { ohneNetz = false; holen(START); return; }
    if (System.currentTimeMillis() - versucht < 3000) return;
    web.evaluateJavascript("window.imMenue ? imMenue() : false", ja -> { if ("true".equals(ja) && ohneNetz) { ohneNetz = false; holen(START); } });
  }

  private class Seite extends WebViewClient {
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl();
      if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false;
      try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* kein Browser da */ }
      return true;
    }
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      String weg = r.getUrl().getPath();
      if (weg == null || !HOST.equals(r.getUrl().getHost())) return null;
      if (weg.startsWith("/_app/")) return datei(weg.substring(6));
      return ohneNetz ? datei("spiel" + (weg.equals("/") ? "/index.html" : weg)) : null;
    }
    @Override public void onPageCommitVisible(WebView v, String u) { da = true; }
    @Override public void onPageFinished(WebView v, String u) {
      byte[] b = lesen("app.js");
      if (b != null) v.evaluateJavascript(new String(b, StandardCharsets.UTF_8), null);
    }
    @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { kaputt(r); }
    @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse a) { if (a.getStatusCode() >= 400) kaputt(r); }
    /** Fehlt die Seite oder eines ihrer Skripte, taugt die Fassung vom Server gerade nichts */
    private void kaputt(WebResourceRequest r) {
      String weg = r.getUrl().getPath();
      if (HOST.equals(r.getUrl().getHost()) && (r.isForMainFrame() || (weg != null && weg.endsWith(".js")))) offline();
    }
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
      rahmen.removeAllViews();
      v.destroy();
      webBauen();
      holen(START);
      return true;
    }
  }

  private byte[] lesen(String name) {
    if (name.contains("..")) return null;
    try (InputStream i = getAssets().open(name)) {
      ByteArrayOutputStream o = new ByteArrayOutputStream();
      byte[] b = new byte[16384];
      for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n);
      return o.toByteArray();
    } catch (IOException e) { return null; }
  }
  private WebResourceResponse datei(String name) {
    byte[] b = lesen(name);
    if (b == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    /* Daran erkennt das Spiel, dass es gerade kein Internet gibt */
    if (name.equals("spiel/index.html")) b = new String(b, StandardCharsets.UTF_8).replaceFirst("<html\\b", "<html data-server=\"offline\"").getBytes(StandardCharsets.UTF_8);
    String art = name.endsWith(".js") ? "text/javascript" : name.endsWith(".css") ? "text/css" : name.endsWith(".html") ? "text/html" : name.endsWith(".woff2") ? "font/woff2" : "text/plain";
    if (name.equals("spiel/index.html")) art = "text/html";
    return new WebResourceResponse(art, name.endsWith(".woff2") ? null : "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(b));
  }

  /** Was das Spiel auf dem Handy auslösen darf */
  private class Bruecke {
    @JavascriptInterface public void teilen(String text) {
      if (text == null || text.length() > 500) return;
      runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), getString(R.string.teilen))));
    }
    @JavascriptInterface public void verbinden() { runOnUiThread(() -> wiederOnline(true)); }
  }

  /* ---------- Fenster ---------- */
  @SuppressWarnings("deprecation")
  private void vollbild() {
    if (Build.VERSION.SDK_INT >= 30) {
      WindowInsetsController c = getWindow().getInsetsController();
      if (c == null) return;
      c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
      c.hide(WindowInsets.Type.systemBars());
    } else {
      getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
  }
  @Override public void onWindowFocusChanged(boolean an) { super.onWindowFocusChanged(an); if (an) vollbild(); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (i.getData() != null) laden(i); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); if (System.currentTimeMillis() - versucht > NOCHMAL) wiederOnline(false); }
  @Override protected void onDestroy() { uhr.removeCallbacksAndMessages(null); netz.unregisterNetworkCallback(netzRuf); web.destroy(); super.onDestroy(); }
  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() { zurueck(); }
  private void zurueck() {
    web.evaluateJavascript("window.zurueckTaste ? zurueckTaste() : false", ja -> { if (!"true".equals(ja)) moveTaskToBack(true); });
  }
}
