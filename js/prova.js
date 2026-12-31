/* =========================================================
   MODALITÀ DI PROVA (si carica in <head>, subito dopo js/config.js)

   Per provare il sito vero senza toccare il Google Sheet, anche dal telefono:
       alicemaxlerici.it/?prova=basilico
   - resta attiva passando da una pagina all'altra, finché si chiude la scheda
     (sessionStorage) o si preme «Esci dalla prova»;
   - con i codici finti qui sotto si chiede a Google solo il totale dei cuori (si legge, non si scrive);
   - con un codice vero si LEGGE dal foglio (nomi e hotel veri), per controllare che sia
     tutto a posto; le risposte già date non si mostrano;
   - in ogni caso le risposte nuove restano solo in questo browser: non si scrive mai nel foglio;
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
      { code: "ONDA-9RT", names: ["Claire"], children: [], plusOne: true, needsEmail: true, needsContact: true, lang: "fr" },   // +1, senza email né cellulare
      { code: "VILLA-2G3", names: ["Alice"], children: [], plusOne: false, needsEmail: false, lang: "en" }, // da sola, senza +1
      { code: "VELA-3MX", names: ["Luca", "Sara", "Tommaso"], children: [], plusOne: false, needsEmail: false, lang: "it" },
      { code: "SOLE-8PW", names: ["Emma", "James"], children: ["Leo", "Mia"], plusOne: false, needsEmail: false, lang: "en" }, // con bambini
      // come si vede il sito dopo la data limite: risposte visibili ma non modificabili (solo nel sito, non in Code.gs)
      { code: "FARO-5CH", names: ["Anna"], children: [], plusOne: false, needsEmail: false, lang: "it", closed: true,
        previous: { updatedAt: "2027-03-01T10:00:00.000Z", people: [
          { name: "Anna", sunday: true, monday: false, aperitif: true, boat: true, diet: "vegetarian", allergies: "Noci" }] } }
    ],
    // Hotel INVENTATI, per provare «Dove dormire»: quelli veri stanno solo nel foglio (scheda «Hotel sito») e
    // arrivano dopo il codice. Il repository è pubblico: mai copiare qui nomi, prezzi o contatti veri.
    // null = «da definire»; same = usa le stesse camere della riga prima; walk solo per chi può andare a piedi.
    hotels: [
      { id: "prova-1", name: "Hotel di prova Uno", area: "Lerici", lat: 44.0752, lng: 9.9085, car: 5, walk: 15, until: null,
        rooms: [
          { t: { it: "Matrimoniale", fr: "Double", en: "Double" }, p: 160, was: 200, n: 3 },
          { t: { it: "Singola", fr: "Simple", en: "Single" }, p: 80, was: 100, n: 1 }],
        minNights: null, treatment: { it: "colazione inclusa", fr: "petit-déjeuner compris", en: "breakfast included" }, tax: null,
        cancel: { it: "fino a 7 giorni prima", fr: "jusqu'à 7 jours avant", en: "up to 7 days before" },
        parking: { it: "gratuito", fr: "gratuit", en: "free" }, notes: [], email: null, link: null },
      { id: "prova-2", name: "Hotel di prova Due", area: "La Spezia", lat: 44.108, lng: 9.835, car: 15, walk: null,
        until: { it: "31 maggio 2027", fr: "31 mai 2027", en: "31 May 2027" },
        rooms: [
          { t: { it: "Doppia", fr: "Double", en: "Double" }, p: 99.5, n: 5 },
          { t: { it: "Doppia uso singola", fr: "Double à usage individuel", en: "Double for single use" }, p: 70, same: true }],
        minNights: { it: "2", fr: "2", en: "2" }, treatment: { it: "solo pernottamento", fr: "nuit seule", en: "room only" }, tax: { it: "2 € a notte", fr: "2 € par nuit", en: "€2 per night" }, cancel: null, parking: null,
        notes: [{ it: "Questo hotel non esiste: serve solo per la prova.", fr: "Cet hôtel n'existe pas : il sert seulement au test.", en: "This hotel doesn't exist: it's only for testing." }],
        email: "info@example.com", phone: "+39 0187 000000", link: "https://example.com/" },
      // info: true = a titolo informativo, senza tariffa per gli ospiti
      { id: "prova-3", name: "Hotel di prova Tre", area: "San Terenzo", info: true, stars: 4, lat: 44.0822, lng: 9.9025, car: 2, walk: 5,
        rooms: [], tier: 3, parking: null, notes: [], link: "https://example.com/",
        spa: { it: "sauna (di prova)", fr: "sauna (test)", en: "sauna (test)" }, beach: { it: "convenzionata (di prova)", fr: "conventionnée (test)", en: "partner beach (test)" } }
    ],
    lookup: lookup,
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

  // La risposta a un codice, come quella dello script: finta per i codici di prova, letta dal foglio per quelli veri
  function lookup(code) {
    var plain = function (s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); };
    var g = window.PROVA.guests.filter(function (x) { return plain(x.code) === plain(code); })[0];
    if (!g && !noEndpoint) {
      return fetch(CFG.endpoint + "?action=lookup&code=" + encodeURIComponent(code))
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res.ok && !res.guest) return { ok: false, error: "not_found" };
          res.previous = null; // le risposte vere non servono alla prova
          return res;
        });
    }
    return new Promise(function (done) {
      setTimeout(function () {
        done(g ? { ok: true, closed: !!g.closed, guest: g, previous: g.previous || null, hotels: window.PROVA.hotels }
          : { ok: false, error: "not_found" });
      }, 300);
    });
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
    text.textContent = "Modalità di prova: le risposte non vengono salvate nel foglio.";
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
