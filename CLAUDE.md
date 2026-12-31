# Note per Claude

Sito del matrimonio di Max & Alice a Lerici (Golfo dei Poeti, Liguria).
- **Sabato 18/9/2027:** matrimonio civile (mattina, probabilmente al municipio di Lerici) e aperitivo di benvenuto (sera, probabilmente a La Marinella, San Terenzo): nel sito completo e sulla mappa sono scritti «da confermare», per ora niente link mappa. Eventi collaterali per chi è già in zona.
- **Domenica 19/9/2027:** cerimonia simbolica e ricevimento, Villa Marigola, dal pomeriggio fino a tarda notte (16:00–02:00; sul sito, per ora, «pomeriggio, dopo le 14:00»).
- Nel codice dell'RSVP `mon`/`monday`/`msgMondayOnly` vuol dire **il civile** (nomi rimasti da quando era di lunedì): non rinominarli, sono il formato fra sito e foglio.

Leggi anche README.md e apps-script/GUIDA.md.

## Stato attuale: avviso «sito in preparazione» (dicembre 2026)
- `index.html` = avviso in cima («Ancora un po' di pazienza…»: codice personale e RSVP pronti a inizio anno nuovo), sotto programma della save the date + foto, **nessun modulo**.
  File suoi: `css/attesa.css` (dopo `style.css` e `save-the-date.css`), `js/attesa-i18n.js` (`window.WAIT_TRANSLATIONS`, programma copiato da `save-the-date-i18n.js`), `js/attesa.js` (lingue + cuori). Non carica `prova.js`.
  Pulsante «Lasciateci un cuore di incoraggiamento» (`#heart-btn`, `#heart-count`): cuoricini che volano + contatore condiviso,
  in `Code.gs` (`heartCount_`/`addHearts_`, proprietà script `hearts`, max 20 a richiesta e 1000 ogni 10 min); clic ravvicinati = una sola POST.
- **Sito chiuso**: `siteOpen: false` in `js/config.js` (e `SITE_OPEN` nei controlli). Senza `?prova=basilico`, `benvenuto.html` e `sito-completo.html` rimandano a `index.html` prima di mostrarsi, anche con un codice vero (`js/prova.js`, caricato in `<head>`). **Non metterlo a `true` finché Alice non lo chiede esplicitamente.**
- `benvenuto.html` = il benvenuto con il codice, pronto ma senza link (prova: `benvenuto.html?prova=basilico`). Area personale senza codice, «Non sei tu?» ed «Esci dalla prova» portano qui.
  Quando Alice dice di aprire: `siteOpen: true` + `SITE_OPEN = True`, e tornerà `index.html` (rinominare, togliere il `noindex` e aggiornare `js/main.js`, `js/prova.js`, controlli, README).
- Tutte le pagine tranne `index.html` hanno `noindex` (lo verifica il controllo): vale anche per eventuali pagine nuove nascoste.
- `benvenuto.html` = benvenuto: solo «Alice & Max», la data 19 · 09 · 2027 e la casella del codice personale (niente luoghi né programma).
  File suoi: `css/benvenuto.css`, `js/benvenuto-i18n.js` (`window.WELCOME_TRANSLATIONS`), `js/benvenuto.js`.
  Codice controllato con `?action=lookup` (stesso dell'RSVP); se giusto → `sito-completo.html?code=…`. Anche `?code=…` nel link entra subito.
  Il dispositivo ricorda il codice (`localStorage` `guestCode` = `{ code, names }`): «Bentornati, …» + Entra + «Non siete voi?». Endpoint vuoto = ogni codice passa (lo controlla poi il sito).
  Tutti gli invitati sono invitati anche al civile.
- Il repository è pubblico: ciò che sta in HTML/JS non è segreto. Info riservate solo dallo script, dopo il codice.
- **Area personale** = `sito-completo.html`, solo con il codice (`?code=…` o quello ricordato; senza codice → `benvenuto.html`).
  In cima il grazie per i cuori (`#hearts-thanks`), con il totale vero letto da `?action=hearts` anche in prova; senza risposta la frase resta senza numero.
  Entrando si resta in cima (prima le informazioni); «Non sei tu?» dimentica il codice e torna al benvenuto.
  Banda fissa `.site-bar` (A & M, lingue, menu di sei voci: Programma, RSVP, Come arrivare, Alloggio, Dintorni, Domande; deve stare tutto su un telefono da 390px; `markMenu` evidenzia con `aria-current` quella della sezione che si guarda). Voci del menu di una parola, massimo due (`nav…` in `js/i18n.js`). Nomi degli eventi nel sito completo e nelle mail dell'RSVP: «Cerimonia simbolica di matrimonio», «Cerimonia civile», «Apericena» (senza «di benvenuto»). `index.html` ha ancora i nomi vecchi. Sezioni in quest'ordine (`AREA_SECTIONS` nei controlli):
  `#day` Il matrimonio (domenica; sotto, la descrizione di Villa Marigola con il link a Google Earth, solo link: niente mappe 3D dentro il sito) · `#saturday` Il giorno prima (civile, orario da definire, tarda mattinata; niente cenno al rinfresco; sotto, apericena di benvenuto offerta, da definire; il giro in barca **non** sta qui, solo nell'RSVP, perché non lo offrono Alice e Max) · `#rsvp` · `#travel` Come arrivare (tre riquadri: aereo, treno, auto; i parcheggi di Lerici e di Villa Marigola sono dentro «In auto») · `#stay` Dove dormire (mappa hotel) · `#around` Cosa fare in zona (tre riquadri chiusi: «Borghi graziosi e giri in barca», con cinque luoghi, foto e crediti; camminate; spiagge). Lerici, Portovenere e Cinque Terre hanno foto di Alice e Max (`nostra-zona-*.webp`, ritagli orizzontali). Poi `#faq` Domande frequenti (sette riquadri, testi `faq1`–`faq7`; la settima dice dove finiscono i dati: va aggiornata se cambiano foglio, script o servizi esterni) con sotto, nella stessa sezione, il modulo `#contact` «Non trovate la risposta? Scriveteci» (vedi sotto). «Programma» nel menu porta a `#day`: `#saturday` sta subito sotto e non ha una voce sua. Le foto `assets/img/zona-*.jpg` (Tellaro, Palmaria) vengono da Wikimedia Commons: autore, licenza e link in `.photo-credits` sono obbligatori; se si cambia una foto, si cambia anche la sua riga. Le foto `nostra-*.webp` sono di Alice e Max: tre in anteprima (`.our-photos`, senza Alice e Max) che portano a `foto.html` (`css/foto.css`, `js/foto-i18n.js` = `window.PHOTO_TRANSLATIONS`, `js/foto.js`): divise per località (Lerici e dintorni, Portovenere, Le Cinque Terre) con la didascalia (file `-anteprima.webp`), e cliccandone una si vede in grande (`#gallery`, file senza `-anteprima`, caricati solo allora). Chiusa come `dove-dormire.html`. Niente crediti; mai dati nascosti (posizione, data) nei file: lato lungo 1400px, WebP.
  **Contatti** (`#contact`, `#message-form`): POST `{ action: "message", code, lang, website, email, message }` → `message_` in `Code.gs`: vale solo con un codice giusto, manda una mail ad Alice (chi ha pubblicato lo script: il suo indirizzo non sta nel repository) e a Max, «Rispondi» scrive all'ospite, riga nello Storico, max 10 messaggi per invito ogni 6 ore. Se la mail non parte il sito lo dice e il testo resta nella casella. In prova non parte niente. Contatti: se manca solo l'email (`needsEmail`) la casella è facoltativa; se non c'è né email né cellulare (`needsContact`) compaiono l'avviso e le due caselle, e ne serve almeno uno (payload `phone`, formato `+39…`; errore `contact`). Prefissi, numeri ed email si controllano con `js/contatti.js` (`window.contactCheck`), condiviso con la save the date: errore sotto il campo, anche uscendo dalla casella. Quello che manca finisce in Contatti (`saveMissingContact_`), quello che c'è non si cambia.
  **Tu e voi** (italiano): a due o più persone, bambini compresi, si dà del voi; a una sola del tu, con la chiave `…_one` accanto a quella normale (la sceglie `t()` da sola; anche in `dove-dormire`, `foto` e nelle mail RSVP). Ogni testo nuovo che si rivolge agli ospiti ha bisogno anche della versione `_one`: il controllo cerca i «voi» rimasti. Le domande delle FAQ sono impersonali.
  È uno **scheletro**: «presto qui» / «In preparazione» da riempire; ogni evento ha la riga Dress code (domenica `dressFormal`, civile e apericena `dressSummer`; la barca non ce l'ha). Lista di cosa scrivere in `DA-COMPLETARE.md`.

## La vecchia save the date (`save-the-date.html`, senza link)
- `save-the-date.html` era la save the date che raccoglie i contatti, **un modulo per invito** (singolo, coppia o famiglia): nomi, email, cellulare WhatsApp; facoltativi, raggruppati sotto «Se siete in coppia»: seconda email e secondo cellulare. Niente "aggiungi un'altra persona".
  Poi «Indirizzo di casa (facoltativo)», senza spiegazioni (Alice e Max non sanno ancora se lo useranno): via, scala/interno, CAP, città, paese (Europa + UK, nomi da `Intl.DisplayNames`, iniziale it → IT, fr → BE, en → GB).
  Tutto o niente: se uno dei campi è scritto servono via, CAP (formato per paese in `ZIP_FORMATS`; IE può mancare) e città. Payload `address: { street, street2, zip, city, country }` o `null`.
  I codici paese di `ZIP_FORMATS` (sito) e `COUNTRY_NAMES_IT` (Code.gs) devono coincidere: lo verifica il controllo.
  Dopo l'invio i dati restano in `localStorage` (`stdContact`): a una visita successiva dallo stesso dispositivo si vede il riepilogo con "Modifica i contatti". I dati non vengono mai riletti dal foglio (nessuno deve poter vedere i contatti altrui).
  In alto una banda fissa (`.std-bar`, sticky) con «A & M» e le lingue. Per spostare il cursore su un campo usare `focusInView()` (lo porta a metà schermo): con `focus()` semplice Chrome lo lascia sotto la banda.
  Colonna sinistra: programma (domenica a Villa Marigola in grande, poi "Il giorno prima" con civile e aperitivo del sabato affiancati; niente orari precisi), poi la foto. Colonna destra: il modulo.
  File suoi: `css/save-the-date.css` (dopo `css/style.css`), `js/save-the-date-i18n.js` (`window.STD_TRANSLATIONS`), `js/save-the-date.js`, `js/contatti.js` (condiviso), foto `assets/img/alice-max.jpg`.
- Il sito completo è in `sito-completo.html` (ci si arriva dal benvenuto con il codice). Rispetto all'originale sono cambiati solo l'acquerello di Villa Marigola (`villa-marigola-giardino.jpg`), il basilico al posto del limone tra i simboli SVG (come nella save the date) e il civile: sabato 18/9, mattina, Lerici / Tellaro (anche in `js/i18n.js` e nelle colonne/Riepilogo di `Code.gs`). Per il resto non modificarlo finché resta nascosto, salvo richiesta.
- Invio: POST `{ action: "contact", name, email, email2, phones: ["+32…"], lang, website, previousEmail? }` (previousEmail se l'email salvata sul dispositivo è cambiata) all'`endpoint` di `js/config.js`; endpoint vuoto = finto invio.
  Numeri: prefissi IT BE FR UK US PL NL CH (iniziale secondo la lingua della pagina: it → IT, fr → BE, en → UK), cifra nazionale tolta (0, o 1 per gli USA; in Italia lo 0 resta), salvati come `+32470123456`.
- `Code.gs`: `doPost` manda `action === 'contact'` a `saveContact_`, che scrive nella scheda **Contatti** (sempre la prima; colonne "Codice invito" e "Note (private)" solo nostre), colonne Data | Nomi | Email | Email 2 | Cellulare (WhatsApp) | Cellulare 2 | Lingua | Codice invito | Note | Mail di conferma | Via e numero | Scala / interno | CAP | Città | Paese (K–O, `ADDRESS_COLUMN`); aggiorna la riga se l'email principale (o previousEmail) esiste già (Email 2 non conta per i doppioni); se trova la scheda vecchia senza Email 2 inserisce la colonna, max 150 invii ogni 10 minuti, riga nello Storico.
  Poi `confirmContact_` manda la **mail di conferma** (MailApp, dal Gmail di Alice, nome «Alice & Max», `CONFIRM_CC` = Max sempre in copia) solo agli indirizzi non ancora confermati, nella lingua del sito; colonna J «Mail di conferma» = `✓ indirizzi` oppure `⏳ da inviare`.
  Limite Gmail ~100 destinatari/giorno (la copia conta): se finito o se Gmail dà errore il contatto si salva lo stesso e resta ⏳; menu «Invia le mail di conferma mancanti» (`sendMissingConfirmations`). Menu «Mandami le mail di conferma di prova» manda le 3 lingue a chi ha pubblicato lo script (serve anche a dare il permesso MailApp).
  Nei controlli Gmail è finto (`window.MailApp` in `FAKE_SHEETS_JS`): non mandare mai mail vere nelle prove.

## Contesto e decisioni prese
- Scopo: prima RSVP, poi aggiungere informazioni man mano (viaggio, alloggio…).
- Lingue: italiano (predefinita), francese, inglese. Ogni testo nuovo va in tutte e tre.
- Hosting: niente Azure. GitHub Pages (repo `abiolchi/matrimonio-sito`, pubblico, branch `main`, radice) con il dominio
  **alicemaxlerici.it** (file `CNAME`, controllato da `SITE_DOMAIN` in `tests/controlla_sito.py`; scade il 28/10/2027).
  Il sito è servito dalla radice del dominio: percorsi sempre relativi, mai `/matrimonio-sito/…`.
  `staticwebapp.config.json` è un residuo della vecchia idea Azure e si può cancellare.
- Stile "Limoni" (mediterraneo ed elegante). Palette e font in `css/style.css` `:root`.
  Gli acquerelli (generati con Gemini) stanno in `assets/img/`; quello del golfo è in trasparenza (~30%) solo nella hero.
- RSVP personalizzato, senza Tally:
  - codice personale per invito (`LIMONE-4K7`), anche via link `?code=…`;
  - dati in Google Sheet + Apps Script (`apps-script/Code.gs`), con le schede Invitati, Risposte (una riga per persona, sostituite a ogni modifica), Storico e Riepilogo;
  - Modalità di prova (`js/prova.js`, caricato subito dopo `js/config.js`): `?prova=basilico` sul sito vero (sessionStorage, fascia gialla, «Esci dalla prova») oppure `endpoint` vuoto in locale. Invitati finti in `window.PROVA.guests` (gli stessi di TEST_GUESTS in Code.gs); con quei codici nessuna richiesta a Google, tranne la lettura del totale dei cuori. Con un codice vero `PROVA.lookup` legge dal foglio nomi e hotel (senza le risposte già date); non si scrive mai (niente POST). In prova il benvenuto ricorda il codice in `guestCodeProva`, non in `guestCode`.
  - Flusso (`EVENTS` in `js/main.js`), una riga per persona, **tutti gli inviti a tutti gli eventi**:
    Accanto all'immagine di ogni evento solo titolo e data (`.event-date`): orari, luoghi e dress code stanno già nelle sezioni sopra. Sotto, una frase solo per apericena e barca.
    1. Parte 1 domenica: sì/no (riquadro giallo sunYes / sunNo) + dieta (none/vegetarian/vegan) e allergie di chi viene.
    2. Parte 2 sabato: civile + apericena; messaggio (msgBoth / msgSundayOnly / msgMondayOnly / msgNone) dopo entrambe; cibo solo per chi non viene domenica. Se non viene nessuno si invia da qui.
    3. Parte 3: interesse per la barca (solo a chi viene) + email facoltativa se `needsEmail`.
    4. Grazie con riepilogo; con risposte già date si apre il riepilogo con «Modifica». Codice di prova `FARO-5CH` = dopo la data limite.
    Bambini: colonna K di Invitati, separati dai Nomi per non disturbare `linkContacts_`; `child: true` nel payload, colonna L di Risposte.
    +1: solo se la colonna J di Invitati è «sì»; la casella con il nome sta nel primo evento a cui viene l'invitato (`plusHome`, lì vale sì); negli eventi dopo ha la sua riga sì/no come tutti (`plusHasRow`).
  - Payload RSVP: `{ code, lang, website, email, people: [{ name, sunday, monday, aperitif, boat, diet, allergies, child?, plusOne? }] }`.
    Risposte A–G come prima, H apericena, I barca, J dieta, K allergie, L bambino, M mail di conferma (prima riga dell'invito).
  - `lookup_` restituisce `closed` e solo `needsEmail` e `needsContact` (sì/no): email e cellulare non escono mai dal foglio. Lingua: Invitati, poi Contatti, poi browser; una scelta con i pulsanti (anche nel benvenuto, passata con `&lang=`) vince.
  - `RSVP_DEADLINE` = 2027-04-30: dopo si legge ma non si salva. La data è anche nei testi `rsvpDeadline`/`closedNote`/`recapBody`/`errClosed` e in `RSVP_TEXTS`.
  - `confirmRsvp_` manda le risposte a ogni invio (Max in copia, max 5 mail per invito ogni 6 ore, poi ⏳).
- Menu «Controlla i contatti» (`checkContacts` → `linkContacts_`, funzione pura provabile fuori da Google): collega Contatti ↔ Invitati 1 a 1 col codice.
  Verde solo se tutti i nomi dell'invito sono nel contatto, l'invito è il più preciso (più nomi, poi più parole) ed è unico in entrambe le direzioni; altrimenti giallo con nota 🔎 sul nome.
  A ogni giro prima toglie colori e note 🔎 da tutte le righe (anche vuote), poi ricolora. Non cancella/unisce righe, non cambia codici già scritti; in Invitati colonne F–I = formule INDEX/MATCH su Contatti.
- Sicurezza: la lista non sta mai nel codice del sito; i codici sono casuali; blocco dopo 50 codici sbagliati in 10 minuti; campo trappola per i bot; testi protetti dall'interpretazione come formule.

## Hotel
- Dati e regole degli hotel stanno **fuori da questo repository**, in `../matrimonio-archivio/mappa-hotel/`: leggere **sempre** `REGOLE.md` prima di lavorarci
  (poi `index.html`, la mappa di lavoro, e `dati/hotel.json`, gli stessi dati).
- ⚠️ L'archivio è privato, questo repository è pubblico. Nel sito, nei commit e nelle Pull Request non vanno **mai** copiati:
  - `hotel.json` né l'array `H` completo, nemmeno in parte non ripulita (attenzione a copiare `index.html`: contiene `H`);
  - le nostre prenotazioni;
  - gli stati interni (To Do, Rispondi, In attesa…);
  - i preventivi;
  - i nomi e i telefoni dei referenti.
- Nel sito va solo una **versione per gli ospiti**: le strutture con opzione confermata, con i loro campi, in it/fr/en.
  Alice vuole che la legga **solo chi entra con il codice**: nomi, prezzi e condizioni non stanno in nessun file di questo repository (nemmeno in `Code.gs` o nei controlli).
  - Dati veri: `../matrimonio-archivio/mappa-hotel/dati/hotel-ospiti.json` (e `.tsv`, da incollare nel foglio da A2). Se cambia uno, rigenerare l'altro.
  - Nel foglio: scheda **«Hotel sito»** (`SHEET_HOTELS`): nome | sì/no | JSON dell'hotel. `lookup_` aggiunge `hotels` (`hotelsForGuests_`, solo i campi di `HOTEL_FIELDS`) alla risposta a un codice giusto.
  - Due gruppi: «Hotel convenzionati», con tariffa per gli ospiti (punto verde) e `info: true` = «Hotel non convenzionati», a titolo informativo (punto bianco e blu): solo dati pubblici (stelle, parcheggio, sito, tempi, spa `spa`, spiaggia `beach`, fascia `tier` da 1 a 4), mai preventivi né a che punto siamo con loro.
  - Campi: come in REGOLE.md; `null` = «da definire»; `same: true` = stesse camere della riga prima; email (`email`: un indirizzo, o una lista di indirizzi e `{ name, email }`) e telefono (`phone`) generali dell'hotel; il nome di un referente solo se lo chiede Alice, e solo nel foglio, mai in questo repository. `minNights` resta nei dati ma per ora non si mostra. Ogni hotel con tariffa ha il riquadro «Per prenotare»: contattarlo direttamente e dire che si è ospiti del matrimonio.
  - Nelle note (`notes`) il testo fra `**asterischi**` è in grassetto: serve per l'avviso di non mandare tutte le cifre della carta per email.
  - `tier` degli hotel informativi: dalla doppia meno cara con cancellazione gratuita, prezzo pubblico per il 18–20/9/2027 (stesse soglie degli altri); la data in cui li abbiamo visti è in `infoNote`: aggiornarla se si ricontrollano.
  - `was` = prezzo pieno («anziché …»). Lo sconto è uno solo se è uguale per tutte le camere, altrimenti è scritto camera per camera (mai la media); senza `was` si legge «già incluso nei prezzi indicati».
  - Nell'elenco il prezzo «da … a notte/pp» è a persona: la doppia meno cara divisa per due (mai la singola né l'uso singola). Dentro l'hotel i prezzi sono a camera, e anche le fasce €.
  - Passando il mouse su un punto (o con Tab) compare un riquadro con le informazioni essenziali (`tip` in `js/dove-dormire.js`); con il dito compare toccando il punto, con il pulsante «Cliccate qui per maggiori dettagli» (`tipOpen`) che porta all'hotel nell'elenco; toccando altrove si chiude. La spiegazione dei punti verdi e bianchi sta sopra la mappa (`.map-key`).
- Pagina `dove-dormire.html` (`css/dove-dormire.css`, `js/dove-dormire-i18n.js` = `window.STAY_TRANSLATIONS`, `js/dove-dormire.js`): mappa ed elenco. Chiusa come il resto (`siteOpen`), senza codice → benvenuto.
  `js/mappa.js` (`window.hotelMap`) disegna la mappa su `js/costa.js`, senza servizi esterni; la usa anche l'anteprima `#stay-map-link` dell'area personale (compare solo se arrivano hotel).
  `js/main.js` tiene gli hotel in `sessionStorage` `hotels`, così la pagina si apre subito. In prova, con i codici finti, si vedono hotel inventati (`window.PROVA.hotels`); con un codice vero quelli del foglio.

## Regole
- Ogni Pull Request verso main deve passare **«Controllo del sito»** (`.github/workflows/controllo-sito.yml` → `tests/controlla_sito.py`, Python + Playwright, rete Google finta). Se cambi comportamento (testi, prefissi, campi, ID degli elementi, regole di «Controlla i contatti»), aggiorna anche i controlli e lanciali in locale prima del push.
- Sito statico, niente framework né build step. HTML/CSS/JS semplici.
- Testi solo in `js/i18n.js` / `js/save-the-date-i18n.js` (non scritti a mano nell'HTML se hanno `data-i18n`).
- `index.html` deve funzionare anche aperto con doppio clic (niente fetch di file locali).
- Dati che arrivano dal foglio (nomi) → sempre `textContent`, mai `innerHTML`.
- Accessibilità: label sui campi, pulsanti ≥ 44px, contrasto buono, funzionare da telefono.
- Le persone con cui lavori sono Alice e Max; rispondi in italiano salvo richiesta diversa.
- Lavoro su git: un branch per argomento partito da `main` aggiornato, commit e Pull Request solo quando Alice lo chiede.

## Provare senza toccare il foglio vero
Il Google Sheet vero contiene (o conterrà) i dati veri degli invitati: **mai** usarlo per le prove.
1. **Sito** (testi, grafica, modulo): `tests/controlla_sito.py` con la rete Google finta, e a mano la modalità di prova
   (`?prova=basilico` sul sito vero, oppure `endpoint: ""` in `js/config.js`, **solo in locale, mai committato**). Per i controlli nel browser locale servire con
   `python3 -m http.server` e, se cambi un JS, cambiare host (`localhost` ↔ `127.0.0.1`) o ricaricare senza cache: il browser tiene i JS vecchi.
2. **Script** (`Code.gs`): la logica pura si prova fuori da Google (vedi `linkContacts_` e il foglio finto in `tests/controlla_sito.py`).
   Per il resto, Alice la prova su una **copia del foglio** con il suo deployment di prova; l'indirizzo di prova va in `js/config.js` solo in locale.
3. **Prova finale sul foglio vero**: con l'invito di Alice e Max (`Alice; Max`), non con quello di ospiti veri.
- `tests/controlla_sito.py` ha `PRODUCTION_ENDPOINT`: il controllo è rosso se `js/config.js` non ha esattamente quell'indirizzo.
  Se Alice crea apposta un nuovo deployment, vanno aggiornati entrambi.
- Non inviare mai dati di prova all'endpoint vero senza chiederlo ad Alice.

## Promemoria ad Alice dopo ogni modifica
Ogni volta che modifichi il sito o lo script, chiudi la risposta con un blocco **«⚠️ Da ricordare»** con le azioni manuali,
secondo i file cambiati (le stesse che `tests/promemoria.py` scrive come commento nelle Pull Request; puoi lanciarlo con
`python3 tests/promemoria.py` per avere la lista):
- `apps-script/Code.gs` → provare su una copia del foglio; incollare il codice in **Estensioni → Apps Script**; pubblicare una
  **Nuova versione** del deployment esistente (mai «Nuovo deployment», che cambia indirizzo); ricaricare il foglio; se cambiano schede/colonne,
  **Prepara il foglio**. Se cambiano insieme sito e script: script pubblicato **prima** del merge.
- `js/config.js` → deve restare l'indirizzo vero (o aggiornare anche `PRODUCTION_ENDPOINT`).
- `CNAME` → stesso dominio in GitHub Settings → Pages e in `SITE_DOMAIN`; DNS pronti **prima** del merge; poi Enforce HTTPS.
- Sito → dopo il merge controllare il sito vero in incognito / dal telefono (cache); testi nelle tre lingue; rimettere l'indirizzo vero se si è provato in modalità di prova.
Se aggiungi un nuovo tipo di modifica con azioni manuali, aggiungilo anche a `tests/promemoria.py`.
