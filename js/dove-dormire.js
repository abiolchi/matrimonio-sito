/* =========================================================
   Pagina «Dove dormire»: mappa ed elenco degli hotel.
   Come l'area personale: chiusa finché siteOpen è false (tranne in prova)
   e solo con un codice (?code=… o quello ricordato dal dispositivo).
   Gli hotel non sono nei file del sito: li manda lo script insieme alla risposta al codice.
   ========================================================= */

(function () {
  "use strict";

  if (window.PROVA.closed) return;

  var LANGS = ["it", "fr", "en"];
  var T = window.STAY_TRANSLATIONS;
  var params = new URLSearchParams(location.search);
  var $ = function (id) { return document.getElementById(id); };

  var saved = "", alone = false; // alone = invito per una persona sola: in italiano si dà del tu (chiavi _one)
  try {
    var s = JSON.parse(localStorage.getItem(window.PROVA.active ? "guestCodeProva" : "guestCode") || "null");
    saved = (s && s.code) || "";
    alone = !!(s && s.names && s.names.length === 1);
  } catch (e) {}
  var code = params.get("code") || saved;
  if (!code) { location.replace("benvenuto.html"); return; }

  window.PROVA.showBar();

  var lang = params.get("lang");
  try { lang = lang || localStorage.getItem("lang"); } catch (e) {}
  lang = lang || (navigator.language || "").slice(0, 2).toLowerCase();
  if (LANGS.indexOf(lang) === -1) lang = "it";

  function t(key, vars) {
    return ((alone && vars === undefined && T[lang][key + "_one"]) || T[lang][key]).replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // testo con parti in grassetto fra **asterischi** (nelle note); sempre come testo, mai HTML
  function bold(e, text) {
    text.split("**").forEach(function (part, i) { e.appendChild(i % 2 ? el("strong", "", part) : document.createTextNode(part)); });
    return e;
  }
  function euro(v) {
    return new Intl.NumberFormat({ it: "it-IT", fr: "fr-FR", en: "en-GB" }[lang],
      { style: "currency", currency: "EUR", minimumFractionDigits: v % 1 ? 2 : 0 }).format(v);
  }

  function cheapest(rooms) { return Math.min.apply(0, rooms.map(function (r) { return r.p; })); }
  function doubles(h) { // senza uso singola
    return h.rooms.filter(function (r) { return /doppia|matrimoniale/i.test(r.t.it) && !/singola/i.test(r.t.it); });
  }
  // Fascia dalla doppia meno cara: € ≤100, €€ ≤150, €€€ ≤200, €€€€ oltre
  function tier(h) {
    if (h.info) return Math.min(4, Math.max(0, Math.round(h.tier) || 0)); // prezzi pubblici, scritta a mano nel foglio; 0 = non si mostra
    var d = doubles(h), p = cheapest(d.length ? d : h.rooms);
    return p <= 100 ? 1 : p <= 150 ? 2 : p <= 200 ? 3 : 4;
  }
  // uno solo se è uguale per tutte le camere, altrimenti camera per camera (la media ingannerebbe chi viene in coppia)
  function discount(h) {
    var d = h.rooms.filter(function (r) { return r.was; }).map(function (r) {
      var x = (1 - r.p / r.was) * 100, n = Math.round(x) + "%";
      return { x: x, n: Math.abs(x - Math.round(x)) < 0.05 ? n : t("about", { n: n }), room: r.t[lang] };
    });
    if (!d.length) return t("discountIn"); // prezzo pieno non noto: le tariffe sono già quelle agevolate
    if (d.every(function (o) { return Math.abs(o.x - d[0].x) < 0.5; })) return d[0].n;
    return d.map(function (o) { return o.room + ": " + o.n; }).join("\n");
  }

  var hotels = [], status = "loading"; // "loading" | "ok" | "empty" | "error"
  var open = null; // hotel aperto nell'elenco
  var map = window.hotelMap($("map"), { live: true, tip: tip, onPick: function (id) {
    show(id);
    var row = $("hotel-" + id);
    row.querySelector("summary").focus({ preventScroll: true });
    row.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  } });

  function show(id) {
    open = id;
    hotels.forEach(function (h) { $("hotel-" + h.id).open = h.id === id; });
    map.select(id);
  }

  function price(h) { // a persona, in due nella doppia meno cara
    return doubles(h).length ? t("from", { p: euro(cheapest(doubles(h)) / 2) }) : "";
  }
  function place(h) { // zona e stelle; se le stelle non le sappiamo, non si scrive niente
    var area = el("span", "hotel-area", h.area);
    if (h.stars) {
      var stars = el("span", "stars", "★".repeat(h.stars));
      stars.setAttribute("role", "img");
      stars.setAttribute("aria-label", t("stars", { n: h.stars }));
      area.appendChild(stars);
    }
    return area;
  }
  // Il riquadro che compare sulla mappa passando sopra un punto, o toccandolo (allora c'è open: apre l'hotel nell'elenco)
  function tip(h, open) {
    var box = el("div");
    box.appendChild(el("strong", "", h.name));
    box.appendChild(place(h));
    box.appendChild(el("span", h.info ? "tip-rate" : "tip-rate green", t(h.info ? "tipNoRate" : "tipRate")));
    if (!h.info && price(h)) box.appendChild(el("b", "", price(h)));
    if (!h.info && h.until) box.appendChild(el("span", "", t("until", { d: h.until[lang] })));
    box.appendChild(el("span", "", t("car") + ": " + t("minutes", { n: h.car })));
    if (h.walk) box.appendChild(el("span", "", t("walk") + ": " + t("minutes", { n: h.walk })));
    if (open) {
      var more = el("button", "tip-open", t("tipOpen"));
      more.type = "button";
      more.addEventListener("click", open);
      box.appendChild(more);
    } else box.appendChild(el("small", "", t("tipMore")));
    return box;
  }

  function card(h) {
    var d = el("details", "hotel");
    d.id = "hotel-" + h.id;
    d.open = h.id === open;

    var sum = el("summary"), left = el("span", "hotel-main"), right = el("span", "hotel-price");
    left.appendChild(el("span", "hotel-name", h.name));
    left.appendChild(place(h));
    if (!h.info) left.appendChild(el("span", "hotel-until", h.until ? t("until", { d: h.until[lang] }) : t("untilTbd")));
    var n = tier(h);
    if (n) {
      var range = el("span", "tier");
      range.setAttribute("role", "img");
      range.setAttribute("aria-label", t("tier", { n: n }));
      range.appendChild(document.createTextNode("€".repeat(n)));
      range.appendChild(el("i", "", "€".repeat(4 - n)));
      right.appendChild(range);
      if (!h.info && price(h)) right.appendChild(el("span", "hotel-from", price(h)));
    }
    sum.appendChild(left); sum.appendChild(right);
    d.appendChild(sum);

    var body = el("div", "hotel-body"), rooms = el("ul", "rooms");
    h.rooms.forEach(function (r) {
      var li = el("li"), what = el("span", "", r.t[lang]), price = el("span", "room-price", euro(r.p));
      what.appendChild(el("small", "", t("perNight") + " · " + (r.same ? t("sameRooms") : t(r.n === 1 ? "reserved_one" : "reserved", { n: r.n }))));
      if (r.was) price.appendChild(el("small", "", t("insteadOf", { p: euro(r.was) })));
      li.appendChild(what); li.appendChild(price); rooms.appendChild(li);
    });
    if (!h.info) { // gli altri si prenotano dal loro sito
      body.appendChild(rooms);
      var book = el("div", "hotel-book");
      book.appendChild(el("h4", "", t("book")));
      book.appendChild(el("p", "", t("bookHow")));
      // email: un indirizzo, oppure una lista di indirizzi o { name, email }
      var ways = [].concat(h.email || []).map(function (m) { return ["mailto:", m.email || m, m.name]; });
      if (h.phone) ways.push(["tel:", h.phone]);
      ways.forEach(function (c) {
        if (c[2]) book.appendChild(el("span", "", c[2]));
        var a = el("a", "", c[1]);
        a.href = c[0] + (c[0] === "tel:" ? c[1].replace(/[^+\d]/g, "") : c[1]);
        book.appendChild(a);
      });
      if (!ways.length) book.appendChild(el("span", "tbd", t("tbd")));
      body.appendChild(book);
    }

    var dl = el("dl", "hotel-facts");
    var text = function (v) { return v && v[lang]; };
    // le notti minime (h.minNights) per ora non si mostrano: decisione di Alice
    (h.info ? [["parking", text(h.parking) || t("askHotel")], ["car", t("minutes", { n: h.car })]]
      : [["discount", discount(h)], ["treatment", text(h.treatment)], ["tax", text(h.tax)],
     ["cancel", text(h.cancel)], ["parking", text(h.parking)], ["car", t("minutes", { n: h.car })]])
      .concat(h.walk ? [["walk", t("minutes", { n: h.walk })]] : [])
      .concat(["spa", "beach"].filter(function (k) { return text(h[k]); }).map(function (k) { return [k, text(h[k])]; })) // solo chi li ha
      .forEach(function (f) {
        var row = el("div");
        row.appendChild(el("dt", "", t(f[0])));
        row.appendChild(el("dd", f[1] ? "" : "tbd", f[1] || t("tbd")));
        dl.appendChild(row);
      });
    body.appendChild(dl);

    if (h.notes.length) {
      var notes = el("ul", "hotel-notes");
      h.notes.forEach(function (x) { notes.appendChild(bold(el("li"), x[lang])); });
      body.appendChild(notes);
    }
    var links = el("div", "hotel-links");
    [["photos", h.link], ["directions", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(h.name + ", " + h.area)]].forEach(function (l) {
      if (!l[1]) return;
      var a = el("a", "go-btn", t(l[0]));
      a.href = l[1]; a.target = "_blank"; a.rel = "noopener";
      links.appendChild(a);
    });
    body.appendChild(links);
    d.appendChild(body);

    sum.addEventListener("click", function (e) {
      e.preventDefault(); // uno alla volta: aprendone uno si chiude l'altro
      show(d.open ? null : h.id);
    });
    return d;
  }

  function setLang(l) {
    lang = l;
    document.documentElement.lang = l;
    document.title = t("title") + " · Alice & Max";
    document.querySelectorAll("[data-i18n]").forEach(function (e) { e.textContent = t(e.dataset.i18n); });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (e) { e.setAttribute("aria-label", t(e.dataset.i18nAria)); });
    document.querySelectorAll(".langs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === l)); });
    document.querySelectorAll("a[data-back]").forEach(function (a) {
      a.href = "sito-completo.html?code=" + encodeURIComponent(code) + "&lang=" + l + a.dataset.back;
    });
    $("status").textContent = status === "ok" ? "" : t(status);
    $("status").hidden = status === "ok";
    $("list-hint").hidden = status !== "ok";
    map.placeLabels(t("townHall"), t("placeNote"));
    var box = $("hotels");
    box.replaceChildren();
    [["groupOffer", null, function (h) { return !h.info; }], ["legendInfo", "infoNote", function (h) { return h.info; }]].forEach(function (g) {
      var list = hotels.filter(g[2]);
      if (!list.length) return;
      var title = el("h3", "", t(g[0])), dot = el("i", g[1] ? "dot info" : "dot"); // lo stesso punto della mappa
      dot.setAttribute("aria-hidden", "true");
      title.prepend(dot);
      box.appendChild(title);
      if (g[1]) box.appendChild(el("p", "", t(g[1])));
      var group = el("div", "hotel-group");
      list.forEach(function (h) { group.appendChild(card(h)); });
      box.appendChild(group);
    });
    try { localStorage.setItem("lang", l); } catch (e) {}
  }

  document.querySelectorAll(".langs button").forEach(function (b) { b.addEventListener("click", function () { setLang(b.dataset.lang); }); });
  $("view-all").addEventListener("click", function () { map.fit("all"); });
  $("view-lerici").addEventListener("click", function () { map.fit("lerici"); });
  $("zoom-in").addEventListener("click", function () { map.zoom(1.5); });
  $("zoom-out").addEventListener("click", function () { map.zoom(1 / 1.5); });
  setLang(lang);

  function ready(list) {
    hotels = list || [];
    status = hotels.length ? "ok" : "empty";
    map.setHotels(hotels);
    setLang(lang);
  }
  function plain(c) { return String(c).toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function lookup() {
    if (window.PROVA.active) return window.PROVA.lookup(code);
    return fetch(window.RSVP_CONFIG.endpoint + "?action=lookup&code=" + encodeURIComponent(code)).then(function (r) { return r.json(); });
  }

  var kept = null; // già arrivati in questa scheda, passando dall'area personale
  try { kept = JSON.parse(sessionStorage.getItem("hotels") || "null"); } catch (e) {}
  if (kept && plain(kept.code) === plain(code) && kept.hotels.length) ready(kept.hotels);
  else lookup().then(function (res) {
    if (res.ok) ready(res.hotels);
    else if (res.error === "not_found") location.replace("benvenuto.html");
    else throw new Error(res.error);
  }).catch(function () { status = "error"; setLang(lang); });
})();
