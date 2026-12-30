/* =========================================================
   MODALITÀ DI PROVA (si carica in <head>, subito dopo js/config.js)

   Per provare il sito vero senza toccare il Google Sheet, anche dal telefono:
       alicemaxlerici.it/?prova=basilico
   - resta attiva passando da una pagina all'altra, finché si chiude la scheda
     (sessionStorage) o si preme «Esci dalla prova»;
   - non parte nessuna richiesta verso Google: si usano gli invitati finti qui sotto
     e le risposte restano solo in questo browser;
   - il codice ricordato sul dispositivo per la prova è separato da quello vero.
   È attiva anche quando js/config.js ha endpoint vuoto (prove in locale).
   Una parola sbagliata (?prova=1, ?prova=limone…) non fa niente.

   Qui c'è anche la porta del sito: con siteOpen: false in js/config.js, chi non è
   in prova viene mandato alla pagina pubblica.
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
  var CFG = window.RSVP_CONFIG || {};
  var noEndpoint = !CFG.endpoint;
  var active = byLink || noEndpoint;

  window.PROVA = {
    active: active,
    closed: !active && CFG.siteOpen !== true, // sito chiuso: le pagine non partono
    byLink: byLink,
    // Gli stessi invitati di prova creati nel Google Sheet da "Prepara il foglio" (TEST_GUESTS in Code.gs)
    guests: [
      { code: "LIMONE-4K7", names: ["Giulia", "Marco"], children: [], plusOne: false, needsEmail: false, lang: "it" },
      { code: "ONDA-9RT", names: ["Claire"], children: [], plusOne: true, needsEmail: true, lang: "fr" },   // +1, senza email
      { code: "VILLA-2G3", names: ["Alice"], children: [], plusOne: false, needsEmail: false, lang: "en" }, // da sola, senza +1
      { code: "VELA-3MX", names: ["Luca", "Sara", "Tommaso"], children: [], plusOne: false, needsEmail: false, lang: "it" },
      { code: "SOLE-8PW", names: ["Emma", "James"], children: ["Leo", "Mia"], plusOne: false, needsEmail: false, lang: "en" }, // con bambini
      // come si vede il sito dopo la data limite: risposte visibili ma non modificabili (solo nel sito, non in Code.gs)
      { code: "FARO-5CH", names: ["Anna"], children: [], plusOne: false, needsEmail: false, lang: "it", closed: true,
        previous: { updatedAt: "2027-03-01T10:00:00.000Z", people: [
          { name: "Anna", sunday: true, monday: false, aperitif: true, boat: true, diet: "vegetarian", allergies: "Noci" }] } }
    ],
    exit: function () {
      try { sessionStorage.removeItem(KEY); } catch (e) {}
      location.href = CFG.siteOpen === true ? "benvenuto.html" : "index.html";
    },
    showBar: showBar
  };

  if (window.PROVA.closed) {
    document.documentElement.style.visibility = "hidden"; // niente lampo della pagina prima di uscire
    location.replace("index.html");
  }

  // fascia gialla fissa in basso: impossibile dimenticarsi di essere in prova
  // (la chiama la pagina prima di tradurre i testi, come tutti gli altri data-i18n)
  function showBar() {
    if (!active) return;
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
  }
})();
