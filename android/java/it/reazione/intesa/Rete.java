package it.reazione.intesa;

import android.content.res.AssetManager;
import android.util.Base64;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** Piccolo server HTTP e WebSocket. Consegna le pagine e i messaggi: del gioco non sa nulla. */
final class Rete {
    interface Ascolto {
        void messaggio(int id, String testo);
        void chiusa(int id);
    }

    private static final int MASSIMO_MESSAGGIO = 8192;
    private static final int MASSIMO_TELEFONI = 40;
    private static final int PILA = 64 * 1024; // thread leggeri: ne servono due per telefono
    private static final byte[] FINE = new byte[0];

    private final AssetManager risorse;
    private final Ascolto ascolto;
    private final Map<Integer, Telefono> telefoni = new ConcurrentHashMap<>();
    private final AtomicInteger prossimo = new AtomicInteger(1);
    private ServerSocket porta;
    volatile boolean pronta = false; // vero quando la pagina della TV ospita la partita

    Rete(AssetManager risorse, Ascolto ascolto) {
        this.risorse = risorse;
        this.ascolto = ascolto;
    }

    int apri(int prima) throws IOException {
        IOException ultimo = null;
        for (int p = prima; p <= prima + 10; p++) {
            ServerSocket s = new ServerSocket();
            try {
                s.setReuseAddress(true);
                s.bind(new InetSocketAddress(p));
                porta = s;
                avvia("porta", this::accogli);
                return p;
            } catch (IOException e) {
                ultimo = e;
                s.close();
            }
        }
        throw ultimo;
    }

    void chiudiTutto() {
        pronta = false;
        for (Telefono t : telefoni.values()) t.chiudi();
        try { if (porta != null) porta.close(); } catch (IOException e) { /* già chiusa */ }
    }

    void invia(int id, String testo) {
        Telefono t = telefoni.get(id);
        if (t != null) t.accoda(cornice(1, testo.getBytes(StandardCharsets.UTF_8)));
    }

    void chiudi(int id) {
        Telefono t = telefoni.get(id);
        if (t != null) t.chiudi();
    }

    private static void avvia(String nome, Runnable r) {
        Thread t = new Thread(null, r, nome, PILA);
        t.setDaemon(true);
        t.start();
    }

    private void accogli() {
        while (!porta.isClosed()) {
            try {
                Socket s = porta.accept();
                avvia("richiesta", () -> servi(s));
            } catch (IOException e) { /* porta chiusa, oppure un telefono già sparito */ }
        }
    }

