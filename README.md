# Max & Alice · Lerici · 18–19 settembre 2027

Sito del matrimonio, con le informazioni per gli ospiti e un RSVP personalizzato, in italiano, francese e inglese.
Lo stile è "Limoni": crema, blu mare, accento giallo limone, font Cormorant Garamond e Jost, acquerelli di Lerici.

- **Sabato 18/9:** matrimonio civile a Lerici / Tellaro (mattina) e aperitivo di benvenuto (sera)
- **Domenica 19/9:** cerimonia simbolica e ricevimento, Villa Marigola, nel pomeriggio, dopo le 14:00, fino a tarda notte


## Pagina principale per ora: l'avviso «sito in preparazione»

`index.html` mostra in cima un avviso («Ancora un po' di pazienza…»: codice personale e RSVP arriveranno a inizio anno nuovo)
e sotto le informazioni essenziali della save the date (programma di domenica e del sabato) con la foto, **senza modulo**.
File suoi: `css/attesa.css` (dopo `css/style.css` e `css/save-the-date.css`), `js/attesa-i18n.js` (`window.WAIT_TRANSLATIONS`), `js/attesa.js` (solo le lingue).
Il programma è copiato da `js/save-the-date-i18n.js`: se cambia, va cambiato in entrambi.

Nell'avviso c'è il pulsante «Lasciateci un cuore di incoraggiamento»: a ogni clic volano dei cuoricini e il contatore sale.
Il totale (di tutti i visitatori) lo tiene lo script Google: `GET ?action=hearts` e `POST { action: "heart", count }`
(al massimo 20 per richiesta e 1000 ogni 10 minuti in tutto, contro i bot). Sta nelle **proprietà dello script**
(Apps Script → Impostazioni progetto → Proprietà script, chiave `hearts`), non nel foglio: per azzerarlo si cancella lì.
Senza indirizzo dello script o in modalità di prova il contatore resta solo nel browser.

**Il sito è chiuso:** finché `js/config.js` ha `siteOpen: false`, chi apre `benvenuto.html`, `sito-completo.html`, `dove-dormire.html` o `foto.html` senza la modalità di prova viene mandato alla pagina principale, anche con un codice vero.

Quando l'RSVP sarà pronto: `siteOpen: true` in `js/config.js` (e `SITE_OPEN = True` in `tests/controlla_sito.py`), poi rimettere il benvenuto come pagina principale (`benvenuto.html` → `index.html`, e i rimandi in `js/main.js` e `js/prova.js`), togliendo il `noindex` dalla nuova `index.html`.

Le altre pagine (`benvenuto.html`, `sito-completo.html`, `dove-dormire.html`, `foto.html`, `save-the-date.html`) hanno `<meta name="robots" content="noindex">`: i motori di ricerca non devono mostrarle. Restano però pubbliche per chi conosce l'indirizzo.

## Pagina di benvenuto (pronta, per ora senza link)

`benvenuto.html` è la porta d'ingresso: «Alice & Max», **solo la data** (19 · 09 · 2027) e una casella per il **codice personale**.
- Il codice si controlla con lo script Google (stessa richiesta `lookup` dell'RSVP, con il blocco dopo troppi tentativi sbagliati).
- Se è giusto si entra in `sito-completo.html?code=…`, che apre subito l'invito.
- Il link personale `alicemaxlerici.it/benvenuto.html?code=LIMONE-4K7` entra direttamente (`/?code=…` quando tornerà pagina principale).
- Il dispositivo si ricorda il codice (`localStorage`, chiave `guestCode`): tornando si vede «Bentornati, Giulia e Marco!» con «Entra», e «Non siete voi?» per usare un altro codice.
- In modalità di prova (vedi sotto) compaiono i codici finti da cliccare.

```
index.html                 per ora: avviso «sito in preparazione» + programma e foto
benvenuto.html             benvenuto: data + codice personale (per ora senza link)
css/benvenuto.css          stile in più (si carica dopo css/style.css)
js/benvenuto-i18n.js       testi del benvenuto nelle tre lingue
js/benvenuto.js            cambio lingua + controllo del codice + memoria sul dispositivo
sito-completo.html         l'area personale (solo con il codice): matrimonio, giorno prima, RSVP, come arrivare, dormire, in zona, domande (FAQ e modulo per scriverci)
dove-dormire.html          mappa ed elenco degli hotel (solo con il codice; gli hotel arrivano dal foglio, scheda «Hotel sito»)
foto.html                 tutte le foto di Alice e Max, con le didascalie (solo con il codice)
DA-COMPLETARE.md           la lista di informazioni da scrivere nell'area personale
save-the-date.html         la vecchia save the date con il modulo contatti, senza link: non serve più
```

Attenzione: il repository è pubblico, quindi tutto quello che sta nei file HTML/JS si può leggere anche senza codice.
Il codice nasconde i contenuti, non li protegge: le informazioni davvero riservate devono arrivare dallo script Google, solo a chi ha il codice giusto.

## Come funziona l'RSVP

```
Sito statico (GitHub Pages)  ──codice invito──▶  Google Apps Script  ──▶  Google Sheet
     index.html, css, js      ◀── nomi, risposte ──   (apps-script/Code.gs)     Invitati / Risposte / Riepilogo
```

- Ogni invito ha un **codice personale** (es. `LIMONE-4K7`) che fa da password.
- Con il codice, il modulo saluta per nome e chiede una risposta per ogni persona. La Parte 2 (civile) compare solo per gli inviti che la prevedono.
- Chi ha già risposto ritrova le sue risposte e può modificarle.
- La lista invitati sta **solo nel Google Sheet**, mai nel codice del sito.

## Struttura

```
index.html                 avviso «sito in preparazione» (vedi sopra)
benvenuto.html             benvenuto: data + codice (vedi sopra)
sito-completo.html         sito completo: hero, programma, viaggio, RSVP
save-the-date.html         la vecchia save the date (modulo contatti)
css/style.css              stile; colori e font in :root
js/config.js               indirizzo dello script Google (vuoto = modalità di prova) e siteOpen (sito aperto o chiuso)
js/i18n.js                 TUTTI i testi nelle tre lingue
js/main.js                 cambio lingua + logica RSVP
assets/img/                acquerelli ottimizzati per il web
assets/favicon.svg
apps-script/Code.gs        script da incollare nel Google Sheet
apps-script/GUIDA.md       guida passo passo per collegare il foglio
tests/controlla_sito.py    controlli automatici (li lancia GitHub a ogni Pull Request)
tests/promemoria.py        promemoria «Da ricordare» scritto nelle Pull Request
.github/workflows/         la pipeline di GitHub Actions
```

Non serve nessun build. Per vedere il sito in locale basta aprire `index.html` (l'avviso), `benvenuto.html`, `sito-completo.html` o `save-the-date.html` nel browser.

## Modalità di prova

**Sul sito vero, anche dal telefono:** aprite **`https://alicemaxlerici.it/benvenuto.html?prova=basilico`** (finché la pagina principale è l'avviso).
- In basso compare una fascia gialla «Modalità di prova: le risposte non vengono salvate nel foglio».
- Nel benvenuto ci sono i codici finti da cliccare; l'RSVP funziona, ma le risposte restano solo in quel browser: il foglio vero non viene toccato e nessuna mail parte. Con i codici finti gli hotel sono inventati e a Google si chiede solo il numero dei cuori.
- Con il **vostro codice vero** (`Alice; Max`) il sito legge dal foglio i nomi e gli **hotel veri**, per controllare che sia tutto a posto. Legge soltanto: le risposte già date non si vedono e quelle nuove non vengono salvate.
- Resta attiva passando da una pagina all'altra; si spegne con «Esci dalla prova» o chiudendo la scheda.
- Il codice vero ricordato sul dispositivo (per esempio quello di `Alice; Max`) non viene toccato.
- Una parola diversa da `basilico` non fa niente. Il meccanismo sta in `js/prova.js`, con la lista degli invitati finti.

**In locale:** finché `js/config.js` ha `endpoint: ""` (solo sul vostro computer, mai committato) il sito è sempre in modalità di prova, e la save the date finge di salvare i contatti.

Gli invitati finti (gli stessi di `TEST_GUESTS` in `Code.gs`):

| Codice | Invitati | Lingua | Cosa si prova |
|---|---|---|---|
| `LIMONE-4K7` | Giulia, Marco | it | coppia |
| `ONDA-9RT` | Claire | fr | può portare un +1; non abbiamo la sua email |
| `VILLA-2G3` | Alice | en | da sola, senza +1 (solo nel sito) |
| `VELA-3MX` | Luca, Sara, Tommaso | it | tre adulti |
| `SOLE-8PW` | Emma, James + Leo, Mia | en | con bambini |
| `FARO-5CH` | Anna | it | come si vede dopo la data limite (solo nel sito) |

Per collegare il Google Sheet vero, segui **`apps-script/GUIDA.md`**.

## Modificare i testi

I testi della save the date stanno in `js/save-the-date-i18n.js`, quelli del sito completo in `js/i18n.js`. Ogni elemento in `index.html` con `data-i18n="chiave"` prende il testo da lì nella lingua scelta. Una chiave nuova va aggiunta in **tutte e tre** le lingue. Le chiavi `…_one` sono la versione per una persona sola.

La lingua iniziale viene scelta in quest'ordine:

1. `?lang=fr` nell'indirizzo;
2. la scelta fatta dall'ospite con i pulsanti, durante la stessa visita (anche nel benvenuto);
3. la lingua dell'invito, dopo aver inserito il codice: quella scritta in Invitati o, se manca, quella con cui ha lasciato i contatti (anche se in una visita precedente aveva scelto un'altra lingua);
4. l'ultima lingua usata su quel browser, poi la lingua del browser;
5. l'italiano.

**Link personale da mandare agli ospiti:** `https://alicemaxlerici.it/?code=LIMONE-4K7#rsvp`

## Controllo automatico delle Pull Request

A ogni Pull Request verso `main`, GitHub lancia **«Controllo del sito»** (`.github/workflows/controllo-sito.yml`), che apre le pagine in un browser vero e controlla:

- che `js/config.js` contenga l'indirizzo del deployment **vero** dello script Google (non vuoto, non quello di una copia di prova);
- che ogni immagine, CSS e script citato esista, e che ogni testo abbia la traduzione in IT, FR ed EN;
- save the date e sito completo in tre lingue, su desktop e su telefono: nessun errore JavaScript, nessun testo vuoto, immagini caricate, niente scroll orizzontale;
- il modulo dei contatti (numeri di prova di vari paesi, errori, invio, riepilogo alla visita successiva);
- l'RSVP con invitati finti: coppia, +1, bambini, email mancante, ritorno con lo stesso codice, dopo la data limite;
- la parte RSVP dello script: salvataggio, rilettura, mail con le risposte (foglio e Gmail finti);
- che `apps-script/Code.gs` non abbia errori di sintassi, «Controlla i contatti» sui casi tipici e le mail di conferma (a chi partono, Max in copia, limite di Gmail, menu delle mail mancanti).

La rete verso Google è finta: **nessun dato arriva al foglio vero** e **nessuna mail parte davvero**. Spunta verde = si può unire; rossa = nella pagina della Pull Request, **Checks → Controllo del sito**, c'è l'elenco con ✗ di cosa non va.

**Per rendere il controllo obbligatorio prima del merge** (una volta sola, su GitHub):
1. **Settings → Branches → Add branch ruleset** (o *Add classic branch protection rule*), per il branch `main`.
2. Attiva **Require status checks to pass** e aggiungi **«Controllo del sito»** (compare nell'elenco dopo che il controllo è girato almeno una volta).
3. Salva. Da quel momento il pulsante di merge resta bloccato finché il controllo non è verde.

Per lanciarlo in locale:

```bash
python3 -m venv .venv && .venv/bin/pip install playwright==1.48.0 && .venv/bin/playwright install chromium
.venv/bin/python tests/controlla_sito.py
```

### 📋 Il promemoria nella Pull Request

Nella stessa Pull Request GitHub scrive anche un **commento «Da ricordare per questa modifica»** (e un avviso giallo tra i controlli) con le cose da fare **a mano**, secondo i file cambiati: per esempio, se cambia `apps-script/Code.gs`, incollarlo in Apps Script e pubblicare una nuova versione del deployment. Il commento si aggiorna a ogni nuovo push. Per vederlo in locale: `python3 tests/promemoria.py`.

## Provare le modifiche senza toccare i dati veri

Quando il Google Sheet contiene gli invitati veri, **non usatelo per le prove**:

1. **Modifiche al sito** (testi, grafica, modulo): bastano il «Controllo del sito» e, a mano, la **modalità di prova**: dopo il merge `alicemaxlerici.it/?prova=basilico`; prima del merge, in locale, `endpoint: ""` in `js/config.js` **solo sul vostro computer** (prima del commit rimettete l'indirizzo vero: se ve lo dimenticate, il controllo diventa rosso).
2. **Modifiche allo script** (`Code.gs`): nel foglio vero **File → Crea una copia** (es. «Matrimonio – PROVE»); nella copia **Estensioni → Apps Script → Esegui il deployment → Nuovo deployment** (App web): è un indirizzo solo per le prove. Incollate lì il codice nuovo, mettete quell'indirizzo in `js/config.js` solo in locale e provate tutto. Quando funziona: codice nel foglio vero + **nuova versione** del deployment vero, e indirizzo vero di nuovo in `config.js`.
3. **Prova finale sul foglio vero**: con il **vostro** invito (`Alice; Max` in Invitati), non con quello di un ospite.

## Pubblicazione

### GitHub Pages (gratis, richiede il repository pubblico)

1. Push su GitHub.
2. Nel repository: **Settings → Pages → Build and deployment**. Imposta *Source: Deploy from a branch*, *Branch: `main`* e la cartella `/ (root)`.
3. Dopo un minuto il sito è su `https://<utente>.github.io/<repo>/`.

Il codice del sito sarà visibile a tutti, ma non contiene dati privati: la lista invitati sta nel Google Sheet.

**In alternativa, con il repository privato:** Cloudflare Pages o Netlify, anche loro gratis. Basta collegare il repository GitHub e non impostare nessun comando di build.

### Dominio: alicemaxlerici.it

Comprato il 28/10/2026 (registro Tucows, privacy WHOIS attiva), **scade il 28/10/2027**: tenete attivo il rinnovo automatico,
altrimenti qualcun altro potrebbe ricomprarlo e i link già mandati porterebbero da lui.
Il file `CNAME` nella radice del repo dice a GitHub Pages di usare questo dominio (non cancellatelo).

Per collegarlo, **in quest'ordine**:
1. Dal registrar, nel DNS del dominio:
   - quattro record `A` per il dominio principale (`@`): `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`;
   - un record `CNAME` per `www` verso `abiolchi.github.io`;
   - togliete eventuali record `A`/`CNAME` "di parcheggio" messi dal registrar.
2. GitHub, impostazioni del **vostro account** (non del repo): **Settings → Pages → Add a domain** → `alicemaxlerici.it`,
   aggiungete il record `TXT` che vi mostra e premete **Verify**. Così nessun altro può usare il dominio con un suo sito GitHub.
3. Merge della Pull Request con il file `CNAME` (o, nel repo, **Settings → Pages → Custom domain** → `alicemaxlerici.it`).
4. In **Settings → Pages** aspettate che il controllo DNS diventi verde (minuti o qualche ora), poi spuntate **Enforce HTTPS**.

Il vecchio indirizzo `abiolchi.github.io/matrimonio-sito/` porta da solo al dominio. Lo script Google e `js/config.js` non cambiano.

## Da completare

- [ ] Incollare il nuovo `Code.gs`, dare il permesso per le mail (menu **Mandami le mail di conferma di prova**) e pubblicare una **nuova versione** del deployment
- [ ] Al momento dell'RSVP: tornare al sito completo (vedi sopra), collegare contatti e inviti con **💍 Matrimonio → Controlla i contatti** (`apps-script/GUIDA.md`) e mandare a ogni contatto il suo link personale
- [ ] Collegare il Google Sheet (`apps-script/GUIDA.md`) e inserire la lista invitati vera
- [x] Data limite RSVP: 30 aprile 2027 (testi in `js/i18n.js`, `RSVP_DEADLINE` in Code.gs: il controllo verifica che coincidano)
- [ ] Sezione viaggio e alloggio
- [ ] Luogo preciso del civile (Lerici o Tellaro) e link Google Maps; luogo dell'aperitivo di benvenuto
- [ ] Collegare il dominio alicemaxlerici.it (DNS, verifica su GitHub, Enforce HTTPS: vedi «Dominio») e rinnovarlo prima del 28/10/2027
