/* =========================================================
   Max & Alice · Lerici 2027 — RSVP
   Script da incollare nel Google Sheet (Estensioni → Apps Script).
   Guida passo passo: apps-script/GUIDA.md
   ========================================================= */

/* ---------- Impostazioni ---------- */

// Data limite per rispondere (formato AAAA-MM-GG). Vuoto = sempre aperto.
// Dopo questa data gli ospiti vedono le loro risposte ma non possono più cambiarle.
// Se la cambiate, cambiate anche i testi del sito (rsvpDeadline e closedNote in js/i18n.js).
var RSVP_DEADLINE = '2027-04-30';

// Protezione contro chi prova codici a caso: dopo troppi codici sbagliati
// in poco tempo, il modulo si blocca per qualche minuto.
var MAX_FAILED_ATTEMPTS = 50;
var BLOCK_WINDOW_SECONDS = 600;

var SHEET_GUESTS = 'Invitati';
var SHEET_ANSWERS = 'Risposte';
var SHEET_LOG = 'Storico';
var SHEET_SUMMARY = 'Riepilogo';

// Save the date: scheda dei contatti (sempre la prima del file).
// "Codice invito" e "Note (private)" sono vostre: lo script non le scrive mai.
var SHEET_CONTACTS = 'Contatti';
// Una riga per invito (singolo, coppia o famiglia).
var CONTACT_HEADERS = ['Data', 'Nomi', 'Email', 'Email 2', 'Cellulare (WhatsApp)', 'Cellulare 2', 'Lingua', 'Codice invito', 'Note (private)', 'Mail di conferma',
  'Via e numero', 'Scala / interno', 'CAP', 'Città', 'Paese'];
var CONTACT_SCRIPT_COLUMNS = 7; // da "Data" a "Lingua"
var CONFIRM_COLUMN = 10;        // J, "Mail di conferma": a chi è partita (✓) o ⏳ se manca ancora
var ADDRESS_COLUMN = 11;        // K–O, indirizzo di casa (facoltativo)

// Paesi accettati per l'indirizzo (Europa + Regno Unito), con il nome scritto nel foglio.
// I codici sono gli stessi di ZIP_FORMATS in js/save-the-date.js.
var COUNTRY_NAMES_IT = {
  AD: 'Andorra', AT: 'Austria', BE: 'Belgio', BG: 'Bulgaria', CH: 'Svizzera', CY: 'Cipro', CZ: 'Repubblica Ceca',
  DE: 'Germania', DK: 'Danimarca', EE: 'Estonia', ES: 'Spagna', FI: 'Finlandia', FR: 'Francia', GB: 'Regno Unito',
  GR: 'Grecia', HR: 'Croazia', HU: 'Ungheria', IE: 'Irlanda', IS: 'Islanda', IT: 'Italia', LI: 'Liechtenstein',
  LT: 'Lituania', LU: 'Lussemburgo', LV: 'Lettonia', MC: 'Monaco', MT: 'Malta', NL: 'Paesi Bassi', NO: 'Norvegia',
  PL: 'Polonia', PT: 'Portogallo', RO: 'Romania', SE: 'Svezia', SI: 'Slovenia', SK: 'Slovacchia', SM: 'San Marino',
  VA: 'Città del Vaticano'
};
// Protezione: al massimo tanti invii di contatti ogni 10 minuti, in tutto.
var MAX_CONTACTS_PER_WINDOW = 150;
var CONTACT_WINDOW_SECONDS = 600;

// Mail di conferma della save the date: parte dal Gmail di chi ha pubblicato lo script,
// con Max sempre in copia. Gmail permette circa 100 destinatari al giorno, e la copia conta:
// quelle che non partono restano "⏳" e si mandano con 💍 Matrimonio → Invia le mail di conferma mancanti.
var CONFIRM_SENDER_NAME = 'Alice & Max';
var CONFIRM_CC = 'maxence.draguet@gmail.com';
var CONFIRM_PENDING = '⏳ da inviare';
var SITE_URL = 'https://alicemaxlerici.it';

var GUEST_HEADERS =['Codice', 'Nomi (separati da ;)', 'Lingua (it / fr / en)', 'Invitati al civile (sì / no)', 'Note (private)'];
// "Invitati al civile" non si usa più: tutti gli inviti vedono tutti gli eventi (la colonna resta per non spostare le altre).
// Dopo le colonne F–I (email e cellulari, vedi INVITE_LINK_HEADERS) ce ne sono due vostre:
// J = "sì" se quell'invito può portare un accompagnatore; K = nomi dei bambini separati da ";".
var GUEST_EXTRA_HEADERS = ['+1 (sì / no)', 'Bambini (separati da ;)'];
var GUEST_EXTRA_COLUMN = 10;
// Nel codice "monday" vuol dire il matrimonio civile (nome rimasto da quando era di lunedì: ora è sabato 18/9).
var ANSWER_HEADERS = ['Data risposta', 'Codice', 'Nome', 'Domenica 19/9 – cerimonia e ricevimento', 'Sabato 18/9 – matrimonio civile', 'Lingua', '+1 (accompagnatore)',
  'Sabato 18/9 – apericena di benvenuto', 'Sabato 18/9 – giro in barca (interesse)', 'Esigenze alimentari', 'Allergie', 'Bambino', 'Mail di conferma'];
var ANSWER_MAIL_COLUMN = 13; // M, solo sulla prima riga dell'invito: ✓ e gli indirizzi, oppure ⏳
// Esigenze alimentari: chiave usata dal sito → testo nel foglio
var DIETS_IT = { none: 'Nessuna', vegetarian: 'Vegetariano', vegan: 'Vegano' };
// Al massimo tante mail RSVP per invito ogni 6 ore (chi modifica molte volte di seguito): oltre restano ⏳
var MAX_RSVP_MAILS_PER_INVITE = 5;
// Messaggi dalla sezione "Contatti" del sito: lunghezza massima e quanti per invito ogni 6 ore
var MAX_MESSAGE_LENGTH = 2000;
var MAX_MESSAGES_PER_INVITE = 10;
// Gli hotel per gli ospiti: stanno solo qui nel foglio (il repository del sito è pubblico) e partono
// solo insieme alla risposta a un codice giusto. Una riga per hotel; «no» in B = non si vede sul sito.
var SHEET_HOTELS = 'Hotel sito';
var HOTEL_HEADERS = ['Hotel', 'Sul sito (sì / no)', 'Dati (preparati da Claude, da incollare)'];
// gli unici campi che possono uscire: tutto il resto (contatti, note nostre…) si ferma qui
// (email e phone: quelli che gli ospiti usano per prenotare, decisi da Alice)
// (info: true = hotel vicino a titolo informativo, senza tariffa per gli ospiti e senza camere)
var HOTEL_FIELDS = ['id', 'name', 'area', 'info', 'stars', 'lat', 'lng', 'car', 'walk', 'until', 'rooms', 'minNights', 'treatment', 'tax', 'cancel', 'parking', 'spa', 'beach', 'tier', 'notes', 'email', 'phone', 'link'];

var LOG_HEADERS = ['Data', 'Codice', 'Azione', 'Dettaglio (JSON)'];

// Invitati di prova: gli stessi della modalità di prova del sito.
// Cancellateli dal foglio quando inserite la lista vera.
var TEST_GUESTS = [
  ['LIMONE-4K7', 'Giulia; Marco', 'it', 'sì', 'PROVA – da cancellare'],
  ['ONDA-9RT', 'Claire', 'fr', 'no', 'PROVA – da cancellare'],
  ['VELA-3MX', 'Luca; Sara; Tommaso', 'it', 'sì', 'PROVA – da cancellare'],
  ['SOLE-8PW', 'Emma; James', 'en', 'sì', 'PROVA – da cancellare']
];
// colonne J e K degli stessi invitati di prova: +1 e bambini
var TEST_GUESTS_EXTRA = [['no', ''], ['sì', ''], ['no', ''], ['no', 'Leo; Mia']];

var CODE_WORDS = ['LIMONE', 'ONDA', 'VELA', 'FARO', 'SOLE', 'SCOGLIO', 'GABBIANO', 'CASTELLO', 'PORTO', 'BARCA', 'OLIVO', 'MARE'];
var CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // senza 0/O, 1/I/L per evitare confusioni
var LANGS = ['it', 'fr', 'en'];


/* =========================================================
   Menu nel foglio
   ========================================================= */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('💍 Matrimonio')
    .addItem('Prepara il foglio (solo la prima volta)', 'setupSheets')
    .addItem('Genera i codici mancanti', 'generateMissingCodes')
    .addItem('Controlla i contatti', 'checkContacts')
    .addItem('Invia le mail di conferma mancanti', 'sendMissingConfirmations')
    .addItem('Mandami le mail di conferma di prova', 'sendTestConfirmations')
    .addToUi();
}

