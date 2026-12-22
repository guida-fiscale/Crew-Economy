# Genera le pagine del sito. Uso: python3 _sorgenti/build.py   (serve beautifulsoup4)
import re, os, html, json
from bs4 import BeautifulSoup
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(D)
exec(open(D + '/hero.py').read())          # definisce hero_svg()

# ---- archivio dei dati: _sorgenti/dati.json -> dati.js (per i calcolatori) e segnaposti {{d:...}} nei testi ----
import json as _json, re as _re
DATI = _json.load(open(D + '/dati.json'))
open(ROOT + '/dati.js', 'w').write('/* Generato da build.py a partire da _sorgenti/dati.json: non modificare qui. */\n(function (r) { var D = ' + _json.dumps(DATI, ensure_ascii=False) + ";\n  if (typeof module !== 'undefined' && module.exports) module.exports = D; r.DATI = D; })(typeof window !== 'undefined' ? window : globalThis);\n")
def _dato(percorso):
    v = DATI
    for k in percorso.split('.'):
        v = v[int(k)] if isinstance(v, list) else v[k]
    return v
def _fmt(v, dec=None):
    if isinstance(v, str): return v
    if dec is None: dec = 0 if float(v).is_integer() else len(repr(float(v)).split('.')[1])
    s = '{:,.{}f}'.format(float(v), dec)
    return s.replace(',', '§').replace('.', ',').replace('§', '.')
def DATIFILL(t):
    def r(m):
        p, _, d = m.group(1).partition('|')
        return _fmt(_dato(p), int(d) if d else None)
    t = _re.sub(r'value="\{\{d:([^}|]+)\}\}"', lambda m: 'value="%s"' % _dato(m.group(1)), t)  # nei campi numerici serve il punto, non la virgola
    return _re.sub(r'\{\{d:([^}]+)\}\}', r, t)
TPL = open(D + '/template.html').read()
SITE = 'Guida alla busta paga del personale navigante'

# ---- icone dei quattro tipi di riquadro (forme diverse, non solo colori) ----
SV = '<svg class="ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">%s</svg>'
IC = {
 'AT': SV % '<circle cx="12" cy="12" r="9.2"/><path d="M12 7v6.2M12 16.6h.01" stroke-width="2.4"/>',
 'AP': SV % '<path d="M3 5.5C5.5 4.5 8.5 4.5 12 6.5c3.5-2 6.5-2 9-1v13c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5v13"/>',
 'ES': SV % '<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="6" width="8" height="3"/><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01"/>',
 'DS': SV % '<path d="M9 17.5h6M10 21h4"/><path d="M12 3a6.5 6.5 0 0 0-4 11.6c.7.6 1 1.3 1 2.1v.8h6v-.8c0-.8.3-1.5 1-2.1A6.5 6.5 0 0 0 12 3z"/>',
}
LAB = {'AT': 'Attenzione', 'AP': 'Approfondimento', 'ES': 'Esempio pratico', 'DS': 'Da sapere'}
def summ(k): return IC[k] + '<span class="lab">%s</span><span class="chev" aria-hidden="true"></span>' % LAB[k]
ORDER = ['at', 'ap', 'es', 'ds']
def tabs(html_):
    soup = BeautifulSoup(html_, 'html.parser')
    gid = [0]
    def is_more(el): return getattr(el, 'name', None) == 'details' and 'more' in (el.get('class') or [])
    for first in [d for d in soup.find_all('details') if is_more(d)]:
        if first.parent is None or first.get('data-done'): continue
        group = [first]; nxt = first.next_sibling
        while nxt is not None:
            if isinstance(nxt, str) and not nxt.strip(): nxt = nxt.next_sibling; continue
            if is_more(nxt): group.append(nxt); nxt = nxt.next_sibling; continue
            break
        gid[0] += 1; g = gid[0]
        by = {}
        for d in group:
            k = [c for c in d['class'] if c in ORDER][0]
            summ = d.find('summary'); body = d.find('div', class_='more-b')
            by.setdefault(k, []).append(body)
        keys = [k for k in ORDER if k in by]
        wrap = soup.new_tag('div', attrs={'class': 'mtabs', 'style': '--n:%d' % len(keys)})
        bar = soup.new_tag('div', attrs={'class': 'mtab-bar', 'role': 'tablist'})
        wrap.append(bar)
        for k in keys:
            btn = BeautifulSoup('<button type="button" role="tab" class="mtab %s" id="t%d%s" aria-controls="p%d%s" aria-selected="false">%s<span class="lab">%s</span></button>' % (k, g, k, g, k, IC[k.upper()], LAB[k.upper()]), 'html.parser')
            bar.append(btn)
        for k in keys:
            pan = soup.new_tag('div', attrs={'class': 'mpanel %s' % k, 'role': 'tabpanel', 'id': 'p%d%s' % (g, k), 'aria-labelledby': 't%d%s' % (g, k), 'hidden': ''})
            for body in by[k]:
                for ch in list(body.children): pan.append(ch.extract())
            wrap.append(pan)
        first.insert_before(wrap)
        for d in group: d.decompose()
    return str(soup)


