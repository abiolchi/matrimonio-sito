/* =========================================================
   La mappa degli hotel: costa (js/costa.js) + Villa Marigola + hotel (arrivano dallo script, dopo il codice).
   Nessun servizio esterno. La usano dove-dormire.html (si sposta e si ingrandisce)
   e l'anteprima in sito-completo.html (ferma).

   window.hotelMap(elemento, { live: true, onPick: function (id) {}, tip: function (hotel, apri) {} })
     → { setHotels(lista), placeLabels(municipio, nota), fit("all" | "lerici"), zoom(fattore), select(id) }
   tip: l'elemento con le informazioni essenziali, mostrato passando il mouse su un punto (o arrivandoci con Tab).
        Con il dito lo mostra il tocco: allora riceve apri(), da mettere in un pulsante che porta all'hotel.
   ========================================================= */

(function () {
  "use strict";

  var VILLA = { name: "Villa Marigola", lat: 44.0833798, lng: 9.9035686 };
  // sabato, ancora da confermare: quando sono sicuri, togliere «da confermare» qui (placeNote), in js/i18n.js e in «Dove dormire»
  var SATURDAY = [
    { id: "townHall", name: "Municipio", lat: 44.0763727, lng: 9.9113098 },
    { id: "marinella", name: "La Marinella", lat: 44.082949, lng: 9.8948625, below: true }
  ];
  var TOWNS = [
    { name: "La Spezia", lat: 44.103, lng: 9.829 },
    { name: "San Terenzo", lat: 44.0856, lng: 9.8978, left: true },
    { name: "Lerici", lat: 44.0737, lng: 9.9150, far: true },
    { name: "Tellaro", lat: 44.0621, lng: 9.9282 },
    { name: "Sarzana", lat: 44.113, lng: 9.96, left: true },
    { name: "Portovenere", lat: 44.052, lng: 9.8355 }
  ];
  var LERICI = [{ lat: 44.0895, lng: 9.884 }, { lat: 44.060, lng: 9.932 }];
  var WORLD = { x0: 300, x1: 3000, y0: 700, y1: 2500 }; // fin dove ci si può spostare
  var NS = "http://www.w3.org/2000/svg";
  var STAR = "M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7z";

  function X(p) { return (p.lng - 9.70) * 7184; }
  function Y(p) { return (44.25 - p.lat) * 10000; }
  function svg(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  window.hotelMap = function (box, opts) {
    var live = !!opts.live, hotels = [];
    var view = { x: 1500, y: 1650, s: 0.4 }; // centro (unità della mappa) e pixel per unità
    var last = "all", selected = null, pins = [];

    box.classList.add("gulf-map");
    var sea = svg("svg", { "aria-hidden": "true", focusable: "false" });
    var land = svg("path", { d: window.COAST });
    sea.appendChild(land);
    box.appendChild(sea);

    function pin(p, el) { el.classList.add("pin"); box.appendChild(el); pins.push({ x: X(p), y: Y(p), el: el }); return el; }
    TOWNS.forEach(function (t) {
      var el = document.createElement("span");
      el.className = "town" + (t.left ? " left" : "") + (t.far ? " far" : "");
      el.setAttribute("aria-hidden", "true");
      el.textContent = t.name;
      pin(t, el);
      if (!t.left && !t.far) pins[pins.length - 1].town = true;
    });
    var villa = document.createElement("span");
    villa.className = "villa";
    var star = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" });
    star.appendChild(svg("path", { d: STAR }));
    villa.appendChild(star);
    var label = document.createElement("span");
    label.textContent = VILLA.name;
    villa.appendChild(label);
    pin(VILLA, villa);
    pins[pins.length - 1].fixed = true;
    // stelle piccole; i nomi compaiono solo da vicino (da lontano li dice la legenda)
    var places = {};
    SATURDAY.forEach(function (p) {
      var el = document.createElement("span");
      el.className = "sat-place" + (p.below ? " below" : "");
      el.appendChild(star.cloneNode(true));
      var text = document.createElement("span");
      text.appendChild(document.createElement("b")).textContent = p.name;
      text.appendChild(document.createElement("small"));
      el.appendChild(text);
      places[p.id] = text;
      pin(p, el);
      pins[pins.length - 1].place = true;
      if (p.below) pins[pins.length - 1].below = text;
      else pins[pins.length - 1].town = true;
    });
    function placeLabels(townHall, note) {
      places.townHall.firstChild.textContent = townHall;
      SATURDAY.forEach(function (p) { places[p.id].lastChild.textContent = note; });
      draw(); // le scritte cambiano larghezza
    }
    var dots = {};
    function setHotels(list) {
      Object.keys(dots).forEach(function (id) { dots[id].remove(); });
      pins = pins.filter(function (p) { return p.el.isConnected; });
      dots = {}; selected = null; hotels = list;
      hotels.forEach(addDot);
      fit("all");
    }
    function addDot(h) {
      var el = document.createElement(live ? "button" : "span");
      el.className = "hotel-dot" + (h.info ? " info" : "");
      if (live) {
        el.type = "button";
        el.setAttribute("aria-label", h.name);
        // con il mouse (o Invio) il clic apre subito l'hotel; con il dito prima il riquadro, che ha un pulsante per aprirlo
        var touch = false;
        el.addEventListener("pointerdown", function (e) { touch = e.pointerType === "touch"; });
        el.addEventListener("keydown", function () { touch = false; });
        el.addEventListener("click", function () {
          if (touch) showTip(h, el, true);
          else { hideTip(); opts.onPick(h.id); }
        });
        el.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") showTip(h, el); });
        el.addEventListener("pointerleave", function (e) { if (e.pointerType !== "touch") hideTip(); });
        el.addEventListener("focus", function () { if (el.matches(":focus-visible")) showTip(h, el); });
        el.addEventListener("blur", function () { if (tip && !tip.touch) hideTip(); });
      }
      dots[h.id] = pin(h, el);
      pins[pins.length - 1].hotel = true;
    }

    var tip = null;
    function hideTip() {
      if (!tip) return;
      tip.dot.removeAttribute("aria-describedby");
      tip.el.remove();
      tip = null;
    }
    function showTip(h, dot, touch, moved) {
      hideTip();
      var el = document.createElement("div");
      el.className = "map-tip";
      el.id = "map-tip";
      if (touch) { el.classList.add("touch"); el.setAttribute("role", "group"); el.setAttribute("aria-label", h.name); }
      else el.setAttribute("role", "tooltip");
      el.appendChild(opts.tip(h, touch ? function () { hideTip(); opts.onPick(h.id); } : null));
      box.appendChild(el);
      if (!touch) dot.setAttribute("aria-describedby", "map-tip");
      tip = { el: el, dot: dot, touch: touch };
      // sopra il punto; se non c'è posto, sotto. Sempre dentro la mappa
      var x = parseFloat(dot.style.left), y = parseFloat(dot.style.top), w = el.offsetWidth, t = el.offsetHeight;
      // con il dito il riquadro resta aperto: se coprirebbe il punto toccato, prima si sposta la mappa quanto basta
      var up = t + 26 - y, down = y - (box.clientHeight - 26 - t); // quanto manca sopra e sotto
      if (touch && !moved && up > 0 && down > 0) {
        view.y += (up <= down ? -up : down) / view.s;
        limit(); draw();
        return showTip(h, dot, touch, true);
      }
      el.style.left = clamp(x - w / 2, 6, Math.max(6, box.clientWidth - w - 6)) + "px";
      el.style.top = clamp(y - 20 - t >= 6 ? y - 20 - t : y + 20, 6, Math.max(6, box.clientHeight - t - 6)) + "px";
      if (touch) el.querySelector("button").focus({ preventScroll: true }); // chi usa un lettore di schermo arriva subito al pulsante
    }

    function draw() {
      hideTip();
      var w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      sea.setAttribute("viewBox", [view.x - w / 2 / view.s, view.y - h / 2 / view.s, w / view.s, h / view.s].join(" "));
      pins.forEach(function (p) {
        p.sx = (p.x - view.x) * view.s + w / 2;
        p.sy = (p.y - view.y) * view.s + h / 2;
      });
      // sul telefono, nella vista intera, le stelle piccole starebbero una sull'altra: compaiono ingrandendo
      var far = view.s < 0.4;
      box.classList.toggle("far", far);
      pins.forEach(function (p) { if (p.place) p.fixed = !far; });
      spread();
      box.classList.toggle("close", view.s > 0.8);
      pins.forEach(function (p) { p.el.style.left = p.sx + "px"; p.el.style.top = p.sy + "px"; });
      // le scritte vicine al bordo non devono uscire dalla mappa
      pins.forEach(function (p) {
        if (p.town) p.el.classList.toggle("left", p.sx < w && p.sx + p.el.offsetWidth > w);
        if (p.below) {
          var out = 6 - (p.sx - p.below.offsetWidth * 0.72); // 72%: come nel CSS
          p.below.style.marginLeft = (p.sx > 0 && out > 0 ? out : 0) + "px";
        }
      });
    }
    // da lontano gli hotel vicini si coprirebbero (e coprirebbero le stelle): si scostano quanto basta per cliccarli
    function spread() {
      var GAP = 24, pts = pins.filter(function (p) { return p.hotel || p.fixed; });
      for (var round = 0; round < 40; round++) {
        for (var i = 0; i < pts.length; i++) for (var j = i + 1; j < pts.length; j++) {
          var a = pts[i], b = pts[j], dx = b.sx - a.sx, dy = b.sy - a.sy, d = Math.hypot(dx, dy) || 0.01;
          if (d >= GAP || (a.fixed && b.fixed)) continue;
          var push = (GAP - d) / d, half = a.hotel && b.hotel ? 0.5 : 1;
          if (a.hotel) { a.sx -= dx * push * half; a.sy -= dy * push * half; }
          if (b.hotel) { b.sx += dx * push * half; b.sy += dy * push * half; }
        }
      }
    }
    function limit() {
      view.s = clamp(view.s, 0.12, 4);
      view.x = clamp(view.x, WORLD.x0, WORLD.x1);
      view.y = clamp(view.y, WORLD.y0, WORLD.y1);
    }
    function fit(which) {
      last = which;
      var pts = which === "lerici" ? LERICI : hotels.concat([VILLA, { lat: 44.060, lng: 9.93 }, { lat: 44.114, lng: 9.835 }, { lat: 44.114, lng: 9.96 }]);
      var xs = pts.map(X), ys = pts.map(Y), w = box.clientWidth, h = box.clientHeight;
      var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
      var pad = which === "lerici" ? 16 : Math.min(48, w * 0.12);
      if (!w || !h) return;
      view.x = (x0 + x1) / 2; view.y = (y0 + y1) / 2;
      view.s = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
      limit(); draw();
    }
    // ingrandisce tenendo fermo il punto (px, py) dello schermo
    function zoomAt(factor, px, py) {
      var w = box.clientWidth, h = box.clientHeight, before = view.s;
      if (px == null) { px = w / 2; py = h / 2; }
      view.s = clamp(view.s * factor, 0.12, 4);
      view.x += (px - w / 2) * (1 / before - 1 / view.s);
      view.y += (py - h / 2) * (1 / before - 1 / view.s);
      last = null; limit(); draw();
    }
    function move(dx, dy) { view.x -= dx / view.s; view.y -= dy / view.s; last = null; limit(); draw(); }
    function select(id) {
      if (selected) dots[selected].classList.remove("on");
      selected = id;
      if (!id) return;
      dots[id].classList.add("on");
      // se il punto è fuori vista (o al bordo) ci si sposta
      var h = hotels.filter(function (x) { return x.id === id; })[0];
      var sx = (X(h) - view.x) * view.s, sy = (Y(h) - view.y) * view.s;
      if (Math.abs(sx) > box.clientWidth / 2 - 30 || Math.abs(sy) > box.clientHeight / 2 - 30) {
        view.x = X(h); view.y = Y(h); last = null; limit(); draw();
      }
    }

    if (live) {
      var fingers = {};
      var at = function (e) { var r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      box.addEventListener("pointerdown", function (e) {
        if (e.target.closest("button, .map-tip") || e.button) return;
        hideTip(); // toccando altrove il riquadro si chiude
        fingers[e.pointerId] = at(e);
        box.setPointerCapture(e.pointerId);
        box.classList.add("dragging");
      });
      box.addEventListener("pointermove", function (e) {
        var old = fingers[e.pointerId];
        if (!old) return;
        var now = at(e), other = Object.keys(fingers).filter(function (k) { return k !== String(e.pointerId); })[0];
        if (other) {
          var o = fingers[other], dist = function (a) { return Math.hypot(a.x - o.x, a.y - o.y) || 1; };
          zoomAt(dist(now) / dist(old), (now.x + o.x) / 2, (now.y + o.y) / 2);
          move((now.x - old.x) / 2, (now.y - old.y) / 2);
        } else move(now.x - old.x, now.y - old.y);
        fingers[e.pointerId] = now;
      });
      ["pointerup", "pointercancel"].forEach(function (ev) {
        box.addEventListener(ev, function (e) {
          delete fingers[e.pointerId];
          if (!Object.keys(fingers).length) box.classList.remove("dragging");
        });
      });
      box.addEventListener("wheel", function (e) {
        e.preventDefault();
        var p = at(e);
        zoomAt(Math.exp(-clamp(e.deltaY, -60, 60) / 200), p.x, p.y);
      }, { passive: false });
      box.addEventListener("keydown", function (e) {
        if (e.key === "Escape") hideTip();
        if (e.target !== box) return;
        var step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
        if (step) move(step[0], step[1]);
        else if (e.key === "+" || e.key === "=") zoomAt(1.4);
        else if (e.key === "-") zoomAt(1 / 1.4);
        else return;
        e.preventDefault();
      });
    }
    // cambiando la grandezza dello schermo si rifà l'inquadratura, se nessuno l'ha spostata
    new ResizeObserver(function () { if (last) fit(last); else draw(); }).observe(box);
    fit("all");
    return { setHotels: setHotels, placeLabels: placeLabels, fit: fit, zoom: zoomAt, select: select };
  };
})();