function setupSheets() {
  var ss = SpreadsheetApp.getActive();

  getOrCreateContactsSheet_(ss);

  var guests = getOrCreateSheet_(ss, SHEET_GUESTS, GUEST_HEADERS);
  if (guests.getLastRow() < 2) {
    guests.getRange(2, 1, TEST_GUESTS.length, TEST_GUESTS[0].length).setValues(TEST_GUESTS);
    guests.getRange(2, GUEST_EXTRA_COLUMN, TEST_GUESTS_EXTRA.length, 2).setValues(TEST_GUESTS_EXTRA);
  }
  // J e K: se ci avete già scritto altro, non si tocca niente e il messaggio finale lo dice
  var extraHeader = guests.getRange(1, GUEST_EXTRA_COLUMN, 1, 2);
  var extraFree = extraHeader.getValues()[0].every(function (h, i) { return h === '' || h === GUEST_EXTRA_HEADERS[i]; });
  if (extraFree) extraHeader.setValues([GUEST_EXTRA_HEADERS]).setFontWeight('bold');
  guests.setColumnWidth(GUEST_EXTRA_COLUMN, 100).setColumnWidth(GUEST_EXTRA_COLUMN + 1, 220);
  guests.setColumnWidth(1, 130).setColumnWidth(2, 260).setColumnWidth(3, 140).setColumnWidth(4, 200).setColumnWidth(5, 240);

  var answers = getOrCreateSheet_(ss, SHEET_ANSWERS, ANSWER_HEADERS);
  answers.setColumnWidth(1, 150).setColumnWidth(3, 160).setColumnWidth(4, 260).setColumnWidth(5, 240).setColumnWidth(7, 160)
    .setColumnWidth(8, 240).setColumnWidth(9, 260).setColumnWidth(10, 160).setColumnWidth(11, 260).setColumnWidth(13, 260);

  getOrCreateSheet_(ss, SHEET_LOG, LOG_HEADERS).setColumnWidth(4, 500);

  getOrCreateSheet_(ss, SHEET_HOTELS, HOTEL_HEADERS).setColumnWidth(1, 220).setColumnWidth(2, 140).setColumnWidth(3, 500);

  var summary = getOrCreateSheet_(ss, SHEET_SUMMARY, ['Voce', 'Numero']);
  var rows = [
    ['Inviti (nuclei)', '=COUNTA(Invitati!A2:A)'],
    ['Bambini invitati', '=SUMPRODUCT((LEN(TRIM(Invitati!K2:K))>0)*(LEN(Invitati!K2:K)-LEN(SUBSTITUTE(Invitati!K2:K;";";""))+1))'],
    ['Persone invitate (senza bambini e +1)', '=SUMPRODUCT((LEN(TRIM(Invitati!B2:B))>0)*(LEN(Invitati!B2:B)-LEN(SUBSTITUTE(Invitati!B2:B;";";""))+1))'],
    ['Inviti che hanno risposto', '=COUNTUNIQUEIFS(Risposte!B2:B;Risposte!B2:B;"<>")'],
    ['Domenica – ci saranno', '=COUNTIF(Risposte!D2:D;"Sì")'],
    ['Domenica – non ci saranno', '=COUNTIF(Risposte!D2:D;"No")'],
    ['Sabato (civile) – ci saranno', '=COUNTIF(Risposte!E2:E;"Sì")'],
    ['Sabato (civile) – non ci saranno', '=COUNTIF(Risposte!E2:E;"No")'],
    ['Sabato (apericena) – ci saranno', '=COUNTIF(Risposte!H2:H;"Sì")'],
    ['Sabato (apericena) – non ci saranno', '=COUNTIF(Risposte!H2:H;"No")'],
    ['Giro in barca – interessati', '=COUNTIF(Risposte!I2:I;"Sì")'],
    ['Vegetariani', '=COUNTIF(Risposte!J2:J;"Vegetariano")'],
    ['Vegani', '=COUNTIF(Risposte!J2:J;"Vegano")'],
    ['Persone con allergie', '=COUNTIF(Risposte!K2:K;"?*")'],
    ['Bambini – domenica', '=COUNTIFS(Risposte!L2:L;"Sì";Risposte!D2:D;"Sì")'],
    ['Bambini – civile', '=COUNTIFS(Risposte!L2:L;"Sì";Risposte!E2:E;"Sì")'],
    ['Bambini – apericena', '=COUNTIFS(Risposte!L2:L;"Sì";Risposte!H2:H;"Sì")'],
    ['Mail di conferma RSVP da inviare', '=COUNTIF(Risposte!M2:M;"*⏳*")'],
    ['Accompagnatori (+1)', '=COUNTIF(Risposte!G2:G;"Sì")'],
    ['Contatti ricevuti (save the date)', '=COUNTA(Contatti!C2:C)'],
    ['Mail di conferma da inviare', '=COUNTIF(Contatti!J2:J;"*⏳*")'],
    ['Indirizzi di casa ricevuti', '=COUNTA(Contatti!K2:K)']
  ];
  // Formule col ";" come separatore, perché il foglio è in italiano.
  // Se un giorno il foglio passa a una lingua con la virgola (es. inglese), vanno cambiati in ",".
  summary.getRange(2, 1, rows.length, 2).setValues(rows);
  summary.setColumnWidth(1, 260);

  ss.setActiveSheet(guests);
  SpreadsheetApp.getUi().alert('Fatto! Il foglio è pronto.\n\n' +
    'Se è la prima volta, ora pubblica lo script come "App web" (vedi la guida, passo 4).' +
    (extraFree ? '' : '\n\n⚠️ In Invitati le colonne J e K contengono già altro: spostatelo e rilanciate, ' +
      'perché servono per «+1» e «Bambini».'));
}

function generateMissingCodes() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_GUESTS);
  if (!sheet || sheet.getLastRow() < 2) return;
  var created = fillMissingCodes_(sheet);
  SpreadsheetApp.getUi().alert(created ? 'Creati ' + created + ' codici nuovi.' : 'Tutti gli inviti hanno già un codice.');
}

// Dà un codice casuale (e mai ripetuto) agli inviti che non ce l'hanno; restituisce quanti ne ha creati
function fillMissingCodes_(sheet) {
  var range = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2);
  var values = range.getValues();
  var used = {};
  values.forEach(function (r) { if (r[0]) used[normalizeCode_(r[0])] = true; });

  var created = 0;
  values.forEach(function (r) {
    if (!r[0] && String(r[1]).trim()) {
      var code;
      do { code = randomCode_(); } while (used[normalizeCode_(code)]);
      used[normalizeCode_(code)] = true;
      r[0] = code;
      created++;
    }
  });
  range.setValues(values);
  return created;
}


/* =========================================================
   App web: il sito chiama questi due punti
   ========================================================= */

// GET ?action=lookup&code=XXX → dati dell'invito e risposte già date
// GET ?action=hearts           → quanti cuori ha ricevuto la pagina principale
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'lookup') return json_(lookup_(p.code));
  if (p.action === 'hearts') return json_({ ok: true, hearts: heartCount_() });
  return json_({ ok: true, service: 'rsvp' });
}

// POST (corpo JSON) → salva le risposte di un invito
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_request' });
  }
  if (data && data.website) return json_({ ok: true }); // campo trappola compilato: è un bot
  if (data && data.action === 'contact') return json_(saveContact_(data)); // pagina "save the date"
  if (data && data.action === 'heart') return json_(addHearts_(data.count)); // cuori della pagina principale
  if (data && data.action === 'message') return json_(message_(data)); // sezione "Contatti" del sito
  return json_(save_(data || {}));
}


/* ---------- Logica ---------- */

function lookup_(rawCode) {
  if (isBlocked_()) return { ok: false, error: 'busy' };
  var guest = findGuest_(rawCode);
  if (!guest) {
    registerFailure_();
    return { ok: false, error: 'not_found' };
  }
  var contact = contactForCode_(SpreadsheetApp.getActive(), guest.code);
  return {
    ok: true,
    closed: isClosed_(), // dopo la data limite: si vedono le risposte, ma non si cambiano
    guest: {
      code: guest.code, names: guest.names, children: guest.children, plusOne: guest.plusOne,
      // la lingua scritta in Invitati, altrimenti quella con cui hanno lasciato i contatti ('' = decide il browser)
      lang: guest.lang || contact.lang,
      // solo sì/no: l'indirizzo non esce mai dal foglio
      needsEmail: !contact.emails.length,
      needsContact: !contact.emails.length && !contact.phones.length // né email né cellulare: per scrivere un messaggio ne serve uno
    },
    previous: readAnswers_(guest.code),
    hotels: hotelsForGuests_()
  };
}

/** Gli hotel della scheda «Hotel sito» con «sì» in B. Una riga scritta male si salta, senza bloccare il sito. */
function hotelsForGuests_() {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_HOTELS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var hotels = [];
  sheet.getRange(2, 1, sheet.getLastRow() - 1, HOTEL_HEADERS.length).getValues().forEach(function (r) {
    if (!/^s[iì]$/i.test(String(r[1]).trim())) return;
    try {
      var data = JSON.parse(r[2]), hotel = {};
      if (!data.id || !data.name || !(data.info || data.rooms.length)) return;
      HOTEL_FIELDS.forEach(function (f) { hotel[f] = data[f] === undefined ? null : data[f]; });
      hotel.notes = hotel.notes || [];
      hotel.rooms = data.info ? [] : hotel.rooms; // informativo: niente prezzi, nemmeno per sbaglio
      hotels.push(hotel);
    } catch (e) {}
  });
  return hotels;
}

