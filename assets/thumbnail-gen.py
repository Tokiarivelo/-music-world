import math, random
random.seed(7)
W,H=1280,720
o=[]
a=o.append
a(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
a('''<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05031a"/><stop offset=".6" stop-color="#1a0a46"/><stop offset="1" stop-color="#3a0f5e"/></linearGradient>
<radialGradient id="moon" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff4fb"/><stop offset=".45" stop-color="#ff9ad8" stop-opacity=".9"/><stop offset="1" stop-color="#ff4fd8" stop-opacity="0"/></radialGradient>
<linearGradient id="wave" x1="0" x2="1"><stop offset="0" stop-color="#4de1ff"/><stop offset=".5" stop-color="#b86bff"/><stop offset="1" stop-color="#ff4fd8"/></linearGradient>
<linearGradient id="title" x1="0" x2="1"><stop offset="0" stop-color="#7df0ff"/><stop offset=".55" stop-color="#d28bff"/><stop offset="1" stop-color="#ff6fe0"/></linearGradient>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="glow2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>''')
a(f'<rect width="{W}" height="{H}" fill="url(#bg)"/>')
# stars
for _ in range(110):
    x,y=random.uniform(0,W),random.uniform(0,380); r=random.uniform(.6,1.8)
    a(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}" fill="#fff" opacity="{random.uniform(.3,.9):.2f}"/>')
# moon
a('<circle cx="860" cy="290" r="120" fill="url(#moon)"/><circle cx="860" cy="290" r="48" fill="#ffeaf8"/>')
# horizon grid floor
hy=470
a(f'<rect x="0" y="{hy}" width="{W}" height="{H-hy}" fill="#12052e"/>')
for i in range(-14,30):
    x0=i*90; a(f'<line x1="{x0}" y1="{H}" x2="{640+(x0-640)*.18:.0f}" y2="{hy}" stroke="#7a3bff" stroke-opacity=".28" stroke-width="1.2"/>')
for k in range(9):
    y=hy+(H-hy)*(k/8)**1.8; a(f'<line x1="0" y1="{y:.0f}" x2="{W}" y2="{y:.0f}" stroke="#7a3bff" stroke-opacity=".3" stroke-width="1.2"/>')
a(f'<line x1="0" y1="{hy}" x2="{W}" y2="{hy}" stroke="#ff4fd8" stroke-width="2" filter="url(#glow)"/>')

# distant mountains
a('<polygon points="520,470 640,380 720,440 820,350 940,450 1060,390 1180,455 1280,410 1280,470" fill="#2a0e5c" opacity=".85"/>')

def iso(cx,by,w,h,c,glow=False):
    # isometric box: base center (cx,by), half width w, height h
    d=w*.5
    top=f'{cx},{by-h-d} {cx+w},{by-h} {cx},{by-h+d} {cx-w},{by-h}'
    left=f'{cx-w},{by-h} {cx},{by-h+d} {cx},{by+d} {cx-w},{by}'
    right=f'{cx+w},{by-h} {cx},{by-h+d} {cx},{by+d} {cx+w},{by}'
    f=' filter="url(#glow)"' if glow else ''
    s=f'<g{f}><polygon points="{left}" fill="{c[1]}"/><polygon points="{right}" fill="{c[2]}"/><polygon points="{top}" fill="{c[0]}"/>'
    # windows
    rows=int(h//22)
    for r in range(rows):
        yy=by-14-r*22
        s+=f'<line x1="{cx+4}" y1="{yy+ (w-4)*0:.0f}" x2="{cx+w-4}" y2="{yy-d+4:.0f}" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-dasharray="6 7"/>'
    s+='</g>'
    return s
def crystal(cx,by,w,h,c):
    return f'<g filter="url(#glow)"><polygon points="{cx},{by-h} {cx-w},{by-h*.35} {cx},{by}" fill="{c[1]}"/><polygon points="{cx},{by-h} {cx+w},{by-h*.35} {cx},{by}" fill="{c[2]}"/><polygon points="{cx},{by-h} {cx-w},{by-h*.35} {cx},{by-h*.45} {cx+w},{by-h*.35}" fill="{c[0]}" opacity=".9"/></g>'

pal=[('#6cf0ff','#1b8fc9','#0f5a9a'),('#ff8be8','#c13fb5','#7e1f86'),('#c9a2ff','#7a45e0','#4a2395'),('#ffe27a','#e0953a','#a9551f')]
# wave path
def wy(x): return 330+70*math.sin((x-40)/150.0)*(1-x/W*.35)
pts=' '.join(f'{x},{wy(x):.1f}' for x in range(0,W+1,10))
a(f'<polyline points="{pts}" fill="none" stroke="url(#wave)" stroke-width="3" opacity=".8" filter="url(#glow)"/>')
# staff lines on left fading
for i in range(5):
    y=290+i*18
    a(f'<line x1="30" y1="{y}" x2="560" y2="{y}" stroke="#7df0ff" stroke-opacity=".28" stroke-width="1.5"/>')

def note(x,y,s,col,rot=0):
    return (f'<g transform="translate({x:.0f},{y:.0f}) rotate({rot}) scale({s})" filter="url(#glow)" fill="{col}" stroke="none">'
            f'<ellipse cx="0" cy="0" rx="13" ry="9.5" transform="rotate(-20)"/><rect x="10" y="-52" width="3.6" height="52"/>'
            f'<path d="M13.6,-52 C 28,-44 34,-34 28,-18 C 30,-34 22,-40 13.6,-40 Z"/></g>')
# progression: x positions with stage
items=[]
xs=[70,150,235,320,410,500,590,680,770,860,950,1040,1130,1215]
for i,x in enumerate(xs):
    t=i/(len(xs)-1)
    c=pal[i%4]
    items.append((x,t,c))
for x,t,c in items:
    base=hy+ (H-hy)*0.12 + (1-t)*0  # ground line near horizon
    ground=hy+14+ 52*(abs(math.sin(x))) 
    if t<.28:
        y=wy(x)-6
        a(note(x,y,1.0+t*1.4,c[0],-8))
    elif t<.5:
        # note descending & morphing: smaller note fading + crystal growing
        k=(t-.28)/.22
        a(f'<g opacity="{1-k:.2f}">{note(x,wy(x)+ (ground-wy(x))*k*.7,1.4-.3*k,c[0])}</g>')
        a(crystal(x,ground,14+18*k,30+70*k,c))
    elif t<.75:
        k=(t-.5)/.25
        # blocks rising
        a(iso(x,ground,18+10*k,60+120*k,c,glow=True))
        # small note rising from top as echo
        a(f'<g opacity=".6">{note(x+8,ground-60-120*k-40,.7,c[0],10)}</g>')
    else:
        k=(t-.75)/.25
        a(iso(x,ground,26+8*k,160+110*k,c,glow=True))
        a(iso(x-32,ground+8,16,70+50*k,pal[(pals:=(pal.index(c)+1)%4)],glow=False))
# extra background mini towers for density on right
for x,h,c in [(700,95,pal[2]),(805,120,pal[0]),(905,80,pal[1]),(1000,130,pal[3]),(1175,105,pal[2])]:
    a(iso(x,hy+8,14,h,c))

# flying sparks
for _ in range(40):
    x=random.uniform(0,W); y=random.uniform(120,460)
    a(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{random.uniform(1.2,2.8):.1f}" fill="#ff9ae9" opacity="{random.uniform(.3,.8):.2f}"/>')

# title block
a('<rect x="0" y="0" width="1280" height="720" fill="none"/>')
a('<g filter="url(#glow2)"><text x="640" y="125" text-anchor="middle" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-weight="800" font-size="104" letter-spacing="6" fill="url(#title)">MUSIC WORLD</text></g>')
a('<text x="640" y="176" text-anchor="middle" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="30" fill="#e8dcff" opacity=".95" letter-spacing="1">Every note builds a world you can walk through</text>')
# bottom bar
a('<rect x="0" y="636" width="1280" height="84" fill="#05031a" opacity=".72"/>')
a('<text x="640" y="690" text-anchor="middle" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="25" fill="#7df0ff" letter-spacing="2">NOTES  →  3D WORLD   ·   BROWSER &amp; VR   ·   ALGORITHMS DETECT, AI INTERPRETS</text>')
a('</svg>')
open('thumb.svg','w').write('\n'.join(o))
