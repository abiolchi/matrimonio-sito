"""
Controlli automatici del sito: li lancia GitHub a ogni Pull Request
(.github/workflows/controllo-sito.yml). Se passano, la Pull Request si può unire.

Il sito non ha un "build": qui lo si apre in un browser vero (Chromium, senza finestra)
e si controlla che tutto funzioni. La rete verso Google è finta, quindi nessun dato
arriva al foglio vero.

Per lanciarli in locale:
    python3 -m venv .venv && .venv/bin/pip install playwright==1.48.0
    .venv/bin/playwright install chromium
    .venv/bin/python tests/controlla_sito.py
"""

import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PAGES = {
    "avviso (pagina principale)": ("index.html", "WAIT_TRANSLATIONS"),
    "benvenuto": ("benvenuto.html", "WELCOME_TRANSLATIONS"),
    "save the date": ("save-the-date.html", "STD_TRANSLATIONS"),
    "sito completo": ("sito-completo.html", "TRANSLATIONS"),
    "dove dormire": ("dove-dormire.html", "STAY_TRANSLATIONS"),
    "foto": ("foto.html", "PHOTO_TRANSLATIONS"),
}
LANGS = ["it", "fr", "en"]
PUBLIC_PAGE = "index.html"  # l'unica che i motori di ricerca possono mostrare: le altre hanno noindex

# L'indirizzo del deployment VERO dello script Google (quello del foglio con i dati veri).
# js/config.js deve contenere proprio questo: non vuoto (modalità di prova) e non quello
# di una copia di prova del foglio. Se un giorno create apposta un NUOVO deployment
# (nuovo indirizzo), aggiornatelo sia in js/config.js sia qui.
SITE_DOMAIN = "alicemaxlerici.it"  # il dominio comprato da Alice e Max (file CNAME, letto da GitHub Pages)
PRODUCTION_ENDPOINT = "https://script.google.com/macros/s/AKfycbxwLz1Hx73wcOQtGQdcCOK7nOjv7N1a4Jv9vuILEX0J4i_zeDZgBoY14-SGdWXNwSg/exec"
# Il sito è aperto agli invitati? Finché è False, benvenuto e area personale si vedono solo in prova.
# Diventa True (qui e in js/config.js, siteOpen) solo quando lo decidono Alice e Max.
SITE_OPEN = False
SIZES = {"desktop": (1280, 900), "telefono": (390, 844)}

failures = []


def check(ok, message):
    print(("  ✓ " if ok else "  ✗ ") + message)
    if not ok:
        failures.append(message)
    return ok


def section(title):
    print("\n" + title)


# =========================================================
# 1. File citati e testi tradotti (senza browser)
# =========================================================

class Refs(HTMLParser):
    """Raccoglie i file locali citati e le chiavi data-i18n di una pagina."""

    def __init__(self):
        super().__init__()
        self.files, self.keys = set(), set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        for attr in ("src", "href"):
            url = a.get(attr) or ""
            if url and not re.match(r"^(https?:|mailto:|#|data:)", url):
                self.files.add(url.split("?")[0].split("#")[0])
        for attr in ("data-i18n", "data-i18n-alt", "data-i18n-aria", "data-i18n-href"):
            if a.get(attr):
                self.keys.add(a[attr])


