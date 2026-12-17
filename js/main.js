/* =========================================================
   Logica del sito: cambio lingua + RSVP personalizzato

   Flusso RSVP (ricalca il modulo Tally originale):
   1. l'ospite inserisce il codice dell'invito (o arriva con ?code=…)
   2. Parte 1 – domenica (cerimonia simbolica + ricevimento): una risposta per persona;
      sotto ogni persona compare un messaggio ("Evviva!" oppure "Perché?? 🤌🏼")
   3. Parte 2 – matrimonio civile (sabato 18/9), solo se l'invito lo prevede;
      nel codice "mon"/"monday" vuol dire il civile (nome rimasto da quando era di lunedì)
      sotto ogni persona, un messaggio secondo la combinazione delle sue risposte
   4. pagina di ringraziamento con i simboli di Lerici
   ========================================================= */

(function () {
  "use strict";

  var T = window.TRANSLATIONS;
  var CFG = window.RSVP_CONFIG || {};
  var LANGS = ["it", "fr", "en"];
  var DEFAULT_LANG = "it";
  var current = DEFAULT_LANG;

  var $ = function (id) { return document.getElementById(id); };

  /* =========================================================
     Lingua
     ========================================================= */

  // t("q1", 1) usa "q1_one" se esiste (versione per una sola persona)
  function t(key, count) {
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

    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (el) { el.alt = t(el.dataset.i18nAlt); });
    document.querySelectorAll(".langs button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
    });
    try { localStorage.setItem("lang", lang); } catch (e) {}

    render();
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
      }
    };
  }

  // invitati finti e interruttore della modalità di prova: js/prova.js (?prova=basilico)
  var DEMO_GUESTS = window.PROVA.guests;

  function demoApi() {
    var memory = {};
    function load() {
      try { return JSON.parse(localStorage.getItem("demoAnswers") || "{}"); } catch (e) { return memory; }
    }
    function store(all) {
      memory = all;
      try { localStorage.setItem("demoAnswers", JSON.stringify(all)); } catch (e) {}
    }
    function find(code) {
      var n = normalizeCode(code);
      return DEMO_GUESTS.filter(function (g) { return normalizeCode(g.code) === n; })[0];
    }
    function later(value) { return new Promise(function (res) { setTimeout(function () { res(value); }, 350); }); }
    return {
      lookup: function (code) {
        var g = find(code);
        if (!g) return later({ ok: false, error: "not_found" });
        return later({ ok: true, guest: g, previous: load()[g.code] || null });
      },
      save: function (payload) {
        var g = find(payload.code);
        if (!g) return later({ ok: false, error: "not_found" });
        var all = load();
        var now = new Date().toISOString();
        all[g.code] = { updatedAt: now, people: payload.people };
        store(all);
        return later({ ok: true, updatedAt: now });
      }
    };
  }

  var isDemo = window.PROVA.active;
  // codice ricordato su questo dispositivo (stessa chiave del benvenuto; in prova una chiave a parte)
  var STORE_KEY = isDemo ? "guestCodeProva" : "guestCode";
  function savedCode() {
    try { var s = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); return (s && s.code) || ""; } catch (e) { return ""; }
  }
  var api = isDemo ? demoApi() : remoteApi(CFG.endpoint);
  if (api.warm) {
    api.warm();
    // mentre l'invitato compila (anche a lungo), lo script resta sveglio
    ["code-form", "rsvp-form"].forEach(function (id) {
      ["focusin", "click"].forEach(function (ev) { $(id).addEventListener(ev, api.warm); });
    });
  }

  /* =========================================================
     RSVP
     ========================================================= */

  var state = {
    guest: null,      // { code, names[], lang, civil }
    previous: null,   // risposte già date
    ans: [],          // per persona: { sun: true/false/null, mon: true/false/null }
    // accompagnatore (+1), solo per gli inviti con una persona:
    // where "sun" = segnato nella Parte 1 → viene domenica; per il civile risponde con la sua riga (mon)
    // where "mon" = segnato solo nella Parte 2 → viene solo al civile
    plus: { where: null, name: "", mon: null },
    step: "code"      // "code" | "part1" | "part2" | "thanks"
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

  function count() { return state.guest ? state.guest.names.length : 0; }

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
        var err = res && res.error;
        showError(codeErr, err === "busy" ? "errBusy" : err === "closed" ? "errClosed" : "errCodeWrong");
        codeInput.focus();
      })
      .catch(function () { showError(codeErr, "errNetwork"); })
      .then(function () { hideWait(); setBusy(codeBtn, false, "codeBtn"); });
  }

  function openGuest(res) {
    state.guest = res.guest;
    state.previous = res.previous || null;
    state.ans = res.guest.names.map(function () { return { sun: null, mon: null }; });
    state.plus = { where: null, name: "", mon: null };

    if (state.previous && state.previous.people) {
      state.previous.people.forEach(function (p) {
        if (p.plusOne) {
          if (p.sunday) state.plus = { where: "sun", name: p.name, mon: p.monday };
          else if (p.monday) state.plus = { where: "mon", name: p.name, mon: true };
          return;
        }
        var i = state.guest.names.indexOf(p.name);
        if (i > -1) state.ans[i] = { sun: p.sunday, mon: p.monday };
      });
    }
    if (!canBringPlus()) state.plus.where = null;
    $("website").value = "";

    buildAllRows();
    hideErrors();

    // Lingua dell'invito, se l'ospite non ne ha scelta una
    if (!langChosenByUser() && state.guest.lang && state.guest.lang !== current) setLang(state.guest.lang);

    // il dispositivo si ricorda il codice (come il benvenuto)
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ code: res.guest.code, names: res.guest.names })); } catch (e) {}

    // aprendo la pagina si resta in cima (le informazioni vengono prima); col pulsante si va all'RSVP
    if (state.auto) { state.auto = false; go("part1", null, true); }
    else go("part1", $("hello"));
  }

  /* ---------- Righe per persona ---------- */

  function canBringPlus() { return state.guest.names.length === 1; }

  function plusName() { return state.plus.name.trim() || t("plusDefault"); }

  function buildAllRows() {
    buildRows("rows-sun", "sun");
    buildRows("rows-mon", "mon");
    // il +1 segnato domenica risponde per il civile con la sua riga
    if (state.plus.where === "sun") {
      $("rows-mon").appendChild(makeRow("mon", state.ans.length, plusName(),
        function () { return state.plus.mon; },
        function (v) { state.plus.mon = v; }));
    }
    var where = state.plus.where;
    $("plus-box-sun").hidden = !canBringPlus();
    $("plus-box-mon").hidden = !canBringPlus() || where === "sun";
    ["sun", "mon"].forEach(function (part) {
      $("plus-on-" + part).checked = where === part;
      $("plus-fields-" + part).hidden = where !== part;
      $("plus-name-" + part).value = state.plus.name;
    });
  }

  function buildRows(containerId, part) {
    var box = $(containerId);
    box.textContent = "";
    state.guest.names.forEach(function (name, i) {
      box.appendChild(makeRow(part, i, name,
        function () { return state.ans[i][part]; },
        function (v) { state.ans[i][part] = v; }));
    });
  }

  function makeRow(part, i, name, get, set) {
    var row = document.createElement("div");
    row.className = "person";

    var label = document.createElement("span");
    label.className = "person-name";
    label.id = part + "-name-" + i;
    label.textContent = name; // textContent: i nomi non vengono mai interpretati come HTML

    var group = document.createElement("div");
    group.className = "choice";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", label.id);

    ["yes", "no"].forEach(function (value) {
      var opt = document.createElement("label");
      var input = document.createElement("input");
      input.type = "radio";
      input.name = part + "-" + i;
      input.value = value;
      input.checked = get() === (value === "yes");
      input.addEventListener("change", function () {
        set(value === "yes");
        $(part === "sun" ? "err-sun" : "err-mon").hidden = true;
        render();
      });
      var text = document.createElement("span");
      text.dataset.i18n = value === "yes" ? "yesOpt" : "noOpt";
      text.textContent = t(text.dataset.i18n);
      opt.appendChild(input);
      opt.appendChild(text);
      group.appendChild(opt);
    });

    // messaggio per questa persona, riempito da render()
    var feedback = document.createElement("p");
    feedback.className = "feedback";
    feedback.id = part + "-fb-" + i;
    feedback.setAttribute("role", "status");
    feedback.hidden = true;

    row.appendChild(label);
    row.appendChild(group);
    row.appendChild(feedback);
    return row;
  }

  /* ---------- +1 ---------- */

  ["sun", "mon"].forEach(function (part) {
    $("plus-on-" + part).addEventListener("change", function () {
      if (this.checked) {
        // segnato domenica: viene domenica; se era già segnato per il civile, resta sì anche al civile
        state.plus.mon = part === "sun" ? (state.plus.where === "mon" ? true : null) : true;
        state.plus.where = part;
      } else {
        state.plus.where = null;
      }
      $("err-plus-" + part).hidden = true;
      buildAllRows();
      render();
      if (this.checked) $("plus-name-" + part).focus();
    });

    $("plus-name-" + part).addEventListener("input", function () {
      state.plus.name = this.value;
      $("err-plus-" + part).hidden = true;
      render();
    });
  });

  // Il +1 si può segnare solo se l'invitato viene a quell'evento; prima il tick è chiaro e bloccato.
  // Se l'invitato passa a "no", il tick si toglie (il nome resta, nel caso ci ripensi).
  function syncPlus() {
    if (!canBringPlus()) return;
    var guest = state.ans[0];
    var changed = false;
    ["sun", "mon"].forEach(function (part) {
      var allowed = guest[part] === true;
      $("plus-on-" + part).disabled = !allowed;
      if (!allowed && state.plus.where === part) {
        state.plus.where = null;
        $("err-plus-" + part).hidden = true;
        changed = true;
      }
    });
    if (changed) buildAllRows();
  }

  // true (e mostra l'errore) se il +1 è segnato in questa parte ma manca il nome
  function plusNameMissing(part) {
    if (state.plus.where !== part || state.plus.name.trim()) return false;
    $("err-plus-" + part).hidden = false;
    $("plus-name-" + part).focus();
    return true;
  }

  function values(part) { return state.ans.map(function (a) { return a[part]; }); }
  function allAnswered(part) { return values(part).every(function (v) { return v !== null; }); }
  function any(part, v) { return values(part).some(function (x) { return x === v; }); }

  function hideErrors() {
    ["err-sun", "err-mon", "err-plus-sun", "err-plus-mon", "send-error"].forEach(function (id) { $(id).hidden = true; });
  }

  /* ---------- Navigazione tra i passi ---------- */

  function go(step, focusEl, stay) {
    state.step = step;
    stepCode.hidden = step !== "code";
    form.hidden = step !== "part1" && step !== "part2";
    $("part1").hidden = step !== "part1";
    $("part2").hidden = step !== "part2";
    thanks.hidden = step !== "thanks";
    render();
    if (!stay) panel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    if (focusEl) focusEl.focus({ preventScroll: true });
  }

  $("next-btn").addEventListener("click", function () {
    if (plusNameMissing("sun")) return;
    if (!allAnswered("sun")) { $("err-sun").hidden = false; return; }
    go("part2", $("q2"));
  });

  $("back-btn").addEventListener("click", function () { go("part1"); });

  $("not-me").addEventListener("click", function () {
    // un altro codice: il dispositivo dimentica questo e si torna al benvenuto
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    location.href = "benvenuto.html";
  });

  $("edit-btn").addEventListener("click", function () { go("part1", $("hello")); });

  /* ---------- Invio ---------- */

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    hideErrors();
    var civil = state.guest.civil;
    var where = state.plus.where;
    if (where === "sun" && !state.plus.name.trim()) { go("part1"); plusNameMissing("sun"); return; }
    if (!allAnswered("sun")) { go("part1"); $("err-sun").hidden = false; return; }
    if (civil && (!allAnswered("mon") || (where === "sun" && state.plus.mon === null))) { $("err-mon").hidden = false; return; }
    if (plusNameMissing("mon")) return;

    var people = state.guest.names.map(function (name, i) {
      return { name: name, sunday: state.ans[i].sun, monday: civil ? state.ans[i].mon : null };
    });
    if (where) {
      people.push({
        name: state.plus.name.trim(),
        sunday: where === "sun",
        monday: civil ? (where === "mon" || state.plus.mon) : null,
        plusOne: true
      });
    }
    var payload = { code: state.guest.code, lang: current, website: $("website").value, people: people };

    var buttons = [$("send-btn-1"), $("send-btn-2")];
    buttons.forEach(function (b) { setBusy(b, true, "sending"); });
    var hideWait = slowNote($("send-wait"));

    api.save(payload)
      .then(function (res) {
        if (res && res.ok) {
          state.previous = { updatedAt: res.updatedAt, people: payload.people };
          go("thanks", $("thanks-title"));
          return;
        }
        showError($("send-error"), res && res.error === "closed" ? "errClosed" : "errSend");
      })
      .catch(function () { showError($("send-error"), "errNetwork"); })
      .then(function () { hideWait(); buttons.forEach(function (b) { setBusy(b, false, "send"); }); });
  });

  /* ---------- Testi che dipendono dall'invito e dalle risposte ---------- */

  function showFeedback(el, key) {
    if (!el) return;
    el.hidden = !key;
    el.textContent = key ? t(key) : "";
  }

  function render() {
    if (!state.guest) return;
    var n = count();
    var civil = state.guest.civil;

    $("hello").textContent = fill(t("hello"), { names: listNames(state.guest.names) });
    $("hello-sub").textContent = t("helloSub", n);

    var already = $("already");
    already.hidden = !(state.previous && state.previous.updatedAt);
    if (!already.hidden) already.textContent = fill(t("already", n), { date: formatDate(state.previous.updatedAt) });

    syncPlus();

    $("q1").textContent = t("q1", n);
    // con il +1 segnato domenica, la domanda sul civile passa al plurale
    $("q2").textContent = t("q2", n + (state.plus.where === "sun" ? 1 : 0));

    // nome del +1 nella sua riga del civile, aggiornato se lo si cambia
    var plusLabel = $("mon-name-" + state.ans.length);
    if (plusLabel) plusLabel.textContent = plusName();

    // Messaggio sotto ogni persona, secondo la sua risposta
    state.ans.forEach(function (a, i) {
      // Parte 1: sì → "Evviva!", no → "Perché?? 🤌🏼"
      showFeedback($("sun-fb-" + i), a.sun === null ? null : a.sun ? "sunYes" : "sunNo");
      // Parte 2: combinazione di domenica e civile (come nel modulo Tally)
      var monKey = null;
      if (civil && a.mon !== null && a.sun !== null) {
        monKey = a.sun && a.mon ? "msgBoth" : a.sun ? "msgSundayOnly" : a.mon ? "msgMondayOnly" : "msgNone";
      }
      showFeedback($("mon-fb-" + i), monKey);
    });
    // il +1 segnato domenica viene domenica: "che bello" oppure "solo domenica"
    if (state.plus.where === "sun") {
      var pm = state.plus.mon;
      showFeedback($("mon-fb-" + state.ans.length), pm === null ? null : pm ? "msgBoth" : "msgSundayOnly");
    }

    // Parte 1: "Avanti" se c'è la Parte 2, altrimenti "Invia"
    $("next-btn").hidden = !civil;
    $("send-btn-1").hidden = civil;

    // Grazie
    var anyoneComing = any("sun", true) || any("mon", true);
    $("thanks-title").textContent = t("thanksTitle", n);
    $("thanks-body").textContent = t(anyoneComing ? "thanksBody" : "thanksBodyNone", n);
  }

  /* =========================================================
     Avvio
     ========================================================= */

  if (isDemo) {
    var box = $("demo-codes");
    DEMO_GUESTS.forEach(function (g) {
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
