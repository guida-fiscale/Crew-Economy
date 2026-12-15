# Guida alla busta paga del personale navigante

Sito statico (HTML/CSS/JS), nessun framework, nessun cookie, nessun tracciamento. Font IBM Plex ospitati in locale (licenza SIL OFL).

## Pubblicazione
GitHub Pages: Settings → Pages → Deploy from a branch → `main` / `(root)`.

## Modificare i contenuti
I testi stanno in `_sorgenti/contenuto.html`; il layout in `_sorgenti/template.html` e `site.css`.
Rigenerare le pagine: `python3 _sorgenti/build.py` (serve `beautifulsoup4`).

## Dominio personalizzato
Aggiungere un file `CNAME` con il solo nome di dominio e impostarlo in Settings → Pages.