def static_checks():
    section("Indirizzo dello script Google (js/config.js)")
    found = re.search(r'endpoint\s*:\s*"([^"]*)"', (ROOT / "js/config.js").read_text(encoding="utf-8"))
    endpoint = found.group(1) if found else None
    detail = ("" if endpoint == PRODUCTION_ENDPOINT else
              " (non trovo «endpoint» nel file)" if endpoint is None else
              " (è vuoto: il sito sarebbe in modalità di prova e non salverebbe niente)" if not endpoint else
              " (c'è un altro indirizzo: è quello di una copia di prova del foglio?)")
    check(endpoint == PRODUCTION_ENDPOINT, "js/config.js usa il deployment vero" + detail)
    opened = re.search(r"^\s*siteOpen\s*:\s*(true|false)\b", (ROOT / "js/config.js").read_text(encoding="utf-8"), re.M)
    check(bool(opened) and (opened.group(1) == "true") == SITE_OPEN,
          "js/config.js: il sito è " + ("aperto agli invitati" if SITE_OPEN else "chiuso (si entra solo in prova)"))

    section("Dominio (file CNAME)")
    cname = (ROOT / "CNAME").read_text(encoding="utf-8").strip() if (ROOT / "CNAME").exists() else None
    check(cname == SITE_DOMAIN, f"CNAME contiene {SITE_DOMAIN}" + ("" if cname == SITE_DOMAIN else
          " (il file manca: GitHub Pages smetterebbe di usare il dominio)" if cname is None else f" (c'è «{cname}»)"))

    section("Paesi dell'indirizzo")
    site = set(re.findall(r"\b([A-Z]{2}): /", re.search(r"var ZIP_FORMATS = \{(.*?)\};", (ROOT / "js/save-the-date.js").read_text(encoding="utf-8"), re.S).group(1)))
    script = set(re.findall(r"\b([A-Z]{2}): '", re.search(r"var COUNTRY_NAMES_IT = \{(.*?)\};", (ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"), re.S).group(1)))
    check(site == script and "GB" in site and "IT" in site, f"sito e script accettano gli stessi {len(site)} paesi" +
          ("" if site == script else f" (solo nel sito: {sorted(site - script)}, solo nello script: {sorted(script - site)})"))

    section("Data limite dell'RSVP")
    deadline = re.search(r"RSVP_DEADLINE = '(\d{4})-(\d{2})-(\d{2})'", (ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"))
    texts = re.findall(r'(?:rsvpDeadline|closedNote): "([^"]*)"', (ROOT / "js/i18n.js").read_text(encoding="utf-8"))
    months = {"04": ("aprile", "avril", "April")}
    ok = bool(deadline) and len(texts) == 6 and all(
        deadline.group(1) in x and str(int(deadline.group(3))) in x and any(m in x for m in months.get(deadline.group(2), ())) for x in texts)
    check(ok, "la data scritta nel sito è quella di RSVP_DEADLINE in Code.gs")

    section("Motori di ricerca")
    for page, _ in PAGES.values():
        noindex = '<meta name="robots" content="noindex">' in (ROOT / page).read_text(encoding="utf-8")
        if page == PUBLIC_PAGE:
            check(not noindex, f"{page}: è la pagina pubblica, senza noindex")
        else:
            check(noindex, f"{page}: ha noindex (non deve comparire nelle ricerche)")

    section("Hotel: dati privati fuori dal repository (è pubblico)")
    listed = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.splitlines()
    data_files = [f for f in listed if re.search(r"hotel[^/]*\.(json|csv|tsv|xlsx?)$", f, re.I)]
    check(not data_files, "nessun file con la lista degli hotel" + (f" ({', '.join(data_files)})" if data_files else ""))
    leaks = []
    for f in listed:
        if f.endswith((".js", ".html", ".gs", ".md", ".txt")) and (ROOT / f).is_file():
            text = (ROOT / f).read_text(encoding="utf-8", errors="replace")
            # prezzi delle camere (solo quelli inventati di js/prova.js) e stati interni della mappa di lavoro
            if (f != "js/prova.js" and re.search(r"""\b(was|p)["']?\s*:\s*\d+[\d.]*\s*,\s*["']?(n|was|same)\b""", text)) or \
               re.search(r"""status["']?\s*:\s*["'](To Do|Rispondi|In attesa|Contattati|Prenotato|Opzione)""", text):
                leaks.append(f)
    check(not leaks, "nessun prezzo concordato né stato interno nei file" + (f" ({', '.join(leaks)})" if leaks else ""))
    fake = re.findall(r'id: "[^"]+", name: "([^"]+)"', (ROOT / "js/prova.js").read_text(encoding="utf-8"))
    check(len(fake) == 3 and all(n.startswith("Hotel di prova") for n in fake), "gli hotel della modalità di prova sono inventati")

    section("File citati")
    for name, (page, _) in PAGES.items():
        refs = Refs()
        refs.feed((ROOT / page).read_text(encoding="utf-8"))
        missing = sorted(f for f in refs.files if f and not (ROOT / f).exists())
        check(not missing, f"{page}: tutti i file citati esistono" + (f" (mancano: {', '.join(missing)})" if missing else ""))
        PAGES[name] = PAGES[name] + (refs.keys,)

    for css in sorted((ROOT / "css").glob("*.css")):
        urls = re.findall(r"url\(['\"]?([^'\")]+)['\"]?\)", css.read_text(encoding="utf-8"))
        missing = [u for u in urls if not u.startswith(("http", "data:")) and not (css.parent / u).resolve().exists()]
        check(not missing, f"css/{css.name}: tutte le immagini citate esistono" + (f" (mancano: {', '.join(missing)})" if missing else ""))


def translation_checks(browser):
    section("Traduzioni")
    page = browser.new_page()
    for name, (html, var, keys) in PAGES.items():
        script = {"TRANSLATIONS": "js/i18n.js", "STD_TRANSLATIONS": "js/save-the-date-i18n.js",
                  "WELCOME_TRANSLATIONS": "js/benvenuto-i18n.js", "WAIT_TRANSLATIONS": "js/attesa-i18n.js",
                  "STAY_TRANSLATIONS": "js/dove-dormire-i18n.js", "PHOTO_TRANSLATIONS": "js/foto-i18n.js"}[var]
        page.set_content("<!doctype html><title>t</title>")
        page.add_script_tag(content=(ROOT / script).read_text(encoding="utf-8"))
        data = page.evaluate(f"window.{var}")
        check(sorted(data) == sorted(LANGS), f"{script}: ci sono le tre lingue")
        # una chiave scritta due volte nella stessa lingua: vince l'ultima, e il primo testo sparisce senza errori
        twice = set()
        for block in re.split(r"\n  (?:it|fr|en): \{", (ROOT / script).read_text(encoding="utf-8"))[1:]:
            names = re.findall(r"(?m)(?:^    |\", )(\w+): (?=[\"'\[{])", block)
            twice |= {n for n in names if names.count(n) > 1}
        check(not twice, f"{script}: nessun testo scritto due volte" + (f" ({', '.join(sorted(twice))})" if twice else ""))
        base = set(data["it"])
        for lang in ["fr", "en"]:
            other = set(data[lang])
            # le chiavi "_one" (versione per una persona) possono mancare: si usa quella normale
            missing = sorted(k for k in base - other if not k.endswith("_one"))
            extra = sorted(other - base)
            check(not missing, f"{script}: in {lang} ci sono tutti i testi dell'italiano" + (f" (mancano: {', '.join(missing)})" if missing else ""))
            check(not extra, f"{script}: in {lang} non ci sono testi in più" + (f" ({', '.join(extra)})" if extra else ""))
        unknown = sorted(k for k in keys if k not in base)
        check(not unknown, f"{html}: ogni data-i18n ha il suo testo" + (f" (sconosciute: {', '.join(unknown)})" if unknown else ""))
    page.close()


# =========================================================
# 2. Pagine nel browser: lingue, telefono, errori
# =========================================================

# hotel inventati: quelli veri stanno solo nel foglio di Alice e Max
def _t(text):
    return {lang: f"{text} ({lang})" for lang in LANGS}


TEST_HOTELS = [
    {"id": "uno", "name": "Hotel <b>Uno</b>", "area": "Lerici", "lat": 44.0752, "lng": 9.9085, "car": 5, "walk": 15, "until": None,
     "rooms": [{"t": _t("Matrimoniale"), "p": 160, "was": 200, "n": 3}, {"t": _t("Singola"), "p": 80, "was": 100, "n": 1}],
     "minNights": None, "treatment": _t("colazione"), "tax": None, "cancel": None, "parking": _t("gratuito"), "notes": [], "email": None, "link": None},
    {"id": "due", "name": "Hotel Due", "stars": 4, "area": "La Spezia", "lat": 44.108, "lng": 9.835, "car": 15, "walk": None, "until": _t("31/5"),
     "rooms": [{"t": _t("Doppia"), "p": 99.5, "was": 140, "n": 5}, {"t": _t("Doppia uso singola"), "p": 70, "was": 100, "same": True}],
     "minNights": _t("2"), "treatment": None, "tax": None, "cancel": None, "parking": None, "notes": [_t("nota **solo <i>12</i>** cifre")],
     "email": [{"name": "Nome <i>Finto</i>", "email": "nome@example.com"}, "info@example.com"], "phone": "+39 0187 000000", "link": "https://example.com/"},
    # a titolo informativo, a pochi metri dal primo: sulla mappa non si devono coprire
    {"id": "tre", "name": "Hotel Tre", "area": "Lerici", "info": True, "stars": 4, "lat": 44.0753, "lng": 9.9086, "car": 5, "walk": 15,
     "rooms": [], "parking": None, "tier": 3, "spa": _t("sauna"), "beach": _t("bagni <b>Tre</b>"), "notes": [], "link": "https://example.com/"},
]


def fake_google(context, guest=None, sent=None, previous=None, closed=False, mail="sent", hotels=None, message=None):
    """La rete esterna è finta: Google Fonts vuoto, script Google che risponde sempre ok."""

    def handle(route):
        req = route.request
        url = req.url
        if "fonts.googleapis.com" in url or "fonts.gstatic.com" in url:
            return route.fulfill(status=200, body="", content_type="text/css")
        if "script.google.com" in url:
            if req.method == "POST":
                data = json.loads(req.post_data or "{}")
                if sent is not None:
                    sent.append(data)
                body = {"ok": True, "updatedAt": "2027-01-01T10:00:00.000Z", "mail": mail}
                if data.get("action") == "message" and message:
                    body = message
                if data.get("action") == "heart":
                    body = {"ok": True, "hearts": 41 + int(data.get("count") or 0)}
            elif "action=hearts" in url:
                body = {"ok": True, "hearts": 41}
            elif "action=lookup" in url and guest:
                body = {"ok": True, "closed": closed, "guest": guest, "previous": previous,
                        "hotels": TEST_HOTELS if hotels is None else hotels}
            else:
                body = {"ok": True, "service": "rsvp"}
            return route.fulfill(status=200, body=json.dumps(body), content_type="application/json")
        return route.abort()

    context.route(re.compile(r"^https?://"), handle)


def invite(code="PROVA-1", names=("Giulia", "Marco"), children=(), plus=False, needs_email=False, lang="it", needs_contact=False):
    """Un invito come lo restituisce lookup_ in Code.gs."""
    return {"code": code, "names": list(names), "children": list(children), "plusOne": plus, "needsEmail": needs_email or needs_contact, "needsContact": needs_contact, "lang": lang}


# apre il sito nelle prove, qualunque sia siteOpen in js/config.js: così si controlla tutto anche mentre è chiuso
OPEN_SITE_JS = """(() => { let cfg; Object.defineProperty(window, 'RSVP_CONFIG', {
    get: () => cfg, set: v => { cfg = Object.assign({}, v, { siteOpen: %s }); } }); })()"""


def open_page(browser, html, lang, size=(1280, 900), query="", site_open=True, touch=False, **fake):
    # l'area personale (sito-completo.html) si apre solo con un codice: senza, torna al benvenuto (benvenuto.html)
    if html in ("sito-completo.html", "dove-dormire.html", "foto.html") and "code=" not in query:
        query += "&code=" + (fake.get("guest") or {}).get("code", "LIMONE-4K7")
        fake.setdefault("guest", invite("LIMONE-4K7", lang=lang))
    context = browser.new_context(viewport={"width": size[0], "height": size[1]}, has_touch=touch)
    context.set_default_timeout(10000)
    fake_google(context, **fake)
    context.add_init_script(OPEN_SITE_JS % json.dumps(site_open))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.goto((ROOT / html).as_uri() + f"?lang={lang}" + query)
    page.wait_for_load_state("load")
    return context, page, errors


def page_checks(browser):
    for name, (html, _var, _keys) in PAGES.items():
        section(f"Pagina: {name} ({html})")
        for lang in LANGS:
            for size_name, size in SIZES.items():
                context, page, errors = open_page(browser, html, lang, size)
                where = f"{lang}, {size_name}"
                check(page.evaluate("document.documentElement.lang") == lang, f"[{where}] si apre in {lang}")
                empty = page.evaluate("""() => [...document.querySelectorAll('[data-i18n]')]
                    .filter(el => !el.closest('[hidden]') && !el.textContent.trim() && !el.classList.contains('error'))
                    .map(el => el.dataset.i18n)""")
                check(not empty, f"[{where}] nessun testo vuoto" + (f" ({', '.join(empty)})" if empty else ""))
                broken = page.evaluate("""async () => {
                    const imgs = [...document.images];
                    imgs.forEach(i => i.loading = 'eager');
                    await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
                    return imgs.filter(i => !i.naturalWidth).map(i => i.getAttribute('src'));
                }""")
                check(not broken, f"[{where}] tutte le immagini si caricano" + (f" ({', '.join(broken)})" if broken else ""))
                if size_name == "telefono":
                    wide = page.evaluate("document.documentElement.scrollWidth")
                    check(wide <= size[0], f"[{where}] niente scroll orizzontale (larghezza {wide}px)")
                if html in ("save-the-date.html", "index.html"):
                    # la banda con le lingue resta in alto anche in fondo alla pagina, e si può cliccare
                    reachable = page.evaluate("""() => {
                        document.documentElement.style.scrollBehavior = 'auto';
                        window.scrollTo(0, document.documentElement.scrollHeight);
                        const b = document.querySelector('.langs button[data-lang="en"]').getBoundingClientRect();
                        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
                        return window.scrollY > 0 && b.top >= 0 && b.bottom <= 100 && !!hit && !!hit.closest('.langs');
                    }""")
                    check(reachable, f"[{where}] in fondo alla pagina le lingue sono ancora visibili in alto")
                check(not errors, f"[{where}] nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
                context.close()


# =========================================================
# 2a. Pagina principale: l'avviso «sito in preparazione»
# =========================================================

def wait_checks(browser):
    section("Pagina principale: avviso «sito in preparazione»")
    for size_name, size in SIZES.items():
        context, page, errors = open_page(browser, "index.html", "it", size)
        top = page.evaluate("""() => {
            const n = document.getElementById('wait-notice').getBoundingClientRect();
            const h = document.querySelector('h1.names').getBoundingClientRect();
            return n.top < h.top && n.bottom <= window.innerHeight;
        }""")
        check(page.locator("#wait-notice").is_visible() and "pazienza" in page.inner_text("#wait-notice") and top,
              f"[{size_name}] in cima, prima dei nomi, l'avviso «Ancora un po' di pazienza…»")
        shown = page.inner_text("main")
        check(all(w in shown for w in ["19 · 09 · 2027", "Villa Marigola", "Matrimonio civile", "Aperitivo di benvenuto"]),
              f"[{size_name}] sotto: data, programma di domenica e del sabato")
        check(page.locator(".std-photo img").is_visible(), f"[{size_name}] c'è la foto di Alice e Max")
        check(page.locator("form, input, textarea, select").count() == 0, f"[{size_name}] nessun modulo né casella")
        check(not errors, f"[{size_name}] nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
        context.close()
    context, page, errors = open_page(browser, "index.html", "en")
    page.click('.langs button[data-lang="fr"]')
    check("patience" in page.inner_text("#wait-notice") and page.get_attribute(".std-photo img", "alt").startswith("Alice et Max"),
          "cambiando lingua cambiano avviso e testi alternativi delle immagini")
    context.close()

    # cuori di incoraggiamento: totale dallo script, clic ravvicinati in una sola richiesta
    sent = []
    context, page, errors = open_page(browser, "index.html", "it", sent=sent)
    page.wait_for_selector("#heart-count:not([hidden])")
    check(page.inner_text("#heart-count") == "41 cuori finora", "cuori: si vede il totale arrivato dallo script (41)")
    for _ in range(3):
        page.click("#heart-btn")
    flying = page.locator(".flying-heart").count()
    check(flying > 0 and page.inner_text("#heart-count") == "44 cuori finora",
          f"cuori: a ogni clic volano dei cuoricini ({flying}) e il contatore sale subito")
    page.wait_for_timeout(1300)
    hearts = [x for x in sent if x.get("action") == "heart"]
    check(hearts == [{"action": "heart", "count": 3}], "cuori: 3 clic ravvicinati → una sola richiesta allo script con count 3" +
          ("" if len(hearts) == 1 else f" ({hearts})"))
    page.wait_for_timeout(1500)
    check(page.locator(".flying-heart").count() == 0, "cuori: i cuoricini spariscono dalla pagina dopo il volo")
    page.click('.langs button[data-lang="en"]')
    check(page.inner_text("#heart-count") == "44 hearts so far", "cuori: il contatore cambia lingua")
    check(not errors, "cuori: nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    context.close()


# =========================================================
# 2b. Pagina di benvenuto (benvenuto.html, per ora senza link): il codice personale
# =========================================================

def welcome_checks(browser):
    section("Benvenuto: codice personale")
    guest = invite("LIMONE-4K7", ["Giulia", "<b>Marco</b>"])
    context, page, errors = open_page(browser, "benvenuto.html", "it", guest=guest)
    visible = lambda sel: page.locator(sel).is_visible()

    shown = page.evaluate("document.querySelector('main').innerText")
    check("19 · 09 · 2027" in shown and "Villa" not in shown and "Lerici" not in shown,
          "si vede solo la data (niente luoghi né programma)")
    check(visible("#code-form") and not visible("#back-box"), "prima visita: c'è la casella del codice")
    page.click("#code-btn")
    check(visible("#code-error") and "codice" in page.inner_text("#code-error"), "codice vuoto → messaggio d'errore")

    # codice sbagliato: lo script finto risponde senza invitato
    page.route(re.compile(r"script\.google\.com.*action=lookup"), lambda r: r.fulfill(
        status=200, content_type="application/json", body=json.dumps({"ok": False, "error": "notfound"})))
    page.fill("#code", "PROVA-000")
    page.click("#code-btn")
    page.wait_for_selector("#code-error:not([hidden])")
    check("Non troviamo" in page.inner_text("#code-error") and page.url.split("?")[0].endswith("benvenuto.html"),
          "codice sbagliato → messaggio, si resta sulla pagina")
    page.unroute(re.compile(r"script\.google\.com.*action=lookup"))
    page.route(re.compile(r"script\.google\.com.*action=lookup"), lambda r: r.fulfill(
        status=200, content_type="application/json", body=json.dumps({"ok": False, "error": "busy"})))
    page.click("#code-btn")
    page.wait_for_function("document.getElementById('code-error').textContent.includes('Troppi')")
    check(True, "troppi tentativi → messaggio «Troppi tentativi»")
    page.unroute(re.compile(r"script\.google\.com.*action=lookup"))

    # codice giusto → si entra nel sito, che riconosce subito l'invito
    page.fill("#code", "limone-4k7")
    page.click("#code-btn")
    page.wait_for_url(re.compile(r"sito-completo\.html\?code="))
    check("code=LIMONE-4K7" in page.url, "codice giusto → si entra nel sito con il codice")
    page.wait_for_selector("#rsvp-form:not([hidden])")
    check(True, "il sito apre subito l'RSVP dell'invito")
    saved = page.evaluate("JSON.parse(localStorage.getItem('guestCode') || 'null')")
    check(saved and saved.get("code") == "LIMONE-4K7", "il dispositivo si ricorda il codice")

    # tornando: «Bentornati», niente casella
    page.goto((ROOT / "benvenuto.html").as_uri() + "?lang=it")
    page.wait_for_selector("#back-box:not([hidden])")
    title = page.inner_text("#back-title")
    check(not visible("#code-form") and "Giulia e <b>Marco</b>" in title,
          "tornando: «Bentornati, Giulia e Marco!» (i nomi sono solo testo)")
    check("code=LIMONE-4K7" in (page.get_attribute("#enter-link", "href") or ""), "tornando: «Entra» porta al sito con il codice")
    page.click("#lang-fr" if page.locator("#lang-fr").count() else '.langs button[data-lang="fr"]')
    check("Bon retour" in page.inner_text("#back-title") and " et " in page.inner_text("#back-title"), "tornando, in francese: «Bon retour, … et …»")
    page.click("#logout-btn")
    check(visible("#code-form") and not visible("#back-box") and page.evaluate("localStorage.getItem('guestCode')") is None
          and page.evaluate("document.activeElement.id") == "code",
          "«Non siete voi?» → il dispositivo dimentica il codice e torna la casella")

    # la lingua scelta nel benvenuto vince su quella dell'invito; senza scelta decide l'invito
    page.goto((ROOT / "benvenuto.html").as_uri())
    page.click('.langs button[data-lang="fr"]')
    page.fill("#code", "LIMONE-4K7")
    page.click("#code-btn")
    page.wait_for_url(re.compile(r"sito-completo\.html\?code="))
    page.wait_for_selector("#rsvp-form:not([hidden])")
    check(page.evaluate("document.documentElement.lang") == "fr", "lingua scelta nel benvenuto: resta anche nel sito")
    page.goto((ROOT / "sito-completo.html").as_uri() + "?code=LIMONE-4K7")
    page.wait_for_selector("#rsvp-form:not([hidden])")
    check(page.evaluate("document.documentElement.lang") == "it", "senza una scelta: il sito si apre nella lingua dell'invito")

    # link personale …/?code=…
    page.goto((ROOT / "benvenuto.html").as_uri() + "?code=LIMONE-4K7&lang=en")
    page.wait_for_url(re.compile(r"sito-completo\.html\?code=LIMONE-4K7"))
    check(True, "link personale ?code=… → si entra direttamente")
    check(not errors, "nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    context.close()


# =========================================================
# 2b-bis. Area personale (sito-completo.html): solo con il codice
# =========================================================

AREA_SECTIONS = ["day", "saturday", "rsvp", "travel", "stay", "around", "faq"]
AREA_MENU = [s for s in AREA_SECTIONS if s != "saturday"]  # «Programma» porta alla domenica, il giorno prima sta subito sotto


def area_checks(browser):
    section("Area personale")
    context, page, errors = open_page(browser, "benvenuto.html", "it")
    page.goto((ROOT / "sito-completo.html").as_uri() + "?lang=it")
    page.wait_for_url(re.compile(r"benvenuto\.html$"))
    check(True, "senza codice si torna al benvenuto")
    context.close()

    for size_name, size in SIZES.items():
        context, page, errors = open_page(browser, "sito-completo.html", "it", size)
        page.wait_for_selector("#part1:not([hidden])")
        found = page.evaluate("ids => ids.filter(id => document.getElementById(id))", AREA_SECTIONS)
        links = page.evaluate("() => [...document.querySelectorAll('.site-nav a')].map(a => a.getAttribute('href').slice(1))")
        check(found == AREA_SECTIONS and links == AREA_MENU,
              f"[{size_name}] sezioni nell'ordine giusto, sei voci nel menu" + ("" if found == AREA_SECTIONS and links == AREA_MENU else f" ({found} / {links})"))
        menu = page.evaluate("() => ['it', 'fr', 'en'].flatMap(l => [...document.querySelectorAll('.site-nav a')].map(a => TRANSLATIONS[l][a.dataset.i18n]))")
        check(len(menu) == 3 * len(AREA_MENU) and all(len(m.split()) <= 2 for m in menu), f"[{size_name}] voci del menu di una o due parole, nelle tre lingue")
        wide = page.evaluate("""() => { const now = document.querySelector('[data-lang][aria-pressed=true]').dataset.lang, n = document.querySelector('.site-nav');
            n.style.fontFamily = "Arial, 'Liberation Sans'"; if (innerWidth < 600) n.style.fontSize = '12.4px'; // qui Jost non si scarica: così le parole sono larghe uguale
            const out = ['it', 'fr', 'en'].filter(l => { document.querySelector(`[data-lang=${l}]`).click(); return n.scrollWidth > n.clientWidth; });
            document.querySelector(`[data-lang=${now}]`).click(); n.style.fontFamily = n.style.fontSize = ''; return out; }""")
        check(not wide, f"[{size_name}] il menu ci sta tutto senza scorrere, nelle tre lingue" + (f" (non ci sta: {wide})" if wide else ""))
        lit = page.evaluate("""async () => { const out = [], root = document.documentElement; root.style.scrollBehavior = 'auto';
            for (const id of [null, 'day', 'saturday', 'rsvp', 'travel', 'stay', 'around', 'faq', 'contact', null]) {
                if (id) document.getElementById(id).scrollIntoView(); else window.scrollTo(0, 0);
                await new Promise(r => setTimeout(r, 120));
                out.push([...document.querySelectorAll('.site-nav a[aria-current]')].map(a => a.getAttribute('href').slice(1)).join());
            }
            root.style.scrollBehavior = ''; return out; }""")
        check(lit == ["", "day", "day", "rsvp", "travel", "stay", "around", "faq", "faq", ""], f"[{size_name}] nel menu si evidenzia la sezione che si guarda" + ("" if lit[1:3] == ["day", "day"] and lit[-1] == "" else f" ({lit})"))
        page.click('.site-nav a[href="#travel"]')
        page.wait_for_timeout(900)
        ok = page.evaluate("""() => {
            const bar = document.querySelector('.site-bar').getBoundingClientRect();
            const h = document.querySelector('#travel h2').getBoundingClientRect();
            return h.top >= bar.bottom - 1 && h.top < window.innerHeight / 2;
        }""")
        check(ok, f"[{size_name}] il menu porta alla sezione, che non finisce sotto la banda")
        check(page.locator(".site-bar").is_visible() and page.evaluate("document.querySelector('.site-bar').getBoundingClientRect().top") == 0,
              f"[{size_name}] la banda con lingue e menu resta in alto")
        check(not errors, f"[{size_name}] nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
        context.close()

    # la villa: descrizione e link a Google Earth (si apre fuori dal sito, che non carica niente da Google)
    context, page, errors = open_page(browser, "sito-completo.html", "fr", SIZES["telefono"])
    earth = page.locator('#day [data-i18n="aboutVillaEarth"]')
    check(earth.is_visible() and earth.get_attribute("href").startswith("https://earth.google.com/web/@44.08") and earth.get_attribute("target") == "_blank"
          and earth.bounding_box()["height"] >= 44 and page.locator("iframe").count() == 0
          and "Grandi Giardini Italiani" in page.inner_text('[data-i18n="aboutVillaBody"]'), "«Il matrimonio»: descrizione della villa e link a Google Earth")
    check(page.inner_text('[data-i18n="aboutVillaPoets"] strong') == "Golfe des Poètes" and "**" not in page.inner_text("body"), "testi fra **asterischi** in grassetto, senza asterischi in vista")
    context.close()

    # FAQ e contatti: il messaggio parte con il codice dell'invito; se non parte, il testo resta nella casella
    sent, answer = [], {"ok": False, "error": "mail"}
    context, page, errors = open_page(browser, "sito-completo.html", "it", SIZES["telefono"], sent=sent, message=answer, guest=invite("SOLA-1", ("Claire",), needs_email=True))
    page.wait_for_selector("#part1:not([hidden])")
    page.click('#faq summary:has([data-i18n="faq1"])')
    tell = page.evaluate("() => [...document.querySelectorAll('.tell-us')].map(a => [a.getAttribute('href'), getComputedStyle(a).fontStyle, getComputedStyle(a, '::before').content.includes('🏠'), a.offsetHeight >= 44])")
    check(tell == [["#contact", "italic", True, True]] * 2, "«Diteci dove alloggiate»: in evidenza con la casetta, in «Dove dormire» e nelle FAQ" + ("" if len(tell) == 2 else f" ({tell})"))
    page.click('#faq [data-i18n="tellUs"]')
    check(page.locator("#faq details").count() == 7 and page.url.endswith("#contact"), "FAQ: sette domande; quella sulla navetta porta al modulo sotto")
    page.wait_for_function("() => { const y = scrollY, same = window.lastY === y; window.lastY = y; return same; }", polling=300)
    under = page.evaluate("document.querySelector('#contact h3').getBoundingClientRect().top - document.querySelector('.site-bar').getBoundingClientRect().bottom")
    check(0 <= under < 200, "contatti: arrivando dal link, il titolo del modulo si vede sotto la banda" + ("" if 0 <= under < 200 else f" ({under})"))
    page.click("#message-send")
    check(page.is_visible("#message-error") and not sent, "contatti: un messaggio vuoto non parte")
    page.fill("#message-text", "Alloggiamo a <b>Lerici</b>")
    page.fill("#message-email", "sbagliata")
    page.click("#message-send")
    check(page.is_visible("#message-email-error") and not sent, "contatti: l'email sbagliata si corregge prima di inviare")
    page.fill("#message-email", "c@x.fr")
    page.click("#message-send")
    page.wait_for_selector("#message-error:not([hidden])")
    check("non è partito" in page.inner_text("#message-error") and page.input_value("#message-text") != "" and not page.is_visible("#message-done"),
          "contatti: se la mail non parte lo si dice, e il testo resta")
    answer.update(ok=True)
    page.click("#message-send")
    page.wait_for_selector("#message-done:not([hidden])")
    check({k: sent[-1].get(k) for k in ("action", "code", "email", "message", "website")} == {"action": "message", "code": "SOLA-1", "email": "c@x.fr", "message": "Alloggiamo a <b>Lerici</b>", "website": ""}
          and page.input_value("#message-text") == "" and "Ti risponderemo" in page.inner_text("#message-done"), "contatti: il messaggio parte con il codice, e lo si conferma")
    check(page.evaluate("document.documentElement.scrollWidth") <= SIZES["telefono"][0] and not [e for e in errors if "Failed to load" not in e], "FAQ e contatti sul telefono: niente scroll orizzontale né errori")
    context.close()

    # senza nessun contatto: avviso, e prima di inviare serve almeno un'email o un cellulare
    sent = []
    context, page, errors = open_page(browser, "sito-completo.html", "it", SIZES["telefono"], sent=sent, message={"ok": True}, guest=invite("SOLA-2", ("Claire",), needs_contact=True))
    page.wait_for_selector("#part1:not([hidden])")
    check(page.is_visible("#message-missing") and page.is_visible("#message-email") and page.is_visible("#message-phone") and "nessun tuo contatto" in page.inner_text("#message-missing"),
          "contatti mancanti: avviso e caselle per email e cellulare")
    page.fill("#message-text", "Ciao")
    page.click("#message-send")
    none = page.inner_text("#message-error")
    check("almeno" in none and not sent, "contatti mancanti: senza nessuno dei due non parte")
    def phone_error(number):
        page.fill("#message-phone", number)
        page.click("#message-send")
        return page.is_visible("#message-phone-error") and page.inner_text("#message-phone-error")
    check(page.input_value("#message-cc") == "IT" and "non sembra valido" in (phone_error("333 12") or "") and "Non conosciamo" in (phone_error("+49 151 1234567") or "") and not sent,
          "contatti mancanti: il numero si controlla secondo il paese, come nella save the date")
    page.fill("#message-phone", "+32 0470 12 34 56")
    page.dispatch_event("#message-phone", "blur")
    check(page.input_value("#message-cc") == "BE" and not page.is_visible("#message-phone-error"), "contatti mancanti: il menu segue il prefisso scritto nel numero")
    bad = []
    for mail in ("claire", "claire@", "claire@x", "claire@x..it", "a@x.it, b@x.it", "claire @x.it"):
        page.fill("#message-email", mail)
        page.click("#message-send")
        bad.append(page.is_visible("#message-email-error"))
    check(all(bad) and not sent, f"contatti mancanti: un'email scritta male non parte ({bad})")
    page.fill("#message-email", "")
    page.fill("#message-phone", "333 123-4567")
    page.select_option("#message-cc", "IT")
    page.click("#message-send")
    page.wait_for_selector("#message-done:not([hidden])")
    check(sent[-1]["phone"] == "+393331234567" and sent[-1]["email"] == "" and not page.is_visible("#message-missing") and not page.is_visible("#message-phone"),
          "contatti mancanti: basta il cellulare, e dopo l'invio non si chiede più")
    check(page.is_visible("#message-email") and "facoltativa" in page.inner_text("#message-email-box"), "con il solo cellulare l'email resta facoltativa")
    context.close()

    # in italiano: «tu» a una persona sola, «voi» a due o più (bambini compresi)
    voi = r"\b(vi|voi|vostr\w|venite|cercate|cliccate|controllate(?! da telecamere)|portate|arrivate|guardate|troverete|potrete|fateci|scriveteci|inserite|contattate|toccate|dite|trovate)\b"
    tu = r"\b(ti|tuo|tua|tue|tuoi|vieni|cerca|clicca|controlla|porta|guarda|troverai|potrai|facci|scrivici|inserisci|contatta|tocca|trovi)\b"
    for names, kids, wrong, label in [(("Claire",), (), voi, "una persona: sempre «tu»"), (("Giulia", "Marco"), (), tu, "una coppia: sempre «voi»"), (("Anna",), ("Leo",), tu, "un adulto con un bambino: «voi»")]:
        context, page, errors = open_page(browser, "sito-completo.html", "it", guest=invite("TUVOI-1", names, kids, needs_contact=True))
        page.wait_for_selector("#part1:not([hidden])")
        page.wait_for_selector("#stay-map-link:not([hidden])")
        found = []
        read = """() => [...document.querySelectorAll('[data-i18n], #hello-sub, legend')].filter(e => !['heartsThanks', 'demoNote', 'codeIntro'].includes(e.dataset.i18n) && !e.id.startsWith('hearts')).map(e => e.textContent)"""
        for html in ("sito-completo.html", "dove-dormire.html", "foto.html"):
            if html != "sito-completo.html":
                page.goto((ROOT / html).as_uri() + "?code=TUVOI-1&lang=it")
                page.wait_for_load_state("load")
                if html == "dove-dormire.html":
                    page.wait_for_selector("#hotel-due")
                    read = "() => [document.querySelector('main').textContent]"
                else:
                    read = "() => [...document.querySelectorAll('[data-i18n]')].map(e => e.textContent)"
            for text in page.evaluate(read):
                found += [f"{html}: {m.group(0)} in «{text.strip()[:60]}»" for m in re.finditer(wrong, text, re.I)]
        check(not found, label + (f" ({'; '.join(found[:4])})" if found else ""))
        context.close()

    # in cima, il grazie per i cuori con il totale vero (41 nella rete finta), che cambia lingua con il resto
    context, page, errors = open_page(browser, "sito-completo.html", "it", SIZES["telefono"])
    page.wait_for_function("document.getElementById('hearts-thanks').textContent.includes('41')")
    first = page.inner_text("#hearts-thanks")
    page.click('.langs button[data-lang="en"]')
    check(first == "Grazie ai vostri 41 cuori di incoraggiamento siamo riusciti a completare il sito!" and "your 41 hearts" in page.inner_text("#hearts-thanks"),
          "in cima: grazie per i cuori, con il numero, nella lingua scelta")
    context.close()

    # «Come arrivare»: riquadri chiusi, si aprono con un clic (o da tastiera)
    context, page, errors = open_page(browser, "sito-completo.html", "it", SIZES["telefono"])
    page.wait_for_selector("#part1:not([hidden])")
    link = page.locator('[data-i18n="parkingMap"]')
    check(page.locator("#travel details").count() == 3 and page.locator("#travel details[open]").count() == 0
          and not link.is_visible(), "«Come arrivare»: tre riquadri, chiusi all'inizio")
    page.click('#travel summary:has([data-i18n="travelCar"])')
    check(link.is_visible() and link.bounding_box()["height"] >= 44 and link.evaluate("e => getComputedStyle(e).borderTopStyle") == "solid", "un clic apre il riquadro, con il pulsante della mappa")
    check(page.locator('[data-i18n="travelParking"]').is_visible() and page.locator('[data-i18n="travelVilla"]').is_visible(), "i parcheggi di Lerici e della villa stanno sotto «In auto»")
    page.focus('#travel summary:has([data-i18n="travelPlane"])')
    page.keyboard.press("Enter")
    trains = page.evaluate("() => [...document.querySelectorAll('.airports tbody tr')].map(r => [r.cells.length, /\\d h( \\d\\d)? [12] cambi/.test(r.cells[3].textContent)])")
    check(trains == [[4, True]] * 7, "aeroporti: per ognuno anche il tempo in treno e i cambi" + ("" if trains == [[4, True]] * 7 else f" ({trains})"))
    check(page.locator(".airports").is_visible() and page.evaluate("document.documentElement.scrollWidth") <= SIZES["telefono"][0],
          "si apre anche da tastiera; la tabella degli aeroporti sta nello schermo")
    context.close()

    # «Cosa fare in zona»: cinque luoghi con foto; per quelle non nostre autore e licenza (obbligatori con Creative Commons)
    context, page, errors = open_page(browser, "sito-completo.html", "fr", SIZES["telefono"])
    page.wait_for_selector("#part1:not([hidden])")
    photos = page.evaluate("""async () => Promise.all([...document.querySelectorAll('#around .places img')].map(async i => { i.loading = 'eager'; await i.decode(); return i.naturalWidth > 0 && !!i.alt; }))""")
    credits = page.evaluate("() => ['commons.wikimedia.org/wiki/File:', 'creativecommons.org/licenses/'].map(u => document.querySelectorAll(`.photo-credits a[href*='${u}']`).length)")
    toggles = page.evaluate("() => [...document.querySelectorAll('#around .toggle')].map(d => [d.open, d.querySelectorAll('.places .card').length, d.querySelectorAll('.photo-credits').length])")
    check(toggles == [[False, 5, 1], [False, 0, 0], [False, 0, 0]], "in zona: tre riquadri chiusi; nel primo i cinque luoghi, con i crediti delle foto" + ("" if len(toggles) == 3 else f" ({toggles})"))
    page.click('#around summary:has([data-i18n="arPlacesTitle"])')
    check(page.is_visible('#around [data-i18n="arCinqueTitle"]') and page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "in zona: il riquadro dei borghi si apre e sta nella pagina")
    page.click('#around summary:has([data-i18n="arBeachTitle"])')
    others = page.locator("#around .places img[src*='/zona-']").count()
    check(photos == [True] * 5 and credits == [others, others], "«Cosa fare in zona»: cinque foto; quelle non nostre con autore e licenza")
    check(page.locator('[data-i18n="arBeach3Body"]').is_visible() and page.evaluate("document.documentElement.scrollWidth") <= SIZES["telefono"][0] and not errors,
          "«Cosa fare in zona» sul telefono: i riquadri si aprono, niente scroll orizzontale")
    context.close()

    # le nostre foto: tre in anteprima, che portano alla pagina con tutte le foto e le didascalie
    context, page, errors = open_page(browser, "foto.html", "it")
    page.goto((ROOT / "sito-completo.html").as_uri() + "?code=LIMONE-4K7&lang=it")
    page.wait_for_selector("#part1:not([hidden])")
    preview = page.evaluate("""async () => Promise.all([...document.querySelectorAll('.our-photo img')].map(async i => { i.loading = 'eager'; await i.decode(); return i.naturalWidth > 0 && !!i.alt; }))""")
    links = page.evaluate("() => [...document.querySelectorAll('[data-photos]')].map(a => a.getAttribute('href'))")
    check(preview == [True] * 3 and links == ["foto.html?code=LIMONE-4K7"] * 4, "le nostre foto: tre in anteprima, che aprono la pagina con tutte le foto")
    page.click(".our-open")
    page.wait_for_url(re.compile(r"foto\.html\?code=LIMONE-4K7"))
    ours = page.evaluate("""async () => Promise.all([...document.querySelectorAll('.photo-grid figure')].map(async f => {
      const i = f.querySelector('img'); i.loading = 'eager'; await i.decode();
      return i.naturalWidth > 0 && !!i.alt && !!f.querySelector('figcaption').textContent.trim(); }))""")
    groups = page.evaluate("() => [...document.querySelectorAll('.photos-page h2')].map(h => [h.textContent, h.nextElementSibling.querySelectorAll('figure').length])")
    check(ours == [True] * 14 and groups == [["Lerici e dintorni", 5], ["Portovenere", 6], ["Le Cinque Terre", 3]],
          "pagina delle foto: quattordici foto, divise per località, ognuna con la didascalia")
    big = "performance.getEntriesByType('resource').filter(r => /nostra-.*\\.webp$/.test(r.name) && !r.name.includes('-anteprima')).length"
    check(page.evaluate(big) == 0, "pagina delle foto: quelle grandi non si caricano finché non se ne apre una")
    count = lambda: page.inner_text("#gallery-count")
    page.click("#photo-riomaggiore button")
    check(count() == "12 / 14" and page.locator(".gallery-strip figure").nth(11).locator("figcaption").inner_text() == page.inner_text("#photo-riomaggiore figcaption"),
          "cliccando una foto si vede in grande proprio quella, con la sua didascalia")
    page.click("#gallery-next")
    page.wait_for_timeout(150)  # la foto sta ancora scorrendo: la freccia successiva deve contare lo stesso
    page.keyboard.press("ArrowRight")
    try:
        page.wait_for_function("Math.abs(document.querySelector('.gallery-strip figure:last-child').getBoundingClientRect().left) < 2")
    except Exception:
        pass  # lo dice il controllo qui sotto
    shift = page.evaluate("Math.abs(document.querySelector('.gallery-strip figure:last-child').getBoundingClientRect().left)")
    check(count() == "14 / 14" and shift < 2 and page.is_disabled("#gallery-next"), "in grande: frecce sullo schermo e sulla tastiera, fino all'ultima foto")
    page.wait_for_timeout(200)
    page.hover(".gallery-strip")
    page.mouse.wheel(-1280, 0)  # come con il dito: il numero segue la foto
    try:
        page.wait_for_function("document.getElementById('gallery-count').textContent === '13 / 14'")
    except Exception:
        pass
    check(count() == "13 / 14", "in grande: scorrendo a mano il numero segue la foto")
    page.keyboard.press("Escape")
    check(not page.is_visible("#gallery"), "in grande: Esc chiude")
    page.click("#photo-lerici-sera button")
    check(count() == "1 / 14", "in grande: si riparte dalla foto cliccata")
    page.click("#gallery-close")
    page.wait_for_timeout(200)  # l'evento «close» arriva un attimo dopo
    check(not page.is_visible("#gallery") and page.evaluate("getComputedStyle(document.documentElement).overflowY") != "hidden", "in grande: la X chiude e la pagina torna a scorrere")
    page.click('.langs button[data-lang="fr"]')
    page.click(".site-nav a")
    page.wait_for_url(re.compile(r"sito-completo\.html\?code=LIMONE-4K7&lang=fr#around"))
    check(not errors, "«Torna al sito» riporta a «Cosa fare in zona», nella lingua scelta" + (f": {errors[0]}" if errors else ""))
    context.close()
    context, page, errors = open_page(browser, "benvenuto.html", "it")
    page.goto((ROOT / "foto.html").as_uri())
    page.wait_for_url(re.compile(r"benvenuto\.html$"))
    check(True, "pagina delle foto: senza codice si torna al benvenuto")
    context.close()
    photo_files = [p.read_bytes() for p in ROOT.glob("assets/img/nostra-*")]
    check(photo_files and not any(b"EXIF" in d or b"Exif" in d or b"XMP " in d for d in photo_files), "le nostre foto non contengono dati nascosti (posizione, data)")

    # ogni lingua ha la sua mappa dei parcheggi
    maps = []
    for lang in LANGS:
        context, page, errors = open_page(browser, "sito-completo.html", lang)
        page.wait_for_selector("#part1:not([hidden])")
        maps.append(page.get_attribute('[data-i18n="parkingMap"]', "href") or "")
        context.close()
    check(len(set(maps)) == 3 and all(m.startswith("https://www.google.com/maps/d/viewer?mid=") for m in maps),
          "mappa dei parcheggi: un link diverso per ogni lingua")

    # «Non sei tu?» → dimentica il codice e torna al benvenuto
    context, page, errors = open_page(browser, "sito-completo.html", "it")
    page.wait_for_selector("#part1:not([hidden])")
    check(page.evaluate("localStorage.getItem('guestCode')") is not None, "entrando, il dispositivo si ricorda il codice")
    page.click("#not-me")
    page.wait_for_url(re.compile(r"benvenuto\.html$"))
    check(page.evaluate("localStorage.getItem('guestCode')") is None and page.locator("#code-form").is_visible(),
          "«Non sei tu?» → dimentica il codice e torna al benvenuto")
    context.close()


# =========================================================
# 2b-ter. «Dove dormire»: mappa ed elenco degli hotel, solo dopo il codice
# =========================================================

def stay_checks(browser):
    section("Dove dormire")
    context, page, errors = open_page(browser, "benvenuto.html", "it")
    page.goto((ROOT / "dove-dormire.html").as_uri())
    page.wait_for_url(re.compile(r"benvenuto\.html$"))
    check(True, "senza codice si va al benvenuto")
    page.goto((ROOT / "dove-dormire.html").as_uri() + "?code=SBAGLIATO")  # qui il finto Google non conosce nessun invito
    page.wait_for_selector("#status:has-text('Presto')")
    check(page.locator(".hotel").count() == 0 and page.locator(".hotel-dot").count() == 0, "senza hotel dallo script non si vede nessun hotel")
    context.route(re.compile("script.google.com"), lambda r: r.fulfill(status=200, body='{"ok": false, "error": "not_found"}', content_type="application/json"))
    page.reload()
    page.wait_for_url(re.compile(r"benvenuto\.html$"))
    check(True, "con un codice sbagliato si va al benvenuto")
    page.goto((ROOT / "dove-dormire.html").as_uri() + "?code=UNO")
    page.wait_for_url(re.compile(r"benvenuto\.html$"))
    context.close()

    for size_name, size in SIZES.items():
        context, page, errors = open_page(browser, "sito-completo.html", "fr", size)
        page.wait_for_selector("#stay-map-link:not([hidden])")
        check(page.locator("#stay-map .hotel-dot").count() == 3 and not page.locator("#stay-soon").is_visible(), f"[{size_name}] anteprima con gli hotel")
        page.click("#stay-map-link")
        page.wait_for_url(re.compile(r"dove-dormire\.html\?code=LIMONE-4K7"))
        page.wait_for_selector(".hotel")
        check(page.evaluate("document.documentElement.lang") == "fr" and page.locator(".hotel").count() == 3
              and page.locator(".hotel[open]").count() == 0, f"[{size_name}] un clic apre la pagina, nella stessa lingua, con l'elenco chiuso")
        check(page.locator(".hotel-name").first.inner_text() == "Hotel <b>Uno</b>", f"[{size_name}] i nomi sono scritti come testo")
        check("49,75" in page.locator("#hotel-due .hotel-from").inner_text() and "/pers." in page.locator("#hotel-due .hotel-from").inner_text(),
              f"[{size_name}] nell'elenco il prezzo è a persona: metà della doppia meno cara")
        if size_name == "desktop":  # con il dito: più sotto
            tip = page.locator("#map .map-tip")
            page.hover('#map button[aria-label="Hotel Due"]')
            due = tip.inner_text()
            page.hover('#map button[aria-label="Hotel Tre"]')
            tre = tip.inner_text()
            inside = page.evaluate("() => { const m = document.querySelector('#map').getBoundingClientRect(), t = document.querySelector('.map-tip').getBoundingClientRect(); return t.left >= m.left && t.right <= m.right && t.top >= m.top && t.bottom <= m.bottom; }")
            page.hover("h1")
            check("49,75" in due and "Tarif préférentiel" in due and "★★★★" in due and "15 min" in due
                  and "Sans tarif" in tre and "€" not in tre and inside and tip.count() == 0,
                  "passando sopra un punto si vedono le informazioni essenziali, dentro la mappa")
        check(page.locator(".map-key").inner_text().startswith("Points verts : hôtels à tarif préférentiel"),
              f"[{size_name}] sopra la mappa è scritto che i punti verdi hanno la tariffa agevolata")
        page.click('#map button[aria-label="Hotel Due"]')
        body = page.locator("#hotel-due")
        page.wait_for_timeout(700)
        text = body.inner_text()
        check(body.get_attribute("open") is not None and body.bounding_box()["y"] >= 90 and body.bounding_box()["y"] < size[1]
              and "99,50" in text and "à définir" in text and "info@example.com" in text and "mariage d'Alice et Max" in text and "Nuits minimum" not in text
              and page.get_attribute('#hotel-due a[href^="tel:"]', "href") == "tel:+390187000000" and "chambres que la double" in text,
              f"[{size_name}] un clic sul punto apre l'hotel: prezzi, contatto e «da definire»")
        check("Nome <i>Finto</i>" in text and page.locator('#hotel-due a[href^="mailto:"]').evaluate_all("l => l.map(a => a.getAttribute('href'))")
              == ["mailto:nome@example.com", "mailto:info@example.com"], f"[{size_name}] più email per prenotare, con il nome scritto come testo")
        check(page.locator("#hotel-due .hotel-notes strong").inner_text() == "solo <i>12</i>" and "**" not in text,
              f"[{size_name}] nelle note il testo fra ** è in grassetto, e resta testo")
        check("environ 29%" in text and ": 30%" in text, f"[{size_name}] se lo sconto cambia da una camera all'altra, è scritto per ognuna")
        page.click("#hotel-uno summary")
        uno = page.locator("#hotel-uno").inner_text()
        check(page.locator(".hotel[open]").count() == 1 and "20%" in uno.replace("\u202f", "").replace("\xa0", ""), f"[{size_name}] uno alla volta, con lo sconto calcolato")
        check(page.locator("#hotel-due .stars").inner_text() == "★★★★" and page.locator("#hotel-uno .hotel-area").inner_text() == "Lerici",
              f"[{size_name}] le stelle, solo per chi le ha")
        flats = page.evaluate("() => [...document.querySelectorAll('.stay-flats a')].map(a => a.href)")
        check(flats == ["https://terremarine.it/", "https://solemarproperties.it/"], f"[{size_name}] i due siti per gli appartamenti")
        check(page.locator('.stay-early p').count() == 2 and page.is_visible('.stay-early [data-i18n="groups"]'), f"[{size_name}] nel riquadro giallo c'è anche il consiglio ai gruppi di amici")
        tops = page.evaluate("() => ['.stay-early', '.stay-flats', '#map', '#hotel-uno', '#hotel-tre'].map(s => document.querySelector(s).getBoundingClientRect().top)")
        check(tops[0] < tops[1] < min(tops[2:]) and tops[3] < tops[4], f"[{size_name}] prima l'avviso e gli appartamenti, poi gli hotel convenzionati e gli altri")
        page.click('#map button[aria-label="Hotel Tre"]')  # Playwright si ferma se un altro punto lo copre
        tre = page.locator("#hotel-tre").inner_text()
        check(page.locator("#hotels h3").count() == 2 and page.locator("#hotel-tre .stars").inner_text() == "★★★★"
              and not re.search(r"\d\s*€|/pers", tre) and "à demander à l'hôtel" in tre, f"[{size_name}] gli hotel informativi sono a parte, con le stelle e senza prezzi")
        check(page.locator("#hotel-tre .tier").get_attribute("aria-label") == "Catégorie de prix 3 sur 4" and page.locator("#hotel-tre .tier i").inner_text() == "€",
              f"[{size_name}] gli hotel informativi hanno la fascia di prezzo scritta nel foglio")
        check("sauna" in tre and "bagni <b>Tre</b>" in tre and "Spa" not in text and "Plage" not in text, f"[{size_name}] spa e spiaggia, solo per chi le ha")
        check(page.evaluate("document.documentElement.scrollWidth") <= size[0], f"[{size_name}] niente scroll orizzontale")
        small = page.evaluate("""() => [...document.querySelectorAll('main button:not(.hotel-dot), main summary, main .go-btn, .site-nav a')]
            .filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).length""")
        check(not small, f"[{size_name}] pulsanti abbastanza grandi")
        check(not errors, f"[{size_name}] nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
        context.close()

    # senza prezzo pieno: lo sconto è già nelle tariffe, non «da definire»
    full = [dict(h, rooms=[{k: v for k, v in r.items() if k != "was"} for r in h["rooms"]]) for h in TEST_HOTELS]
    context, page, errors = open_page(browser, "dove-dormire.html", "it", hotels=full)
    page.wait_for_selector(".hotel")
    check(page.locator("#hotel-uno .hotel-facts dd").first.text_content() == "già incluso nei prezzi indicati",
          "se non si conosce il prezzo pieno, lo sconto è «già incluso nei prezzi indicati»")
    context.close()

    # sul telefono, da vicino: le scritte stanno dentro la mappa e nessun hotel copre «Villa Marigola»
    near = [dict(TEST_HOTELS[2], id=f"v{i}", name=f"Vicino {i}", lat=lat, lng=lng) for i, (lat, lng) in enumerate([(44.082, 9.9027), (44.0815, 9.9068), (44.081, 9.9076)])]
    for lang in LANGS:
        context, page, errors = open_page(browser, "dove-dormire.html", lang, SIZES["telefono"], hotels=near)
        page.wait_for_selector(".hotel")
        page.click("#view-lerici")
        bad = page.evaluate("""() => {
            const r = e => e.getBoundingClientRect(), m = r(document.querySelector('#map')), v = r(document.querySelector('#map .villa span'));
            const labels = [...document.querySelectorAll('#map .sat-place span, #map .villa span, #map .town')].filter(e => { const b = r(e); return b.right > m.left && b.left < m.right && b.top < m.bottom && b.bottom > m.top; });
            const out = labels.filter(e => r(e).left < m.left || r(e).right > m.right).map(e => e.textContent);
            const over = [...document.querySelectorAll('#map .hotel-dot')].filter(d => { const b = r(d); return b.left < v.right && b.right > v.left && b.top < v.bottom && b.bottom > v.top; }).map(d => d.getAttribute('aria-label'));
            return out.concat(over);
        }""")
        check(not bad and not errors, f"[{lang}] telefono, solo Lerici: scritte intere e «Villa Marigola» libera" + (f": {bad}" if bad else ""))
        context.close()

    # con il dito: il tocco mostra il riquadro, il suo pulsante porta all'hotel nell'elenco.
    # anche su un telefono piccolo e con un carattere più largo (se quelli del sito non si caricano)
    wide = "* { font-family: 'Courier New', monospace !important }"
    for lang, label, size, css in [("it", "Cliccate qui per maggiori dettagli", SIZES["telefono"], ""), ("fr", "Cliquez ici pour plus de détails", SIZES["telefono"], wide),
                                   ("en", "Tap here for more details", (360, 740), ""), ("it", "Cliccate qui per maggiori dettagli", (360, 740), wide)]:
        what = f"[{lang}, {size[0]}px{', carattere largo' if css else ''}]"
        context, page, errors = open_page(browser, "dove-dormire.html", lang, size, touch=True)
        page.wait_for_selector(".hotel")
        if css:
            page.add_style_tag(content=css)
        tip = page.locator("#map .map-tip")
        bad = []
        for i, h in enumerate(TEST_HOTELS):
            page.locator("#view-all").tap()  # chiude il riquadro e rimette la mappa com'era
            page.locator("#map .hotel-dot").nth(i).tap()
            fine = tip.count() == 1 and h["name"] in tip.inner_text() and page.evaluate("""i => {
                const r = e => e.getBoundingClientRect(), m = r(document.querySelector('#map')), t = r(document.querySelector('.map-tip')), d = r(document.querySelectorAll('#map .hotel-dot')[i]);
                const x = d.left + d.width / 2, y = d.top + d.height / 2;
                return t.left >= m.left && t.right <= m.right && t.top >= m.top && t.bottom <= m.bottom && y > m.top && y < m.bottom && (y < t.top || y > t.bottom || x < t.left || x > t.right);
            }""", i)
            if not fine:
                bad.append(h["name"])
        check(not bad and page.locator(".hotel[open]").count() == 0, f"{what} toccando un punto si apre il riquadro, dentro la mappa e senza coprire il punto" + (f" (no: {bad})" if bad else ""))
        big = tip.locator("button").bounding_box()["height"] >= 43.5 and tip.locator("button").inner_text() == label
        free = page.evaluate("""() => { const m = document.querySelector('#map').getBoundingClientRect(), out = [];
            for (let x = 4; x < m.width - 4; x += 12) for (let y = 4; y < m.height - 4; y += 12)
                if (!document.elementFromPoint(m.left + x, m.top + y)?.closest('.map-tip, button, .site-bar, .prova-bar')) out.push([x, y]);
            return out[0]; }""")
        page.locator("#map").tap(position={"x": free[0], "y": free[1]})
        closed = tip.count() == 0
        page.locator("#view-all").tap()
        page.locator('#map button[aria-label="Hotel Due"]').tap()
        tip.locator("button").tap()
        page.wait_for_timeout(900)
        y = page.locator("#hotel-due").bounding_box()["y"]
        check(big and closed and tip.count() == 0 and page.locator("#hotel-due[open]").count() == 1 and 90 <= y < size[1] and not errors,
              f"{what} «{label}» porta all'hotel; toccando altrove il riquadro si chiude" + (f": {errors[0]}" if errors else ""))
        context.close()

    # la mappa: zoom, trascinamento, inquadrature
    context, page, errors = open_page(browser, "dove-dormire.html", "it")
    page.wait_for_selector(".hotel")
    width = lambda: float(page.get_attribute("#map > svg", "viewBox").split()[2])
    left = lambda: float(page.get_attribute("#map > svg", "viewBox").split()[0])
    start = width()
    page.click("#zoom-in")
    zoomed, x0 = width(), left()
    page.locator("#map").scroll_into_view_if_needed()
    box = page.locator("#map").bounding_box()
    page.mouse.move(box["x"] + 40, box["y"] + 40)
    page.mouse.down()
    page.mouse.move(box["x"] + 140, box["y"] + 40, steps=4)
    page.mouse.up()
    moved = left()
    page.click("#view-lerici")
    lerici = width()
    named = page.locator("#map .sat-place b").all_inner_texts()
    noted = all("da confermare" in x for x in page.locator("#map .sat-place small").all_inner_texts())
    page.click("#view-all")
    check(named == ["Municipio", "La Marinella"] and noted and not page.locator("#map .sat-place b").first.is_visible(), "i luoghi di sabato sono segnati «da confermare»; i nomi si vedono da vicino")
    check(zoomed < start and moved < x0 and lerici < start and abs(width() - start) < 1, "la mappa si ingrandisce, si trascina e torna all'inquadratura iniziale")
    page.click('.site-nav a')
    page.wait_for_url(re.compile(r"sito-completo\.html\?code=LIMONE-4K7&lang=it#stay"))
    check(not errors, "«Torna al sito» riporta a «Dove dormire»" + (f": {errors[0]}" if errors else ""))
    context.close()

    context, page, errors = open_page(browser, "sito-completo.html", "it", hotels=[])
    page.wait_for_selector("#part1:not([hidden])")
    check(page.locator("#stay-soon").is_visible() and not page.locator("#stay-map-link").is_visible(), "se nel foglio non ci sono hotel: «presto qui», niente anteprima")
    context.close()

    # script: cosa esce dalla scheda «Hotel sito», e solo con un codice giusto
    page = browser.new_page()
    page.set_content("<!doctype html><title>t</title>")
    page.add_script_tag(content=(ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"))
    page.add_script_tag(content=FAKE_SHEETS_JS)
    r = page.evaluate("""hotel => {
        const row = (name, on, extra) => [name, on, typeof extra === 'string' ? extra : JSON.stringify(Object.assign({}, hotel, { id: name }, extra))];
        const ss = makeSpreadsheet({
            Invitati: [GUEST_HEADERS, ['COPPIA-1', 'Giulia', '', '', '']], Risposte: [ANSWER_HEADERS], Contatti: [CONTACT_HEADERS],
            'Hotel sito': [HOTEL_HEADERS, row('a', 'sì', { contact: { name: 'Segreto' }, booked: 1 }), row('b', 'no'), row('c', ''), row('d', 'Si', '{rotto'), row('e', 'SI'), row('f', 'sì', { info: true })]
        });
        const look = code => doGet({ parameter: { action: 'lookup', code } });
        const out = { good: look('COPPIA-1'), wrong: look('ALTRO-1'), plain: doGet({ parameter: {} }) };
        delete ss.sheets['Hotel sito'];
        out.none = look('COPPIA-1').hotels;
        return out;
    }""", TEST_HOTELS[0])
    check([h["id"] for h in r["good"]["hotels"]] == ["a", "e", "f"] and r["good"]["hotels"][2]["rooms"] == [], "script: escono solo gli hotel con «sì»; una riga scritta male si salta")
    check("Segreto" not in json.dumps(r["good"]) and "booked" not in r["good"]["hotels"][0], "script: contatti e prenotazioni non escono, nemmeno se incollati per sbaglio")
    check(all(k in r["good"]["hotels"][2] for k in ("tier", "spa", "beach")), "script: escono anche fascia di prezzo, spa e spiaggia")
    check("hotels" not in r["wrong"] and "hotels" not in r["plain"], "script: senza un codice giusto non esce nessun hotel")
    check(r["none"] == [], "script: senza la scheda il sito funziona lo stesso")
    page.close()


# =========================================================
# 2c. Modalità di prova: ?prova=basilico (js/prova.js)
# =========================================================

def prova_checks(browser):
    section("Modalità di prova (?prova=basilico)")
    sent = []
    context, page, errors = open_page(browser, "benvenuto.html", "it", sent=sent)
    google = []
    context.on("request", lambda r: "script.google.com" in r.url and google.append(r.url))
    real = {"code": "ALICE-MAX", "names": ["Alice", "Max"]}
    page.evaluate("v => localStorage.setItem('guestCode', JSON.stringify(v))", real)
    base = (ROOT / "benvenuto.html").as_uri()

    page.goto(base + "?prova=limone")
    check(page.locator("#prova-bar").count() == 0, "una parola sbagliata (?prova=limone) non attiva la prova")

    page.goto(base + "?prova=basilico")
    page.wait_for_selector("#prova-bar")
    page.wait_for_timeout(300)
    google.clear()  # da qui in poi siamo in prova: nessuna richiesta a Google
    sent.clear()
    check(page.locator("#prova-bar").is_visible() and "non vengono salvate" in page.inner_text("#prova-bar"),
          "?prova=basilico → fascia gialla «Modalità di prova»")
    check(page.locator("#code-form").is_visible(), "in prova si vede la casella, non il codice vero ricordato")
    check(page.locator("#demo-codes button").count() == 6, "in prova ci sono i 6 codici finti")
    page.fill("#code", "ALICE-MAX")
    page.click("#code-btn")
    page.wait_for_selector("#code-error:not([hidden])")
    check(True, "in prova un codice sconosciuto dà errore")
    google.clear()  # con un codice finto, invece, nessuna richiesta a Google
    page.click("#demo-codes button >> text=LIMONE-4K7")
    page.wait_for_url(re.compile(r"sito-completo\.html\?code=LIMONE-4K7"))
    page.wait_for_selector("#rsvp-form:not([hidden])")
    check(page.locator("#prova-bar").is_visible(), "la prova resta attiva nel sito, con la sua fascia")
    page.locator('#part1 input[type="radio"]').first.check()
    page.wait_for_timeout(200)
    stored = page.evaluate("[localStorage.getItem('guestCode'), localStorage.getItem('guestCodeProva')]")
    check(json.loads(stored[0]) == real and "LIMONE-4K7" in (stored[1] or ""),
          "il codice vero ricordato non cambia (la prova ne usa uno suo)")
    page.fill("#message-text", "Prova")
    page.click("#message-send")
    page.wait_for_selector("#message-done:not([hidden])")
    check("non è stato inviato davvero" in page.inner_text("#message-done"), "in prova il messaggio dei contatti non parte, e lo si dice")
    google[:] = [u for u in google if not u.endswith("?action=hearts")]  # solo il totale dei cuori, in lettura
    check(not google and not sent, "in prova, con un codice finto, verso Google parte solo la lettura dei cuori" +
          (f" ({google[0][:80]})" if google else ""))
    page.click("#prova-exit")
    page.wait_for_url(re.compile(r"benvenuto\.html$"))
    page.wait_for_selector("#back-box:not([hidden])")
    check(page.locator("#prova-bar").count() == 0 and "Alice e Max" in page.inner_text("#back-title"),
          "«Esci dalla prova» → sito normale, con il codice vero ricordato")
    check(not errors, "nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    context.close()

    # con un codice vero: si legge dal foglio (hotel veri), ma non si scrive mai; anche a sito chiuso
    sent, google = [], []
    old = {"updatedAt": "2027-01-01T10:00:00.000Z", "people": [{"name": n, "sunday": True, "monday": True, "aperitif": True, "boat": True, "diet": "vegan", "allergies": "Segreto"} for n in ("Alice", "Max")]}
    context, page, errors = open_page(browser, "benvenuto.html", "it", query="&prova=basilico", site_open=False, sent=sent, guest=invite("ALICE-MAX", ("Alice", "Max")), previous=old)
    context.on("request", lambda r: "script.google.com" in r.url and google.append(r.method + " " + r.url.split("?")[-1]))
    page.fill("#code", "ALICE-MAX")
    page.click("#code-btn")
    page.wait_for_url(re.compile(r"sito-completo\.html\?code=ALICE-MAX"))
    page.wait_for_selector("#rsvp-form:not([hidden])")
    check("Alice" in page.inner_text("#part1") and "Segreto" not in page.content(), "in prova un codice vero apre l'invito, senza le risposte già date")
    for button, names in [("#next-1", ["sun"]), ("#send-2", ["mon", "ape"])]:
        for name in names:
            for who in (0, 1):
                page.locator(f'input[name="{name}-{who}"][value="no"]').check(force=True)
        page.click(button)
    page.wait_for_selector("#thanks:not([hidden])")
    seen = len(google)
    page.goto((ROOT / "dove-dormire.html").as_uri() + "?code=ALICE-MAX")
    page.wait_for_selector("#hotel-due")
    page.evaluate("sessionStorage.removeItem('hotels')")
    page.reload()
    page.wait_for_selector("#hotel-due")
    check(page.locator(".hotel").count() == 3 and page.locator("#prova-bar").is_visible(), "in prova un codice vero mostra gli hotel del foglio")
    check(seen and len(google) > seen and not sent and all(g.startswith("GET ") for g in google), "con un codice vero la prova legge soltanto: nessun invio")
    check(not errors, "codice vero in prova: nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    context.close()


def closed_checks(browser):
    section("Sito chiuso (siteOpen: false): solo la pagina pubblica, tranne in prova")
    context, page, errors = open_page(browser, "index.html", "it", site_open=False, guest=invite("LIMONE-4K7"))
    google = []
    context.on("request", lambda r: "script.google.com" in r.url and "action=hearts" not in r.url and google.append(r.url))
    url = lambda html, query="": (ROOT / html).as_uri() + query
    page.evaluate("localStorage.setItem('guestCode', JSON.stringify({ code: 'LIMONE-4K7', names: ['Giulia', 'Marco'] }))")

    for html, query, what in [
        ("benvenuto.html", "", "benvenuto, con un codice già ricordato"),
        ("benvenuto.html", "?code=LIMONE-4K7", "link personale con il codice"),
        ("benvenuto.html", "?prova=limone", "parola di prova sbagliata"),
        ("sito-completo.html", "", "area personale, con un codice già ricordato"),
        ("sito-completo.html", "?code=LIMONE-4K7&lang=fr#rsvp", "area personale con il codice"),
        ("dove-dormire.html", "?code=LIMONE-4K7", "dove dormire con il codice"),
        ("foto.html", "?code=LIMONE-4K7", "pagina delle foto con il codice"),
    ]:
        try:
            page.goto(url(html, query))
        except Exception:
            pass  # il rimando può interrompere il caricamento: conta dove si arriva
        page.wait_for_url(re.compile(r"/index\.html$"))
        page.wait_for_selector("#heart-btn")
        check(True, f"{what} → pagina pubblica")
    check(not google, "da chiuso non parte nessun codice verso Google" + (f" ({google[0][:80]})" if google else ""))

    page.goto(url("benvenuto.html", "?prova=basilico"))
    page.click("#demo-codes button >> text=LIMONE-4K7")
    page.wait_for_url(re.compile(r"sito-completo\.html\?code=LIMONE-4K7"))
    page.wait_for_selector("#rsvp-form:not([hidden])")
    check(page.locator("#prova-bar").is_visible(), "in prova si entra lo stesso, fino all'RSVP, con la fascia gialla")
    page.click("#prova-exit")
    page.wait_for_url(re.compile(r"/index\.html$"))
    check(True, "«Esci dalla prova» → pagina pubblica")
    check(not errors, "nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    context.close()


# =========================================================
# 3. Modulo della save the date
# =========================================================

PHONE_CASES = [
    # (prefisso scelto, numero scritto, risultato atteso oppure None se va rifiutato)
    ("IT", "333 1234567", "+393331234567"),
    ("IT", "+32 (0)470 12 34 56", "+32470123456"),
    ("FR", "06 12 34 56 78", "+33612345678"),
    ("UK", "07911 123456", "+447911123456"),
    ("US", "(212) 555-1234", "+12125551234"),
    ("BE", "0470/12.34.56", "+32470123456"),
    ("IT", "0039 06 1234 5678", "+390612345678"),
    ("IT", "+49 151 23456789", None),
    ("FR", "06 12 34 56", None),
]


def under_bar(page, element_id):
    """True se l'elemento (dopo lo scorrimento della pagina) è nascosto sotto la banda fissa o fuori schermo."""
    page.wait_for_timeout(900)  # lo scorrimento è morbido
    return page.evaluate("""id => {
        const bar = document.querySelector('.std-bar').getBoundingClientRect();
        const el = document.getElementById(id).getBoundingClientRect();
        return el.top < bar.bottom || el.bottom > window.innerHeight;
    }""", element_id)


def form_checks(browser):
    section("Save the date: modulo contatti")
    sent = []
    context, page, errors = open_page(browser, "save-the-date.html", "it", sent=sent)

    page.click("#send-btn")
    check(page.evaluate("document.activeElement.id") == "name", "modulo vuoto: il cursore va sul primo campo")
    check(not under_bar(page, "name"), "modulo vuoto: il campo col cursore non finisce sotto la banda in alto")
    check(page.is_visible("#phone1-error"), "modulo vuoto: errore sul cellulare")
    check(not sent, "modulo vuoto: non viene inviato niente")

    expected = {"it": "IT", "fr": "BE", "en": "UK"}
    for lang, cc in expected.items():
        page.click(f'.langs [data-lang="{lang}"]')
        check(page.input_value("#cc1") == cc, f"prefisso iniziale in {lang}: {cc}")
    page.click('.langs [data-lang="it"]')

    page.fill("#name", "Vanessa e Marco Rossi")
    page.fill("#email", "vanessa@example.com")
    for cc, number, result in PHONE_CASES:
        page.fill("#phone1", "")
        page.select_option("#cc1", cc)
        page.fill("#phone1", number)
        sent.clear()
        page.click("#send-btn")
        page.wait_for_timeout(400)
        if result:
            got = sent[0]["phones"][0] if sent else None
            check(got == result, f"{cc} {number} → {result}" + ("" if got == result else f" (ottenuto {got})"))
            if sent:
                page.click("#edit-btn")
        else:
            check(not sent and page.is_visible("#phone1-error"), f"{cc} {number} → rifiutato con un errore")

    page.fill("#phone1", "")
    page.select_option("#cc1", "IT")
    page.fill("#phone1", "333 1234567")

    homes = {}
    for lang in LANGS:
        page.click(f'.langs [data-lang="{lang}"]')
        homes[lang] = page.input_value("#country")
    page.click('.langs [data-lang="it"]')
    check(homes == {"it": "IT", "fr": "BE", "en": "GB"}, "paese iniziale dell'indirizzo secondo la lingua" + ("" if homes["fr"] == "BE" else f" ({homes})"))
    check(page.locator("#country option").count() >= 30, "menu dei paesi: Europa e Regno Unito")

    page.fill("#zip", "19032")
    sent.clear()
    page.click("#send-btn")
    check(not sent and page.is_visible("#street-error") and page.is_visible("#city-error"),
          "indirizzo cominciato a metà: chiede via e città, niente invio")
    page.fill("#street", "Via dei Limoni 1")
    page.fill("#city", "Lerici")
    page.fill("#zip", "1903")
    page.click("#send-btn")
    check(not sent and page.is_visible("#zip-error"), "CAP italiano di 4 cifre: errore")
    page.select_option("#country", "BE")
    check(not page.is_visible("#zip-error"), "cambiando paese in Belgio, lo stesso CAP va bene")
    page.select_option("#country", "GB")
    page.fill("#zip", "sw1a  1aa")
    page.click("#send-btn")
    page.wait_for_selector("#std-thanks:not([hidden])")
    addr = sent[-1].get("address") if sent else None
    check(addr == {"street": "Via dei Limoni 1", "street2": "", "zip": "SW1A 1AA", "city": "Lerici", "country": "GB"},
          "indirizzo inviato pulito (CAP in maiuscolo)" + ("" if addr and addr.get("zip") == "SW1A 1AA" else f" ({addr})"))
    check("SW1A 1AA Lerici" in page.inner_text("#sum-address"), "riepilogo: mostra l'indirizzo")
    page.click("#edit-btn")
    check(page.input_value("#country") == "GB" and page.input_value("#street") == "Via dei Limoni 1",
          "«Modifica i contatti» rimette l'indirizzo")
    for id in ("street", "zip", "city"):
        page.fill("#" + id, "")
    page.fill("#email2", "marco@")
    sent.clear()
    page.click("#send-btn")
    check(not sent and page.is_visible("#email2-error"), "seconda email sbagliata: errore, niente invio")

    page.fill("#email2", "marco@example.com")
    page.select_option("#cc2", "BE")
    page.fill("#phone2", "0470 12 34 56")
    page.click("#send-btn")
    page.wait_for_selector("#std-thanks:not([hidden])")
    payload = sent[-1] if sent else {}
    check(payload.get("address") is None and not page.is_visible("#sum-address-row"), "senza indirizzo: niente indirizzo inviato né nel riepilogo")
    check(payload.get("action") == "contact" and payload.get("email2") == "marco@example.com"
          and payload.get("phones") == ["+393331234567", "+32470123456"] and payload.get("website") == "",
          "invio completo: dati giusti nel formato giusto")
    check("marco@example.com" in page.inner_text("#thanks-body"), "grazie: mostra anche la seconda email")
    check(page.is_visible(".mail-hint") and "spam" in page.inner_text(".mail-hint"), "grazie: avvisa della mail di conferma e dello spam")

    page.reload()
    page.wait_for_load_state("load")
    check(page.is_visible("#std-thanks") and not page.is_visible("#contact-form"),
          "visita successiva dallo stesso dispositivo: mostra il riepilogo")
    page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    page.click("#edit-btn")
    check(page.input_value("#email2") == "marco@example.com", "«Modifica i contatti» riempie il modulo")
    check(not under_bar(page, "name"), "«Modifica i contatti»: il primo campo non finisce sotto la banda in alto")
    check(not errors, "nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    context.close()


# =========================================================
# 4. RSVP del sito completo, con un invitato finto
# =========================================================

def rsvp_checks(browser):
    section("RSVP: coppia, dall'inizio alla fine")

    def pick(page, name, value):
        # prima si porta il pulsante a metà schermo senza animazione: il clic non cade mentre la pagina scorre
        button = page.locator(f'input[name="{name}"][value="{value}"]')
        button.evaluate("e => e.scrollIntoView({ behavior: 'instant', block: 'center' })")
        button.check(force=True)

    sent = []
    context, page, errors = open_page(browser, "sito-completo.html", "it", SIZES["telefono"], guest=invite(), sent=sent)
    visible = lambda sel: page.locator(sel).is_visible()
    page.wait_for_selector("#part1:not([hidden])")
    check("Giulia" in page.inner_text("#hello"), "codice: saluta per nome")
    check(page.evaluate("window.scrollY") == 0, "entrando con il codice si resta in cima (prima le informazioni)")
    check("Conferma" in page.inner_text("#cta"), "chi non ha ancora risposto: «Conferma la presenza»")
    check("30 aprile 2027" in page.inner_text("#rsvp-form"), "la data limite si vede nel modulo")
    check(page.evaluate("""() => [...document.querySelectorAll('#rsvp-form .event')].every(e => e.querySelector('h3') && e.querySelectorAll('p').length === 1 && !e.querySelector('dl, a'))""")
          and page.locator("#rsvp-form .event").count() == 4, "accanto alle immagini dell'RSVP ci sono solo titolo e data")
    page.click("#next-1")
    check(visible("#err-1") and visible("#part1"), "senza risposte non si va avanti")
    pick(page, "sun-0", "yes")
    pick(page, "sun-1", "no")
    check(visible("#food-sun") and page.locator("#food-sun .food-card").count() == 1, "cibo e allergie solo per chi viene domenica")
    pick(page, "diet-0", "vegan")
    page.fill("#allergies-0", "Noci")
    check(not visible("#plus-sun"), "senza +1 nell'invito la casella non c'è")
    page.click("#next-1")
    pick(page, "mon-0", "yes")
    pick(page, "mon-1", "no")
    page.click("#next-2")
    check(visible("#err-2") and visible("#part2"), "manca l'apericena: non si va avanti")
    pick(page, "ape-0", "no")
    pick(page, "ape-1", "yes")
    check(page.locator("#food-sat .food-card").count() == 1 and page.inner_text("#food-name-1") == "Marco",
          "cibo nella parte del sabato solo per chi non viene domenica")
    page.click("#next-2")
    check("80 euro" in page.inner_text("#part3") and not visible("#email-box"), "parte 3: giro in barca; niente email se l'abbiamo già")
    pick(page, "boat-0", "yes")
    pick(page, "boat-1", "no")
    check(page.evaluate("document.documentElement.scrollWidth") <= 390, "niente scroll orizzontale sul telefono")
    page.click("#send-3")
    page.wait_for_selector("#thanks:not([hidden])")
    got = [(p["name"], p["sunday"], p["monday"], p["aperitif"], p["boat"], p["diet"], p["allergies"]) for p in (sent[-1]["people"] if sent else [])]
    check(got == [("Giulia", True, True, False, True, "vegan", "Noci"), ("Marco", False, False, True, False, "none", "")],
          "risposte inviate correttamente" + ("" if len(got) == 2 else f" ({got})"))
    check("registrate" in page.inner_text("#thanks-title") and "mail di conferma" in page.inner_text("#thanks-mail")
          and "Noci" in page.inner_text("#recap"), "grazie: conferma, avviso della mail e riepilogo")
    check(not errors, "nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    previous = {"updatedAt": "2027-01-01T10:00:00.000Z", "people": sent[-1]["people"]}
    context.close()

    section("RSVP: tornando con lo stesso codice")
    context, page, errors = open_page(browser, "sito-completo.html", "it", guest=invite(), previous=previous)
    page.wait_for_selector("#thanks:not([hidden])")
    check("Ecco le vostre risposte" in page.inner_text("#thanks-title") and "Vegano" in page.inner_text("#recap"), "si vedono le risposte già date")
    check("Bentornati" in page.inner_text("#cta"), "chi ha già risposto: il pulsante in alto porta alle sue risposte")
    page.click('.langs button[data-lang="fr"]')
    check("Bon retour" in page.inner_text("#cta"), "il pulsante cambia lingua")
    page.click('.langs button[data-lang="it"]')
    page.click("#edit-btn")
    check(page.is_checked('input[name="sun-0"][value="yes"]') and page.input_value("#allergies-0") == "Noci", "«Modifica»: il modulo è già compilato")
    context.close()

    context, page, errors = open_page(browser, "sito-completo.html", "it", guest=invite(), previous=previous, closed=True)
    page.wait_for_selector("#thanks:not([hidden])")
    check("Noci" in page.inner_text("#recap") and page.locator("#closed-note").is_visible() and not page.locator("#edit-btn").is_visible(),
          "dopo la data limite: risposte visibili, non modificabili, con l'invito a contattarci")
    context.close()
    context, page, errors = open_page(browser, "sito-completo.html", "it", guest=invite(), closed=True)
    page.wait_for_selector("#thanks:not([hidden])")
    check("chiuse" in page.inner_text("#thanks-title") and not page.locator("#rsvp-form").is_visible(), "dopo la data limite, senza risposte: solo l'avviso")
    context.close()

    section("RSVP: +1, email e bambini")
    sent = []
    context, page, errors = open_page(browser, "sito-completo.html", "it", guest=invite(names=["Claire"], plus=True, needs_email=True), sent=sent, mail="pending")
    visible = lambda sel: page.locator(sel).is_visible()
    page.wait_for_selector("#part1:not([hidden])")
    check(not visible("#plus-sun"), "+1: la casella compare solo se l'invitato viene")
    pick(page, "sun-0", "yes")
    page.check("#plus-on-sun")
    page.click("#next-1")
    check(visible("#err-plus-sun"), "+1 senza nome: errore")
    page.fill("#plus-name-sun", "Paul <b>D</b>")
    check(page.locator("#food-sun .food-card").count() == 2, "+1: anche per lui cibo e allergie")
    page.click("#next-1")
    check(page.inner_text("#mon-name-plus") == "Paul <b>D</b>" and visible("#ape-row-plus") and not visible("#plus-mon")
          and "Sarete" in page.inner_text("#q-mon"), "+1: sabato ha la sua riga con il nome (solo testo), come un invitato")
    pick(page, "mon-0", "yes")
    pick(page, "ape-0", "yes")
    pick(page, "mon-plus", "no")
    page.click("#next-2")
    check(visible("#err-2"), "+1: senza la sua risposta non si va avanti")
    pick(page, "ape-plus", "yes")
    page.click("#next-2")
    pick(page, "boat-0", "no")
    pick(page, "boat-plus", "yes")
    page.fill("#email", "claire@")
    page.click("#send-3")
    check(visible("#err-email") and not sent, "email non valida: errore, niente invio")
    page.fill("#email", "claire@example.com")
    page.click("#send-3")
    page.wait_for_selector("#thanks:not([hidden])")
    plus = sent[-1]["people"][-1]
    check(sent[-1]["email"] == "claire@example.com" and plus["plusOne"] and
          [plus[k] for k in ("sunday", "monday", "aperitif", "boat")] == [True, False, True, True],
          "+1: le sue risposte, anche diverse da quelle dell'invitato; l'email parte con le risposte")
    check("appena possibile" in page.inner_text("#thanks-mail"), "mail in attesa: il sito lo dice")
    # l'invitato viene solo sabato: il +1 si aggiunge lì, e domenica non viene
    page.click("#edit-btn")
    pick(page, "sun-0", "no")
    page.click("#next-1")
    check(page.is_checked("#plus-on-mon") and not visible("#mon-row-plus") and visible("#ape-row-plus"), "+1 quando si viene solo sabato: la casella passa al civile")
    page.click("#next-2")
    page.click("#send-3")
    page.wait_for_selector("#thanks:not([hidden])")
    plus = sent[-1]["people"][-1]
    check([plus[k] for k in ("sunday", "monday", "aperitif")] == [False, True, True], "+1 solo sabato: risposte giuste")
    # cambia idea: non viene a niente
    page.click("#edit-btn")
    pick(page, "sun-0", "no")
    page.click("#next-1")
    pick(page, "mon-0", "no")
    pick(page, "ape-0", "no")
    check(visible("#send-2") and not visible("#next-2"), "se non viene nessuno si invia già dalla Parte 2 (né barca né email)")
    page.click("#send-2")
    page.wait_for_selector("#thanks:not([hidden])")
    check(len(sent[-1]["people"]) == 1 and "mancherai" in page.inner_text("#thanks-body"), "se l'invitato non viene, non viene nemmeno il +1")
    check(not errors, "nessun errore JavaScript" + (f": {errors[0]}" if errors else ""))
    context.close()

    sent = []
    context, page, errors = open_page(browser, "sito-completo.html", "it", guest=invite(names=["Emma"], children=["Leo"]), sent=sent)
    page.wait_for_selector("#part1:not([hidden])")
    check("Emma e Leo" in page.inner_text("#hello"), "bambini: salutati per nome")
    for i, answer in enumerate(("yes", "yes")):
        pick(page, f"sun-{i}", answer)
    page.click("#next-1")
    for name in ("mon-0", "mon-1", "ape-0", "ape-1"):
        pick(page, name, "no")
    page.click("#next-2")
    pick(page, "boat-0", "no")
    pick(page, "boat-1", "no")
    page.click("#send-3")
    page.wait_for_selector("#thanks:not([hidden])")
    check([p.get("child", False) for p in sent[-1]["people"]] == [False, True], "bambini: una riga ciascuno, segnata come bambino")
    context.close()


# =========================================================
# 5. Code.gs: si carica, e "Controlla i contatti" collega bene
# =========================================================

def apps_script_checks(browser):
    section("Google Apps Script (Code.gs)")
    page = browser.new_page()
    page.set_content("<!doctype html><title>t</title>")
    try:
        page.add_script_tag(content=(ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"))
        loaded = page.evaluate("typeof linkContacts_ === 'function' && typeof doPost === 'function'")
    except Exception as e:  # errore di sintassi
        loaded = False
        print("    " + str(e).splitlines()[0])
    if not check(loaded, "Code.gs si carica senza errori di sintassi"):
        page.close()
        return

    result = page.evaluate("""() => {
        const C = (name, email, code) => ({ name, emails: [email, ''], phones: ['', ''], code: code || '' });
        const r = linkContacts_([
            { code: 'A', names: ['Veronica', 'Matteo'] }, { code: 'B', names: ['Jessica', 'Matteo'] },
            { code: 'C', names: ['Matteo Neri'] }, { code: 'D', names: ['Matteo'] },
            { code: 'E', names: ['Giulia', 'Marco'] }, { code: 'F', names: ['Claire'] }
        ], [
            C('Veronica e Matteo Rossi', 'v@x.it'), C('Jessica & Matteo', 'j@x.it'), C('Matteo Neri', 'mn@x.it'),
            C('Giulia Bianchi', 'g@x.it'), C('Claire Dupont', 'c@x.fr'), C('claire dupont', 'C@X.FR'),
            C('Pinco Pallino', 'p@x.it', 'NONESISTE')
        ]);
        return r.contacts.map(c => [c.status, c.newCode]);
    }""")
    expected = [["green", "A"], ["green", "B"], ["green", "C"], ["yellow", ""], ["yellow", ""], ["yellow", ""], ["yellow", ""]]
    labels = ["coppia Veronica e Matteo", "coppia Jessica e Matteo", "Matteo Neri (vince il cognome)",
              "Giulia da sola (iscritti separatamente)", "Claire doppione 1", "Claire doppione 2", "codice inesistente"]
    for label, got, want in zip(labels, result, expected):
        check(got == want, f"Controlla i contatti: {label} → {want[0]}" + ("" if got == want else f" (ottenuto {got})"))
    page.close()


# =========================================================
# 6. "Controlla i contatti" su un foglio finto
# =========================================================

# Una piccola imitazione di Google Sheets: solo quello che usa Code.gs nel controllo.
FAKE_SHEETS_JS = r"""
window.makeSpreadsheet = function (tabs) {
  const sheets = {};
  const make = (name, rows) => {
    const S = { data: rows.map(r => r.slice()), bg: {}, notes: {}, maxRows: 60 };
    const get = (r, c) => { const v = (S.data[r - 1] || [])[c - 1]; return v === undefined ? '' : v; };
    const put = (r, c, v) => { while (S.data.length < r) S.data.push([]); S.data[r - 1][c - 1] = v; };
    const each = (r, c, nr, nc, fn) => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) fn(r + i, c + j, i, j); };
    S.getName = () => name;
    S.getMaxRows = () => S.maxRows;
    S.getIndex = () => Object.keys(sheets).indexOf(name) + 1;
    S.getLastRow = () => { for (let r = S.data.length; r >= 1; r--) if ((S.data[r - 1] || []).some(v => v !== '' && v != null)) return r; return 0; };
    S.setFrozenRows = () => S; S.setColumnWidth = () => S; S.insertColumnAfter = () => S;
    S.deleteRow = r => { S.data.splice(r - 1, 1); return S; };
    S.appendRow = r => { S.data.splice(S.getLastRow(), 0, r.slice()); return S; };
    S.getRange = (r, c, nr = 1, nc = 1) => {
      const R = {
        getValue: () => get(r, c),
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => get(r + i, c + j))),
        setValue: v => { put(r, c, v); return R; },
        setValues: m => { each(r, c, nr, nc, (a, b, i, j) => put(a, b, m[i][j])); return R; },
        setFormulas: m => { each(r, c, nr, nc, (a, b, i, j) => put(a, b, m[i][j])); return R; },
        clearContent: () => { each(r, c, nr, nc, (a, b) => put(a, b, '')); return R; },
        setBackground: v => { each(r, c, nr, nc, (a, b) => { S.bg[a + ',' + b] = v; }); return R; },
        setBackgrounds: m => { each(r, c, nr, nc, (a, b, i, j) => { S.bg[a + ',' + b] = m[i][j]; }); return R; },
        getNotes: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => S.notes[(r + i) + ',' + (c + j)] || '')),
        setNotes: m => { each(r, c, nr, nc, (a, b, i, j) => { S.notes[a + ',' + b] = m[i][j]; }); return R; },
        setFontWeight: () => R
      };
      return R;
    };
    sheets[name] = S;
    return S;
  };
  Object.keys(tabs).forEach(n => make(n, tabs[n]));
  const ss = {
    sheets,
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => make(n, []),
    getActiveSheet: () => null, setActiveSheet: () => {}, moveActiveSheet: () => {}
  };
  window.SpreadsheetApp = { getActive: () => ss, getUi: () => ({ alert: m => { window.lastAlert = m; } }) };
  window.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  const cache = {};
  window.CacheService = { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) };
  // Gmail finto: niente parte davvero, le mail restano in window.mails
  window.mails = [];
  window.mailQuota = 100;
  window.MailApp = {
    getRemainingDailyQuota: () => window.mailQuota,
    sendEmail: m => { window.mails.push(m); window.mailQuota -= m.to.split(',').length + (m.cc ? 1 : 0); }
  };
  window.Session = { getEffectiveUser: () => ({ getEmail: () => 'alice@example.com' }) };
  const props = {};
  window.PropertiesService = { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = String(v); } }) };
  window.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) };
  window.scriptCache = cache;
  return ss;
};
"""


def sheet_checks(browser):
    section("«Controlla i contatti» su un foglio finto")
    page = browser.new_page()
    page.set_content("<!doctype html><title>t</title>")
    page.add_script_tag(content=(ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"))
    page.add_script_tag(content=FAKE_SHEETS_JS)
    r = page.evaluate("""() => {
        const H = CONTACT_HEADERS;
        let n = 0;  // ogni riga con un cellulare diverso (i doppioni sono solo quelli voluti)
        const row = (name, email, code) => [new Date(), name, email, '', "'+3933300000" + (n++), '', 'it', code || '', ''];
        const ss = makeSpreadsheet({
            Contatti: [H, row('Veronica e Matteo Rossi', 'v@x.it'), row('Claire', 'c@x.fr'), row('claire', 'C@X.FR'), row('Pinco', 'p@x.it')],
            Invitati: [GUEST_HEADERS, ['', 'Veronica; Matteo', 'it', 'sì', ''], ['', 'Claire', 'fr', 'no', 'nota nostra']]
        });
        const C = ss.sheets.Contatti, I = ss.sheets.Invitati;
        C.notes['5,2'] = 'nota nostra';   // una nota vostra sul nome di Pinco: deve restare
        checkContacts();
        const first = {
            code: C.data[1][7], inviteCode: I.data[1][0],
            green: C.bg['2,1'], yellow: C.bg['3,1'], none: C.bg['5,1'],
            note: C.notes['3,2'] || '', ourNote: C.notes['5,2'],
            email: I.data[1][5], alert: lastAlert
        };
        // cancello tutti i contatti e rilancio
        C.data = [H];
        checkContacts();
        const leftBg = Object.keys(C.bg).filter(k => C.bg[k]).length + Object.keys(I.bg).filter(k => I.bg[k]).length;
        const leftNotes = Object.values(C.notes).filter(n => n && n.indexOf(CHECK_NOTE) === 0).length;
        const afterContacts = { leftBg, leftNotes, ourNote: C.notes['5,2'] };
        // cancello anche gli inviti (restano solo le formule a destra) e rilancio
        I.data = I.data.map((r, i) => i === 0 ? r : ['', '', '', '', ''].concat(r.slice(5)));
        checkContacts();
        const formulas = I.data.slice(1).filter(r => r.slice(5, 9).some(v => v)).length;
        return { first, afterContacts, formulas, alert: lastAlert };
    }""")
    f = r["first"]
    check(f["code"] and f["code"] == f["inviteCode"], "la coppia riceve il codice del suo invito")
    check(f["green"] == "#d9ead3" and f["yellow"] == "#fff2cc" and f["none"] is None, "colori: verde, giallo, nessuno")
    check(f["note"].startswith("🔎") and "doppione" in f["note"], "il doppione ha la nota 🔎 col motivo")
    check(f["ourNote"] == "nota nostra", "le vostre note restano")
    check(f["email"].startswith("=IF(") and "Contatti!$C:$C" in f["email"], "in Invitati compaiono le formule delle email")
    a = r["afterContacts"]
    check(a["leftBg"] == 0 and a["leftNotes"] == 0, "Contatti svuotato: il controllo toglie tutti i colori e le note 🔎")
    check(a["ourNote"] == "nota nostra", "Contatti svuotato: le vostre note restano")
    check(r["formulas"] == 0 and "vuota" in r["alert"], "Invitati svuotato: via anche le formule rimaste, e lo dice")
    page.close()


def hearts_script_checks(browser):
    section("Cuori di incoraggiamento nello script (Code.gs)")
    page = browser.new_page()
    page.set_content("<!doctype html><title>t</title>")
    page.add_script_tag(content=(ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"))
    page.add_script_tag(content=FAKE_SHEETS_JS)
    r = page.evaluate("""() => {
        makeSpreadsheet({});
        const post = d => doPost({ postData: { contents: JSON.stringify(d) } });
        const out = {};
        out.start = doGet({ parameter: { action: 'hearts' } });
        out.three = post({ action: 'heart', count: 3 });
        out.many = post({ action: 'heart', count: 500 });
        out.bad = post({ action: 'heart', count: 'tanti' });
        out.after = doGet({ parameter: { action: 'hearts' } });
        scriptCache.hearts = String(MAX_HEARTS_PER_WINDOW - 5);  // quasi al limite dei 10 minuti
        out.capped = post({ action: 'heart', count: 20 });
        out.full = post({ action: 'heart', count: 1 });
        return out;
    }""")
    check(r["start"] == {"ok": True, "hearts": 0}, "all'inizio: 0 cuori")
    check(r["three"]["hearts"] == 3, "3 clic → 3 cuori")
    check(r["many"]["hearts"] == 23, "una richiesta conta al massimo 20 cuori")
    check(r["bad"]["ok"] is False and r["after"]["hearts"] == 23, "un numero non valido non cambia niente")
    check(r["capped"]["hearts"] == 28 and r["full"]["hearts"] == 28, "oltre 1000 cuori in 10 minuti non si conta più (bot)")
    page.close()


def mail_checks(browser):
    section("Mail di conferma (Gmail finto)")
    page = browser.new_page()
    page.set_content("<!doctype html><title>t</title>")
    page.add_script_tag(content=(ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"))
    page.add_script_tag(content=FAKE_SHEETS_JS)
    r = page.evaluate("""() => {
        const old = CONTACT_HEADERS.slice(0, 9);   // scheda creata prima delle mail di conferma
        const ss = makeSpreadsheet({ Contatti: [old], Storico: [LOG_HEADERS] });
        const C = ss.sheets.Contatti;
        const send = d => saveContact_(Object.assign({ phones: ['+393331234567'], lang: 'fr', website: '' }, d));
        const out = {};

        out.first = send({ name: 'Vanessa <b>Rossi</b>', email: 'v@x.it', email2: 'm@x.it' });
        out.header = C.data[0][CONFIRM_COLUMN - 1];
        out.mail = mails[0] || {};
        out.cell1 = C.data[1][CONFIRM_COLUMN - 1];

        out.samePhone = send({ name: 'Vanessa Rossi', email: 'v@x.it', email2: 'm@x.it', phones: ['+393339999999'] });
        out.count2 = mails.length;

        out.changed = send({ name: 'Vanessa Rossi', email: 'vanessa@x.it', email2: 'm@x.it', previousEmail: 'v@x.it' });
        out.changedTo = (mails[1] || {}).to;
        out.cell3 = C.data[1][CONFIRM_COLUMN - 1];
        out.rows = C.getLastRow();

        C.data[1][7] = 'LIMONE-4K7'; C.data[1][8] = 'nota nostra';
        mailQuota = 1;  // Gmail ha finito il limite di oggi
        out.noQuota = send({ name: 'Claire', email: 'c@x.fr', lang: 'xx' });
        out.cell4 = C.data[2][CONFIRM_COLUMN - 1];
        out.count4 = mails.length;

        mailQuota = 100;
        sendMissingConfirmations();
        out.alert = lastAlert;
        out.cell5 = C.data[2][CONFIRM_COLUMN - 1];
        out.late = mails[mails.length - 1] || {};
        out.ours = [C.data[1][7], C.data[1][8]];
        sendMissingConfirmations();
        out.alertAgain = lastAlert;

        const withAddress = send({ name: 'Anna', email: 'a@x.it', lang: 'it',
            address: { street: 'Via Roma 1', street2: 'Scala B', zip: '00184', city: 'Roma', country: 'IT' } });
        const aRow = C.data[C.getLastRow() - 1];
        out.address = { ok: withAddress.ok, cols: aRow.slice(ADDRESS_COLUMN - 1, ADDRESS_COLUMN + 4), header: C.data[0][ADDRESS_COLUMN + 1],
                        body: (mails[mails.length - 1] || {}).body || '' };
        out.badCountry = send({ name: 'X', email: 'x@x.it', address: { street: 'A', zip: '123', city: 'B', country: 'US' } });
        out.noZip = send({ name: 'Y', email: 'y@x.it', address: { street: 'A', zip: '', city: 'B', country: 'IT' } });
        out.irish = send({ name: 'Z', email: 'z@x.ie', address: { street: 'A', zip: '', city: 'Dublin', country: 'IE' } });

        MailApp.sendEmail = () => { throw new Error('Autorizzazione richiesta'); };
        out.broken = send({ name: 'Pinco', email: 'p@x.it' });
        out.log = ss.sheets.Storico.data.map(r => r[2]).join(' | ');
        return out;
    }""")
    m = r["mail"]
    check(r["header"] == "Mail di conferma", "la scheda Contatti già esistente riceve la colonna «Mail di conferma»")
    check(r["first"].get("mail") == "sent" and m.get("to") == "v@x.it,m@x.it" and m.get("cc") == "maxence.draguet@gmail.com",
          "contatto nuovo: una mail a entrambe le email, con Max in copia")
    check(m.get("name") == "Alice & Max" and "coordonnées" in m.get("subject", ""), "mittente «Alice & Max», testo nella lingua del sito (fr)")
    check("&lt;b&gt;Rossi&lt;/b&gt;" in m.get("htmlBody", "") and "<b>Rossi" not in m.get("htmlBody", ""),
          "nella mail i nomi scritti dagli ospiti non diventano HTML")
    check("spam" in m.get("body", "") and "alicemaxlerici.it" in m.get("body", ""), "la mail parla dello spam e porta al sito")
    check(r["cell1"] == "✓ v@x.it, m@x.it", "nel foglio: a chi è partita la mail")
    check(r["samePhone"].get("mail") == "none" and r["count2"] == 1, "cambia solo il cellulare: nessuna mail nuova")
    check(r["changedTo"] == "vanessa@x.it" and r["rows"] == 2, "cambia l'email: mail solo al nuovo indirizzo, stessa riga")
    check(r["cell3"] == "✓ vanessa@x.it, m@x.it", "dopo il cambio la cella elenca gli indirizzi attuali")
    check(r["noQuota"].get("ok") and r["noQuota"].get("mail") == "pending" and r["count4"] == 2 and r["cell4"] == "⏳ da inviare",
          "limite di Gmail finito: il contatto è salvato, la mail resta ⏳ da inviare")
    check(r["cell5"] == "✓ c@x.fr" and r["late"].get("to") == "c@x.fr" and "Mandate 1" in r["alert"],
          "menu «Invia le mail di conferma mancanti»: manda quella rimasta")
    check("Ciao" in r["late"].get("body", ""), "lingua sconosciuta: mail in italiano")
    check(r["ours"] == ["LIMONE-4K7", "nota nostra"], "le colonne «Codice invito» e «Note» restano vostre")
    check("Nessuna" in r["alertAgain"], "rilanciando il menu non parte niente due volte")
    check(r["broken"].get("ok") and r["broken"].get("mail") == "pending" and "non partita" in r["log"],
          "Gmail dà errore: il contatto è salvato, l'errore finisce nello Storico")
    a = r["address"]
    check(a["ok"] and a["cols"] == ["Via Roma 1", "Scala B", "'00184", "Roma", "Italia"] and a["header"] == "CAP",
          "indirizzo nelle colonne K–O, CAP come testo (00184 resta 00184)" + ("" if a["cols"][2] == "'00184" else f" ({a['cols']})"))
    check("Via Roma 1, Scala B, 00184 Roma, Italia" in a["body"], "la mail di conferma riporta l'indirizzo")
    check(r["badCountry"].get("error") == "invalid" and r["noZip"].get("error") == "invalid", "paese fuori lista o CAP mancante: rifiutati")
    check(r["irish"].get("ok"), "Irlanda: il CAP (Eircode) può mancare")
    page.close()


def rsvp_script_checks(browser):
    section("RSVP nello script (foglio e Gmail finti)")
    page = browser.new_page()
    page.set_content("<!doctype html><title>t</title>")
    page.add_script_tag(content=(ROOT / "apps-script/Code.gs").read_text(encoding="utf-8"))
    page.add_script_tag(content=FAKE_SHEETS_JS)
    r = page.evaluate("""() => {
        RSVP_DEADLINE = '2099-12-31';  // le prove non devono dipendere dalla data di oggi
        const guest = (code, names, lang, plus, kids) => [code, names, lang, 'no', '', '', '', '', '', plus, kids];
        const contact = (name, email, lang, code) => [new Date(), name, email, '', "'+39333", '', lang, code, '', '✓ ' + email];
        const ss = makeSpreadsheet({
            Contatti: [CONTACT_HEADERS, contact('Giulia e Marco', 'g@x.it', 'fr', 'COPPIA-1')],
            Invitati: [GUEST_HEADERS.concat(['', '', '', '']).concat(GUEST_EXTRA_HEADERS), guest('COPPIA-1', 'Giulia; Marco', '', '', 'Leo'), guest('SOLA-1', 'Claire', 'en', 'sì', ''), guest('VUOTA-1', 'Paola', 'it', '', '')],
            Risposte: [ANSWER_HEADERS.slice(0, 7)], Storico: [LOG_HEADERS]
        });
        const A = ss.sheets.Risposte, C = ss.sheets.Contatti, I = ss.sheets.Invitati;
        const lookup = code => doGet({ parameter: { action: 'lookup', code } });
        const post = d => doPost({ postData: { contents: JSON.stringify(d) } });
        const P = (name, extra) => Object.assign({ name, sunday: true, monday: false, aperitif: true, boat: false, diet: 'none', allergies: '' }, extra);
        const couple = [P('Giulia', { diet: 'vegan', allergies: '=<b>noci</b>' }), P('Marco'), P('Leo', { child: true })];
        const out = {};
        out.look = lookup('coppia 1');
        out.saved = post({ code: 'COPPIA-1', lang: 'fr', people: couple });
        out.header = A.data[0]; out.row = A.data[1].slice(2); out.kid = A.data[3].slice(2);
        out.mail = mails[0];
        out.back = lookup('COPPIA-1').previous.people;
        post({ code: 'COPPIA-1', lang: 'fr', people: couple });
        out.rowsAfterEdit = A.getLastRow(); out.mailsAfterEdit = mails.length;

        out.bad = [
            post({ code: 'COPPIA-1', people: couple.slice(0, 2) }),                                   // manca il bambino
            post({ code: 'COPPIA-1', people: couple.concat([P('Intruso', { plusOne: true })]) }),      // +1 non previsto
            post({ code: 'COPPIA-1', people: [P('Giulia', { boat: null }), couple[1], couple[2]] }),   // risposta mancante
            post({ code: 'COPPIA-1', people: [P('Giulia', { diet: 'boh' }), couple[1], couple[2]] }),
            post({ code: 'SOLA-1', email: 'non valida', people: [P('Claire')] })
        ].map(x => x.error);

        out.lookAlone = lookup('SOLA-1').guest;
        out.alone = post({ code: 'SOLA-1', lang: 'en', email: 'c@x.fr', people: [P('Claire'), P('Paul', { plusOne: true })] });
        out.contactRow = C.data[2]; out.mailAlone = mails[mails.length - 1];
        out.needsAfter = lookup('SOLA-1').guest.needsEmail;
        post({ code: 'SOLA-1', lang: 'en', email: 'altro@x.fr', people: [P('Claire')] });
        out.emailKept = [C.data[2][2], mails[mails.length - 1].to, C.getLastRow()];

        mailQuota = 0;
        out.noQuota = post({ code: 'SOLA-1', lang: 'en', people: [P('Claire')] });
        out.pendingCell = A.data[A.getLastRow() - 1][ANSWER_MAIL_COLUMN - 1];
        mailQuota = 100;
        const before = mails.length;
        sendMissingConfirmations();
        out.recovered = [mails.length - before, A.data[A.getLastRow() - 1][ANSWER_MAIL_COLUMN - 1], lastAlert];

        // messaggi dalla sezione Contatti: ad Alice (chi ha pubblicato lo script) e a Max, con «Rispondi» all'ospite
        const write = d => post(Object.assign({ action: 'message', code: 'COPPIA-1', message: 'Siamo a <b>Lerici</b>\\nciao' }, d));
        const rowsBefore = A.getLastRow(), n0 = mails.length;
        out.message = write({});
        out.messageMail = mails[mails.length - 1];
        out.messageLog = ss.sheets.Storico.data[ss.sheets.Storico.getLastRow() - 1].slice(1);
        out.messageBad = [write({ message: '  ' }), write({ message: 'x'.repeat(2001) }), write({ email: 'no' }), write({ code: 'INVENTATO' })].map(x => x.error);
        out.messageBot = [write({ website: 'x' }).ok, mails.length - n0, A.getLastRow() - rowsBefore];
        mailQuota = 1;
        out.messageNoQuota = [write({}).error, ss.sheets.Storico.data[ss.sheets.Storico.getLastRow() - 1][2]];
        mailQuota = 100;
        // un invito senza nessun contatto: ne serve almeno uno, e resta nella scheda Contatti
        const empty = d => write(Object.assign({ code: 'VUOTA-1' }, d));
        const C2 = ss.sheets.Contatti, last = () => C2.data[C2.getLastRow() - 1].slice(0, 10);
        const contactRows = C2.getLastRow();
        out.emptyFlag = lookup('VUOTA-1').guest.needsContact;
        out.emptyBad = [empty({}).error, empty({ phone: '333' }).error, C2.getLastRow() - contactRows];
        out.emptyOk = empty({ phone: '+393331234567' }).ok;
        out.emptyRow = last();
        out.emptyMail = mails[mails.length - 1];
        const after = lookup('VUOTA-1').guest;
        out.emptyAfter = [after.needsContact, after.needsEmail];
        empty({ email: 'p@x.it', phone: '+390000000000' });
        out.emptySecond = last();
        out.emptyRows = C2.getLastRow() - contactRows;
        write({ phone: '+390000000000', email: 'altro@x.it' }); // chi ha già i contatti non li cambia da qui
        out.coupleKept = !JSON.stringify(C2.data).includes('altro@x.it');
        for (let i = 0; i < 12; i++) out.messageMany = write({}).error;

        for (let i = 0; i < 8; i++) out.many = post({ code: 'COPPIA-1', lang: 'fr', people: couple });

        const mailTo = names => rsvpMessage_(['a@x.it'], '', { code: 'X', lang: 'it', people: names.map(n => P(n)) });
        const one = mailTo(['Anna']), two = mailTo(['Anna', 'Leo']);
        out.tu = [one.subject, one.body.includes('Puoi rivedere') && one.body.includes('contattaci '), two.subject, two.body.includes('Potete rivedere')];

        RSVP_DEADLINE = '2020-01-01';
        out.closedLook = lookup('COPPIA-1');
        out.closedSave = post({ code: 'COPPIA-1', people: couple });
        SpreadsheetApp.getActive = () => ss;
        const J = I.data[0][9];
        I.data[0][9] = 'Tavolo';
        setupSheets();
        out.setup = [J, I.data[0][9], lastAlert, ss.sheets.Riepilogo.data.length];
        return out;
    }""")
    g = r["look"]["guest"]
    check(g["lang"] == "fr" and g["children"] == ["Leo"] and g["plusOne"] is False and g["needsEmail"] is False,
          "lookup: lingua dai Contatti se manca in Invitati, bambini, +1")
    check("g@x.it" not in json.dumps(r["look"]), "lookup: l'email non esce mai dal foglio")
    check(r["saved"].get("mail") == "sent" and r["header"][-1] == "Mail di conferma" and len(r["header"]) == 13, "la scheda Risposte vecchia riceve le colonne nuove")
    check(r["row"] == ["Giulia", "Sì", "No", "fr", "", "Sì", "No", "Vegano", "'=<b>noci</b>", "", "✓ g@x.it"], f"riga di Risposte giusta {'' if r['row'][0] == 'Giulia' else r['row']}")
    check(r["kid"][0] == "Leo" and r["kid"][9] == "Sì", "il bambino ha la sua riga")
    m = r["mail"]
    check(m["to"] == "g@x.it" and m["cc"] == "maxence.draguet@gmail.com" and "Vos réponses" in m["subject"] and "code=COPPIA-1" in m["body"],
          "mail con le risposte: nella lingua giusta, Max in copia, con il link personale")
    check("&lt;b&gt;noci" in m["htmlBody"] and "<b>noci" not in m["htmlBody"], "nella mail le allergie non diventano HTML")
    check(r["back"][0]["allergies"] == "=<b>noci</b>" and r["back"][0]["diet"] == "vegan" and r["back"][2].get("child"), "le risposte si rileggono uguali")
    check(r["rowsAfterEdit"] == 4 and r["mailsAfterEdit"] == 2, "modifica: righe sostituite, nuova mail")
    check(r["bad"] == ["invalid"] * 5, "risposte incomplete, +1 non previsto o email sbagliata: rifiutati" + ("" if r["bad"] == ["invalid"] * 5 else f" ({r['bad']})"))
    check(r["lookAlone"]["needsEmail"] and r["lookAlone"]["plusOne"] and r["alone"].get("mail") == "sent" and r["mailAlone"]["to"] == "c@x.fr",
          "senza email nei Contatti: quella dell'RSVP riceve la conferma")
    check(r["contactRow"][1] == "Claire" and r["contactRow"][7] == "SOLA-1" and r["contactRow"][9] == "✓ c@x.fr" and not r["needsAfter"],
          "l'email finisce in Contatti, collegata al codice")
    check(r["emailKept"] == ["c@x.fr", "c@x.fr", 3], "un'email già presente non si può cambiare dall'RSVP")
    check(r["noQuota"].get("ok") and r["noQuota"].get("mail") == "pending" and "⏳" in r["pendingCell"], "limite di Gmail finito: risposte salvate, mail ⏳")
    check(r["recovered"][0] == 1 and r["recovered"][1] == "✓ c@x.fr" and "RSVP: mandate 1" in r["recovered"][2], "il menu manda le mail RSVP rimaste (e solo quelle)")
    m = r["messageMail"]
    check(r["message"] == {"ok": True} and m["to"] == "alice@example.com,maxence.draguet@gmail.com" and m["replyTo"] == "g@x.it" and "Giulia, Marco" in m["subject"],
          "messaggio dai contatti: arriva ad Alice e a Max, e «Rispondi» scrive all'ospite")
    check("&lt;b&gt;Lerici" in m["htmlBody"] and "<b>Lerici" not in m["htmlBody"] and r["messageLog"][:2] == ["COPPIA-1", "Messaggio"], "messaggio: il testo non diventa HTML, e resta nello Storico")
    check(r["messageBad"] == ["invalid", "invalid", "invalid", "not_found"] and r["messageBot"] == [True, 1, 0], "messaggio vuoto, troppo lungo, con email o codice sbagliati, o di un bot: niente mail")
    check(r["messageNoQuota"] == ["mail", "Messaggio: mail non partita"] and r["messageMany"] == "limit", "messaggio: limite di Gmail finito o troppi messaggi → lo si dice")
    check(r["emptyFlag"] is True and r["emptyBad"] == ["contact", "invalid", 0], "messaggio senza nessun contatto: ne serve almeno uno")
    row = r["emptyRow"]
    check(r["emptyOk"] and row[1] == "Paola" and row[2] == "" and row[4].lstrip("'") == "+393331234567" and row[7] == "VUOTA-1" and "+393331234567" in r["emptyMail"]["body"] and "replyTo" not in r["emptyMail"],
          "messaggio: il cellulare va in Contatti e nella mail" + f" ({row})")
    check(r["emptyAfter"] == [False, True] and r["emptySecond"][2] == "p@x.it" and r["emptySecond"][4].lstrip("'") == "+393331234567" and r["emptyRows"] == 1 and r["coupleKept"],
          "messaggio: si aggiunge solo quello che manca, sulla stessa riga; i contatti che ci sono non cambiano")
    check("Your answers" in r["mailAlone"]["subject"] and r["tu"] == ["Alice & Max · Le tue risposte", True, "Alice & Max · Le vostre risposte", True], "mail RSVP in italiano: «tu» a una persona, «voi» a due o più")
    check(r["many"].get("ok") and r["many"].get("mail") == "pending", "molte modifiche di seguito: salvate, ma le mail si fermano")
    check(r["closedLook"]["closed"] and len(r["closedLook"]["previous"]["people"]) == 3 and r["closedSave"].get("error") == "closed",
          "dopo la data limite: si leggono le risposte ma non si salvano")
    check(r["setup"][0] == "+1 (sì / no)" and r["setup"][1] == "Tavolo" and "J e K" in r["setup"][2], "Prepara il foglio non sovrascrive colonne J–K già usate")
    page.close()


# =========================================================

def run(part, *args):
    """Lancia un gruppo di controlli; se si blocca, lo segna come fallito e si passa al successivo."""
    try:
        part(*args)
    except Exception as e:
        check(False, f"{part.__name__}: si è bloccato ({str(e).splitlines()[0][:160]})")


def main():
    run(static_checks)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for part in (translation_checks, page_checks, wait_checks, welcome_checks, area_checks, stay_checks, prova_checks, closed_checks, form_checks, rsvp_checks, apps_script_checks, sheet_checks, hearts_script_checks, mail_checks, rsvp_script_checks):
            run(part, browser)
        browser.close()

    print()
    if failures:
        print(f"✗ {len(failures)} controlli non passati.")
        sys.exit(1)
    print("✓ Tutti i controlli passati: la Pull Request si può unire.")


if __name__ == "__main__":
    main()
