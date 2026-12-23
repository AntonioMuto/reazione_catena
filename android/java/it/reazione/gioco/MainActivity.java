package it.reazione.gioco;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.system.Os;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Il tabellone: accende il server del gioco sulla TV e lo mostra a tutto schermo. */
public class MainActivity extends Activity {
    static native int avviaNode(String[] argomenti);

    private static boolean acceso = false; // Node si può avviare una volta sola per processo
    private final Handler mano = new Handler(Looper.getMainLooper());
    private WebView web;

    @Override
    protected void onCreate(Bundle stato) {
        super.onCreate(stato);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF110C30);
        // Col telecomando Android stenderebbe un velo chiaro sulla vista selezionata.
        if (android.os.Build.VERSION.SDK_INT >= 26) web.setDefaultFocusHighlightEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) mano.postDelayed(MainActivity.this::aspettaServer, 700);
            }
        });
        setContentView(web);
        messaggio("Preparo il gioco…");

        final File dati = new File(getFilesDir(), "dati");
        dati.mkdirs();
        if (!acceso) {
            acceso = true;
            new File(dati, "porta.txt").delete();
            new File(dati, "errore.txt").delete();
            Thread t = new Thread(null, () -> accendi(dati), "gioco", 4 * 1024 * 1024);
            t.start();
        }
        aspettaServer();
    }

    private void accendi(File dati) {
        try {
            File gioco = new File(getFilesDir(), "gioco");
            File segno = new File(gioco, "versione.txt");
            String versione = String.valueOf(getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime);
            if (!versione.equals(leggi(segno))) {
                cancella(gioco);
                estrai(gioco);
                try (FileOutputStream f = new FileOutputStream(segno)) { f.write(versione.getBytes("UTF-8")); }
            }
            Os.setenv("REAZIONE_DATI", dati.getAbsolutePath(), true);
            Os.setenv("REAZIONE_IP", indirizzo(), true);
            Os.setenv("TMPDIR", getCacheDir().getAbsolutePath(), true);
            System.loadLibrary("node");
            System.loadLibrary("ponte");
            avviaNode(new String[]{"node", new File(gioco, "server.js").getAbsolutePath()});
        } catch (Throwable e) {
            try (FileOutputStream f = new FileOutputStream(new File(dati, "errore.txt"))) {
                f.write(String.valueOf(e).getBytes("UTF-8"));
            } catch (IOException ignorata) { /* niente da fare */ }
        }
    }

    private void aspettaServer() {
        File dati = new File(getFilesDir(), "dati");
        String errore = leggi(new File(dati, "errore.txt"));
        String porta = leggi(new File(dati, "porta.txt"));
        if (errore != null) messaggio("Il gioco non parte: " + errore);
        else if (porta != null) web.loadUrl("http://localhost:" + porta + "/tv");
        else mano.postDelayed(this::aspettaServer, 300);
    }

    private void messaggio(String t) {
        String sicuro = t.replace("&", "&amp;").replace("<", "&lt;");
        web.loadDataWithBaseURL(null, "<meta charset=utf-8><body style='background:#110c30;color:#ffe3b0;font:5vh sans-serif;text-align:center;padding:40vh 8vw'>" + sicuro, "text/html", "UTF-8", null);
    }

    private void estrai(File dove) throws IOException {
        String radice = dove.getCanonicalPath() + File.separator;
        byte[] b = new byte[65536];
        try (ZipInputStream z = new ZipInputStream(getAssets().open("gioco.zip"))) {
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                File f = new File(dove, e.getName());
                if (!f.getCanonicalPath().startsWith(radice)) throw new IOException("percorso non valido");
                if (e.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (FileOutputStream o = new FileOutputStream(f)) {
                    for (int n; (n = z.read(b)) > 0; ) o.write(b, 0, n);
                }
            }
        }
    }

    private static void cancella(File f) {
        File[] figli = f.listFiles();
        if (figli != null) for (File x : figli) cancella(x);
        f.delete();
    }

    private static String leggi(File f) {
        try (InputStream i = new FileInputStream(f)) {
            byte[] b = new byte[2000];
            int n = i.read(b);
            return n > 0 ? new String(b, 0, n, "UTF-8").trim() : null;
        } catch (IOException e) {
            return null;
        }
    }

    private static String indirizzo() {
        try {
            for (NetworkInterface r : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                for (InetAddress a : Collections.list(r.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception e) { /* si usa il valore di riserva */ }
        return "localhost";
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_UP) web.evaluateJavascript("window.reazioneIndietro && reazioneIndietro()", null);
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
        super.onDestroy();
        web.destroy();
        if (isFinishing()) android.os.Process.killProcess(android.os.Process.myPid());
    }
}