function save_(data) {
  if (isBlocked_()) return { ok: false, error: 'busy' };
  var guest = findGuest_(data.code);
  if (!guest) {
    registerFailure_();
    return { ok: false, error: 'not_found' };
  }
  if (isClosed_()) return { ok: false, error: 'closed' };

  var checked = checkPeople_(guest, data.people);
  if (!checked) return { ok: false, error: 'invalid' };

  var ss = SpreadsheetApp.getActive();
  var now = new Date();
  var email = String(data.email || '').trim().slice(0, 200);
  if (email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(email)) return { ok: false, error: 'invalid' };
  var mail;

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var log = ss.getSheetByName(SHEET_LOG) || getOrCreateSheet_(ss, SHEET_LOG, LOG_HEADERS);
    var contact = contactForCode_(ss, guest.code);
    var lang = LANGS.indexOf(data.lang) > -1 ? data.lang : (guest.lang || contact.lang || 'it');

    // l'email si accetta solo se l'invito non ne ha ancora una
    if (email && !contact.emails.length) {
      saveMissingContact_(ss, guest, email, '', lang, now);
      contact.emails = [email];
      log.appendRow([now, guest.code, 'Email dall\'RSVP', safeText_(email)]);
    }

    var sheet = getAnswersSheet_(ss);
    var hadAnswers = deleteAnswerRows_(sheet, guest.code);
    var yesNo = function (v) { return v ? 'Sì' : 'No'; };
    var rows = checked.map(function (p) {
      return [
        now, guest.code, safeText_(p.name), yesNo(p.sunday), yesNo(p.monday), lang, p.plusOne ? 'Sì' : '',
        yesNo(p.aperitif), yesNo(p.boat), p.diet ? DIETS_IT[p.diet] : '', safeText_(p.allergies), p.child ? 'Sì' : '', ''
      ];
    });
    var firstRow = sheet.getLastRow() + 1;
    sheet.getRange(firstRow, 1, rows.length, rows[0].length).setValues(rows);
    log.appendRow([
      now, guest.code, hadAnswers ? 'Modifica' : 'Nuova risposta',
      safeText_(JSON.stringify({ people: checked, lang: lang }))
    ]);
    mail = confirmRsvp_(sheet, firstRow, { code: guest.code, lang: lang, people: checked }, contact.emails, log, true);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, updatedAt: now.toISOString(), mail: mail };
}

// Controlla che le persone corrispondano all'invito (adulti, bambini, eventuale +1) e che ogni
// risposta sia valida. Restituisce l'elenco pulito, nell'ordine dell'invito, oppure null.
function checkPeople_(guest, people) {
  if (!Array.isArray(people) || people.length > guest.names.length + guest.children.length + 1) return null;
  var found = {}, plus = null;
  for (var i = 0; i < people.length; i++) {
    var p = people[i] || {};
    var name = String(p.name || '').trim().slice(0, 100);
    var events = [p.sunday, p.monday, p.aperitif, p.boat];
    if (!name || events.some(function (v) { return typeof v !== 'boolean'; })) return null;
    var eats = p.sunday || p.monday || p.aperitif;
    if (eats && !DIETS_IT.hasOwnProperty(p.diet)) return null;
    var clean = {
      name: name, sunday: p.sunday, monday: p.monday, aperitif: p.aperitif, boat: p.boat,
      diet: eats ? p.diet : '', allergies: eats ? String(p.allergies || '').trim().slice(0, 300) : ''
    };
    if (p.plusOne) {
      if (plus || !guest.plusOne) return null;
      clean.plusOne = true;
      plus = clean;
      continue;
    }
    if (p.child) clean.child = true;
    var key = (p.child ? 'b:' : 'a:') + name;
    if (found[key]) return null;
    found[key] = clean;
  }
  var expected = guest.names.map(function (n) { return 'a:' + n; }).concat(guest.children.map(function (n) { return 'b:' + n; }));
  if (Object.keys(found).length !== expected.length || expected.some(function (k) { return !found[k]; })) return null;
  return expected.map(function (k) { return found[k]; }).concat(plus ? [plus] : []);
}

// La scheda Risposte; se è di prima delle colonne nuove (apericena, barca…), aggiunge le intestazioni
function getAnswersSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_ANSWERS);
  if (!sheet || String(sheet.getRange(1, ANSWER_HEADERS.length).getValue()) !== ANSWER_HEADERS[ANSWER_HEADERS.length - 1]) {
    sheet = getOrCreateSheet_(ss, SHEET_ANSWERS, ANSWER_HEADERS);
  }
  return sheet;
}

// Email e lingua lasciate nei Contatti da questo invito (tramite "Codice invito")
function contactForCode_(ss, code) {
  var result = { emails: [], phones: [], lang: '', row: 0 };
  var sheet = ss.getSheetByName(SHEET_CONTACTS);
  if (!sheet || sheet.getLastRow() < 2) return result;
  var wanted = normalizeCode_(code);
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
  rows.forEach(function (r, i) {
    if (normalizeCode_(r[7]) !== wanted) return;
    result.row = result.row || i + 2;
    [r[2], r[3]].forEach(function (v) {
      var email = String(v).replace(/^'/, '').trim();
      if (email.indexOf('@') > 0 && result.emails.indexOf(email) === -1) result.emails.push(email);
    });
    [r[4], r[5]].forEach(function (v) {
      var phone = String(v).replace(/^'/, '').trim();
      if (phone && result.phones.indexOf(phone) === -1) result.phones.push(phone);
    });
    var lang = String(r[6]).trim().toLowerCase();
    if (!result.lang && LANGS.indexOf(lang) > -1) result.lang = lang;
  });
  return result;
}

// L'email (o il cellulare) che mancava e che l'ospite ha dato nell'RSVP o con un messaggio: va nella sua riga
// di Contatti, o in una riga nuova. Con un'email la colonna "Mail di conferma" si segna come fatta:
// quella conferma è per chi compila la save the date.
function saveMissingContact_(ss, guest, email, phone, lang, now) {
  var sheet = getOrCreateContactsSheet_(ss);
  var row = contactForCode_(ss, guest.code).row;
  if (row) {
    if (email) sheet.getRange(row, 3).setValue(safeText_(email));
    if (phone) sheet.getRange(row, 5).setValue(safeText_(phone));
  } else {
    row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, 8).setValues([[now, safeText_(guest.names.join(', ')), safeText_(email), '', safeText_(phone), '', lang, guest.code]]);
  }
  if (email) sheet.getRange(row, CONFIRM_COLUMN).setValue('✓ ' + email);
}


/* ---------- Save the date: contatti ---------- */

// Salva nomi, email (più una seconda facoltativa) e cellulari nella scheda "Contatti".
// Se l'email principale c'è già (maiuscole o minuscole non contano), aggiorna quella riga.
// Se l'ospite corregge l'email dallo stesso dispositivo, il sito manda anche
// previousEmail: in quel caso si aggiorna la riga della vecchia email.
function saveContact_(data) {
  if (contactLimitReached_()) return { ok: false, error: 'busy' };

  var name = String(data.name || '').trim().slice(0, 150);
  var email = String(data.email || '').trim().slice(0, 200);
  var email2 = String(data.email2 || '').trim().slice(0, 200);
  var previousEmail = String(data.previousEmail || '').trim().toLowerCase();
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!name || !emailRe.test(email)) return { ok: false, error: 'invalid' };
  if (email2 && !emailRe.test(email2)) return { ok: false, error: 'invalid' };
  if (email2.toLowerCase() === email.toLowerCase()) email2 = '';

  var phones = [];
  var given = Array.isArray(data.phones) ? data.phones : [];
  for (var i = 0; i < given.length; i++) {
    var phone = String(given[i] || '').trim();
    if (!phone) continue;
    if (!/^\+\d{7,15}$/.test(phone)) return { ok: false, error: 'invalid' };
    if (phones.indexOf(phone) === -1) phones.push(phone);
  }
  if (!phones.length || phones.length > 2) return { ok: false, error: 'invalid' };

  // indirizzo di casa, facoltativo: se c'è, servono via, città, un paese della lista e il CAP
  // (il formato preciso del CAP lo controlla il sito, paese per paese)
  var address = null;
  if (data.address) {
    var a = data.address;
    var clip = function (v, n) { return String(v || '').trim().slice(0, n); };
    address = {
      street: clip(a.street, 150), street2: clip(a.street2, 150),
      zip: clip(a.zip, 12).toUpperCase().replace(/\s+/g, ' '), city: clip(a.city, 100),
      country: String(a.country || '').toUpperCase()
    };
    if (!address.street || !address.city || !COUNTRY_NAMES_IT[address.country]) return { ok: false, error: 'invalid' };
    if (address.zip ? !/^[A-Z0-9][A-Z0-9 \-]{1,11}$/.test(address.zip) : address.country !== 'IE') return { ok: false, error: 'invalid' };
  }

  var lang = LANGS.indexOf(data.lang) > -1 ? data.lang : 'it';
  var now = new Date();
  var mail;
  var values = [
    now,
    safeText_(name),
    safeText_(email),
    safeText_(email2),
    safeText_(phones[0]), // safeText_ evita che "+39…" venga letto come formula
    safeText_(phones[1] || ''),
    lang
  ];

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActive();
    var sheet = getOrCreateContactsSheet_(ss);

    var row = 0, previousRow = 0;
    var last = sheet.getLastRow();
    if (last >= 2) {
      var emails = sheet.getRange(2, 3, last - 1, 1).getValues();
      var wanted = email.toLowerCase();
      for (var r = 0; r < emails.length; r++) {
        var cell = String(emails[r][0]).replace(/^'/, '').trim().toLowerCase();
        if (cell === wanted) { row = r + 2; break; }
        if (previousEmail && cell === previousEmail && !previousRow) previousRow = r + 2;
      }
    }
    row = row || previousRow;
    // solo le colonne dello script: "Codice invito" e "Note (private)" restano come sono
    sheet.getRange(row || last + 1, 1, 1, CONTACT_SCRIPT_COLUMNS).setValues([values]);
    // indirizzo: il CAP sempre come testo, altrimenti "00184" diventerebbe 184
    sheet.getRange(row || last + 1, ADDRESS_COLUMN, 1, 5).setValues([address ? [
      safeText_(address.street), safeText_(address.street2), address.zip ? "'" + address.zip : '',
      safeText_(address.city), COUNTRY_NAMES_IT[address.country]
    ] : ['', '', '', '', '']]);

    var log = ss.getSheetByName(SHEET_LOG) || getOrCreateSheet_(ss, SHEET_LOG, LOG_HEADERS);
    log.appendRow([
      now, '', row ? 'Contatti aggiornati' : 'Nuovi contatti',
      safeText_(JSON.stringify({ name: name, email: email, email2: email2, phones: phones, address: address, lang: lang }))
    ]);
    // mail di conferma solo agli indirizzi nuovi: chi cambia solo il cellulare non la riceve di nuovo
    mail = confirmContact_(sheet, row || last + 1, { name: name, email: email, email2: email2, phones: phones, address: address, lang: lang }, log);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, mail: mail };
}

