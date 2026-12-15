# Genera le pagine del sito. Uso: python3 _sorgenti/build.py   (serve beautifulsoup4)
import re, os, html, json
from bs4 import BeautifulSoup
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(D)
exec(open(D + '/hero.py').read())          # definisce hero_svg()
TPL = open(D + '/template.html').read()
SITE = 'Guida alla busta paga del personale navigante'

# ---- icone dei tre tipi di riquadro (forme diverse, non solo colori) ----
SV = '<svg class="ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">%s</svg>'
IC = {
 'AP': SV % '<path d="M3 5.5C5.5 4.5 8.5 4.5 12 6.5c3.5-2 6.5-2 9-1v13c-2.5-1-5.5-1-9 1-3.5-2-6.5-2-9-1z"/><path d="M12 6.5v13"/>',
 'ES': SV % '<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="6" width="8" height="3"/><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01"/>',
 'DS': SV % '<path d="M12 3.5 22 20H2z"/><path d="M12 10v4.5M12 17.2h.01"/>',
}
LAB = {'AP': 'Approfondimento', 'ES': 'Esempio pratico', 'DS': 'Da sapere'}
def summ(k): return IC[k] + '<span class="lab">%s</span><span class="chev" aria-hidden="true"></span>' % LAB[k]
ORDER = ['ap', 'es', 'ds']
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

def fill(t):
    for k in IC:
        t = t.replace('{{%s}}' % k, summ(k)).replace('{{IC_%s}}' % k, IC[k])
    return t

NAV = '''<a class="n0" href="index.html">Introduzione</a>
<a class="n0" href="avvertenze.html">Avvertenze</a>
<a class="n0" href="home.html">Home</a>
<a class="ng" href="domanda.html">Perché la pensione sarà più bassa?</a>
<a class="ng" href="home.html#basi">Le basi: fisco e previdenza</a>
<a class="nc" href="capitolo-1.html"><span class="nn">1</span>Dall'imponibile all'imposta</a>'''

INTRO = '''<section class="intro" id="intro"><h2 class="blk-h">Perché ho scritto questa guida</h2>
<p>Siamo tutti consapevoli che la nostra pensione non sarà in linea con gli stipendi percepiti durante la vita lavorativa.</p>
<p>Questa guida nasce con l'obiettivo di quantificare questa distanza, comprenderne le cause e individuare possibili soluzioni.</p>
<p>Per farlo, è necessario prima di tutto capire come è composto il nostro stipendio e quali meccanismi fiscali e previdenziali ne determinano il netto in busta paga.</p>
<p>Vedremo come una parte del denaro che oggi percepiamo come stipendio non possa essere considerata, di fatto, reddito effettivamente disponibile. Si tratta di una quota che dovremmo accantonare autonomamente per compensare la minore contribuzione previdenziale e la conseguente riduzione della pensione futura.</p>
<p>L'obiettivo finale è quindi cambiare il modo in cui leggiamo la nostra busta paga: comprendere che una parte del netto che percepiamo rappresenta, in realtà, una risorsa da destinare alla nostra futura pensione.</p>
<div class="callout"><p><b>Una nota per il lettore:</b> chi non fosse interessato ad approfondire gli aspetti teorici, fiscali e previdenziali potrà andare direttamente al capitolo 9, dove verranno riassunti i concetti fondamentali e presentate alcune considerazioni pratiche e possibili soluzioni.</p></div>
</section>
<div class="cta cta-end"><a class="btn pri" href="avvertenze.html">Inizia la guida</a></div>'''

INTROPAGE = f'''<div class="hero">{hero_svg()}<div class="hero-in"><p class="kicker">GUIDA INDIPENDENTE · RIF. 2027</p><h1>Leggere la busta paga<br>del personale navigante</h1></div></div>
{INTRO}'''

AVV = '''<div class="strip"><span class="code">AVVERTENZE</span></div><h2 class="sec-h">Avvertenze</h2>
<div class="callout"><p>Le informazioni contenute in questa guida hanno scopo puramente informativo e divulgativo e non costituiscono in alcun modo consulenza fiscale, contabile o legale. Sebbene il materiale sia stato redatto con la massima cura, la normativa fiscale è soggetta a continue evoluzioni e potrebbero essere presenti errori o imprecisioni: si consiglia pertanto di rivolgersi sempre a un professionista abilitato (come un commercialista o un CAF) per valutare la propria situazione specifica.</p>
<p>Se dovessi riscontrare inesattezze o refusi nel testo, ti invito a segnalarli scrivendo a <a href="mailto:creweconomy@gmail.com">creweconomy@gmail.com</a> affinché possano essere verificati e corretti tempestivamente.</p></div>
<div class="cta cta-end"><a class="btn pri" href="home.html">Ho capito, vai alla Home</a></div>'''

HOME = fill(open(D + '/home.html').read())
DOMANDA = open(D + '/domanda.html').read()

c1 = tabs(fill(open(D + '/cap1.html').read()))
subs = re.findall(r'<h3 id="([^"]+)">(.*?)</h3>', c1)
toc = '<nav class="inchap" aria-label="In questo capitolo"><div class="inchap-h">In questo capitolo</div>' + ''.join(f'<a href="#{i}">{t}</a>' for i, t in subs) + '</nav>'
CAP1 = ('<div class="strip"><span class="code">CAP. 01</span><span class="grp">LE BASI: FISCO E PREVIDENZA</span><span class="chip scope">Tutti i dipendenti · esempi da navigante</span><span class="meta">RIF. 2027</span></div>'
        "<h2 id=\"s1\">1. Dall'imponibile all'imposta</h2>" + toc + c1)

pages = {
 'index.html': ('Introduzione', INTROPAGE, 'Guida indipendente e gratuita per capire la busta paga del personale navigante.'),
 'home.html': ('Home', HOME, 'I capitoli della guida alla busta paga del personale navigante.'),
 'domanda.html': ('Perché la pensione sarà più bassa?', DOMANDA, 'La risposta in breve alla domanda da cui parte la guida.'),
 'capitolo-1.html': ("1. Dall'imponibile all'imposta", CAP1, "Come dal lordo si arriva all'imponibile e dall'imponibile all'imposta."),
 'avvertenze.html': ('Avvertenze', AVV, 'Avvertenze e informazioni sull\'uso della guida.'),
}
search = []
for f, (title, body, desc) in pages.items():
    nav = re.sub(r'<a ([^>]*href="%s")' % re.escape(f), r'<a aria-current="page" \1', NAV)
    t = SITE if f == 'index.html' else title + ' — ' + SITE
    out = TPL.replace('{{TITLE}}', html.escape(t)).replace('{{DESC}}', html.escape(desc, quote=True)).replace('{{NAV}}', nav).replace('{{BODY}}', body).replace('{{FILE}}', f)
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
