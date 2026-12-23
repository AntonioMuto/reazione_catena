# Reazione

Un party game sulle associazioni di parole, per due squadre. La TV fa da tabellone, i
telefoni fanno da pulsantiera e tastiera. Funziona sul Wi-Fi di casa: dopo
l'installazione non serve internet, non ci sono account e sui telefoni non si installa
niente.

Una partita dura circa mezz'ora e ha sei manche. I premi sono in euro (finti).

## Scegli come giocare

| | Che cosa serve | Quando conviene |
|---|---|---|
| **A. Computer + TV** | Un PC o Mac, qualsiasi TV | Per cominciare subito |
| **B. App sulla TV** | Una TV o un box con Android TV / Google TV | Per giocare senza computer |

In tutti e due i casi TV, computer e telefoni devono stare **sulla stessa rete Wi-Fi**.
La rete "ospiti" di solito non va bene, perché isola i dispositivi tra loro.

## A. Giocare con il computer

1. Scarica Node.js (versione LTS) da <https://nodejs.org> e installalo lasciando tutto
   com'è. Si fa una volta sola.
2. Apri la cartella del gioco e fai doppio clic su **`avvia-windows.bat`** (Windows) o
   **`avvia-mac.command`** (Mac). Se il Mac lo blocca: clic destro, *Apri*, *Apri*.
3. Si apre una finestra nera con gli indirizzi. Lasciala aperta: è il gioco.
4. Porta il tabellone sulla TV in uno di questi modi:
   - **cavo HDMI**: nel browser che si è aperto premi F11 (Mac: Ctrl+Cmd+F);
   - **browser della TV**: scrivi l'indirizzo che finisce con `/tv`, per esempio
     `http://192.168.1.20:3000/tv`.
5. Se compare "Premi OK per attivare l'audio", premi OK o fai clic.

Per chiudere: Ctrl+C nella finestra nera, oppure chiudila.

### Se i telefoni non si collegano: il firewall

**Windows.** Al primo avvio Windows chiede se consentire Node.js: spunta **Reti private**
e premi *Consenti*. Se hai premuto Annulla:

1. Start, scrivi *Consenti app tramite Windows Firewall* e aprilo;
2. *Modifica impostazioni*, cerca **Node.js** e spunta la colonna **Privata**;
3. controlla che la rete di casa sia "privata": Impostazioni, Rete e Internet, Wi-Fi,
   nome della rete, *Rete privata*.

**Mac.** Impostazioni di Sistema, *Rete*, *Firewall*. Se è attivo: *Opzioni*, aggiungi o
cerca **node** e scegli *Consenti connessioni in entrata*. Se il Mac chiede di trovare
dispositivi sulla rete locale, rispondi *Consenti*.

## B. Installare l'app sulla TV

L'app contiene tutto il gioco: la TV fa anche da server.

1. Procurati `reazione.apk` (vedi "Creare l'APK").
2. Sulla TV consenti le app esterne: Impostazioni, *App*, *Sicurezza e limitazioni*,
   *Origini sconosciute*.
3. Copia l'APK su una chiavetta USB e aprilo con un gestore di file della TV.
4. Apri **Reazione**. Il tasto **Indietro** apre le impostazioni, **Home** esce.

### Creare l'APK

Servono Android Studio con *SDK Platform*, *Build-Tools* e *NDK* (menu SDK Manager) e un
JDK 17 o successivo. Poi, nella cartella del gioco:

```
npm run apk
```

La prima volta scarica 57 MB. Alla fine trovi `reazione.apk`. Parole, `config.json` e
canzoni presenti in quel momento finiscono dentro l'app: se li cambi, ricrea l'APK.
Conserva `android/reazione.keystore`: senza quel file non puoi aggiornare l'app già
installata, devi prima disinstallarla.

## Collegare i telefoni

1. Inquadra il **codice QR** sulla TV con la fotocamera, o scrivi l'indirizzo che c'è sotto.
2. Scegli la squadra, poi nome e colore.
3. Premi **Inizia**.

- **Basta un telefono per squadra.** Se ne avete di più, collegateli tutti.
- **Un telefono solo in tutto?** Scegli *Un solo telefono per tutti*.
- **Conduttore**: facoltativo. Dà il via alle manche e giudica l'Intesa. Senza, il gioco
  va avanti da solo.
- Se un telefono si spegne o perde il Wi-Fi, il gioco va in pausa. Riapri la pagina e
  ritrovi squadra ed euro. Conviene allungare lo spegnimento automatico dello schermo.

## Le manche