// La scheda "Contatti", creata se manca e sempre spostata al primo posto
function getOrCreateContactsSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_CONTACTS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_CONTACTS, 0);
    sheet.getRange(1, 1, 1, CONTACT_HEADERS.length).setValues([CONTACT_HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1, 150).setColumnWidth(2, 200).setColumnWidth(3, 240).setColumnWidth(4, 240)
      .setColumnWidth(5, 170).setColumnWidth(6, 150)
      .setColumnWidth(8, 130).setColumnWidth(9, 240);
  } else if (String(sheet.getRange(1, 4).getValue()) === 'Cellulare (WhatsApp)') {
    // scheda creata con la versione senza "Email 2": inserisce la colonna dopo "Email",
    // così i dati già presenti (e le vostre colonne) si spostano a destra senza mescolarsi
    sheet.insertColumnAfter(3);
    sheet.getRange(1, 4).setValue('Email 2').setFontWeight('bold');
    sheet.setColumnWidth(4, 240);
  }
  // colonne arrivate dopo (mail di conferma, indirizzo): se mancano, si aggiungono in fondo
  for (var c = CONFIRM_COLUMN; c <= CONTACT_HEADERS.length; c++) {
    if (String(sheet.getRange(1, c).getValue()) !== '') continue;
    sheet.getRange(1, c).setValue(CONTACT_HEADERS[c - 1]).setFontWeight('bold');
    sheet.setColumnWidth(c, c === CONFIRM_COLUMN ? 300 : c === ADDRESS_COLUMN + 2 ? 90 : 180);
  }
  if (sheet.getIndex() !== 1) {
    var active = ss.getActiveSheet();
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(1);
    if (active) ss.setActiveSheet(active);
  }
  return sheet;
}

// true se negli ultimi 10 minuti sono già arrivati troppi invii di contatti
function contactLimitReached_() {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get('contacts') || 0);
  if (n >= MAX_CONTACTS_PER_WINDOW) return true;
  cache.put('contacts', String(n + 1), CONTACT_WINDOW_SECONDS);
  return false;
}



/* ---------- Cuori di incoraggiamento (pagina principale, index.html) ----------
   Il totale sta nelle proprietà dello script (Impostazioni progetto → Proprietà script, chiave "hearts"),
   non nel foglio. Per azzerarlo: cancellare la proprietà o metterla a 0. */

var MAX_HEARTS_PER_REQUEST = 20;   // il sito manda i clic a gruppi
var MAX_HEARTS_PER_WINDOW = 1000;  // tutti insieme, ogni 10 minuti: oltre non si conta più (bot)
var HEARTS_WINDOW_SECONDS = 600;

function heartCount_() {
  return Number(PropertiesService.getScriptProperties().getProperty('hearts') || 0);
}

function addHearts_(count) {
  var n = Math.min(Math.floor(Number(count) || 0), MAX_HEARTS_PER_REQUEST);
  if (n < 1) return { ok: false, error: 'bad_request' };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var cache = CacheService.getScriptCache();
    var recent = Number(cache.get('hearts') || 0);
    n = Math.min(n, MAX_HEARTS_PER_WINDOW - recent);
    if (n < 1) return { ok: true, hearts: heartCount_() };
    var total = heartCount_() + n;
    PropertiesService.getScriptProperties().setProperty('hearts', String(total));
    cache.put('hearts', String(recent + n), HEARTS_WINDOW_SECONDS);
    return { ok: true, hearts: total };
  } finally {
    lock.releaseLock();
  }
}


/* ---------- Save the date: mail di conferma ---------- */

// Testi della mail, nella lingua scelta sul sito. {name} = i nomi scritti nel modulo.
var CONFIRM_TEXTS = {
  it: {
    subject: 'Alice & Max · Abbiamo ricevuto i vostri contatti',
    hello: 'Ciao {name},',
    intro: 'grazie! Abbiamo ricevuto i vostri contatti:',
    names: 'Nomi', email: 'Email', phones: 'Cellulari', address: 'Indirizzo',
    date: 'Segnatevi la data: domenica 19 settembre 2027 a Lerici (Golfo dei Poeti).',
    notRsvp: 'Questa mail non conferma la vostra presenza: nei prossimi mesi riceverete un invito personalizzato a questo indirizzo.',
    spam: 'Per essere sicuri di riceverlo, aggiungete questo indirizzo ai vostri contatti. Se avete trovato questa mail nello spam o nelle promozioni, segnatela come «Non è spam» o spostatela nella posta in arrivo.',
    fix: 'Qualcosa non va? Potete correggere i dati dal sito, dallo stesso dispositivo, oppure rispondere a questa mail:',
    bye: 'A presto!'
  },
  fr: {
    subject: 'Alice & Max · Nous avons bien reçu vos coordonnées',
    hello: 'Bonjour {name},',
    intro: 'merci ! Nous avons bien reçu vos coordonnées :',
    names: 'Noms', email: 'E-mail', phones: 'Portables', address: 'Adresse',
    date: 'Notez la date : dimanche 19 septembre 2027 à Lerici (Golfe des Poètes).',
    notRsvp: 'Cet e-mail ne confirme pas votre présence : dans les prochains mois, vous recevrez une invitation personnalisée à cette adresse.',
    spam: 'Pour être sûrs de la recevoir, ajoutez cette adresse à vos contacts. Si vous avez trouvé cet e-mail dans les spams ou les promotions, marquez-le comme « Non spam » ou déplacez-le dans votre boîte de réception.',
    fix: 'Quelque chose ne va pas ? Vous pouvez corriger vos données sur le site, depuis le même appareil, ou répondre à cet e-mail :',
    bye: 'À bientôt !'
  },
  en: {
    subject: "Alice & Max · We've received your details",
    hello: 'Hi {name},',
    intro: "thank you! We've received your details:",
    names: 'Names', email: 'Email', phones: 'Mobiles', address: 'Address',
    date: 'Save the date: Sunday 19 September 2027 in Lerici (Gulf of Poets).',
    notRsvp: "This email doesn't confirm your attendance: in the coming months you'll receive a personal invitation at this address.",
    spam: "To make sure you get it, add this address to your contacts. If you found this email in spam or promotions, mark it as \"Not spam\" or move it to your inbox.",
    fix: 'Something not right? You can correct your details on the website, from the same device, or just reply to this email:',
    bye: 'See you soon!'
  }
};

// Manda la mail di conferma agli indirizzi del contatto che non l'hanno ancora ricevuta e scrive
// nella colonna "Mail di conferma" a chi è partita. Non lancia mai errori: se Gmail non può
// (limite giornaliero o altro), la cella dice "⏳ da inviare" e ci pensa il menu.
// Restituisce 'sent', 'pending' o 'none' (niente da mandare).
function confirmContact_(sheet, row, contact, log) {
  var cell = sheet.getRange(row, CONFIRM_COLUMN);
  var before = String(cell.getValue());
  var already = confirmedEmails_(before);
  var current = [contact.email, contact.email2].filter(String);
  var done = current.filter(function (e) { return already.indexOf(e.toLowerCase()) > -1; });
  var missing = current.filter(function (e) { return already.indexOf(e.toLowerCase()) === -1; });

  var result = 'none';
  if (missing.length) {
    result = 'pending';
    var cc = missing.some(function (e) { return e.toLowerCase() === CONFIRM_CC; }) ? '' : CONFIRM_CC;
    try {
      // la copia a Max conta nel limite giornaliero
      if (MailApp.getRemainingDailyQuota() >= missing.length + (cc ? 1 : 0)) {
        MailApp.sendEmail(confirmMessage_(missing, cc, contact));
        done = done.concat(missing);
        result = 'sent';
        if (log) log.appendRow([new Date(), '', 'Mail di conferma', safeText_(missing.join(', '))]);
      } else if (log) {
        log.appendRow([new Date(), '', 'Mail di conferma rimandata', 'Limite giornaliero di Gmail: ' + safeText_(missing.join(', '))]);
      }
    } catch (err) {
      if (log) log.appendRow([new Date(), '', 'Mail di conferma non partita', safeText_(missing.join(', ') + ' – ' + err)]);
    }
  }
  // nell'ordine del modulo: prima l'email principale
  done = current.filter(function (e) { return done.indexOf(e) > -1; });
  var text = (done.length ? '✓ ' + done.join(', ') : '') + (result === 'pending' ? (done.length ? ' · ' : '') + CONFIRM_PENDING : '');
  if (text !== before) cell.setValue(safeText_(text));
  return result;
}

