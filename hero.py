# Illustrazione della home (heading tape + pista), estratta dalla versione precedente
def hero_svg():
    W,H=1200,380
    ticks=[];
    heads=[330,340,350,0,10,20,30,40,50,60,70,80]
    for i in range(0,61):
        x=i*20
        big=(i%5==0)
        ticks.append(f'<line x1="{x}" y1="0" x2="{x}" y2="{14 if big else 8}" class="tk"/>')
        if big:
            hh=heads[(i//5)%12]; ticks.append(f'<text x="{x}" y="30" class="tt">{hh:03d}</text>')
    y0,y1=205,380; hw=170
    def pt(z,s): # z depth >=1, s lateral -1..1
        return (600+s*hw/z, y0+(y1-y0)/z)
    rw=[pt(1,-1),pt(1,1),pt(40,1),pt(40,-1)]
    poly=lambda ps:' '.join(f'{x:.1f},{y:.1f}' for x,y in ps)
    out=[f'<polygon points="{poly(rw)}" class="rw"/>']
    z=1.0; dashes=[]
    while z<22:
        a,b=z,z+0.55
        w=0.028
        dashes.append(f'<polygon points="{poly([pt(a,-w),pt(a,w),pt(b,w),pt(b,-w)])}" class="dash"/>')
        z+=1.25*(1+z*0.18)
    out+=dashes
    # threshold bars near horizon end? at z ~ 28-34
    for s in [-0.8,-0.6,-0.4,-0.2,0.2,0.4,0.6,0.8]:
        out.append(f'<polygon points="{poly([pt(26,s-0.06),pt(26,s+0.06),pt(31,s+0.06),pt(31,s-0.06)])}" class="dash"/>')
    # edge lights
    z=1.2
    while z<34:
        for s in (-1.04,1.04):
            x,y=pt(z,s); out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{max(0.9,3.2/z**0.7):.1f}" class="lt"/>')
        z*=1.32
    # papi
    for k,(cl) in enumerate(['pr','pr','pw','pw']):
        out.append(f'<circle cx="{330+k*14}" cy="{362}" r="4.5" class="{cl}"/>')
    # flight path arc
    out.append('<path d="M60 330 C 300 250, 480 215, 598 206" class="fp"/><circle cx="60" cy="330" r="4" class="fpd"/>')
    return f'''<svg class="hero-svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--h1)"/><stop offset="0.55" style="stop-color:var(--h2)"/><stop offset="0.56" style="stop-color:var(--h3)"/><stop offset="1" style="stop-color:var(--h4)"/></linearGradient></defs>
<rect width="{W}" height="{H}" fill="url(#sky)"/>
<g class="tape">{''.join(ticks)}</g>
<line x1="0" y1="{y0}" x2="{W}" y2="{y0}" class="hz"/>
{''.join(out)}
</svg>'''
