/* =========================================================
   Controllo di email e cellulari (window.contactCheck).
   Lo usano la save the date e il modulo dei messaggi del sito completo.
   ========================================================= */
(function () {
  "use strict";

  // trunk = cifra nazionale da togliere davanti al numero (0 in Belgio, Francia…; 1 negli USA).
  // re = come deve essere il numero nazionale, senza prefisso internazionale.
  var COUNTRIES = [
    { id: "IT", flag: "🇮🇹", dial: "39", trunk: "",  re: /^(3\d{8,9}|0\d{5,10})$/ }, // in Italia lo 0 resta
    { id: "BE", flag: "🇧🇪", dial: "32", trunk: "0", re: /^(4\d{8}|[1-9]\d{7})$/ },
    { id: "FR", flag: "🇫🇷", dial: "33", trunk: "0", re: /^[1-9]\d{8}$/ },
    { id: "UK", flag: "🇬🇧", dial: "44", trunk: "0", re: /^[1-9]\d{8,9}$/ },
    { id: "US", flag: "🇺🇸", dial: "1",  trunk: "1", re: /^[2-9]\d{2}[2-9]\d{6}$/ },
    { id: "PL", flag: "🇵🇱", dial: "48", trunk: "",  re: /^[1-9]\d{8}$/ },
    { id: "NL", flag: "🇳🇱", dial: "31", trunk: "0", re: /^[1-9]\d{8}$/ },
    { id: "CH", flag: "🇨🇭", dial: "41", trunk: "0", re: /^[1-9]\d{8}$/ }
  ];
  var BY_ID = {};
  COUNTRIES.forEach(function (c) { BY_ID[c.id] = c; });

  // Prefisso iniziale secondo la lingua della pagina
  var LANG_COUNTRY = { it: "IT", fr: "BE", en: "UK" };
  function startCountry(lang) { return LANG_COUNTRY[lang] || "IT"; }

  // Restituisce { empty } | { error, country } | { value: "+32470123456", country }.
  // country è il paese letto da un numero che inizia con + o 00 (per aggiornare il menu).
  function parsePhone(raw, countryId) {
    var s = String(raw || "").replace(/[\s\-.()\/]/g, "");
    if (!s) return { empty: true };
    var c = BY_ID[countryId] || BY_ID.IT;
    var fromNumber = null;
    if (/^(\+|00)/.test(s)) {
      s = s.replace(/^(\+|00)/, "");
      if (!/^\d+$/.test(s)) return { error: "errPhone" };
      c = COUNTRIES.filter(function (x) { return s.indexOf(x.dial) === 0; })[0];
      if (!c) return { error: "errPhoneCountry" };
      s = s.slice(c.dial.length);
      fromNumber = c.id;
    }
    if (!/^\d+$/.test(s)) return { error: "errPhone", country: fromNumber };
    if (c.trunk && s.charAt(0) === c.trunk) s = s.slice(1);
    if (!c.re.test(s)) return { error: "errPhone", country: fromNumber };
    return { value: "+" + c.dial + s, country: fromNumber };
  }

  function fillPrefixes(select) {
    COUNTRIES.forEach(function (c) {
      var opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.flag + " +" + c.dial;
      select.appendChild(opt);
    });
  }

  // un solo indirizzo: niente spazi, virgole o punti doppi, e un dominio con il punto
  var EMAIL = /^[^\s@,;.<>]+(\.[^\s@,;.<>]+)*@([^\s@,;.<>]+\.)+[^\s@,;.<>]{2,}$/;

  window.contactCheck = { COUNTRIES: COUNTRIES, EMAIL: EMAIL, startCountry: startCountry, parsePhone: parsePhone, fillPrefixes: fillPrefixes };
})();