// Gli indirizzi che hanno già ricevuto la mail, letti dalla cella "Mail di conferma"
function confirmedEmails_(text) {
  var sent = String(text || '').split('⏳')[0];
  return (sent.match(/[^\s,·✓']+@[^\s,·]+/g) || []).map(function (e) { return e.toLowerCase(); });
}

// La mail, in testo semplice e in HTML (i dati degli ospiti sempre "escaped")
function confirmMessage_(to, cc, contact) {
  var T = CONFIRM_TEXTS[contact.lang] || CONFIRM_TEXTS.it;
  var emails = [contact.email, contact.email2].filter(String).join(', ');
  var phones = contact.phones.join(', ');
  var hello = T.hello.replace('{name}', contact.name);
  var rows = [[T.names, contact.name], [T.email, emails], [T.phones, phones]];
  var a = contact.address;
  if (a) {
    rows.push([T.address, [a.street, a.street2, (a.zip + ' ' + a.city).trim(), countryName_(a.country, contact.lang)]
      .filter(String).join(', ')]);
  }

  var body = [
    hello, '', T.intro, ''
  ].concat(rows.map(function (r) { return r[0] + ': ' + r[1]; })).concat(['',
    T.date, '', T.notRsvp, '', T.spam, '', T.fix, SITE_URL, '', T.bye, 'Alice & Max'
  ]).join('\n');

  var p = function (s) { return '<p style="margin:0 0 14px">' + s + '</p>'; };
  var html = '<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1f3a5f;max-width:560px">' +
    p(escapeHtml_(hello)) + p(escapeHtml_(T.intro)) +
    '<table style="margin:0 0 14px;border-collapse:collapse">' +
    rows.map(function (r) {
      return '<tr><td style="padding:2px 16px 2px 0;color:#5b6b80">' + escapeHtml_(r[0]) + '</td><td style="color:#1f3a5f">' + escapeHtml_(r[1]) + '</td></tr>';
    }).join('') + '</table>' +
    p('<strong>' + escapeHtml_(T.date) + '</strong>') + p(escapeHtml_(T.notRsvp)) + p(escapeHtml_(T.spam)) +
    p(escapeHtml_(T.fix) + ' <a href="' + SITE_URL + '">' + SITE_URL.replace('https://', '') + '</a>') +
    p(escapeHtml_(T.bye) + '<br>Alice &amp; Max') + '</div>';

  var message = { to: to.join(','), name: CONFIRM_SENDER_NAME, subject: T.subject, body: body, htmlBody: html };
  if (cc) message.cc = cc;
  return message;
}

/* ---------- Messaggi dalla sezione "Contatti" ---------- */

// Un messaggio scritto da un ospite: arriva per mail a chi ha pubblicato lo script (Alice) e a Max.
// Vale solo con un codice giusto. Resta anche nello Storico; se la mail non parte, il sito lo dice all'ospite.
function message_(data) {
  if (isBlocked_()) return { ok: false, error: 'busy' };
  var guest = findGuest_(data.code);
  if (!guest) {
    registerFailure_();
    return { ok: false, error: 'not_found' };
  }
  var text = String(data.message || '').trim();
  var email = String(data.email || '').trim().slice(0, 200);
  if (!text || text.length > MAX_MESSAGE_LENGTH) return { ok: false, error: 'invalid' };
  if (email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(email)) return { ok: false, error: 'invalid' };
  var phone = String(data.phone || '').trim();
  if (phone && !/^\+\d{7,15}$/.test(phone)) return { ok: false, error: 'invalid' };

  var ss = SpreadsheetApp.getActive();
  // senza nessun contatto non sapremmo come rispondere: ne serve almeno uno
  var contact = contactForCode_(ss, guest.code);
  if (!contact.emails.length && !contact.phones.length && !email && !phone) return { ok: false, error: 'contact' };

  var cache = CacheService.getScriptCache();
  var key = 'messages_' + normalizeCode_(guest.code);
  var count = Number(cache.get(key) || 0);
  if (count >= MAX_MESSAGES_PER_INVITE) return { ok: false, error: 'limit' };
  cache.put(key, String(count + 1), 21600);

  // si accettano solo i contatti che mancano: quelli già nel foglio dal sito non si cambiano
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    contact = contactForCode_(ss, guest.code);
    email = contact.emails.length ? '' : email;
    phone = contact.phones.length ? '' : phone;
    if (email || phone) {
      var lang = LANGS.indexOf(data.lang) > -1 ? data.lang : (guest.lang || contact.lang || 'it');
      saveMissingContact_(ss, guest, email, phone, lang, new Date());
      if (email) contact.emails = [email];
      if (phone) contact.phones = [phone];
    }
  } finally {
    lock.releaseLock();
  }

  var problem = '';
  try {
    var message = guestMessage_(guest, text, contact.emails, contact.phones);
    if (MailApp.getRemainingDailyQuota() < message.to.split(',').length) problem = 'limite giornaliero di Gmail';
    else MailApp.sendEmail(message);
  } catch (err) {
    problem = String(err);
  }
  var log = ss.getSheetByName(SHEET_LOG) || getOrCreateSheet_(ss, SHEET_LOG, LOG_HEADERS);
  log.appendRow([new Date(), guest.code, problem ? 'Messaggio: mail non partita' : 'Messaggio',
    safeText_(text + (email || phone ? '\n(' + [email, phone].filter(String).join(', ') + ')' : '') + (problem ? '\n– ' + problem : ''))]);
  return problem ? { ok: false, error: 'mail' } : { ok: true };
}

// La mail per Alice e Max (il testo dell'ospite sempre "escaped"). «Rispondi» scrive direttamente all'ospite.
function guestMessage_(guest, text, emails, phones) {
  var to = [Session.getEffectiveUser().getEmail(), CONFIRM_CC].filter(function (e, i, all) {
    return e && all.map(function (x) { return x.toLowerCase(); }).indexOf(e.toLowerCase()) === i;
  });
  var names = guest.names.join(', ');
  var from = names + ' (' + guest.code + ')';
  var answer = (emails.length ? 'Per rispondere: ' + emails.join(', ') : 'Non abbiamo una loro email: rispondete per telefono o WhatsApp.') +
    (phones.length ? ' – Cellulare: ' + phones.join(', ') : '');
  var message = {
    to: to.join(','), name: CONFIRM_SENDER_NAME, subject: 'Messaggio dal sito: ' + names,
    body: [from, '', text, '', answer].join('\n'),
    htmlBody: '<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1f3a5f;max-width:560px">' +
      '<p><strong>' + escapeHtml_(from) + '</strong></p><p style="white-space:pre-wrap">' + escapeHtml_(text).replace(/\n/g, '<br>') + '</p>' +
      '<p style="color:#5b6b80">' + escapeHtml_(answer) + '</p></div>'
  };
  if (emails.length) message.replyTo = emails[0];
  return message;
}

/* ---------- RSVP: mail di conferma con le risposte ---------- */

var RSVP_TEXTS = {
  it: {
    // le chiavi con _one valgono quando l'invito è per una persona sola
    subject: 'Alice & Max · Le vostre risposte', subject_one: 'Alice & Max · Le tue risposte', hello: 'Ciao {names},',
    intro: 'grazie per averci risposto! Ecco le risposte che abbiamo registrato:',
    sunday: 'Domenica 19 settembre – Villa Marigola', monday: 'Sabato 18 settembre – cerimonia civile',
    aperitif: 'Sabato 18 settembre – apericena', boat: 'Sabato 18 settembre – giro in barca',
    yes: 'Sì', no: 'No', boatYes: 'Mi interessa', boatNo: 'No, grazie',
    diet: 'Esigenze alimentari', none: 'Nessuna', vegetarian: 'Vegetariano', vegan: 'Vegano', allergies: 'Allergie', plusOne: '+1',
    change: 'Potete rivedere o cambiare le risposte fino al 30 aprile 2027 da qui:',
    change_one: 'Puoi rivedere o cambiare le risposte fino al 30 aprile 2027 da qui:',
    later: 'Dopo quella data, per qualsiasi cambiamento contattateci personalmente.',
    later_one: 'Dopo quella data, per qualsiasi cambiamento contattaci personalmente.', bye: 'A presto!'
  },
  fr: {
    subject: 'Alice & Max · Vos réponses', hello: 'Bonjour {names},',
    intro: 'merci de nous avoir répondu ! Voici les réponses que nous avons enregistrées :',
    sunday: 'Dimanche 19 septembre – Villa Marigola', monday: 'Samedi 18 septembre – cérémonie civile',
    aperitif: 'Samedi 18 septembre – apéritif dînatoire', boat: 'Samedi 18 septembre – balade en bateau',
    yes: 'Oui', no: 'Non', boatYes: 'Ça m\'intéresse', boatNo: 'Non merci',
    diet: 'Régime alimentaire', none: 'Aucun', vegetarian: 'Végétarien', vegan: 'Végan', allergies: 'Allergies', plusOne: '+1',
    change: 'Vous pouvez revoir ou modifier vos réponses jusqu\'au 30 avril 2027 ici :',
    later: 'Après cette date, contactez-nous personnellement pour tout changement.', bye: 'À bientôt !'
  },
  en: {
    subject: 'Alice & Max · Your answers', hello: 'Hi {names},',
    intro: 'thank you for your reply! Here are the answers we have registered:',
    sunday: 'Sunday 19 September – Villa Marigola', monday: 'Saturday 18 September – civil ceremony',
    aperitif: 'Saturday 18 September – apericena', boat: 'Saturday 18 September – boat trip',
    yes: 'Yes', no: 'No', boatYes: 'Interested', boatNo: 'No, thanks',
    diet: 'Dietary requirements', none: 'None', vegetarian: 'Vegetarian', vegan: 'Vegan', allergies: 'Allergies', plusOne: '+1',
    change: 'You can review or change your answers until 30 April 2027 here:',
    later: 'After that date, please contact us personally about any change.', bye: 'See you soon!'
  }
};

// Manda le risposte a tutte le email dell'invito e scrive l'esito in Risposte (colonna M, prima riga dell'invito).
// Come per i contatti, non lancia mai errori: se la mail non parte, le risposte restano salvate e la cella dice ⏳.
function confirmRsvp_(sheet, row, answer, emails, log, limited) {
  var cell = sheet.getRange(row, ANSWER_MAIL_COLUMN);
  if (!emails.length) {
    cell.setValue('nessuna email');
    return 'none';
  }
  var cc = emails.some(function (e) { return e.toLowerCase() === CONFIRM_CC; }) ? '' : CONFIRM_CC;
  var problem = '';
  try {
    var cache = CacheService.getScriptCache();
    var key = 'rsvpMail_' + normalizeCode_(answer.code);
    var count = Number(cache.get(key) || 0);
    if (limited && count >= MAX_RSVP_MAILS_PER_INVITE) problem = 'troppe modifiche di seguito';
    else if (MailApp.getRemainingDailyQuota() < emails.length + (cc ? 1 : 0)) problem = 'limite giornaliero di Gmail';
    else {
      MailApp.sendEmail(rsvpMessage_(emails, cc, answer));
      cache.put(key, String(count + 1), 21600);
    }
  } catch (err) {
    problem = String(err);
  }
  cell.setValue(problem ? CONFIRM_PENDING : '✓ ' + emails.join(', '));
  log.appendRow([new Date(), answer.code, problem ? 'Mail RSVP non partita' : 'Mail RSVP',
    safeText_(emails.join(', ') + (problem ? ' – ' + problem : ''))]);
  return problem ? 'pending' : 'sent';
}

// La mail, in testo semplice e in HTML (nomi e allergie sempre "escaped")
function rsvpMessage_(to, cc, answer) {
  var T = RSVP_TEXTS[answer.lang] || RSVP_TEXTS.it;
  var hosts = answer.people.filter(function (p) { return !p.plusOne; }).map(function (p) { return p.name; });
  var say = function (key) { return (hosts.length === 1 && T[key + '_one']) || T[key]; };
  var hello = T.hello.replace('{names}', function () { return hosts.join(', '); });
  var link = SITE_URL + '/sito-completo.html?code=' + encodeURIComponent(answer.code) + '#rsvp';
  var blocks = answer.people.map(function (p) {
    var lines = [
      [T.sunday, p.sunday ? T.yes : T.no], [T.monday, p.monday ? T.yes : T.no],
      [T.aperitif, p.aperitif ? T.yes : T.no], [T.boat, p.boat ? T.boatYes : T.boatNo]
    ];
    if (p.diet) lines.push([T.diet, T[p.diet]]);
    if (p.allergies) lines.push([T.allergies, p.allergies]);
    return { name: p.name + (p.plusOne ? ' (' + T.plusOne + ')' : ''), lines: lines };
  });

  var body = [hello, '', T.intro, ''].concat(blocks.map(function (b) {
    return [b.name].concat(b.lines.map(function (l) { return '  ' + l[0] + ': ' + l[1]; })).join('\n') + '\n';
  })).concat([say('change'), link, '', say('later'), '', T.bye, 'Alice & Max']).join('\n');

  var p = function (s) { return '<p style="margin:0 0 14px">' + s + '</p>'; };
  var html = '<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1f3a5f;max-width:560px">' +
    p(escapeHtml_(hello)) + p(escapeHtml_(T.intro)) +
    blocks.map(function (b) {
      return p('<strong>' + escapeHtml_(b.name) + '</strong>').replace('0 0 14px', '0 0 4px') +
        '<table style="margin:0 0 18px;border-collapse:collapse">' + b.lines.map(function (l) {
          return '<tr><td style="padding:2px 16px 2px 0;color:#5b6b80">' + escapeHtml_(l[0]) + '</td><td style="color:#1f3a5f">' + escapeHtml_(l[1]) + '</td></tr>';
        }).join('') + '</table>';
    }).join('') +
    p(escapeHtml_(say('change')) + ' <a href="' + escapeHtml_(link) + '">' + SITE_URL.replace('https://', '') + '</a>') +
    p(escapeHtml_(say('later'))) + p(escapeHtml_(T.bye) + '<br>Alice &amp; Max') + '</div>';

  var message = { to: to.join(','), name: CONFIRM_SENDER_NAME, subject: say('subject'), body: body, htmlBody: html };
  if (cc) message.cc = cc;
  return message;
}

// Dal menu: le mail RSVP rimaste ⏳. Restituisce { sent, pending }.
function runMissingRsvpMails_(ss) {
  var totals = { sent: 0, pending: 0 };
  var sheet = ss.getSheetByName(SHEET_ANSWERS);
  if (!sheet || sheet.getLastRow() < 2) return totals;
  var log = ss.getSheetByName(SHEET_LOG) || getOrCreateSheet_(ss, SHEET_LOG, LOG_HEADERS);
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, ANSWER_HEADERS.length).getValues();
  rows.forEach(function (r, i) {
    if (String(r[ANSWER_MAIL_COLUMN - 1]).indexOf('⏳') === -1) return;
    var people = rows.filter(function (x) { return x[1] === r[1]; }).map(answerFromRow_);
    var result = confirmRsvp_(sheet, i + 2, { code: String(r[1]), lang: String(r[5]), people: people }, contactForCode_(ss, r[1]).emails, log, false);
    if (result === 'sent') totals.sent++;
    if (result === 'pending') totals.pending++;
  });
  return totals;
}

// Il nome del paese nella lingua della mail (se Google non lo sa tradurre, in italiano)
function countryName_(code, lang) {
  try {
    var name = new Intl.DisplayNames([lang], { type: 'region' }).of(code);
    if (name && name !== code) return name;
  } catch (err) {}
  return COUNTRY_NAMES_IT[code] || code;
}

function escapeHtml_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Menu: manda le mail di conferma che mancano (righe con ⏳ o senza niente nella colonna J),
// finché il limite giornaliero di Gmail lo permette
function sendMissingConfirmations() {
  var message;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActive();
    message = runMissingConfirmations_(ss);
    var rsvp = runMissingRsvpMails_(ss);
    if (rsvp.sent) message += '\n\nRSVP: mandate ' + rsvp.sent + ' mail con le risposte.';
    if (rsvp.pending) message += '\n\n⏳ RSVP: ne restano ' + rsvp.pending + ' (il motivo è nello Storico).';
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getUi().alert(message);
}

function runMissingConfirmations_(ss) {
  var sheet = getOrCreateContactsSheet_(ss);
  var log = ss.getSheetByName(SHEET_LOG) || getOrCreateSheet_(ss, SHEET_LOG, LOG_HEADERS);
  var count = lastDataRow_(sheet, CONTACT_SCRIPT_COLUMNS) - 1;
  var rows = count > 0 ? sheet.getRange(2, 1, count, CONTACT_HEADERS.length).getValues() : [];
  var codeOf = {};
  Object.keys(COUNTRY_NAMES_IT).forEach(function (k) { codeOf[COUNTRY_NAMES_IT[k]] = k; });
  var sent = 0, pending = 0;
  rows.forEach(function (r, i) {
    var clean = function (v) { return String(v).replace(/^'/, '').trim(); };
    var email = clean(r[2]);
    if (!email) return;
    var lang = clean(r[6]);
    var result = confirmContact_(sheet, i + 2, {
      name: clean(r[1]), email: email, email2: clean(r[3]),
      phones: [clean(r[4]), clean(r[5])].filter(String), lang: LANGS.indexOf(lang) > -1 ? lang : 'it',
      address: clean(r[10]) ? {
        street: clean(r[10]), street2: clean(r[11]), zip: clean(r[12]), city: clean(r[13]), country: codeOf[clean(r[14])] || clean(r[14])
      } : null
    }, log);
    if (result === 'sent') sent++;
    if (result === 'pending') pending++;
  });
  return (sent ? 'Mandate ' + sent + ' mail di conferma.' : 'Nessuna mail di conferma da mandare.') +
    (pending ? '\n\n⏳ Ne restano ' + pending + ': Gmail ha raggiunto il limite di oggi (o c\'è stato un errore, vedi lo Storico). ' +
      'Riprovate domani con lo stesso menu.' : '');
}

// Menu: manda a voi (a chi ha pubblicato lo script) la mail di conferma nelle tre lingue,
// senza Max in copia, per vedere come arriva. Serve anche a dare a Google il permesso di mandare mail.
function sendTestConfirmations() {
  var me = Session.getEffectiveUser().getEmail();
  LANGS.forEach(function (lang) {
    MailApp.sendEmail(confirmMessage_([me], '', {
      name: 'Vanessa e Marco Rossi', email: me, email2: '', phones: ['+393331234567'], lang: lang,
      address: { street: 'Via dei Limoni 1', street2: '', zip: '19032', city: 'Lerici', country: 'IT' }
    }));
    MailApp.sendEmail(rsvpMessage_([me], '', {
      code: 'LIMONE-4K7', lang: lang, people: [
        { name: 'Vanessa', sunday: true, monday: true, aperitif: true, boat: true, diet: 'vegetarian', allergies: 'Noci' },
        { name: 'Leo', child: true, sunday: true, monday: false, aperitif: false, boat: false, diet: 'none', allergies: '' }
      ]
    }));
  });
  SpreadsheetApp.getUi().alert('Mandate 6 mail di prova (contatti e RSVP, in italiano, francese e inglese) a ' + me + '.\n\n' +
    'Nessuna riga è stata aggiunta al foglio.');
}


/* =========================================================
   Controlla i contatti: collega la scheda Contatti agli Invitati
   (menu 💍 Matrimonio → Controlla i contatti). Si può rilanciare quante volte serve.

   - 🟢 verde: il contatto è collegato a un solo invito, e quell'invito a un solo contatto.
     Il collegamento è il codice nella colonna "Codice invito" di Contatti.
   - 🟡 giallo: da guardare a mano. Il motivo è nella nota sulla cella del nome
     (passateci sopra col mouse): doppione, codice sbagliato, più inviti possibili…
   - nessun colore: nessun invito corrispondente.

   Un contatto si collega da solo quando i suoi nomi contengono TUTTI i nomi di un invito
   ("Veronica e Matteo Rossi" → invito "Veronica; Matteo"); se ne combaciano più di uno vince
   quello con più nomi. Un codice già scritto a mano in Contatti non viene mai cambiato.
   In Invitati, dalla colonna F, compaiono email e cellulari letti da Contatti tramite il codice.
   ========================================================= */

var CHECK_GREEN = '#d9ead3';
var CHECK_YELLOW = '#fff2cc';
var CHECK_NOTE = '🔎 ';                                  // le note che iniziano così sono del controllo
var NAME_JOINERS = ['e', 'ed', 'et', 'and', 'y', 'und']; // "Veronica e Matteo": la "e" non è un nome
var INVITE_LINK_HEADERS = ['Email', 'Email 2', 'Cellulare (WhatsApp)', 'Cellulare 2'];
var INVITE_LINK_FIRST_COLUMN = 6;                        // F, subito dopo "Note (private)"

function checkContacts() {
  var message;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    message = runContactCheck_(SpreadsheetApp.getActive());
  } finally {
    lock.releaseLock();
  }
  SpreadsheetApp.getUi().alert(message);
}

function runContactCheck_(ss) {
  var guestsSheet = ss.getSheetByName(SHEET_GUESTS);
  var contactsSheet = getOrCreateContactsSheet_(ss);
  var linkColumns = INVITE_LINK_FIRST_COLUMN + INVITE_LINK_HEADERS.length - 1;

  // Prima si toglie tutto quello che aveva segnato il controllo precedente (colori e note 🔎),
  // anche sulle righe ormai vuote: se avete cancellato delle righe, il foglio torna pulito.
  clearCheckMarks_(contactsSheet, CONTACT_HEADERS.length, 2);
  if (guestsSheet) clearCheckMarks_(guestsSheet, linkColumns, 0);

  if (!guestsSheet || lastDataRow_(guestsSheet, 2) < 2) {
    if (guestsSheet) writeInviteLinks_(guestsSheet, 0);
    return 'La scheda Invitati è vuota: ho solo tolto i colori e le note del controllo precedente.\n\n' +
      'Inserite la lista degli inviti e rilanciate il controllo.';
  }

  var newCodes = fillMissingCodes_(guestsSheet);
  var inviteCount = lastDataRow_(guestsSheet, 2) - 1;
  var guestRows = guestsSheet.getRange(2, 1, inviteCount, 2).getValues();
  var invites = guestRows.map(function (r) {
    return { code: String(r[0]).trim(), names: String(r[1]).split(/[;\n]/).map(function (x) { return x.trim(); }).filter(String) };
  });

  var contactCount = lastDataRow_(contactsSheet, CONTACT_HEADERS.length) - 1;
  var contactRows = contactCount > 0 ? contactsSheet.getRange(2, 1, contactCount, CONTACT_HEADERS.length).getValues() : [];
  var contacts = contactRows.map(function (r) {
    return { name: String(r[1]), emails: [r[2], r[3]], phones: [r[4], r[5]], code: String(r[7]).trim() };
  });

  var result = linkContacts_(invites, contacts);

  // Contatti: codici nuovi, colori e note (le vostre note sulla cella del nome restano)
  if (contacts.length) {
    var codeRange = contactsSheet.getRange(2, 8, contacts.length, 1);
    var codes = codeRange.getValues();
    result.contacts.forEach(function (c, i) { if (c.newCode) codes[i][0] = c.newCode; });
    codeRange.setValues(codes);

    contactsSheet.getRange(2, 1, contacts.length, CONTACT_HEADERS.length).setBackgrounds(
      result.contacts.map(function (c) { return CONTACT_HEADERS.map(function () { return checkColor_(c.status); }); }));

    var noteRange = contactsSheet.getRange(2, 2, contacts.length, 1);
    var notes = noteRange.getNotes();
    result.contacts.forEach(function (c, i) {
      if (notes[i][0] || !c.notes.length) return;
      notes[i][0] = CHECK_NOTE + c.notes.join('\n');
    });
    noteRange.setNotes(notes);
  }

  // Invitati: colori e colonne con email e cellulari presi da Contatti
  guestsSheet.getRange(2, 1, inviteCount, linkColumns).setBackgrounds(
    result.invites.map(function (inv) {
      var row = [];
      for (var k = 0; k < linkColumns; k++) row.push(checkColor_(inv.status));
      return row;
    }));
  var linksWritten = writeInviteLinks_(guestsSheet, inviteCount);

  var t = result.totals;
  return 'Controllo fatto.\n\n' +
    '🟢 Contatti collegati a un invito: ' + t.linked + (t.newLinks ? ' (' + t.newLinks + ' collegati adesso)' : '') + '\n' +
    '🟡 Contatti da controllare: ' + t.check + '\n' +
    '⚪ Contatti senza un invito corrispondente: ' + t.unmatched + '\n' +
    '⚪ Inviti senza contatto: ' + t.invitesWithout + '\n' +
    (newCodes ? '\nCodici nuovi generati in Invitati: ' + newCodes + '\n' : '') +
    (t.check ? '\nIl motivo dei gialli è nella nota sulla cella del nome (in Contatti): passateci sopra col mouse.' : '') +
    (linksWritten ? '' : '\n\n⚠️ In Invitati le colonne F–I non sono vuote: non ho aggiunto email e cellulari. Liberatele e rilanciate.');
}

// Toglie colori e note 🔎 di un controllo precedente su tutte le righe sotto l'intestazione,
// comprese quelle ormai vuote. Le note scritte da voi restano.
function clearCheckMarks_(sheet, columns, noteColumn) {
  var rows = sheet.getMaxRows() - 1;
  if (rows < 1) return;
  sheet.getRange(2, 1, rows, columns).setBackground(null);
  if (!noteColumn) return;
  var range = sheet.getRange(2, noteColumn, rows, 1);
  var notes = range.getNotes();
  var changed = false;
  notes.forEach(function (r) {
    if (r[0] && r[0].indexOf(CHECK_NOTE) === 0) { r[0] = ''; changed = true; }
  });
  if (changed) range.setNotes(notes);
}

// L'ultima riga con qualcosa scritto nelle prime colonne (le formule più a destra non contano)
function lastDataRow_(sheet, columns) {
  var last = sheet.getLastRow();
  if (last < 2) return 1;
  var values = sheet.getRange(2, 1, last - 1, columns).getValues();
  for (var i = values.length - 1; i >= 0; i--) {
    if (values[i].some(function (v) { return String(v).trim() !== ''; })) return i + 2;
  }
  return 1;
}

/* Il cuore del controllo, senza leggere né scrivere il foglio (così si può provare anche fuori).
   invites:  [{ code, names: ['Veronica', 'Matteo'] }]
   contacts: [{ name, emails: [..], phones: [..], code }]
   Restituisce per ogni contatto { status: 'green'|'yellow'|'', notes: [], newCode }
   e per ogni invito { status }. */
function linkContacts_(invites, contacts) {
  var byCode = {};
  var inv = invites.map(function (x, i) {
    var item = { code: x.code, key: normalizeCode_(x.code), row: i + 2, names: x.names,
      words: x.names.map(nameWords_).filter(function (w) { return w.length; }), contacts: [], maybe: false };
    if (item.key && item.words.length && !byCode[item.key]) byCode[item.key] = item;
    return item;
  });
  var usable = inv.filter(function (x) { return x.key && x.words.length; });

  var con = contacts.map(function (x, i) {
    return {
      row: i + 2, words: nameWords_(x.name), code: String(x.code || '').trim(),
      emails: x.emails.map(function (e) { return String(e || '').replace(/^'/, '').trim().toLowerCase(); }).filter(String),
      phones: x.phones.map(function (p) { return String(p || '').replace(/^'/, '').replace(/[^\d+]/g, ''); }).filter(String),
      empty: !String(x.name || '').trim() && !String(x.emails[0] || '').trim(),
      notes: [], invite: null, newCode: '', status: ''
    };
  });

  // 1. email o cellulari ripetuti su più righe
  var seen = {};
  con.forEach(function (c) {
    c.emails.concat(c.phones).forEach(function (v) { (seen[v] = seen[v] || []).push(c); });
  });
  Object.keys(seen).forEach(function (v) {
    var list = seen[v].filter(function (c, k, all) { return all.indexOf(c) === k; });
    if (list.length < 2) return;
    list.forEach(function (c) {
      var others = list.filter(function (o) { return o !== c; }).map(function (o) { return o.row; });
      c.notes.push(v + ' compare anche alla riga ' + others.join(', ') + ': doppione?');
    });
  });

  // 2. codici già scritti in Contatti (a mano o da un controllo precedente): si controllano soltanto
  con.forEach(function (c) {
    if (!c.code) return;
    var target = byCode[normalizeCode_(c.code)];
    if (!target) { c.notes.push('Il codice ' + c.code + ' non esiste in Invitati.'); return; }
    c.invite = target;
    target.contacts.push(c);
    // nessun nome dell'invito nel contatto: forse il codice è stato copiato sulla riga sbagliata
    var similar = target.words.some(function (ws) { return containsAll_(c.words, ws); });
    if (!similar) c.notes.push('Il codice ' + target.code + ' è di ' + target.names.join(', ') + ': è la riga giusta?');
  });

  // 3. per ogni contatto, l'invito più preciso i cui nomi ci sono tutti:
  //    prima quello con più nomi, poi quello con più parole (es. con il cognome)
  var score = function (x) { return x.words.length * 100 + [].concat.apply([], x.words).length; };
  var claims = [];
  con.forEach(function (c) {
    if (c.empty) return;
    var full = usable.filter(function (x) {
      return x.words.every(function (ws) { return containsAll_(c.words, ws); });
    });
    var best = 0;
    full.forEach(function (x) { best = Math.max(best, score(x)); });
    full = full.filter(function (x) { return score(x) === best; });

    // codice già scritto: se non è quello che i nomi suggeriscono, lo si dice e basta
    if (c.code) {
      if (c.invite && full.length && full.indexOf(c.invite) === -1) {
        c.notes.push('Dai nomi sembra piuttosto ' + full.map(describeInvite_).join(' / ') + '.');
        full.forEach(function (x) { x.maybe = true; });
      }
      return;
    }

    var taken = full.filter(function (x) { return x.contacts.length; });
    if (full.length === 1 && !taken.length) { claims.push({ contact: c, invite: full[0] }); return; }
    if (full.length > 1) {
      c.notes.push('Potrebbe essere più di un invito: ' + full.map(describeInvite_).join(' / '));
      full.forEach(function (x) { x.maybe = true; });
      return;
    }
    if (taken.length) {
      taken.forEach(function (x) {
        c.notes.push('Corrisponde a ' + describeInvite_(x) + ', che però è già collegato alla riga ' +
          x.contacts.map(function (o) { return o.row; }).join(', ') + '.');
        x.maybe = true;
      });
      return;
    }
    var partial = usable.filter(function (x) {
      return x.words.some(function (ws) { return containsAll_(c.words, ws); });
    });
    if (partial.length) {
      c.notes.push('In parte simile a: ' + partial.map(describeInvite_).join(' / ') + ' (iscritti separatamente?)');
      partial.forEach(function (x) { x.maybe = true; });
    }
  });

  // un invito reclamato da un solo contatto si collega; da più contatti, no
  claims.forEach(function (cl) {
    var rivals = claims.filter(function (o) { return o.invite === cl.invite && o !== cl; });
    if (rivals.length) {
      cl.contact.notes.push('Anche la riga ' + rivals.map(function (o) { return o.contact.row; }).join(', ') +
        ' corrisponde a ' + describeInvite_(cl.invite) + ': doppione?');
      cl.invite.maybe = true;
      return;
    }
    cl.contact.invite = cl.invite;
    cl.contact.newCode = cl.invite.code;
    cl.invite.contacts.push(cl.contact);
  });

  // 4. un invito con più contatti collegati
  inv.forEach(function (x) {
    if (x.contacts.length < 2) return;
    x.contacts.forEach(function (c) {
      var others = x.contacts.filter(function (o) { return o !== c; }).map(function (o) { return o.row; });
      c.notes.push('Il codice ' + x.code + ' è anche alla riga ' + others.join(', ') + '.');
    });
  });

  // colori e totali
  var totals = { linked: 0, newLinks: 0, check: 0, unmatched: 0, invitesWithout: 0 };
  con.forEach(function (c) {
    if (c.empty) return;
    c.status = c.notes.length ? 'yellow' : c.invite ? 'green' : '';
    // un collegamento automatico si scrive solo se la riga è davvero a posto
    if (c.status === 'yellow' && c.newCode) {
      c.invite.contacts.splice(c.invite.contacts.indexOf(c), 1);
      c.invite.maybe = true;
      c.invite = null;
      c.newCode = '';
    }
    if (c.status === 'green') { totals.linked++; if (c.newCode) totals.newLinks++; }
    else if (c.status === 'yellow') totals.check++;
    else totals.unmatched++;
  });
  inv.forEach(function (x) {
    var ok = x.contacts.length === 1 && x.contacts[0].status === 'green';
    x.status = ok ? 'green' : (x.contacts.length || x.maybe) ? 'yellow' : '';
    if (x.words.length && !x.contacts.length) totals.invitesWithout++;
  });

  return {
    contacts: con.map(function (c) { return { status: c.status, notes: c.notes, newCode: c.newCode }; }),
    invites: inv.map(function (x) { return { status: x.status }; }),
    totals: totals
  };
}

// "Véronica e Matteo D'Amico" → ['veronica', 'matteo', 'd', 'amico']
function nameWords_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]+/g, ' ').trim().split(' ')
    .filter(function (w) { return w && NAME_JOINERS.indexOf(w) === -1; });
}

function containsAll_(words, wanted) {
  return wanted.every(function (w) { return words.indexOf(w) > -1; });
}

function describeInvite_(x) {
  return x.code + ' (' + x.names.join(', ') + ')';
}

function checkColor_(status) {
  return status === 'green' ? CHECK_GREEN : status === 'yellow' ? CHECK_YELLOW : null;
}

// In Invitati, colonne F–I: email e cellulari letti da Contatti tramite il codice (formule,
// quindi sempre aggiornate). Se quelle colonne contengono altro, non tocca niente e restituisce false.
function writeInviteLinks_(sheet, count) {
  var headerRange = sheet.getRange(1, INVITE_LINK_FIRST_COLUMN, 1, INVITE_LINK_HEADERS.length);
  var headers = headerRange.getValues()[0];
  var free = headers.every(function (h, i) { return h === '' || h === INVITE_LINK_HEADERS[i]; });
  if (!free) return false;
  headerRange.setValues([INVITE_LINK_HEADERS]).setFontWeight('bold');

  var sourceColumns = ['C', 'D', 'E', 'F']; // Email, Email 2, Cellulare, Cellulare 2 in Contatti
  var formulas = [];
  for (var r = 2; r < count + 2; r++) {
    formulas.push(sourceColumns.map(function (col) {
      return '=IF($A' + r + '="";"";IFERROR(INDEX(' + SHEET_CONTACTS + '!$' + col + ':$' + col + ';MATCH($A' + r + ';' +
        SHEET_CONTACTS + '!$H:$H;0))&"";""))';
    }));
  }
  if (count) sheet.getRange(2, INVITE_LINK_FIRST_COLUMN, count, INVITE_LINK_HEADERS.length).setFormulas(formulas);
  // sotto l'ultimo invito, niente formule rimaste da righe cancellate
  var below = sheet.getMaxRows() - count - 1;
  if (below > 0) sheet.getRange(count + 2, INVITE_LINK_FIRST_COLUMN, below, INVITE_LINK_HEADERS.length).clearContent();
  for (var c = 0; c < INVITE_LINK_HEADERS.length; c++) sheet.setColumnWidth(INVITE_LINK_FIRST_COLUMN + c, c < 2 ? 220 : 160);
  return true;
}


/* ---------- Lettura e scrittura del foglio ---------- */

function findGuest_(rawCode) {
  var wanted = normalizeCode_(rawCode);
  if (!wanted) return null;
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_GUESTS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, GUEST_EXTRA_COLUMN + 1).getValues();
  var split = function (v) { return String(v).split(/[;\n]/).map(function (s) { return s.trim(); }).filter(String); };
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (r[0] && normalizeCode_(r[0]) === wanted) {
      var names = split(r[1]);
      if (!names.length) return null;
      var lang = String(r[2]).trim().toLowerCase();
      return {
        code: String(r[0]).trim(),
        names: names,
        children: split(r[GUEST_EXTRA_COLUMN]),
        plusOne: /^(s[iì]|yes|y|oui|x|1|\+1|true|vero)$/i.test(String(r[GUEST_EXTRA_COLUMN - 1]).trim()),
        lang: LANGS.indexOf(lang) > -1 ? lang : ''
      };
    }
  }
  return null;
}

function readAnswers_(code) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_ANSWERS);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, ANSWER_HEADERS.length).getValues();
  var people = [], updatedAt = null;
  values.forEach(function (r) {
    if (String(r[1]) !== code) return;
    people.push(answerFromRow_(r));
    if (r[0] instanceof Date) updatedAt = r[0].toISOString();
  });
  return people.length ? { updatedAt: updatedAt, people: people } : null;
}

