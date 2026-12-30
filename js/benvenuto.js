/* =========================================================
   Logica della pagina di benvenuto: cambio lingua + codice personale

   1. l'ospite scrive il codice del suo invito (o arriva con ?code=… dal link personale)
   2. il codice viene controllato dallo script Google (stessa richiesta "lookup" dell'RSVP)
   3. se va bene, il codice e i nomi restano in questo browser e si entra nel sito
      (per ora sito-completo.html?code=…)
   4. tornando dallo stesso dispositivo: "Bentornati, Giulia e Marco!" e il pulsante Entra,
      con "Non siete voi?" per usare un altro codice
   I nomi arrivano dal foglio: sempre textContent, mai innerHTML.
   ========================================================= */

(function () {
  "use strict";

  if (window.PROVA.closed) return; // sito chiuso: si sta andando a index.html (js/prova.js)
  window.PROVA.showBar();

  var T = window.WELCOME_TRANSLATIONS;
  var CFG = window.RSVP_CONFIG || {};
  var LANGS = ["it", "fr", "en"];
  var DEFAULT_LANG = "it";
  var SITE = "sito-completo.html";
  var PROVA = window.PROVA;
  // { code, names: [] }; in prova un'altra chiave, così il codice vero ricordato resta com'è
  var STORE_KEY = PROVA.active ? "guestCodeProva" : "guestCode";
  var current = DEFAULT_LANG;
  var langChosen = LANGS.indexOf(new URLSearchParams(location.search).get("lang")) !== -1; // da ?lang= o dai pulsanti

  var $ = function (id) { return document.getElementById(id); };

  /* =========================================================
     Lingua (stessa logica delle altre pagine)
     ========================================================= */

  function t(key) {
    return (T[current] || {})[key] || T[DEFAULT_LANG][key] || key;
  }

  function setLang(lang) {
    if (LANGS.indexOf(lang) === -1) lang = DEFAULT_LANG;
    current = lang;
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll(".langs button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
    });
    try { localStorage.setItem("lang", lang); } catch (e) {}
    render();
  }

  function initialLang() {
    // 1) ?lang=fr nell'indirizzo  2) scelta precedente  3) lingua del browser  4) italiano
    var fromUrl = new URLSearchParams(location.search).get("lang");
    if (fromUrl && LANGS.indexOf(fromUrl) !== -1) return fromUrl;
    try {
      var saved = localStorage.getItem("lang");
      if (saved && LANGS.indexOf(saved) !== -1) return saved;
    } catch (e) {}
    var browser = (navigator.language || "").slice(0, 2).toLowerCase();
    return LANGS.indexOf(browser) !== -1 ? browser : DEFAULT_LANG;
  }

  document.querySelectorAll(".langs button").forEach(function (b) {
    b.addEventListener("click", function () { langChosen = true; setLang(b.dataset.lang); });
  });

  /* =========================================================
     Controllo del codice: script Google oppure modalità di prova
     ========================================================= */

  function remoteApi(url) {
    // lo script Google si spegne dopo qualche minuto: una richiesta "sveglia" all'apertura
    // della pagina evita all'ospite 5–10 secondi di attesa quando preme "Entra"
    return {
      warm: function () { fetch(url).catch(function () {}); },
      lookup: function (code) {
        return fetch(url + "?action=lookup&code=" + encodeURIComponent(code)).then(function (r) { return r.json(); });
      }
    };
  }

  // modalità di prova (js/prova.js): gli invitati finti, nessuna richiesta a Google
  function normalizeCode(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function demoApi() {
    return {
      lookup: function (code) {
        var g = PROVA.guests.filter(function (x) { return normalizeCode(x.code) === normalizeCode(code); })[0];
        return new Promise(function (res) {
          setTimeout(function () { res(g ? { ok: true, guest: g } : { ok: false, error: "not_found" }); }, 300);
        });
      }
    };
  }

  var isDemo = PROVA.active;
  var api = isDemo ? demoApi() : remoteApi(CFG.endpoint);

  /* ---------- Memoria su questo dispositivo ---------- */

  function loadSaved() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      return s && s.code ? s : null;
    } catch (e) { return null; }
  }

  function storeSaved(s) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function forget() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
  }

  var saved = loadSaved();

  // la lingua va nel link solo se l'ospite l'ha scelta adesso: altrimenti decide quella dell'invito
  function siteUrl(code) {
    return SITE + "?code=" + encodeURIComponent(code) + (langChosen ? "&lang=" + current : "");
  }

  /* ---------- Testi che dipendono dall'invito ---------- */

  // ["Luca", "Sara", "Tommaso"] → "Luca, Sara e Tommaso"
  function joinNames(names) {
    if (names.length < 2) return names.join("");
    return names.slice(0, -1).join(", ") + " " + t("and") + " " + names[names.length - 1];
  }

  function render() {
    $("code-form").hidden = !!saved;
    $("back-box").hidden = !saved;
    if (!saved) return;
    var names = Array.isArray(saved.names) ? saved.names.filter(String) : [];
    // textContent: i nomi arrivano dal foglio e non vengono mai interpretati come HTML
    $("back-title").textContent = names.length ? t("backTitle").replace("{names}", joinNames(names)) : t("backTitle").replace(/,\s*\{names\}/, "");
    $("enter-link").href = siteUrl(saved.code);
  }

  /* ---------- Invio del codice ---------- */

  function showError(key) {
    var el = $("code-error");
    el.dataset.i18n = key;
    el.textContent = t(key);
    el.hidden = false;
    $("code").setAttribute("aria-invalid", "true");
  }

  function setBusy(busy) {
    var btn = $("code-btn");
    btn.disabled = busy;
    btn.dataset.i18n = busy ? "codeChecking" : "enterBtn";
    btn.textContent = t(btn.dataset.i18n);
  }

  // Mostra "Un attimo…" se la risposta tarda più di 1,5 secondi; restituisce la funzione per nasconderlo
  function slowNote(el) {
    var timer = setTimeout(function () { el.hidden = false; }, 1500);
    return function () { clearTimeout(timer); el.hidden = true; };
  }

  function enter(code, names) {
    saved = { code: code, names: names || [] };
    storeSaved(saved);
    location.href = siteUrl(code);
  }

  function checkCode(raw) {
    var code = String(raw || "").trim();
    if (!code) { showError("errCodeEmpty"); $("code").focus(); return; }
    $("code-error").hidden = true;
    setBusy(true);
    var hideWait = slowNote($("code-wait"));

    api.lookup(code)
      .then(function (res) {
        if (res && res.ok && res.guest) { enter(res.guest.code || code, res.guest.names.concat(res.guest.children || [])); return; }
        var err = res && res.error;
        showError(err === "busy" ? "errBusy" : "errCodeWrong");
        $("code").focus();
      })
      .catch(function () { showError("errNetwork"); })
      .then(function () { hideWait(); setBusy(false); });
  }

  $("code-form").addEventListener("submit", function (e) {
    e.preventDefault();
    checkCode($("code").value);
  });
  $("code").addEventListener("input", function () {
    $("code-error").hidden = true;
    $("code").removeAttribute("aria-invalid");
  });

  $("logout-btn").addEventListener("click", function () {
    forget();
    saved = null;
    render();
    $("code").value = "";
    $("code").focus();
  });

  /* =========================================================
     Avvio
     ========================================================= */

  if (isDemo) {
    PROVA.guests.forEach(function (g) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = g.code;
      b.addEventListener("click", function () { $("code").value = g.code; checkCode(g.code); });
      $("demo-codes").appendChild(b);
    });
    $("demo-note").hidden = false;
  }
  if (api.warm) api.warm();
  setLang(initialLang());

  // Link personale: …/?code=LIMONE-4K7 → si controlla subito
  var urlCode = new URLSearchParams(location.search).get("code");
  if (urlCode) {
    saved = null;
    render();
    $("code").value = urlCode;
    checkCode(urlCode);
  }
})();
