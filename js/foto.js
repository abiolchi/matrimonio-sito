/* =========================================================
   Pagina delle nostre foto (foto.html): tutte insieme, ognuna con la didascalia.
   Cliccandone una si vede in grande: si scorre con il dito, con le frecce sullo schermo o
   con quelle della tastiera; Esc chiude. Le foto grandi si caricano solo allora.
   Come «Dove dormire»: chiusa finché siteOpen è false (tranne in prova) e solo con un codice.
   ========================================================= */

(function () {
  "use strict";

  if (window.PROVA.closed) return;

  var LANGS = ["it", "fr", "en"];
  var T = window.PHOTO_TRANSLATIONS;
  var params = new URLSearchParams(location.search);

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

  function setLang(l) {
    lang = l;
    document.documentElement.lang = l;
    try { localStorage.setItem("lang", l); } catch (e) {}
    document.title = T[l].title + " · Alice & Max";
    document.querySelectorAll("[data-i18n]").forEach(function (e) { e.textContent = (alone && T[l][e.dataset.i18n + "_one"]) || T[l][e.dataset.i18n]; });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (e) { e.alt = T[l][e.dataset.i18nAlt]; });
    document.querySelectorAll(".langs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === l)); });
    document.querySelectorAll("[data-back]").forEach(function (a) {
      a.href = "sito-completo.html?code=" + encodeURIComponent(code) + "&lang=" + l + a.dataset.back;
    });
  }
  document.querySelectorAll(".langs button").forEach(function (b) { b.addEventListener("click", function () { setLang(b.dataset.lang); }); });

  /* ---------- Una foto in grande ---------- */
  var dialog = document.getElementById("gallery");
  var strip = dialog.querySelector(".gallery-strip");
  var figures = Array.prototype.slice.call(document.querySelectorAll(".photo-grid figure"));
  var slides = figures.map(function (f) { // la stessa foto, grande, con la stessa didascalia
    var slide = document.createElement("figure"), small = f.querySelector("img"), img = document.createElement("img");
    img.loading = "lazy";
    img.src = small.dataset.full;
    img.dataset.i18nAlt = small.dataset.i18nAlt;
    var caption = document.createElement("figcaption");
    caption.dataset.i18n = f.querySelector("figcaption").dataset.i18n;
    slide.appendChild(img);
    slide.appendChild(caption);
    strip.appendChild(slide);
    return slide;
  });
  var prev = document.getElementById("gallery-prev");
  var next = document.getElementById("gallery-next");
  var count = document.getElementById("gallery-count");
  var current = 0;
  var moving = false; // si sta scorrendo verso «current» con le frecce: le posizioni intermedie non contano

  function show(n) {
    current = n;
    count.textContent = (n + 1) + " / " + slides.length;
    prev.disabled = n === 0;
    next.disabled = n === slides.length - 1;
    // le foto accanto si caricano prima di arrivarci
    [n, n + 1, n - 1].forEach(function (i) {
      if (slides[i]) slides[i].querySelector("img").loading = "eager";
    });
  }

  function goTo(n, instant) {
    if (n < 0 || n >= slides.length) return;
    var calm = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    show(n);
    moving = true;
    strip.scrollTo({ left: n * strip.clientWidth, behavior: calm ? "instant" : "smooth" });
  }

  figures.forEach(function (f, n) {
    f.querySelector("button").addEventListener("click", function () {
      dialog.showModal();
      document.documentElement.classList.add("gallery-open");
      goTo(n, true);
    });
  });

  var timer;
  strip.addEventListener("scroll", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!dialog.open) return;
      if (!moving) show(Math.round(strip.scrollLeft / strip.clientWidth));
      else if (Math.abs(strip.scrollLeft - current * strip.clientWidth) < 2) moving = false;
    }, 80);
  });
  // appena si scorre con il dito o con la rotella, decide la posizione
  ["touchstart", "wheel"].forEach(function (name) {
    strip.addEventListener(name, function () { moving = false; }, { passive: true });
  });
  window.addEventListener("resize", function () { if (dialog.open) goTo(current, true); });
  prev.addEventListener("click", function () { goTo(current - 1); });
  next.addEventListener("click", function () { goTo(current + 1); });
  dialog.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      goTo(current + (e.key === "ArrowRight" ? 1 : -1));
    }
  });
  document.getElementById("gallery-close").addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("close", function () { document.documentElement.classList.remove("gallery-open"); });

  setLang(lang);
})();