// Una riga di Risposte → la persona come la usa il sito (null = risposta che manca)
function answerFromRow_(r) {
  var yesNo = function (v) { return v === 'Sì' ? true : v === 'No' ? false : null; };
  var text = function (v) { return String(v).replace(/^'/, ''); };
  var person = {
    name: text(r[2]), sunday: yesNo(r[3]), monday: yesNo(r[4]), aperitif: yesNo(r[7]), boat: yesNo(r[8]),
    diet: Object.keys(DIETS_IT).filter(function (k) { return DIETS_IT[k] === r[9]; })[0] || '',
    allergies: text(r[10])
  };
  if (r[6] === 'Sì') person.plusOne = true;
  if (r[11] === 'Sì') person.child = true;
  return person;
}

function deleteAnswerRows_(sheet, code) {
  var last = sheet.getLastRow();
  if (last < 2) return false;
  var codes = sheet.getRange(2, 2, last - 1, 1).getValues();
  var found = false;
  for (var i = codes.length - 1; i >= 0; i--) {
    if (String(codes[i][0]) === code) {
      sheet.deleteRow(i + 2);
      found = true;
    }
  }
  return found;
}

function getOrCreateSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return sheet;
}


/* ---------- Utilità ---------- */

function normalizeCode_(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function randomCode_() {
  var word = CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)];
  var tail = '';
  for (var i = 0; i < 3; i++) tail += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  return word + '-' + tail;
}

// Evita che un testo che inizia con = + - @ venga interpretato come formula
function safeText_(s) {
  s = String(s || '');
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function isClosed_() {
  if (!RSVP_DEADLINE) return false;
  var end = new Date(RSVP_DEADLINE + 'T23:59:59');
  return new Date() > end;
}

function isBlocked_() {
  var n = Number(CacheService.getScriptCache().get('failed') || 0);
  return n >= MAX_FAILED_ATTEMPTS;
}

function registerFailure_() {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get('failed') || 0) + 1;
  cache.put('failed', String(n), BLOCK_WINDOW_SECONDS);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
