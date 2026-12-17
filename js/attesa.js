/* =========================================================
   Avviso «sito in preparazione» (index.html): cambio lingua e cuori di incoraggiamento.

   Lingua: ?lang=… → scelta precedente → lingua del browser → italiano (come le altre pagine).

   Cuori: ogni clic fa volare qualche cuoricino e aumenta il contatore.
   Il totale di tutti i visitatori lo tiene lo script Google (GET ?action=hearts,
   POST { action: "heart", count }); i clic ravvicinati partono insieme in una sola richiesta.
   Senza indirizzo dello script (prove in locale) o in modalità di prova (?prova=basilico
   aperta prima in questa scheda) il contatore resta solo in questo browser.
   ========================================================= */

(function () {
  "use strict";

  var T = window.WAIT_TRANSLATIONS;
  var LANGS = ["it", "fr", "en"];
  var DEFAULT_LANG = "it";
  var current = DEFAULT_LANG;

  var $ = function (id) { return document.getElementById(id); };

  function t(key) {
    return (T[current] || {})[key] || T[DEFAULT_LANG][key] || key;
  }

  function setLang(lang) {
    if (LANGS.indexOf(lang) === -1) lang = DEFAULT_LANG;
    current = lang;
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (el) { el.alt = t(el.dataset.i18nAlt); });
    document.querySelectorAll(".langs button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
    });
    try { localStorage.setItem("lang", lang); } catch (e) {}
    renderCount();
  }

  function initialLang() {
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
    b.addEventListener("click", function () { setLang(b.dataset.lang); });
  });

  /* =========================================================
     Cuori di incoraggiamento
     ========================================================= */

  var endpoint = (window.RSVP_CONFIG || {}).endpoint;
  var inProva = false;
  try { inProva = sessionStorage.getItem("prova") === "1"; } catch (e) {}
  var remote = !!endpoint && !inProva;

  var serverCount = null;  // ultimo totale noto (null = non ancora arrivato)
  var pending = 0;         // clic non ancora mandati
  var sending = 0;         // clic in viaggio verso lo script
  var timer = null;

  function shown() { return serverCount === null ? null : serverCount + pending + sending; }

  function renderCount() {
    var el = $("heart-count");
    var n = shown();
    if (n === null) { el.hidden = true; return; }
    var text = t(n === 1 ? "heartCount_one" : "heartCount");
    el.textContent = text.replace("{n}", n.toLocaleString(current));
    el.hidden = false;
  }

  function localTotal() {
    try { return Number(localStorage.getItem("heartsLocal") || 0); } catch (e) { return 0; }
  }

  function load() {
    if (!remote) { serverCount = localTotal(); renderCount(); return; }
    fetch(endpoint + "?action=hearts")
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && typeof res.hearts === "number") { serverCount = res.hearts; renderCount(); }
      })
      .catch(function () {});
  }

  function flush() {
    timer = null;
    if (!pending || sending) return;
    sending = pending;
    pending = 0;
    if (!remote) {
      serverCount = (serverCount || 0) + sending;
      try { localStorage.setItem("heartsLocal", String(serverCount)); } catch (e) {}
      sending = 0;
      renderCount();
      return;
    }
    // niente header Content-Type: così il browser non fa la richiesta "preflight",
    // che Google Apps Script non supporta
    fetch(endpoint, { method: "POST", body: JSON.stringify({ action: "heart", count: sending }) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && typeof res.hearts === "number") serverCount = res.hearts;
      })
      .catch(function () {})
      .then(function () {
        sending = 0;
        renderCount();
        if (pending) schedule();
      });
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 700);
  }

  // cuoricini che salgono dal pulsante e svaniscono (meno movimento se il sistema lo chiede)
  var COLORS = ["#E59A7E", "#D9604C", "#E8B931", "#F2C9A0"];
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function burst(btn) {
    var box = btn.getBoundingClientRect();
    var count = calm ? 1 : 6 + Math.floor(Math.random() * 4);
    for (var i = 0; i < count; i++) {
      var h = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      h.setAttribute("viewBox", "0 0 24 24");
      h.setAttribute("aria-hidden", "true");
      h.setAttribute("class", "flying-heart");
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M12 21s-7.5-4.6-9.5-9.3C1.1 8.4 3.2 4.5 6.9 4.5c2.1 0 3.7 1.1 5.1 3 1.4-1.9 3-3 5.1-3 3.7 0 5.8 3.9 4.4 7.2C19.5 16.4 12 21 12 21z");
      path.setAttribute("fill", COLORS[i % COLORS.length]);
      h.appendChild(path);
      var size = 14 + Math.random() * 16;
      h.style.width = h.style.height = size + "px";
      h.style.left = (box.left + 24 + Math.random() * Math.max(box.width - 48, 10)) + "px";
      h.style.top = (box.top + box.height / 2 - size / 2) + "px";
      h.style.setProperty("--dx", (Math.random() * 120 - 60).toFixed(0) + "px");
      h.style.setProperty("--rot", (Math.random() * 50 - 25).toFixed(0) + "deg");
      h.style.animationDelay = (i * 60) + "ms";
      h.style.animationDuration = (1100 + Math.random() * 700).toFixed(0) + "ms";
      h.addEventListener("animationend", function () { this.remove(); });
      setTimeout(h.remove.bind(h), 3000); // se l'animazione non finisce (scheda in secondo piano)
      document.body.appendChild(h);
    }
  }

  $("heart-btn").addEventListener("click", function () {
    burst(this);
    pending++;
    if (serverCount !== null) renderCount();
    schedule();
  });

  setLang(initialLang());
  load();
})();