# ---- sigle con spiegazione al passaggio del mouse (tutti i capitoli tranne l'8, dove sono definite) ----
SIGLE = {
 'IVMG': 'Indennità di Volo Minima Garantita, spiegata nel capitolo 8',
 'IVO': 'Indennità di Volo Oraria, spiegata nel capitolo 8',
 'IVG': 'Indennità di Volo Giornaliera, spiegata nel capitolo 8',
}
RX_SIG = re.compile(r'\b(' + '|'.join(sorted(SIGLE, key=len, reverse=True)) + r')\b')
NO_SIG = {'a', 'h2', 'h3', 'summary', 'button', 'abbr', 'script', 'style', 'label'}
def sigle(html_):
    soup = BeautifulSoup(html_, 'html.parser')
    for node in list(soup.find_all(string=RX_SIG)):
        if any(p.name in NO_SIG for p in node.parents if p.name): continue
        parts = RX_SIG.split(str(node)); new = []
        for i, part in enumerate(parts):
            if i % 2:
                t = soup.new_tag('abbr', attrs={'class': 'sig', 'tabindex': '0', 'data-tip': SIGLE[part]}); t.string = part; new.append(t)
            elif part: new.append(part)
        for x in new: node.insert_before(x)
        node.extract()
    return str(soup)

def fill(t):
    for k in IC:
        t = t.replace('{{%s}}' % k, summ(k)).replace('{{IC_%s}}' % k, IC[k])
    return t

NAV = '''<a class="n0" href="index.html">Introduzione</a>
<a class="n0" href="avvertenze.html">Avvertenze</a>
<a class="n0" href="home.html">Home</a>
<a class="n0" href="strumenti.html">Strumenti</a>
<a class="ng" href="domanda.html">Perché la pensione sarà più bassa?</a>
<a class="ng" href="home.html#basi">Le basi: fisco e previdenza</a>
<a class="nc" href="capitolo-1.html"><span class="nn">1</span>Dall'imponibile all'imposta</a>
<a class="nc" href="capitolo-2.html"><span class="nn">2</span>I contributi INPS: chi paga cosa</a>
<a class="nc" href="capitolo-3.html"><span class="nn">3</span>Capire la pensione contributiva</a>
<a class="nc" href="capitolo-4.html"><span class="nn">4</span>Capire l'IRPEF</a>
<a class="nc" href="capitolo-5.html"><span class="nn">5</span>Il regime al 50%</a>
<a class="nc" href="capitolo-6.html"><span class="nn">6</span>Il TFR</a>
<a class="nc" href="capitolo-7.html"><span class="nn">7</span>Fondaereo</a>
<a class="ng" href="home.html#busta">La busta paga del navigante</a>
<a class="nc" href="capitolo-8.html"><span class="nn">8</span>Le voci della busta paga</a>
<a class="ng" href="home.html#pratica">Implicazioni pratiche</a>
<a class="nc" href="capitolo-9.html"><span class="nn">9</span>Implicazioni pratiche</a>'''