    private void servi(Socket s) {
        try {
            s.setTcpNoDelay(true);
            s.setSoTimeout(6000);
            DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream(), 1024));
            String[] prima = riga(in).split(" ");
            Map<String, String> testate = new HashMap<>();
            for (String r; !(r = riga(in)).isEmpty() && testate.size() < 60; ) {
                int d = r.indexOf(':');
                if (d > 0) testate.put(r.substring(0, d).toLowerCase(Locale.ROOT), r.substring(d + 1).trim());
            }
            String strada = prima.length > 1 ? prima[1].split("\\?")[0] : "";
            if (strada.equals("/ws")) {
                if (telefono(s, in, testate)) return; // il socket ora è del telefono
            } else file(s.getOutputStream(), prima[0], strada);
        } catch (Exception e) { /* richiesta interrotta o malformata */ }
        zitto(s);
    }

    private static String riga(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream(80);
        for (int c; (c = in.read()) != '\n'; ) {
            if (c < 0 || b.size() > 4096) throw new EOFException();
            if (c != '\r') b.write(c);
        }
        return b.toString("ISO-8859-1");
    }

    private void file(OutputStream out, String metodo, String strada) throws IOException {
        String nome = strada.equals("/") ? "telefono.html" : strada.equals("/tv") ? "tv.html" : strada.substring(1);
        // Solo nomi semplici: niente ".." e niente percorsi nascosti.
        if (metodo.equals("GET") && nome.matches("(font/)?[\\w-]+\\.(html|js|css|woff2|txt)")) {
            try (InputStream f = risorse.open("public/" + nome)) {
                String tipo = nome.endsWith("html") ? "text/html; charset=utf-8" : nome.endsWith("js") ? "text/javascript; charset=utf-8"
                        : nome.endsWith("css") ? "text/css; charset=utf-8" : nome.endsWith("woff2") ? "font/woff2" : "text/plain; charset=utf-8";
                testa(out, "200 OK", tipo, nome.endsWith("woff2") ? "max-age=86400" : "no-cache");
                byte[] b = new byte[8192];
                for (int n; (n = f.read(b)) > 0; ) out.write(b, 0, n);
                out.flush();
                return;
            } catch (java.io.FileNotFoundException e) { /* 404 */ }
        }
        testa(out, "404 Not Found", "text/plain; charset=utf-8", "no-cache");
        out.write("Pagina non trovata".getBytes(StandardCharsets.UTF_8));
    }

    private static void testa(OutputStream out, String stato, String tipo, String conserva) throws IOException {
        out.write(("HTTP/1.1 " + stato + "\r\nContent-Type: " + tipo + "\r\nCache-Control: " + conserva
                + "\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
    }

    // ───────────── WebSocket ─────────────

    private boolean telefono(Socket s, DataInputStream in, Map<String, String> testate) throws Exception {
        String chiave = testate.get("sec-websocket-key");
        String origine = testate.get("origin");
        // Accetta solo pagine servite da questo stesso indirizzo.
        boolean estranea = origine != null && !origine.replaceFirst("^https?://", "").equals(testate.get("host"));
        if (!pronta || chiave == null || estranea || telefoni.size() >= MASSIMO_TELEFONI) return false;
        byte[] firma = MessageDigest.getInstance("SHA-1").digest((chiave + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.ISO_8859_1));
        s.getOutputStream().write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
                + Base64.encodeToString(firma, Base64.NO_WRAP) + "\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
        Telefono t = new Telefono(prossimo.getAndIncrement(), s);
        telefoni.put(t.id, t);
        avvia("scrive", t::scrivi);
        t.leggi(in);
        return true;
    }

    static byte[] cornice(int tipo, byte[] corpo) {
        int n = corpo.length;
        int testa = n < 126 ? 2 : n < 65536 ? 4 : 10;
        byte[] b = new byte[testa + n];
        b[0] = (byte) (0x80 | tipo);
        if (testa == 2) b[1] = (byte) n;
        else if (testa == 4) { b[1] = 126; b[2] = (byte) (n >> 8); b[3] = (byte) n; }
        else { b[1] = 127; for (int i = 0; i < 4; i++) b[6 + i] = (byte) (n >> (24 - 8 * i)); }
        System.arraycopy(corpo, 0, b, testa, n);
        return b;
    }

    private static void zitto(Socket s) {
        try { s.close(); } catch (IOException e) { /* già chiuso */ }
    }

    private final class Telefono {
        final int id;
        final Socket s;
        // Coda breve: un telefono fermo non deve né bloccare gli altri né riempire la memoria.
        final BlockingQueue<byte[]> coda = new ArrayBlockingQueue<>(64);

        Telefono(int id, Socket s) { this.id = id; this.s = s; }

        void accoda(byte[] b) { if (!coda.offer(b)) zitto(s); }

        void chiudi() { coda.offer(FINE); zitto(s); }

        void scrivi() {
            try {
                OutputStream out = s.getOutputStream();
                for (byte[] b; (b = coda.take()) != FINE; ) out.write(b);
            } catch (IOException | InterruptedException e) { /* se ne accorge chi legge */ }
            zitto(s);
        }

        void leggi(DataInputStream in) {
            try {
                boolean interrogato = false;
                for (;;) {
                    int a;
                    try {
                        a = in.readUnsignedByte();
                    } catch (SocketTimeoutException e) {
                        // 6 secondi di silenzio: un ping, e se tace ancora è andato via.
                        if (interrogato) break;
                        interrogato = true;
                        accoda(cornice(9, FINE));
                        continue;
                    }
                    interrogato = false;
                    int l = in.readUnsignedByte();
                    int n = l & 127;
                    if (n == 126) n = in.readUnsignedShort();
                    int tipo = a & 15;
                    if ((l & 128) == 0 || (a & 128) == 0 || n == 127 || n > MASSIMO_MESSAGGIO || tipo == 8) break;
                    byte[] maschera = new byte[4];
                    in.readFully(maschera);
                    byte[] corpo = new byte[n];
                    in.readFully(corpo);
                    for (int i = 0; i < n; i++) corpo[i] ^= maschera[i & 3];
                    if (tipo == 9) accoda(cornice(10, corpo));
                    else if (tipo == 1) ascolto.messaggio(id, new String(corpo, StandardCharsets.UTF_8));
                }
            } catch (IOException e) { /* collegamento caduto */ }
            telefoni.remove(id);
            chiudi();
            ascolto.chiusa(id);
        }
    }
}
