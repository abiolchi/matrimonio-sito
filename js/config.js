/* =========================================================
   Collegamento al Google Sheet (vedi apps-script/GUIDA.md, passo 5).

   endpoint vuoto  → MODALITÀ DI PROVA: il modulo funziona con 4 invitati
                     finti e le risposte restano solo in questo browser.
   endpoint pieno  → le risposte vanno nel vostro Google Sheet.

   siteOpen: false → SITO CHIUSO: benvenuto e area personale si aprono solo in
                     modalità di prova (?prova=basilico); tutti gli altri vedono
                     la pagina pubblica (index.html), anche con un codice vero.
   siteOpen: true  → sito aperto agli invitati. Solo quando lo decidono Alice e Max
                     (da cambiare anche in tests/controlla_sito.py, SITE_OPEN).
   ========================================================= */

window.RSVP_CONFIG = {
  endpoint: "https://script.google.com/macros/s/AKfycbxwLz1Hx73wcOQtGQdcCOK7nOjv7N1a4Jv9vuILEX0J4i_zeDZgBoY14-SGdWXNwSg/exec",
  siteOpen: false
};