INTRO = '''<section class="intro" id="intro"><h2 class="blk-h">Perché ho scritto questa guida</h2>
<p>Siamo tutti consapevoli che la nostra pensione non sarà in linea con gli stipendi percepiti durante la vita lavorativa.</p>
<p>Questa guida nasce con l'obiettivo di quantificare questa distanza, comprenderne le cause e individuare possibili soluzioni.</p>
<p>Per farlo, è necessario prima di tutto capire come è composto il nostro stipendio e quali meccanismi fiscali e previdenziali ne determinano il netto in busta paga.</p>
<p>Vedremo come una parte del denaro che oggi percepiamo come stipendio non possa essere considerata, di fatto, reddito effettivamente disponibile. Si tratta di una quota che dovremmo accantonare autonomamente per compensare la minore contribuzione previdenziale e la conseguente riduzione della pensione futura.</p>
<p>L'obiettivo finale è quindi cambiare il modo in cui leggiamo la nostra busta paga: comprendere che una parte del netto che percepiamo rappresenta, in realtà, una risorsa da destinare alla nostra futura pensione.</p>
<p>Per domande, dubbi e segnalazioni c'è un gruppo Telegram: lo trovate qui sotto.</p>
<p class="firma">Flavio Simeoni, primo ufficiale</p>
<div class="callout"><p><b>Una nota per il lettore:</b> chi non fosse interessato ad approfondire gli aspetti teorici, fiscali e previdenziali potrà andare direttamente al capitolo 9, dove verranno riassunti i concetti fondamentali e presentate alcune considerazioni pratiche e possibili soluzioni.</p></div>
<div class="mtabs neutro" style="--n:2"><div class="mtab-bar" role="tablist"><button type="button" role="tab" class="mtab" id="t0off" aria-controls="p0off" aria-selected="false"><svg class="ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3M10 18.5h4"/></svg><span class="lab">Usare la guida offline</span></button><button type="button" role="tab" class="mtab" id="t0tg" aria-controls="p0tg" aria-selected="false"><svg class="ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 3.5 2.8 10.8l6.4 2.3 2.3 6.4L21.5 3.5z"/><path d="M9.2 13.1 21.5 3.5"/></svg><span class="lab">Gruppo Telegram</span></button></div>
<div class="mpanel" role="tabpanel" id="p0off" aria-labelledby="t0off" hidden><p>La guida, calcolatore compreso, si può installare sul telefono come un'app e consultare anche senza connessione, per esempio in volo. Basta aprirla una volta con la rete attiva e poi:</p>
<ul>
<li><b>Android</b>: aprire il menu del browser (di solito i tre puntini ⋮) e scegliere «Installa app» o «Aggiungi a schermata Home». Spesso è il browser stesso a proporlo.</li>
<li><b>iPhone e iPad</b>: toccare il tasto Condividi del browser (il quadrato con la freccia verso l'alto) e scegliere «Aggiungi alla schermata Home».</li>
</ul>
<p>L'icona comparirà tra le app. Quando la guida viene aggiornata, alla prima apertura con la rete compare un avviso per scaricare la nuova versione.</p></div>
<div class="mpanel" role="tabpanel" id="p0tg" aria-labelledby="t0tg" hidden><p>Ho cercato un compromesso tra due esigenze che spesso si scontrano: essere precisa sugli aspetti tecnici e restare comprensibile anche per chi non ha competenze di fisco o previdenza. Capire quanto ci sia riuscito, però, è difficile per chi scrive. Per questo la guida potrà migliorare molto con l'aiuto di chi la legge: se un passaggio non è chiaro, chiedetemelo nel gruppo. Le domande mi diranno dove intervenire, e i punti che risulteranno meno comprensibili a più persone saranno i primi a essere riscritti. L'aiuto di chi ha competenze in materia è altrettanto prezioso: se trovate errori, o punti in cui ho semplificato troppo e il lettore meno esperto rischia di farsi un'idea sbagliata, segnalatelo.</p><p><a class="btn" href="{{TELEGRAM}}" target="_blank" rel="noopener">Entra nel gruppo Telegram</a></p></div></div>
</section>
<div class="cta cta-end"><a class="btn pri" href="avvertenze.html">Inizia la guida</a></div>'''

INTROPAGE = f'''<div class="hero hero-pista">{open(D + '/copertina.html').read()}<div class="hero-in"><p class="kicker">GUIDA INDIPENDENTE · RIF. 2027</p><h1>Leggere la busta paga<br>del personale navigante</h1></div></div>
{INTRO}'''

