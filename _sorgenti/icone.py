# Genera le icone della PWA dalla favicon del sito (si rifanno solo se mancano)
import os, sys, io, re
ROOT = sys.argv[1]
svg = open(os.path.join(ROOT, 'favicon.svg')).read()
inner = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)
def png(s, n):
    import cairosvg; from PIL import Image
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=s.encode(), output_width=n, output_height=n)))
def maskable(n):
    # fondo pieno e simbolo ridotto al 72%, dentro l'area sicura delle icone adattive
    body = re.sub(r'<rect[^>]*/>', '', inner, count=1)
    s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#0b2545"/><g transform="translate(16 16) scale(.72) translate(-16 -16)">%s</g></svg>' % body
    return png(s, n)
out = {'icona-192.png': lambda: png(svg, 192), 'icona-512.png': lambda: png(svg, 512),
       'icona-maskable-512.png': lambda: maskable(512), 'apple-touch-icon.png': lambda: maskable(180).convert('RGB')}
for name, f in out.items():  # cairosvg e Pillow servono solo se manca un'icona
    p = os.path.join(ROOT, name)
    if not os.path.exists(p): f().save(p)
