/* =========================================================
   Logica del sito: cambio lingua + RSVP personalizzato

   Flusso RSVP (una risposta per persona, bambini compresi):
   1. l'ospite arriva con il codice (dal benvenuto, dal link ?code=… o ricordato dal dispositivo)
   2. Parte 1 – domenica a Villa Marigola, con esigenze alimentari e allergie di chi viene
   3. Parte 2 – sabato: matrimonio civile e apericena (più il cibo di chi viene solo sabato)
   4. Parte 3 – altro: interesse per il giro in barca, ed email se non ne abbiamo una
      (se non viene nessuno si invia già dalla Parte 2)
   5. grazie, con il riepilogo; tornando con lo stesso codice si vedono le risposte date.
      Dopo la data limite (RSVP_DEADLINE in Code.gs) si vedono ma non si cambiano.
   Nel codice "mon"/"monday" vuol dire il civile (nome rimasto da quando era di lunedì).
   ========================================================= */

(function () {
  "use strict";

  if (window.PROVA.closed) return; // sito chiuso: si sta andando a index.html (js/prova.js)
  window.PROVA.showBar();

  var T = window.TRANSLATIONS;
  var CFG = window.RSVP_CONFIG || {};
  var LANGS = ["it", "fr", "en"];
  var DEFAULT_LANG = "it";
  var current = DEFAULT_LANG;

  var $ = function (id) { return document.getElementById(id); };

  /* =========================================================
     Lingua
     ========================================================= */

  // t("q1", 1) usa "q1_one" se esiste (versione per una sola persona).
  // Senza numero contano le persone dell'invito: «voi» per due o più, «tu» per una sola.
  function t(key, count) {
    if (count === undefined) count = state.guest ? state.people.length : savedNames().length;
    var dict = T[current] || {};
    var base = T[DEFAULT_LANG];
    if (count === 1 && (dict[key + "_one"] || (!dict[key] && base[key + "_one"]))) key = key + "_one";
    return dict[key] || base[key] || key;
  }

  function fill(text, vars) {
    return text.replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; });
  }

  function setLang(lang) {
    if (LANGS.indexOf(lang) === -1) lang = DEFAULT_LANG;
    current = lang;
    document.documentElement.lang = lang;

    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      // le parti fra **asterischi** in grassetto; sempre come testo, mai HTML
      el.textContent = "";
      t(el.dataset.i18n).split("**").forEach(function (part, i) {
        if (!part) return;
        var node = document.createTextNode(part);
        if (i % 2) { var strong = document.createElement("strong"); strong.appendChild(node); node = strong; }
        el.appendChild(node);
      });
    });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (el) { el.alt = t(el.dataset.i18nAlt); });
    document.querySelectorAll("[data-i18n-href]").forEach(function (el) { el.href = t(el.dataset.i18nHref); });
    document.querySelectorAll(".langs button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
    });
    try { localStorage.setItem("lang", lang); } catch (e) {}

    renderHearts();
    render();
  }

  // Grazie per i cuori ricevuti dalla pagina principale: il totale vero arriva dallo script (si legge soltanto,
  // anche in prova); finché non arriva, o se non arriva, la frase resta senza numero.
  var hearts = 0;

  function renderHearts() {
    if (hearts > 1) $("hearts-thanks").textContent = fill(t("heartsThanksCount"), { n: hearts.toLocaleString(current) });
  }

  if (CFG.endpoint) {
    fetch(CFG.endpoint + "?action=hearts")
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && typeof res.hearts === "number") { hearts = res.hearts; renderHearts(); }
      })
      .catch(function () {});
  }

  // La scelta manuale vale solo per questa visita: alla visita successiva
  // il codice dell'invito torna a decidere la lingua.
  var langClicked = false;

  function langChosenByUser() {
    return langClicked || !!new URLSearchParams(location.search).get("lang");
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

  try { localStorage.removeItem("langChosen"); } catch (e) {} // residuo delle versioni precedenti

  document.querySelectorAll(".langs button").forEach(function (b) {
    b.addEventListener("click", function () {
      langClicked = true;
      setLang(b.dataset.lang);
    });
  });

  /* =========================================================
     Collegamento ai dati: Google Sheet oppure modalità di prova
     ========================================================= */

  function normalizeCode(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }

  function remoteApi(url) {
    // Google spegne lo script dopo qualche minuto di inattività e la riaccensione
    // può richiedere 5–10 secondi: una richiesta "sveglia" in anticipo (al massimo
    // una ogni 3 minuti) fa sì che, quando l'invitato preme il pulsante, sia già pronto.
    var lastWarm = 0;
    return {
      warm: function () {
        if (Date.now() - lastWarm < 180000) return;
        lastWarm = Date.now();
        fetch(url).catch(function () {});
      },
      lookup: function (code) {
        return fetch(url + "?action=lookup&code=" + encodeURIComponent(code)).then(function (r) { return r.json(); });
      },
      save: function (payload) {
        // niente header Content-Type: così il browser non fa la richiesta "preflight",
        // che Google Apps Script non supporta
        return fetch(url, { method: "POST", body: JSON.stringify(payload) }).then(function (r) { return r.json(); });
      },
      message: function (payload) { return this.save(payload); }
    };
  }

  // modalità di prova (js/prova.js): si legge soltanto, le risposte restano in questo browser

  function demoApi() {
    var memory = {};
    function load() {
      try { return JSON.parse(localStorage.getItem("demoAnswers") || "{}"); } catch (e) { return memory; }
    }
    function store(all) {
      memory = all;
      try { localStorage.setItem("demoAnswers", JSON.stringify(all)); } catch (e) {}
    }
    var guest = null; // l'ultimo invito aperto, finto o vero
    function later(value) { return new Promise(function (res) { setTimeout(function () { res(value); }, 350); }); }
    return {
      lookup: function (code) {
        return window.PROVA.lookup(code).then(function (res) {
          if (!res.ok) return res;
          guest = res.guest;
          res.previous = load()[guest.code] || res.previous;
          return res;
        });
      },
      save: function (payload) {
        var g = guest;
        var all = load();
        var now = new Date().toISOString();
        all[g.code] = { updatedAt: now, people: payload.people };
        store(all);
        return later({ ok: true, updatedAt: now, mail: g.needsEmail && !payload.email ? "none" : "sent" });
      },
      message: function () { return later({ ok: true }); } // in prova non parte niente
    };
  }

  var isDemo = window.PROVA.active;
  // codice ricordato su questo dispositivo (stessa chiave del benvenuto; in prova una chiave a parte)
  var STORE_KEY = isDemo ? "guestCodeProva" : "guestCode";
  function savedCode() {
    try { var s = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); return (s && s.code) || ""; } catch (e) { return ""; }
  }
  // i nomi ricordati, per dare subito del tu o del voi mentre arriva l'invito
  function savedNames() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "null").names || []; } catch (e) { return []; }
  }
  var api = isDemo ? demoApi() : remoteApi(CFG.endpoint);
  if (api.warm) {
    api.warm();
    // mentre l'invitato compila (anche a lungo), lo script resta sveglio
    ["code-form", "rsvp-form", "message-form"].forEach(function (id) {
      ["focusin", "click"].forEach(function (ev) { $(id).addEventListener(ev, api.warm); });
    });
  }

  /* =========================================================
     RSVP
     ========================================================= */

  // Gli eventi, nell'ordine del modulo. id = nome breve usato negli ID della pagina; field = nome nel foglio e nelle richieste
  var EVENTS = [
    { id: "sun", field: "sunday", step: 1, question: "q1", recap: "recapSun" },
    { id: "mon", field: "monday", step: 2, question: "q2", recap: "recapMon" },
    { id: "ape", field: "aperitif", step: 2, question: "q3", recap: "recapApe" },
    { id: "boat", field: "boat", step: 3, question: "q4", recap: "recapBoat", yes: "boatYes", no: "boatNo" }
  ];
  var CHECK = window.contactCheck; // js/contatti.js: gli stessi controlli della save the date
  var EMAIL = CHECK.EMAIL;
  var DIETS = [["none", "dietNone"], ["vegetarian", "dietVegetarian"], ["vegan", "dietVegan"]];

  var state = {
    guest: null,      // { code, names[], children[], plusOne, needsEmail, lang }
    answered: false,  // ha già risposto a tutto: il pulsante in alto porta alle risposte
    closed: false,    // passata la data limite: si guarda ma non si cambia
    previous: null,   // risposte già date
    people: [],       // { name, child, sun, mon, ape, boat (true/false/null), diet, allergies }
    // accompagnatore (+1), solo se l'invito lo prevede: si aggiunge nel primo evento a cui viene
    // l'invitato (plusHome) e da lì in poi risponde con la sua riga, come tutti
    plus: null,       // { on, name, mon, ape, boat (true/false/null), diet, allergies }
    fresh: false,     // risposte appena mandate (grazie) oppure date in passato (riepilogo)
    mail: "",         // esito della mail di conferma: "sent" | "pending" | "none"
    step: "code"      // "code" | "part1" | "part2" | "part3" | "thanks"
  };

  var panel = $("rsvp-panel");
  var stepCode = $("step-code");
  var codeForm = $("code-form");
  var codeInput = $("code");
  var codeErr = $("code-error");
  var codeBtn = $("code-btn");
  var form = $("rsvp-form");
  var thanks = $("thanks");

  function showError(el, key) {
    el.dataset.i18n = key;
    el.textContent = t(key);
    el.hidden = false;
  }

  // Mostra "Un attimo…" se la risposta tarda più di 1,5 secondi; restituisce la funzione per nasconderlo
  function slowNote(el) {
    var timer = setTimeout(function () { el.hidden = false; }, 1500);
    return function () { clearTimeout(timer); el.hidden = true; };
  }

  function setBusy(btn, busy, key) {
    btn.disabled = busy;
    btn.dataset.i18n = key;
    btn.textContent = t(key);
  }

  // un elemento con testo semplice: i nomi non vengono mai interpretati come HTML
  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  // come make, ma il testo viene da i18n e si aggiorna cambiando lingua
  function makeText(tag, className, key) {
    var el = make(tag, className, t(key));
    el.dataset.i18n = key;
    return el;
  }

  function count() { return state.people.length; }
  function allNames() { return state.people.map(function (p) { return p.name; }); }

  function listNames(names) {
    try {
      return new Intl.ListFormat(current, { style: "long", type: "conjunction" }).format(names);
    } catch (e) {
      return names.join(", ");
    }
  }

  function formatDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString(current, { day: "numeric", month: "long", year: "numeric" });
    } catch (e) { return iso.slice(0, 10); }
  }

  /* ---------- Passo 1: codice ---------- */

  codeForm.addEventListener("submit", function (e) {
    e.preventDefault();
    checkCode(codeInput.value);
  });
  codeInput.addEventListener("input", function () { codeErr.hidden = true; });

  function checkCode(raw) {
    var code = String(raw || "").trim();
    if (!code) { showError(codeErr, "errCodeEmpty"); codeInput.focus(); return; }
    codeErr.hidden = true;
    setBusy(codeBtn, true, "codeChecking");
    var hideWait = slowNote($("code-wait"));

    api.lookup(code)
      .then(function (res) {
        if (res && res.ok) { openGuest(res); return; }
        showError(codeErr, res && res.error === "busy" ? "errBusy" : "errCodeWrong");
        codeInput.focus({ preventScroll: true });
      })
      .catch(function () { showError(codeErr, "errNetwork"); })
      .then(function () { hideWait(); setBusy(codeBtn, false, "codeBtn"); });
  }

  // «Dove dormire»: gli hotel arrivano con la risposta al codice, mai dai file del sito.
  // Restano in questa scheda del browser, così dove-dormire.html si apre senza un'altra attesa.
  var stayMap = null;
  function showHotels(code, hotels) {
    hotels = hotels || [];
    try { sessionStorage.setItem("hotels", JSON.stringify({ code: code, hotels: hotels })); } catch (e) {}
    $("stay-soon").hidden = hotels.length > 0;
    $("stay-map-link").hidden = !hotels.length;
    if (!hotels.length) return;
    $("stay-map-link").href = "dove-dormire.html?code=" + encodeURIComponent(code);
    if (!stayMap) stayMap = window.hotelMap($("stay-map"), {});
    stayMap.setHotels(hotels);
  }

  function openGuest(res) {
    var guest = res.guest;
    showHotels(guest.code, res.hotels);
    document.querySelectorAll("[data-photos]").forEach(function (a) { a.href = "foto.html?code=" + encodeURIComponent(guest.code); });
    state.guest = guest;
    state.closed = !!res.closed;
    state.previous = res.previous || null;
    state.fresh = false;
    state.mail = "";
    var person = function (child) {
      return function (name) {
        return { name: name, child: child, sun: null, mon: null, ape: null, boat: null, diet: "none", allergies: "" };
      };
    };
    state.people = guest.names.map(person(false)).concat((guest.children || []).map(person(true)));
    state.plus = { on: false, name: "", mon: null, ape: null, boat: null, diet: "none", allergies: "" };
    var complete = fillFromPrevious();
    state.answered = complete;

    $("website").value = "";
    $("email").value = "";
    buildForm();
    hideErrors();

    // Lingua dell'invito, se l'ospite non ne ha scelta una; in ogni caso si riscrivono i testi, con il tu o il voi giusto
    setLang(!langChosenByUser() && guest.lang ? guest.lang : current);

    // il dispositivo si ricorda il codice (come il benvenuto)
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ code: guest.code, names: allNames() })); } catch (e) {}

    // aprendo la pagina si resta in cima (le informazioni vengono prima); col pulsante si va all'RSVP.
    // Chi ha già risposto vede le sue risposte; dopo la data limite il modulo non si apre più.
    var auto = state.auto;
    state.auto = false;
    if (complete || state.closed) go("thanks", auto ? null : $("thanks-title"), auto);
    else go("part1", auto ? null : $("hello"), auto);
  }

  // Riporta nel modulo le risposte già date. true se ci sono tutte (persone ed eventi)
  function fillFromPrevious() {
    var given = (state.previous && state.previous.people) || [];
    var complete = given.length > 0;
    state.people.forEach(function (p) {
      var old = given.filter(function (x) { return !x.plusOne && !!x.child === p.child && x.name === p.name; })[0];
      if (!old) { complete = false; return; }
      EVENTS.forEach(function (ev) {
        p[ev.id] = typeof old[ev.field] === "boolean" ? old[ev.field] : null;
        if (p[ev.id] === null) complete = false;
      });
      p.diet = old.diet || "none";
      p.allergies = old.allergies || "";
    });
    var plus = given.filter(function (x) { return x.plusOne; })[0];
    if (plus && state.guest.plusOne) {
      state.plus.on = true;
      state.plus.name = plus.name;
      state.plus.diet = plus.diet || "none";
      state.plus.allergies = plus.allergies || "";
      EVENTS.forEach(function (ev) { state.plus[ev.id] = typeof plus[ev.field] === "boolean" ? plus[ev.field] : null; });
    }
    return complete;
  }

  /* ---------- Chi viene a cosa ---------- */

  // viene ad almeno uno dei tre eventi (la barca si chiede solo a chi viene)
  function comes(p) { return p.sun === true || p.mon === true || p.ape === true; }
  function anyoneComes() { return state.people.some(comes); }
  function hostComes(id) { return state.people.some(function (p) { return !p.child && p[id] === true; }); }
  // la casella "Porto un accompagnatore" sta nel primo evento a cui viene l'invitato
  function plusHome() {
    if (!state.guest.plusOne) return "";
    var first = EVENTS.filter(function (ev) { return ev.id !== "boat" && hostComes(ev.id); })[0];
    return first ? first.id : "";
  }
  // la riga sì/no del +1: negli eventi dopo quello in cui è stato aggiunto (lì la casella vale già come sì)
  function plusHasRow(id) {
    var ids = EVENTS.map(function (ev) { return ev.id; });
    var home = plusHome();
    return state.plus.on && !!home && ids.indexOf(id) > ids.indexOf(home);
  }
  function plusComes(id) {
    return state.plus.on && (plusHome() === id || (plusHasRow(id) && state.plus[id] === true));
  }

  /* ---------- Costruzione del modulo ---------- */

  function buildForm() {
    EVENTS.forEach(function (ev) {
      var box = $("rows-" + ev.id);
      box.textContent = "";
      state.people.forEach(function (p, i) { box.appendChild(makeRow(ev, p, i)); });
      if (state.guest.plusOne && ev.id !== "sun") box.appendChild(makeRow(ev, state.plus, "plus"));
      buildPlus(ev);
    });
    ["sun", "sat"].forEach(function (where) {
      $("food-" + where).textContent = "";
      $("food-" + where).dataset.who = "";
    });
  }

  // Scelta con pulsanti (radio): options = [[valore, chiave del testo], …]
  function makeChoice(name, labelId, options, selected, onPick) {
    var group = make("div", "choice");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", labelId);
    options.forEach(function (o) {
      var opt = make("label");
      var input = make("input");
      input.type = "radio";
      input.name = name;
      input.value = o[0];
      input.checked = selected === o[0];
      input.addEventListener("change", function () { onPick(o[0]); render(); });
      opt.appendChild(input);
      opt.appendChild(makeText("span", "", o[1]));
      group.appendChild(opt);
    });
    return group;
  }

  function makeRow(ev, p, i) {
    var row = make("div", "person");
    row.id = ev.id + "-row-" + i;
    var label = make("span", "person-name", p.name);
    label.id = ev.id + "-name-" + i;
    row.appendChild(label);
    row.appendChild(makeChoice(ev.id + "-" + i, label.id, [["yes", ev.yes || "yesOpt"], ["no", ev.no || "noOpt"]],
      p[ev.id] === null ? "" : p[ev.id] ? "yes" : "no",
      function (value) {
        p[ev.id] = value === "yes";
        $("err-" + ev.step).hidden = true;
      }));
    // messaggio per questa persona, riempito da render()
    var feedback = make("p", "feedback");
    feedback.id = ev.id + "-fb-" + i;
    feedback.setAttribute("role", "status");
    feedback.hidden = true;
    row.appendChild(feedback);
    return row;
  }

  function makeCheck(id, checked, onChange) {
    var label = make("label", "check");
    var input = make("input");
    input.type = "checkbox";
    input.id = id;
    input.checked = checked;
    input.addEventListener("change", function () { onChange(input.checked); render(); });
    label.appendChild(input);
    var text = make("span");
    text.id = id + "-text";
    label.appendChild(text);
    return label;
  }

  // Casella "Porto un accompagnatore" con il nome (si vede solo in plusHome)
  function buildPlus(ev) {
    var box = $("plus-" + ev.id);
    box.textContent = "";
    if (!state.guest.plusOne || ev.id === "boat") return;
    var home = make("div", "plus");
    home.id = "plus-home-" + ev.id;
    home.appendChild(makeCheck("plus-on-" + ev.id, state.plus.on, function (on) {
      state.plus.on = on;
      render();
      if (on) $("plus-name-" + ev.id).focus();
    }));
    var field = make("div", "field");
    field.id = "plus-field-" + ev.id;
    var label = makeText("label", "", "plusNameLabel");
    label.htmlFor = "plus-name-" + ev.id;
    var input = make("input");
    input.type = "text";
    input.id = "plus-name-" + ev.id;
    input.maxLength = 100;
    input.autocomplete = "off";
    input.setAttribute("aria-describedby", "err-plus-" + ev.id);
    input.addEventListener("input", function () {
      state.plus.name = input.value;
      $("err-plus-" + ev.id).hidden = true;
      render();
    });
    var error = makeText("div", "error", "errPlusName");
    error.id = "err-plus-" + ev.id;
    error.setAttribute("role", "alert");
    error.hidden = true;
    [label, input, error].forEach(function (el) { field.appendChild(el); });
    home.appendChild(field);
    box.appendChild(home);
  }

  function plusLabel() { return state.plus.name.trim() || t("plusSomeone"); }

  function renderPlus() {
    var home = plusHome();
    EVENTS.forEach(function (ev) {
      $("plus-" + ev.id).hidden = ev.id !== home;
      if (!state.guest.plusOne) return;
      if (ev.id !== "sun") {
        $(ev.id + "-row-plus").hidden = !plusHasRow(ev.id);
        $(ev.id + "-name-plus").textContent = plusLabel();
      }
      if (ev.id === "boat") return;
      $("plus-on-" + ev.id).checked = state.plus.on;
      $("plus-on-" + ev.id + "-text").textContent = t("plusLabel");
      $("plus-field-" + ev.id).hidden = !state.plus.on;
      var input = $("plus-name-" + ev.id);
      if (input.value !== state.plus.name) input.value = state.plus.name;
    });
  }

  // Esigenze alimentari e allergie: domenica per chi viene domenica, sabato solo per gli altri.
  // Le schede si ricostruiscono solo se cambia chi mangia, così chi sta scrivendo non perde il cursore.
  function renderFood() {
    var everyone = state.people.map(function (p, i) {
      return { data: p, id: String(i), sun: p.sun === true, sat: p.mon === true || p.ape === true };
    });
    everyone.push({ data: state.plus, id: "plus", sun: plusComes("sun"), sat: plusComes("mon") || plusComes("ape") });
    ["sun", "sat"].forEach(function (where) {
      var box = $("food-" + where);
      var eaters = everyone.filter(function (x) { return where === "sun" ? x.sun : x.sat && !x.sun; });
      var who = eaters.map(function (x) { return x.id; }).join(",");
      box.hidden = !eaters.length;
      if (box.dataset.who !== who) {
        box.dataset.who = who;
        box.textContent = "";
        if (eaters.length) box.appendChild(makeText("h4", "", "foodTitle"));
        eaters.forEach(function (x) { box.appendChild(makeFoodCard(x)); });
      }
      eaters.forEach(function (x) {
        $("food-name-" + x.id).textContent = x.id === "plus" ? plusLabel() : x.data.name;
        $("allergies-" + x.id).placeholder = t("allergiesHint");
      });
    });
  }

  function makeFoodCard(x) {
    var card = make("div", "food-card");
    var name = make("span", "person-name");
    name.id = "food-name-" + x.id;
    var dietLabel = makeText("span", "group-label", "dietLabel");
    dietLabel.id = "diet-label-" + x.id;
    var diet = makeChoice("diet-" + x.id, name.id + " " + dietLabel.id, DIETS, x.data.diet, function (value) { x.data.diet = value; });
    var field = make("div", "field");
    var label = makeText("label", "", "allergiesLabel");
    label.htmlFor = "allergies-" + x.id;
    var input = make("input");
    input.type = "text";
    input.id = "allergies-" + x.id;
    input.maxLength = 300;
    input.autocomplete = "off";
    input.value = x.data.allergies;
    input.addEventListener("input", function () { x.data.allergies = input.value; });
    field.appendChild(label);
    field.appendChild(input);
    [name, dietLabel, diet, field].forEach(function (el) { card.appendChild(el); });
    return card;
  }

  /* ---------- Controlli e navigazione tra i passi ---------- */

  function hideErrors() {
    form.querySelectorAll(".error").forEach(function (el) { el.hidden = true; });
  }

  // true se la parte è completa; altrimenti mostra l'errore
  function stepOk(step) {
    var ids = EVENTS.filter(function (ev) { return ev.step === step; }).map(function (ev) { return ev.id; });
    var missing = state.people.some(function (p) {
      if (step === 3 && !comes(p)) return false;
      return ids.some(function (id) { return p[id] === null; });
    }) || ids.some(function (id) { return plusHasRow(id) && state.plus[id] === null; });
    if (missing) { $("err-" + step).hidden = false; return false; }
    var home = plusHome();
    if (state.plus.on && ids.indexOf(home) > -1 && !state.plus.name.trim()) {
      $("err-plus-" + home).hidden = false;
      $("plus-name-" + home).focus();
      return false;
    }
    return true;
  }

  function go(step, focusEl, stay) {
    state.step = step;
    stepCode.hidden = step !== "code";
    form.hidden = step.indexOf("part") !== 0;
    ["part1", "part2", "part3"].forEach(function (id) { $(id).hidden = step !== id; });
    thanks.hidden = step !== "thanks";
    render();
    if (!stay) panel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    if (focusEl) focusEl.focus({ preventScroll: true });
  }

  $("next-1").addEventListener("click", function () { if (stepOk(1)) go("part2", $("part2-label")); });
  $("next-2").addEventListener("click", function () { if (stepOk(2)) go("part3", $("part3-label")); });
  $("back-2").addEventListener("click", function () { go("part1"); });
  $("back-3").addEventListener("click", function () { go("part2"); });

  ["not-me", "not-me-2"].forEach(function (id) {
    $(id).addEventListener("click", function () {
      // un altro codice: il dispositivo dimentica questo e si torna al benvenuto
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      location.href = "benvenuto.html";
    });
  });

  $("edit-btn").addEventListener("click", function () { hideErrors(); go("part1", $("hello")); });
  $("email").addEventListener("input", function () { $("err-email").hidden = true; });

  /* ---------- Invio ---------- */

  function answers() {
    var people = state.people.map(function (p) {
      var eats = comes(p);
      var out = {
        name: p.name, sunday: p.sun, monday: p.mon, aperitif: p.ape, boat: eats && p.boat === true,
        diet: eats ? p.diet : "", allergies: eats ? p.allergies.trim() : ""
      };
      if (p.child) out.child = true;
      return out;
    });
    var plus = { name: state.plus.name.trim(), diet: state.plus.diet, allergies: state.plus.allergies.trim(), plusOne: true };
    EVENTS.forEach(function (ev) { plus[ev.field] = plusComes(ev.id); });
    if (state.guest.plusOne && (plus.sunday || plus.monday || plus.aperitif)) people.push(plus);
    return people;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    // Invio da tastiera in un campo: vale come "Avanti" finché non si è all'ultima parte
    if (state.step === "part1") { $("next-1").click(); return; }
    if (state.step === "part2" && anyoneComes()) { $("next-2").click(); return; }
    if ($("send-3").disabled) return;
    hideErrors();
    if (!stepOk(1)) { go("part1"); return; }
    if (!stepOk(2)) { go("part2"); return; }
    if (!stepOk(3)) return;

    var email = !$("email-box").hidden && anyoneComes() ? $("email").value.trim() : "";
    if (email && !EMAIL.test(email)) {
      $("err-email").hidden = false;
      $("email").focus();
      return;
    }
    var payload = { code: state.guest.code, lang: current, website: $("website").value, email: email, people: answers() };

    var buttons = [$("send-2"), $("send-3")];
    buttons.forEach(function (b) { setBusy(b, true, "sending"); });
    var hideWait = slowNote($("send-wait"));

    api.save(payload)
      .then(function (res) {
        if (res && res.ok) {
          state.previous = { updatedAt: res.updatedAt, people: payload.people };
          state.fresh = true;
          state.answered = true;
          state.mail = res.mail || "";
          if (email) state.guest.needsEmail = state.guest.needsContact = false;
          go("thanks", $("thanks-title"));
          return;
        }
        showError($("send-error"), res && res.error === "closed" ? "errClosed" : "errSend");
      })
      .catch(function () { showError($("send-error"), "errNetwork"); })
      .then(function () { hideWait(); buttons.forEach(function (b) { setBusy(b, false, "send"); }); });
  });

  /* ---------- Testi che dipendono dall'invito e dalle risposte ---------- */

  function showFeedback(id, key) {
    $(id).hidden = !key;
    $(id).textContent = key ? t(key) : "";
  }

  function saturdayMessage(sun, mon, ape) {
    if (sun === null || mon === null || ape === null) return null;
    return sun && (mon || ape) ? "msgBoth" : sun ? "msgSundayOnly" : mon || ape ? "msgMondayOnly" : "msgNone";
  }

  function render() {
    if (!state.guest) return;
    var n = count();

    $("cta").textContent = t(state.answered ? "ctaAnswered" : "cta", n);
    $("hello").textContent = fill(t("hello"), { names: listNames(allNames()) });
    $("hello-sub").textContent = t("helloSub", n);
    var already = $("already");
    already.hidden = !(state.previous && state.previous.updatedAt);
    if (!already.hidden) already.textContent = fill(t("already", n), { date: formatDate(state.previous.updatedAt) });

    EVENTS.forEach(function (ev) { $("q-" + ev.id).textContent = t(ev.question, n + (plusHasRow(ev.id) ? 1 : 0)); });

    state.people.forEach(function (p, i) {
      // domenica: "Evviva!" oppure "Ci dispiace… 🤌🏼"
      showFeedback("sun-fb-" + i, p.sun === null ? null : p.sun ? "sunYes" : "sunNo");
      // sabato, quando ha risposto a civile e apericena: messaggio secondo la combinazione con domenica
      showFeedback("ape-fb-" + i, saturdayMessage(p.sun, p.mon, p.ape));
      $("boat-row-" + i).hidden = !comes(p);
    });

    if (state.guest.plusOne) {
      showFeedback("ape-fb-plus", saturdayMessage(plusComes("sun"), plusHome() === "mon" ? true : state.plus.mon, state.plus.ape));
    }

    renderPlus();
    renderFood();

    // se non viene nessuno, si invia già dalla Parte 2
    var somebody = anyoneComes() || state.people.some(function (p) { return p.sun === null || p.mon === null || p.ape === null; });
    $("next-2").hidden = !somebody;
    $("send-2").hidden = somebody;
    $("email-box").hidden = !state.guest.needsEmail;
    messageBoxes();

    renderThanks(n);
  }

  /* ---------- Grazie e riepilogo ---------- */

  function renderThanks(n) {
    var given = (state.previous && state.previous.people) || [];
    var coming = given.some(function (p) { return p.sunday || p.monday || p.aperitif; });
    $("thanks-title").textContent = state.fresh ? t("thanksTitle", n) : given.length ? t("recapTitle", n) : t("closedTitle");
    var body = state.fresh ? t(coming ? "thanksBody" : "thanksBodyNone", n)
      : given.length && !state.closed ? fill(t("recapBody", n), { date: formatDate(state.previous.updatedAt) }) : "";
    $("thanks-body").textContent = body;
    $("thanks-body").hidden = !body;
    var mailKey = state.fresh ? { sent: "mailSent", pending: "mailPending" }[state.mail] : "";
    $("thanks-mail").hidden = !mailKey;
    $("thanks-mail").textContent = mailKey ? t(mailKey) : "";
    $("closed-note").hidden = !state.closed;
    $("edit-btn").hidden = state.closed;
    $("thanks-figure").hidden = !state.fresh;

    var recap = $("recap");
    recap.hidden = !given.length;
    recap.textContent = "";
    given.forEach(function (p) {
      var card = make("article");
      card.appendChild(make("h3", "", p.name + (p.plusOne ? " (+1)" : "")));
      var list = make("dl");
      var line = function (label, value) {
        var row = make("div");
        row.appendChild(make("dt", "", label));
        row.appendChild(make("dd", "", value));
        list.appendChild(row);
      };
      EVENTS.forEach(function (ev) {
        var v = p[ev.field];
        line(t(ev.recap), typeof v !== "boolean" ? "—" : v ? t(ev.yes || "yes") : t(ev.no || "no"));
      });
      var diet = DIETS.filter(function (d) { return d[0] === p.diet; })[0];
      if (diet) line(t("dietLabel"), t(diet[1]));
      if (p.allergies) line(t("allergies"), p.allergies);
      card.appendChild(list);
      recap.appendChild(card);
    });
  }

  /* =========================================================
     Contatti: un messaggio che arriva per mail ad Alice e Max
     ========================================================= */

  // Si chiede solo quello che manca: niente email né cellulare → avviso, e ne serve almeno uno;
  // manca solo l'email → casella facoltativa.
  function messageBoxes() {
    var none = !!state.guest.needsContact;
    $("message-missing").hidden = !none;
    $("message-phone-box").hidden = !none;
    $("message-email-box").hidden = !state.guest.needsEmail;
    $("message-email-box").querySelector("label").textContent = t(none ? "messageMailLabel" : "messageEmailLabel");
    // il prefisso segue la lingua, finché l'ospite non lo sceglie o non scrive il numero
    if (!ccTouched && !$("message-phone").value.trim()) $("message-cc").value = CHECK.startCountry(current);
  }

  var ccTouched = false;
  CHECK.fillPrefixes($("message-cc"));

  function fieldError(id, key) {
    if (key) { showError($(id + "-error"), key); $(id).setAttribute("aria-invalid", "true"); }
    else { $(id + "-error").hidden = true; $(id).removeAttribute("aria-invalid"); }
    return !key;
  }

  // vuoto va bene: se serve almeno un contatto lo si dice all'invio
  function checkMessageEmail() {
    var v = $("message-email").value.trim();
    return fieldError("message-email", !v || EMAIL.test(v) ? null : "errEmail");
  }
  // restituisce il numero "+39333…", "" se è vuoto, null se è sbagliato
  function checkMessagePhone() {
    var r = CHECK.parsePhone($("message-phone").value, $("message-cc").value);
    if (r.country) { $("message-cc").value = r.country; ccTouched = true; }
    fieldError("message-phone", r.error || null);
    return r.error ? null : r.value || "";
  }
  $("message-email").addEventListener("blur", checkMessageEmail);
  $("message-phone").addEventListener("blur", checkMessagePhone);
  $("message-cc").addEventListener("change", function () { ccTouched = true; checkMessagePhone(); });

  $("message-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("message-text").value.trim();
    var email = state.guest && state.guest.needsEmail ? $("message-email").value.trim() : "";
    var none = !!(state.guest && state.guest.needsContact);
    if (!state.guest || $("message-send").disabled) return;
    var emailOk = !email || checkMessageEmail();
    var phone = none ? checkMessagePhone() : "";
    $("message-error").hidden = true;
    $("message-done").hidden = true;
    if (!text) { showError($("message-error"), "errMessage"); $("message-text").focus(); return; }
    if (!emailOk) { $("message-email").focus(); return; }
    if (phone === null) { $("message-phone").focus(); return; }
    if (none && !email && !phone) { showError($("message-error"), "errContact"); $("message-email").focus(); return; }

    setBusy($("message-send"), true, "sending");
    var hideWait = slowNote($("message-wait"));
    api.message({ action: "message", code: state.guest.code, lang: current, website: $("message-website").value, email: email, phone: phone, message: text })
      .then(function (res) {
        if (res && res.ok) {
          $("message-text").value = "";
          // il contatto ora è nel foglio: non si chiede più
          if (email || phone) state.guest.needsContact = false;
          if (email) state.guest.needsEmail = false;
          render();
          showError($("message-done"), isDemo ? "messageProva" : "messageSent");
          return;
        }
        // il testo resta nella casella, così non va perso
        showError($("message-error"), res && res.error === "limit" ? "errMessageLimit" : "errMessageSend");
      })
      .catch(function () { showError($("message-error"), "errNetwork"); })
      .then(function () { hideWait(); setBusy($("message-send"), false, "messageSend"); });
  });
  ["message-text", "message-email", "message-phone"].forEach(function (id) {
    $(id).addEventListener("input", function () {
      $("message-error").hidden = true;
      $("message-done").hidden = true;
      if (id !== "message-text") fieldError(id, null);
    });
  });

  /* =========================================================
     Menu: la voce della sezione che si sta guardando
     ========================================================= */

  var menu = document.querySelector(".site-nav");
  var bar = document.querySelector(".site-bar");
  var menuLinks = [].slice.call(menu.querySelectorAll("a"));
  var menuWaiting = false;

  function markMenu() {
    menuWaiting = false;
    // la sezione che passa a un terzo dello schermo; in fondo alla pagina, sempre l'ultima
    var line = bar.offsetHeight + (window.innerHeight - bar.offsetHeight) / 3;
    var end = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    var now = null;
    menuLinks.forEach(function (a) {
      var top = document.querySelector(a.getAttribute("href")).getBoundingClientRect().top;
      if (top <= line || end) now = a; // «Programma» vale anche per il giorno prima, che sta fra #day e #rsvp
    });
    menuLinks.forEach(function (a) {
      if (a !== now) a.removeAttribute("aria-current");
      else if (!a.hasAttribute("aria-current")) {
        a.setAttribute("aria-current", "true");
        // sugli schermi stretti il menu scorre di lato: la voce attiva resta in vista
        menu.scrollLeft = a.offsetLeft - menu.offsetLeft - (menu.clientWidth - a.offsetWidth) / 2;
      }
    });
  }
  function menuSoon() {
    if (menuWaiting) return;
    menuWaiting = true;
    requestAnimationFrame(markMenu);
  }
  window.addEventListener("scroll", menuSoon, { passive: true });
  window.addEventListener("resize", menuSoon);

  /* =========================================================
     Avvio
     ========================================================= */

  if (isDemo) {
    var box = $("demo-codes");
    window.PROVA.guests.forEach(function (g) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = g.code;
      b.addEventListener("click", function () { codeInput.value = g.code; checkCode(g.code); });
      box.appendChild(b);
    });
    $("demo-note").hidden = false;
  }

  setLang(initialLang());

  // Area personale: ci si entra con il codice (?code=… dal benvenuto o dal link personale,
  // oppure quello ricordato su questo dispositivo). Senza codice si torna al benvenuto.
  var startCode = new URLSearchParams(location.search).get("code") || savedCode();
  if (startCode) {
    state.auto = true;
    codeInput.value = startCode;
    checkCode(startCode);
  } else {
    location.replace("benvenuto.html");
  }
})();