AVV = '''<div class="strip"><span class="code">AVVERTENZE</span></div><h2 class="sec-h">Avvertenze</h2>
<div class="callout"><p>Le informazioni contenute in questa guida hanno scopo puramente informativo e divulgativo e non costituiscono in alcun modo consulenza fiscale, contabile o legale. Sebbene il materiale sia stato redatto con la massima cura, la normativa fiscale è soggetta a continue evoluzioni e potrebbero essere presenti errori o imprecisioni: si consiglia pertanto di rivolgersi sempre a un professionista abilitato (come un commercialista o un CAF) per valutare la propria situazione specifica.</p>
<p>Se dovessi riscontrare inesattezze o refusi nel testo, ti invito a segnalarli nel <a href="{{TELEGRAM}}" target="_blank" rel="noopener">gruppo Telegram della guida</a>, affinché possano essere verificati e corretti tempestivamente.</p>
<p>I calcolatori sono utili per capire gli ordini di grandezza, ma molti fattori, dalla propria carriera ai rendimenti effettivi fino ai cambi di normativa, possono rendere i risultati anche molto diversi dalla situazione reale.</p>
<p>I calcolatori non registrano nulla: i dati inseriti restano sul dispositivo e non vengono inviati né salvati altrove. Il browser li ricorda solo per riproporli alla visita successiva.</p></div>
<div class="cta cta-end"><a class="btn pri" href="home.html">Ho capito, vai alla Home</a><a class="btn" href="capitolo-9.html">Ho capito, vai alle implicazioni pratiche</a></div>'''

HOME = fill(open(D + '/home.html').read())
DOMANDA = open(D + '/domanda.html').read()  # il rimando al capitolo 1 e' aggiunto dopo la definizione di nextlink


def nextlink(href, label, avanti=True):
    guida = '<a class="btn back" href="home.html"><span class="arr" aria-hidden="true">←</span> La guida</a>'
    if not avanti:
        return '<div class="next"><span class="next-l">Fine della guida</span><div class="cta cta-end">%s</div></div>' % guida
    return '<div class="next"><span class="next-l">Passaggio successivo</span><div class="cta cta-end">%s<a class="btn pri" href="%s">%s <span class="arr" aria-hidden="true">→</span></a></div></div>' % (guida, href, label)
CHAP = {
 1: ("Dall'imponibile all'imposta", 'LE BASI: FISCO E PREVIDENZA', 'Tutti i dipendenti · esempi da navigante', "Come dal lordo si arriva all'imponibile e dall'imponibile all'imposta."),
 2: ('I contributi INPS: chi paga cosa', 'LE BASI: FISCO E PREVIDENZA', 'Fondo Volo · personale di volo', 'Quanto versano il lavoratore e l\'azienda e quale parte dei contributi alimenta la pensione.'),
 3: ('Capire la pensione contributiva', 'LE BASI: FISCO E PREVIDENZA', 'Fondo Volo · personale di volo', 'Come i contributi diventano montante e il montante diventa pensione.'),
 4: ("Capire l'IRPEF", 'LE BASI: FISCO E PREVIDENZA', 'Tutti i dipendenti · esempi da navigante', 'Aliquota marginale e media, detrazioni e perché il regime al 50% riduce le imposte.'),
 5: ('Il regime al 50%', 'LE BASI: FISCO E PREVIDENZA', 'Personale navigante', 'Quanto vale davvero il vantaggio del regime al 50%, con un confronto concreto.'),
 6: ('Il trattamento di fine rapporto (TFR)', 'LE BASI: FISCO E PREVIDENZA', 'Tutti i dipendenti · esempi da navigante', 'Come si calcola il TFR del personale di volo, dove va e come viene tassato.'),
 7: ('Fondaereo: la previdenza complementare', 'LE BASI: FISCO E PREVIDENZA', 'Personale di volo', 'Contributi, vantaggio fiscale e limiti di deducibilità del fondo pensione del personale di volo.'),
 8: ('Le voci della busta paga', 'LA BUSTA PAGA DEL NAVIGANTE', 'Personale navigante', 'Le voci fisse, variabili e straordinarie del cedolino del navigante e la loro quota imponibile.'),
 9: ('Implicazioni pratiche', 'IMPLICAZIONI PRATICHE', 'Personale navigante', 'Cosa fare in pratica: quanto accantonare e che pensione aspettarsi.'),
}
CHPAGES = {}
import subprocess
T93 = json.loads(subprocess.run(['node', D + '/tab93.js', ROOT + '/calc.js'], capture_output=True, text=True, check=True).stdout)
for n, (ttl, grp, scope, desc) in CHAP.items():
    raw = open(D + '/cap%d.html' % n).read()
    raw = raw.replace('{{T93}}', T93['table']).replace('{{T93A}}', ' e il '.join(T93['a'])).replace('{{T93B}}', ' e il '.join(T93['b']))
    raw = raw.replace('{{S91}}', open(D + '/schema_9-1.html').read()).replace('{{S92}}', open(D + '/schema_9-2.html').read())
    c = tabs(fill(raw))
    if n != 8: c = sigle(c)
    subs = re.findall(r'<h3 id="([^"]+)">(.*?)</h3>', c)
    toc = ('<nav class="inchap" aria-label="In questo capitolo"><div class="inchap-h">In questo capitolo</div>' + ''.join(f'<a href="#{i}">{t}</a>' for i, t in subs) + '</nav>') if subs else ''
    strip = '<div class="strip"><span class="code">CAP. %02d</span><span class="grp">%s</span><span class="chip scope">%s</span><span class="meta">RIF. 2027</span></div>' % (n, grp, scope)
    CHPAGES['capitolo-%d.html' % n] = ('%d. %s' % (n, ttl), strip + '<h2 id="s%d">%d. %s</h2>' % (n, n, ttl) + toc + c + (nextlink('capitolo-%d.html' % (n + 1), 'Capitolo %d · %s' % (n + 1, CHAP[n + 1][0])) if n < 9 else nextlink('home.html', '', False)), desc)

