# Come modificare i contenuti

Apri i file `.json` con un editor di testo (Blocco note va bene) e salva in UTF-8.
Dopo ogni modifica:

1. controlla gli errori con `npm run controlla`: ti dice file e voce da correggere;
2. riavvia il gioco.

**Regole del formato JSON.** I testi stanno tra virgolette doppie `"`. Tra una voce e
l'altra ci vuole la virgola, dopo l'ultima no. Per scrivere le virgolette dentro un
testo usa `\"`.

**Risposte.** Maiuscole, accenti, apostrofi e articoli non contano, quindi non serve
elencare `l'ape` e `ape`. In `sinonimi` metti invece plurali e altre parole giuste.
Nelle parole di almeno 6 lettere è già ammesso un errore di battitura.

| File | Quanto ne serve per una partita |
|---|---|
| `manche1-parola-nascosta.json` | 5 parole |
| `manche2-filo-musicale.json` | 1 catena da 7 parole (se non ci sono canzoni) |
| `manche3-indizi-a-scalare.json` | 4 misteri |
| `manche4-parola-che-lega.json` | 2 catene da 8 parole |
| `manche5-cinque-indizi.json` | 3 giochi |
| `manche6-intesa.json` | da 20 a 40 parole |

## Esempi da copiare

Manche 1 (al massimo 13 lettere):

```json
{ "parola": "OMBRELLO", "definizione": "Si apre proprio quando il cielo si chiude.", "sinonimi": [] }
```

Manche 2 e 4. Ogni parola è legata a quella **prima**, e `spiegazione` racconta quel
legame. La prima parola non ha spiegazione. I sinonimi devono cominciare con la
stessa lettera, perché l'iniziale si vede in TV:

```json
{ "id": "nome-qualsiasi", "catena": [
  { "parola": "SOLE" },
  { "parola": "LUNA", "sinonimi": [], "spiegazione": "Il Sole illumina il giorno, la Luna la notte." }
] }
```

Prova del nove per un legame: se per spiegarlo servono due frasi, è troppo debole.

Manche 3: `tipo` è `cosa`, `luogo` o `azione`; gli indizi vanno dal più vago
(`quando`) al più chiaro (`perche`, senza accento nel nome del campo).

Manche 5: cinque `indizi`, dal più difficile al più facile.

Manche 6: solo parole singole, tra virgolette e separate da virgole.

## Contenuti già usati

Il gioco ricorda che cosa è già uscito e non lo ripete finché non ha finito tutto.
Per ricominciare: TV, **Impostazioni**, **Azzera contenuti usati**.
