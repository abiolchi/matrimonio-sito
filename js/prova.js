/* =========================================================
   MODALITÀ DI PROVA (si carica subito dopo js/config.js)

   Per provare il sito vero senza toccare il Google Sheet, anche dal telefono:
       alicemaxlerici.it/?prova=basilico
   - resta attiva passando da una pagina all'altra, finché si chiude la scheda
     (sessionStorage) o si preme «Esci dalla prova»;
   - non parte nessuna richiesta verso Google: si usano gli invitati finti qui sotto
     e le risposte restano solo in questo browser;
   - il codice ricordato sul dispositivo per la prova è separato da quello vero.
   È attiva anche quando js/config.js ha endpoint vuoto (prove in locale).
   Una parola sbagliata (?prova=1, ?prova=limone…) non fa niente.
   ========================================================= */

(function () {
  "use strict";

  var WORD = "basilico";
  var KEY = "prova";

  var param = new URLSearchParams(location.search).get("prova");
  var byLink = false;
  try {
    if (param === WORD) sessionStorage.setItem(KEY, "1");
    byLink = sessionStorage.getItem(KEY) === "1";
  } catch (e) {
    byLink = param === WORD;
  }
  var noEndpoint = !(window.RSVP_CONFIG || {}).endpoint;

  window.PROVA = {
    active: byLink || noEndpoint,
    byLink: byLink,
    // Gli stessi invitati di prova creati nel Google Sheet da "Prepara il foglio" (TEST_GUESTS in Code.gs)
    guests: [
      { code: "LIMONE-4K7", names: ["Giulia", "Marco"], lang: "it", civil: true },
      { code: "ONDA-9RT", names: ["Claire"], lang: "fr", civil: true },
      { code: "VILLA-2G3", names: ["Alice"], lang: "en", civil: false },
      { code: "VELA-3MX", names: ["Luca", "Sara", "Tommaso"], lang: "it", civil: true },
      { code: "SOLE-8PW", names: ["Emma", "James"], lang: "en", civil: true }
    ],
    exit: function () {
      try { sessionStorage.removeItem(KEY); } catch (e) {}
      location.href = "benvenuto.html";
    }
  };

  if (!window.PROVA.active) return;

  // fascia gialla fissa in basso: impossibile dimenticarsi di essere in prova
  // (i testi vengono tradotti dalla pagina, come tutti gli altri data-i18n)
  var bar = document.createElement("div");
  bar.className = "prova-bar";
  bar.id = "prova-bar";
  var text = document.createElement("span");
  text.dataset.i18n = "provaBanner";
  text.textContent = "Modalità di prova: niente viene inviato a Google.";
  bar.appendChild(text);
  if (byLink) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "prova-exit";
    btn.dataset.i18n = "provaExit";
    btn.textContent = "Esci dalla prova";
    btn.addEventListener("click", window.PROVA.exit);
    bar.appendChild(btn);
  }
  document.body.appendChild(bar);
  document.body.classList.add("in-prova");
})();