# ---- pagina Strumenti: tutti i calcolatori, presi dai capitoli ----
from bs4 import BeautifulSoup as _BS
def _blocco(f, id_):
    return str(_BS(open(D + '/' + f).read(), 'html.parser').find(id=id_))
_c9 = open(D + '/cap9.html').read(); _c5 = open(D + '/cap5.html').read()
_i = _c9.index('<p>Con i dati inseriti nel calcolatore, ecco quanto valgono'); _p95 = _c9[_i:_c9.index('</p>', _i) + 4]
_i = _c9.index('<p class="note"><i>La tabella è puramente teorica'); _n95 = _c9[_i:_c9.index('</p>', _i) + 4]
_i = _c5.index('<div class="slider" id="reg50">'); _r50 = _c5[_i:_c5.index('</p>', _c5.index('id="reg50-t"')) + 4]
STRUM = open(D + '/strumenti.html').read()
_i = _c9.index('<details class="more at">', _c9.index('id="s9-4"')); _at94 = _c9[_i:_c9.index('</details>', _i) + 10]  # stessa avvertenza del 9.4
for _k, _v in {'calc9': _blocco('cap9.html', 'calc9'), 'calc94b': _blocco('cap9.html', 'calc94b'), 'calc95': _blocco('cap9.html', 'calc95'), 'at94': _at94, 'p95': _p95, 'n95': _n95,
               'calc62': _blocco('cap6.html', 'calc62'), 'calc71': _blocco('cap7.html', 'calc71'), 'reg50': _r50}.items():
    STRUM = STRUM.replace('{{X_%s}}' % _k, _v)
STRUM = '<div class="strip"><span class="code">STRUMENTI</span></div><h2 id="strumenti">Strumenti</h2>' + sigle(tabs(fill(STRUM))) + nextlink('home.html', '', False)

