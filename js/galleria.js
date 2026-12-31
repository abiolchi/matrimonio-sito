/* Le nostre foto («Cosa fare in zona»): l'anteprima apre tutte le foto a schermo intero.
   Si scorre con il dito, con le frecce sullo schermo o con quelle della tastiera; Esc chiude. */
(function () {
  "use strict";
  var dialog = document.getElementById("gallery");
  if (!dialog || !dialog.showModal) return;
  var strip = dialog.querySelector(".gallery-strip");
  var slides = Array.prototype.slice.call(strip.children);
  var prev = document.getElementById("gallery-prev");
  var next = document.getElementById("gallery-next");
  var count = document.getElementById("gallery-count");
  var current = 0;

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
    strip.scrollTo({ left: n * strip.clientWidth, behavior: calm ? "instant" : "smooth" });
  }

  document.querySelectorAll("[data-photo]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var slide = document.getElementById("photo-" + btn.dataset.photo);
      dialog.showModal();
      document.documentElement.classList.add("gallery-open");
      goTo(Math.max(0, slides.indexOf(slide)), true);
    });
  });

  var timer;
  strip.addEventListener("scroll", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (dialog.open) show(Math.round(strip.scrollLeft / strip.clientWidth));
    }, 80);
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
})();
