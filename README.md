# Intesa

Un party game di parole **da 2 a 8 squadre**. Uno indovina, i compagni costruiscono una
domanda dicendo una parola a testa. La TV fa da tabellone, i telefoni da pulsantiera.
Funziona sul Wi-Fi di casa: dopo l'installazione non serve internet, non ci sono account
e sui telefoni non si installa niente.

Ogni squadra gioca un turno da 60 secondi: servono circa due minuti a squadra.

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

L'app contiene tutto il gioco: la TV fa anche da server. Pesa meno di 1 MB.

1. Procurati `intesa.apk` (vedi "Creare l'APK").
2. Sulla TV consenti le app esterne: Impostazioni, *App*, *Sicurezza e limitazioni*,
   *Origini sconosciute*.
3. Copia l'APK su una chiavetta USB e aprilo con un gestore di file della TV.
4. Apri **Intesa**. Il tasto **Indietro** apre le impostazioni, **Home** esce.

### Creare l'APK

Servono Android Studio con *SDK Platform* e *Build-Tools* (menu SDK Manager) e un JDK 17 o
successivo. Poi, nella cartella del gioco:

```
npm run apk
```

Alla fine trovi `intesa.apk`. Dentro ci sono `parole.json` e `config.json` così come sono in
quel momento: se li cambi, ricrea l'APK e reinstallalo.
Conserva `android/reazione.keystore`: senza quel file non puoi aggiornare l'app già
installata, devi prima disinstallarla.

## Squadre e telefoni

1. Inquadra il **codice QR** sulla TV con la fotocamera, o scrivi l'indirizzo che c'è sotto.
2. Scegli una squadra oppure premi **Nuova squadra** (fino a 8), poi nome e colore.
3. Premi **Inizia**. L'ordine dei turni è a sorte.

- **Basta un telefono per squadra.** Se ne avete di più, collegateli tutti.
- **Un telefono solo in tutto?** Scegli *Un solo telefono per tutti*: aggiungi lì le squadre
  e passatevelo.
- Una squadra senza telefono non gioca.
- **Conduttore**: facoltativo. Giudica lui le risposte di tutti.
- Se si scollega il telefono della squadra che sta giocando, il gioco va in pausa. Riapri la
  pagina e si riprende da lì. Conviene allungare lo spegnimento automatico dello schermo.

## Come si gioca

1. Chi suggerisce vede la parola segreta sul telefono. A turno, **una parola a testa**, i
   compagni costruiscono una domanda.
   Le squadre che non giocano vedono anche loro la parola sul telefono: non va detta né mostrata.
2. Chi indovina preme **STOP** e risponde a voce entro 3 secondi.
3. Il telefono di un'altra squadra (o il conduttore) giudica: giusta **+1**, sbagliata o
   infrazione **−1**. Non si scende sotto zero.
4. Dopo ogni giudizio il **tempo resta fermo**. Per ripartire si preme **Play** sul telefono della
   squadra o del giudice, oppure OK sul telecomando. Solo allora esce la parola nuova.
5. Ci sono 3 *Passo* per turno: con *Passo* il tempo non si ferma.
6. **Quando scade il tempo**, chi indovina ha 10 secondi per scegliere: *Rispondo* tenta la parola
   in corso (+1 o −1 come sempre), *Lascio* chiude il turno senza penalità. Se non sceglie, vale
   *Lascio*. Se risponde a voce senza premere, il giudice può decidere subito. Con un telefono solo per squadra preme chi lo tiene; dal telecomando, OK vale *Rispondo*.

**Qualcosa è andato storto?** *Impostazioni*, *Ricomincia questo turno*: la squadra che sta giocando
rifà il turno da capo, con tempo pieno, tutti i *Passo*, parole nuove e il punteggio che aveva prima.
Si può fare finché non tocca alla squadra seguente.

**Vince chi indovina più parole.** Se più squadre sono prime a pari merito, solo quelle fanno
uno spareggio da 20 secondi.

**Chi tiene il telefono?**

- *Due o più telefoni per squadra*: uno a chi indovina, che ha solo STOP; gli altri a chi
  suggerisce, che vede la parola.
- *Un telefono per squadra*: lo tiene chi suggerisce e preme STOP quando chi indovina
  dice "stop". In alternativa STOP si preme con **OK sul telecomando**.

## Telecomando e tastiera

| Tasto | Che cosa fa |
|---|---|
| OK / Invio | Avanti, riprendi, STOP, Play |
| Indietro / Esc | Impostazioni (e pausa) |
| Frecce | Spostarsi nei menu |

## Aggiungere parole

Apri `parole.json` con un editor di testo e aggiungi le tue: una parola sola, tra virgolette,
separate da virgole. Poi controlla e riavvia il gioco:

```
npm run controlla
```

Le parole già uscite non tornano finché non sono finite tutte. Per ricominciare da capo:
*Impostazioni*, *Azzera parole usate*.

## Cambiare i tempi

Apri `config.json`, cambia i numeri, salva e riavvia. I tempi sono in secondi. Per esempio
`secondi` è la durata del turno e `passo` il numero di *Passo*.
Con `secondiUltimaRisposta` a 0 il turno finisce appena scade il tempo.

## Problemi frequenti

| Problema | Soluzione |
|---|---|
| Il telefono non apre la pagina | Stesso Wi-Fi? Dati mobili spenti? Firewall (vedi sopra)? |
| La TV mostra un indirizzo che non funziona | *Impostazioni* ne elenca altri da provare. Spegni eventuali VPN |
| Non si sente niente | Premi OK una volta sul telecomando, poi *Impostazioni*, *Suoni* |
| iPhone non vibra | È normale: Safari non lo permette. Il segnale visivo c'è sempre |
| "Il gioco non parte" | Il messaggio indica il file da correggere; prova `npm run controlla` |

## Per chi sviluppa

Nessuna dipendenza npm. `motore/gioco.js` è il motore e non usa funzioni di Node: sul computer
lo esegue `server.js`, nell'app lo esegue la pagina della TV, e `android/` contiene solo un
piccolo server di rete. Per questo l'app non include Node. `npm test` gioca partite intere con
telefoni simulati (circa 10 secondi).

Font: Bricolage Grotesque e Atkinson Hyperlegible, licenza OFL (testi in `public/font`).