DOMANDA += nextlink('capitolo-1.html', "Capitolo 1 · " + CHAP[1][0])
pages = {
 'index.html': ('Introduzione', INTROPAGE, 'Guida indipendente e gratuita per capire la busta paga del personale navigante.'),
 'home.html': ('Home', HOME, 'I capitoli della guida alla busta paga del personale navigante.'),
 'domanda.html': ('Perché la pensione sarà più bassa?', DOMANDA, 'La risposta in breve alla domanda da cui parte la guida.'),
 'avvertenze.html': ('Avvertenze', AVV, 'Avvertenze e informazioni sull\'uso della guida.'),
 'strumenti.html': ('Strumenti', STRUM, 'Tutti i calcolatori della guida: stima dello stipendio, simulazione della pensione, TFR, Fondaereo.'),
}
pages.update(CHPAGES)
import hashlib
def _h(n): return hashlib.md5(open(ROOT + '/' + n, 'rb').read()).hexdigest()[:8]
_V = {n: _h(n) for n in ('site.css', 'app.js', 'calc.js', 'dati.js')}
def VERS(t):  # versione nei link, così il browser non usa copie vecchie
    for n, v in _V.items():
        t = t.replace('href="%s"' % n, 'href="%s?v=%s"' % (n, v)).replace('src="%s"' % n, 'src="%s?v=%s"' % (n, v))
    return t
search = []
for f, (title, body, desc) in pages.items():
    nav = re.sub(r'<a ([^>]*href="%s")' % re.escape(f), r'<a aria-current="page" \1', NAV)
    t = SITE if f == 'index.html' else title + ' — ' + SITE
    out = VERS(TPL.replace('{{TITLE}}', html.escape(t)).replace('{{DESC}}', html.escape(desc, quote=True)).replace('{{NAV}}', nav).replace('{{BODY}}', body).replace('{{FILE}}', f))
    open(ROOT + '/' + f, 'w').write(out)
    soup = BeautifulSoup(body, 'html.parser'); cur = title; cid = ''
    for el in soup.find_all(['h2', 'h3', 'p', 'li', 'td', 'th']):
        if el.name in ('h2', 'h3'): cur = el.get_text(' ', strip=True); cid = el.get('id', '')
        txt = re.sub(r'\s+', ' ', el.get_text(' ', strip=True))
        if len(txt) < 4: continue
        search.append({'u': f + ('#' + cid if cid else ''), 't': txt, 's': title if cur == title else title + ' › ' + cur})
seen = set(); S = []
for r in search:
    k = (r['u'], r['t'])
    if k not in seen: seen.add(k); S.append(r)
open(ROOT + '/search-index.js', 'w').write('window.SEARCH=' + json.dumps(S, ensure_ascii=False, separators=(',', ':')) + ';')
print(len(pages), 'pagine;', len(S), 'voci di ricerca')


# ---- link del gruppo Telegram (dati.json, contatti.telegram) e niente link alle avvertenze nella pagina delle avvertenze ----
_tg = DATI.get('contatti', {}).get('telegram') or '#telegram'
for _n in os.listdir(ROOT):
    if _n.endswith('.html'):
        _p = os.path.join(ROOT, _n); _t = open(_p).read(); _u = _t.replace('{{TELEGRAM}}', _tg)
        if _n == 'avvertenze.html': _u = _u.replace(' <a href="avvertenze.html">Leggi le avvertenze complete</a>.', '')
        if _u != _t: open(_p, 'w').write(_u)

# ---- segnaposti dei dati nelle pagine generate e nell'indice di ricerca ----
for _n in os.listdir(ROOT):
    if _n.endswith('.html') or _n == 'search-index.js':
        _p = os.path.join(ROOT, _n); _t = open(_p).read(); _u = DATIFILL(_t)
        if _u != _t: open(_p, 'w').write(_u)
        if '{{d:' in _u: raise SystemExit('Segnaposto non risolto in ' + _n)

# ---- app installabile e consultabile offline (PWA) ----
import shutil
subprocess.run(['python3', D + '/icone.py', ROOT], check=True)
shutil.copy(D + '/manifest.webmanifest', ROOT + '/manifest.webmanifest')
_esclusi = {'README.md', 'sw.js'}
_file = sorted(n for n in os.listdir(ROOT) if os.path.isfile(os.path.join(ROOT, n)) and not n.startswith('.') and n not in _esclusi and not n.endswith('.zip'))
_ver = hashlib.md5(b''.join(open(os.path.join(ROOT, n), 'rb').read() for n in _file)).hexdigest()[:10]
_sw = open(D + '/sw_modello.js').read().replace('{{VERSIONE}}', _ver).replace('{{FILE}}', json.dumps(['./'] + _file))
open(ROOT + '/sw.js', 'w').write(_sw)
print('PWA: %d file salvati per l\'uso offline, versione %s' % (len(_file), _ver))