1. **Parola nascosta**: una definizione e una lettera ogni 2 secondi. 10.000 € a parola.
2. **Filo musicale**: sette parole legate a due a due, 5.000 € l'una. Con una canzone,
   ogni parola ne accende un pezzo e il titolo vale 20.000 €.
3. **Indizi a scalare**: quando, dove, come, perché. Da 40.000 a 10.000 €.
4. **Parola che lega**: un filo di otto parole, a turni. 10.000 € a parola.
5. **Cinque indizi, una parola**: da 50.000 € in giù.
6. **Intesa**: decide la partita. Uno indovina, gli altri costruiscono una domanda
   dicendo **una parola a testa**. Chi indovina preme STOP e risponde entro 3 secondi. Il
   telefono avversario giudica: giusta +1, sbagliata o infrazione −1.

Gli euro servono a guadagnare tempo nell'Intesa: 1 secondo ogni 20.000 €, al massimo 15.
**Vince chi indovina più parole nell'Intesa**, non chi ha più euro.

**Chi tiene il telefono nell'Intesa?**

- *Due o più telefoni per squadra*: uno a chi indovina, che ha solo STOP; gli altri a chi
  suggerisce, che vede la parola.
- *Un telefono per squadra*: lo tiene chi suggerisce e preme STOP quando chi indovina
  dice "stop". In alternativa STOP si preme con **OK sul telecomando**. Oppure scegliete
  *Chi indovina*: il telefono va a lui e i compagni leggono la parola su quello del giudice.

## Telecomando e tastiera

| Tasto | Che cosa fa |
|---|---|
| OK / Invio | Avanti, riprendi, STOP nell'Intesa |
| Indietro / Esc | Impostazioni (e pausa) |
| Frecce | Spostarsi nei menu |

## Aggiungere parole

I contenuti sono in `contenuti/`, un file per manche. Istruzioni ed esempi sono in
[contenuti/ISTRUZIONI.md](contenuti/ISTRUZIONI.md). Dopo ogni modifica:

```
npm run controlla
```

Il gioco non ripete niente finché non ha finito tutto (ci sono contenuti per 6 partite).

## Aggiungere canzoni

Ogni canzone è fatta di **7 file**, da `01.mp3` a `07.mp3`, più le informazioni. Si
sentono i primi 45 secondi di ogni file. Ci sono due tipi:

- **sequenza**: sette pezzi della canzone, uno dopo l'altro;
- **sovrapposti**: sette strumenti da sentire insieme. Devono durare **uguale**.

**Dal browser (il modo più semplice).** Sulla TV apri *Impostazioni*: trovi indirizzo e
codice. Aprilo da un computer sulla stessa rete, scrivi il codice, scegli i 7 file, compila
e carica. Se qualcosa non va, la pagina dice che cosa.

**Dalla cartella** (prima di avviare il gioco o di creare l'APK):

1. in `assets/musica/` crea una cartella per canzone, per esempio `assets/musica/estate`;
2. mettici i 7 file e una copia di `assets/musica/_ESEMPIO/info.json`, modificata;
3. controlla con `npm run controlla`.

In `info.json`, `modalita` è `sequenza` oppure `sovrapposti`, `risposteAccettate` elenca
altri modi di scrivere il titolo e `catena` contiene le 7 parole. Senza canzoni si gioca con
le sole parole.

## Cambiare premi e tempi

Apri `config.json`, cambia i numeri, salva e riavvia. Gli importi sono in euro, i tempi in
secondi.

## Problemi frequenti

| Problema | Soluzione |
|---|---|
| Il telefono non apre la pagina | Stesso Wi-Fi? Dati mobili spenti? Firewall (vedi sopra)? |
| La TV mostra un indirizzo che non funziona | *Impostazioni*, *Altri indirizzi*. Spegni eventuali VPN |
| Non si sente niente | Premi OK una volta sul telecomando, poi *Impostazioni*, *Suoni* |
| iPhone non vibra | È normale: Safari non lo permette. Il segnale visivo c'è sempre |
| "Il gioco non parte" | Il messaggio indica il file da correggere; prova `npm run controlla` |

## Per chi sviluppa

Nessuna dipendenza npm. `server.js` serve pagine e WebSocket, `lib/gioco.js` è il motore,
`public/` contiene TV e telefoni, `android/` l'app. `npm test` gioca partite intere con
telefoni simulati (circa 20 secondi). Il server deve evitare `\p{…}`, `normalize()` e
`Intl`: Node per Android non li ha.

Font: Bricolage Grotesque e Atkinson Hyperlegible, licenza OFL (testi in `public/font`).
L'APK include [nodejs-mobile](https://github.com/nodejs-mobile/nodejs-mobile), licenza MIT.
