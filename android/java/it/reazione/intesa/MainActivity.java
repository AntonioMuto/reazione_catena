package it.reazione.intesa;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;

/**
 * Il tabellone. La partita gira nella pagina della TV (motore/gioco.js): qui ci sono solo
 * lo schermo, il telecomando e il passaggio dei messaggi fra telefoni e pagina.
 */
public class MainActivity extends Activity implements Rete.Ascolto {
    private final Handler mano = new Handler(Looper.getMainLooper());
    private WebView web;
    private Rete rete;
    private String inizio;

    @Override
    protected void onCreate(Bundle stato) {
        super.onCreate(stato);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF110C30);
        // Col telecomando Android stenderebbe un velo chiaro sulla vista selezionata.
        if (Build.VERSION.SDK_INT >= 26) web.setDefaultFocusHighlightEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setGeolocationEnabled(false);
        web.addJavascriptInterface(new Ponte(), "Ponte");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith(inizio); // si resta nel gioco
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                recreate(); // la TV era a corto di memoria: si riparte dalla prima schermata
                return true;
            }
        });
        setContentView(web);
        try {
            rete = new Rete(getAssets(), this);
            JSONObject config = new JSONObject(leggi("config.json"));
            inizio = "http://localhost:" + rete.apri(config.optInt("porta", 3000)) + "/";
            web.loadUrl(inizio + "tv");
        } catch (Exception e) {
            web.loadDataWithBaseURL(null, "<meta charset=utf-8><body style='background:#110c30;color:#ffe3b0;font:5vh sans-serif;text-align:center;padding:40vh 8vw'>Il gioco non parte: "
                    + String.valueOf(e.getMessage()).replace("&", "&amp;").replace("<", "&lt;"), "text/html", "UTF-8", null);
        }
    }

    // L'ordine di arrivo è quello della coda del thread principale.
    @Override public void messaggio(int id, String testo) { chiama("ponteRiceve(" + id + "," + JSONObject.quote(testo) + ")"); }
    @Override public void chiusa(int id) { chiama("ponteChiude(" + id + ")"); }

    private void chiama(String js) { mano.post(() -> { if (web != null) web.evaluateJavascript(js, null); }); }

    /** Le sole cose che la pagina può chiedere all'app. */
    private final class Ponte {
        @JavascriptInterface public String leggi(String nome) throws IOException {
            if (!nome.equals("config.json") && !nome.equals("parole.json")) throw new IOException(nome);
            return MainActivity.this.leggi(nome);
        }
        @JavascriptInterface public void invia(int id, String testo) { rete.invia(id, testo); }
        @JavascriptInterface public void chiudi(int id) { rete.chiudi(id); }
        @JavascriptInterface public void pronto() { rete.pronta = true; }
        @JavascriptInterface public String indirizzi() { return MainActivity.indirizzi(); }
    }

    private String leggi(String nome) throws IOException {
        try (InputStream f = getAssets().open(nome)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[4096];
            for (int n; (n = f.read(b)) > 0; ) o.write(b, 0, n);
            String s = o.toString("UTF-8");
            return s.startsWith("\uFEFF") ? s.substring(1) : s;
        }
    }

    private static String indirizzi() {
        StringBuilder primi = new StringBuilder();
        StringBuilder altri = new StringBuilder();
        try {
            for (NetworkInterface r : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!r.isUp() || r.isLoopback()) continue;
                for (InetAddress a : Collections.list(r.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLinkLocalAddress()) continue;
                    // Wi-Fi e cavo prima di VPN e simili.
                    (r.getName().matches("(wlan|eth).*") ? primi : altri).append(a.getHostAddress()).append(' ');
                }
            }
        } catch (IOException e) { /* si usa il valore di riserva */ }
        String tutti = (primi.toString() + altri).trim();
        return tutti.isEmpty() ? "localhost" : tutti;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_UP) chiama("window.reazioneIndietro && reazioneIndietro()");
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public void onWindowFocusChanged(boolean attiva) {
        super.onWindowFocusChanged(attiva);
        if (attiva) {
            web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            web.requestFocus();
        }
    }

    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() {
        if (rete != null) rete.chiudiTutto();
        web.destroy();
        web = null;
        super.onDestroy();
    }
}
