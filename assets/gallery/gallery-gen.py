import math, random, re, subprocess, os
W,H=1800,1200
OUT='/home/tokiarivelo/Documents/Projects/music_world_project/assets/gallery'
FONT='DejaVu Sans, Helvetica, Arial, sans-serif'
DEFS='''<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05031a"/><stop offset=".6" stop-color="#150a3d"/><stop offset="1" stop-color="#2d0d52"/></linearGradient>
<linearGradient id="title" x1="0" x2="1"><stop offset="0" stop-color="#7df0ff"/><stop offset=".55" stop-color="#d28bff"/><stop offset="1" stop-color="#ff6fe0"/></linearGradient>
<linearGradient id="wave" x1="0" x2="1"><stop offset="0" stop-color="#4de1ff"/><stop offset=".5" stop-color="#b86bff"/><stop offset="1" stop-color="#ff4fd8"/></linearGradient>
<linearGradient id="card" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#241058" stop-opacity=".95"/><stop offset="1" stop-color="#120733" stop-opacity=".95"/></linearGradient>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="glow2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>'''
PAL=[('#6cf0ff','#1b8fc9','#0f5a9a'),('#ff8be8','#c13fb5','#7e1f86'),('#c9a2ff','#7a45e0','#4a2395'),('#ffe27a','#e0953a','#a9551f')]
HAL=[('#ffb347','#d9701a','#8a3f0c'),('#c77dff','#7b2cbf','#3c096c'),('#9dff6a','#4aa31f','#25640f'),('#ff6b6b','#b3262e','#6b1020')]
OCE=[('#7ffbe8','#1fb3a6','#0d6a78'),('#8fd3ff','#2a7fd1','#173f8f'),('#fff2a8','#e6b13a','#a06c1a'),('#b7a6ff','#6a56d9','#3a2d96')]

def head(bg=True):
    s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',DEFS]
    if bg:
        s.append(f'<rect width="{W}" height="{H}" fill="url(#bg)"/>')
        rnd=random.Random(3)
        for _ in range(160):
            s.append(f'<circle cx="{rnd.uniform(0,W):.0f}" cy="{rnd.uniform(0,H):.0f}" r="{rnd.uniform(.6,1.8):.1f}" fill="#fff" opacity="{rnd.uniform(.2,.8):.2f}"/>')
    return s
def title(s,t,sub=None,y=130):
    s.append(f'<g filter="url(#glow2)"><text x="{W/2}" y="{y}" text-anchor="middle" font-family="{FONT}" font-weight="800" font-size="76" letter-spacing="3" fill="url(#title)">{t}</text></g>')
    if sub: s.append(f'<text x="{W/2}" y="{y+56}" text-anchor="middle" font-family="{FONT}" font-size="32" fill="#e8dcff" opacity=".9">{sub}</text>')
def text(s,x,y,t,size=28,fill='#e8dcff',anchor='middle',weight='400',op=1):
    s.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" fill="{fill}" opacity="{op}">{t}</text>')
def footer(s,t):
    s.append(f'<rect x="0" y="{H-90}" width="{W}" height="90" fill="#05031a" opacity=".75"/>')
    text(s,W/2,H-35,t,28,'#7df0ff',weight='400')
def iso(cx,by,w,h,c,glow=False,win=True):
    d=w*.5
    top=f'{cx},{by-h-d} {cx+w},{by-h} {cx},{by-h+d} {cx-w},{by-h}'
    left=f'{cx-w},{by-h} {cx},{by-h+d} {cx},{by+d} {cx-w},{by}'
    right=f'{cx+w},{by-h} {cx},{by-h+d} {cx},{by+d} {cx+w},{by}'
    f=' filter="url(#glow)"' if glow else ''
    s=f'<g{f}><polygon points="{left}" fill="{c[1]}"/><polygon points="{right}" fill="{c[2]}"/><polygon points="{top}" fill="{c[0]}"/>'
    if win:
        for r in range(int(h//22)):
            yy=by-14-r*22
            s+=f'<line x1="{cx+4}" y1="{yy}" x2="{cx+w-4}" y2="{yy-d+4:.0f}" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-dasharray="6 7"/>'
    return s+'</g>'
def crystal(cx,by,w,h,c):
    return f'<g filter="url(#glow)"><polygon points="{cx},{by-h} {cx-w},{by-h*.35} {cx},{by}" fill="{c[1]}"/><polygon points="{cx},{by-h} {cx+w},{by-h*.35} {cx},{by}" fill="{c[2]}"/><polygon points="{cx},{by-h} {cx-w},{by-h*.35} {cx},{by-h*.45} {cx+w},{by-h*.35}" fill="{c[0]}" opacity=".9"/></g>'
def note(x,y,sc,col,rot=0,op=1):
    return (f'<g opacity="{op}" transform="translate({x:.0f},{y:.0f}) rotate({rot}) scale({sc})" filter="url(#glow)" fill="{col}">'
            f'<ellipse cx="0" cy="0" rx="13" ry="9.5" transform="rotate(-20)"/><rect x="10" y="-52" width="3.6" height="52"/>'
            f'<path d="M13.6,-52 C 28,-44 34,-34 28,-18 C 30,-34 22,-40 13.6,-40 Z"/></g>')
def plate(cx,cy,r,col='#1a1533',edge='#7a3bff'):
    pts=f'{cx},{cy-r*.5} {cx+r},{cy} {cx},{cy+r*.5} {cx-r},{cy}'
    side=f'{cx-r},{cy} {cx},{cy+r*.5} {cx},{cy+r*.5+26} {cx-r},{cy+26}'
    side2=f'{cx+r},{cy} {cx},{cy+r*.5} {cx},{cy+r*.5+26} {cx+r},{cy+26}'
    return (f'<polygon points="{side}" fill="#0d0820"/><polygon points="{side2}" fill="#090518"/>'
            f'<polygon points="{pts}" fill="{col}" stroke="{edge}" stroke-width="2.5" filter="url(#glow)"/>')
def mini_world(cx,cy,r,pal,n,seed,staff=True,sky=None):
    """isometric plate with n buildings/crystals. returns svg string"""
    rnd=random.Random(seed); s=[plate(cx,cy,r)]
    if staff:
        s.append(f'<path d="M{cx-r*.75},{cy-r*.05} Q{cx},{cy-r*.38} {cx+r*.75},{cy+r*.08}" stroke="#e8f7ff" stroke-width="3" fill="none" filter="url(#glow)" opacity=".9"/>')
    spots=[]
    for _ in range(n*6):
        u,v=rnd.uniform(-.8,.8),rnd.uniform(-.8,.8)
        if abs(u)+abs(v)<.82: spots.append((u,v))
    spots=sorted(spots[:n*2],key=lambda p:p[0]*.0+p[1]+p[0])[:n]
    spots.sort(key=lambda p:p[0]+p[1])
    for u,v in spots:
        x=cx+(u-v)*r*.5; y=cy+(u+v)*r*.25
        c=rnd.choice(pal); k=rnd.random()
        if k<.3: s.append(crystal(x,y,r*.045,r*.16+rnd.uniform(0,r*.1),c))
        else: s.append(iso(x,y,r*.05+rnd.uniform(0,r*.03),r*.1+rnd.uniform(0,r*.3),c,glow=rnd.random()<.4))
    return ''.join(s)
def card(s,x,y,w,h,stroke='#7a3bff'):
    s.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="28" fill="url(#card)" stroke="{stroke}" stroke-width="2.5" filter="url(#glow)"/>')
def save(name,s):
    s.append('</svg>'); open(f'{name}.svg','w').write('\n'.join(s))
    subprocess.run(f'<html><body style="margin:0"><img src="{name}.svg" width="{W}" height="{H}" style="display:block"></body></html>'.join(['','']),shell=True)
    open(f'{name}.html','w').write(f'<html><body style="margin:0;background:#000"><img src="{name}.svg" width="{W}" height="{H}" style="display:block"></body></html>')
    subprocess.run(['google-chrome','--headless','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--window-size={W},{H}',f'--screenshot={os.getcwd()}/{name}.png',f'file://{os.getcwd()}/{name}.html'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    os.replace(f'{name}.png',f'{OUT}/{name}.png')

# 01 hero (thumbnail scaled to 3:2)
inner=open('thumb.svg').read()
inner=re.sub(r'<svg[^>]*>','<svg x="0" y="94" width="1800" height="1012" viewBox="0 0 1280 720">',inner,1)
s=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',f'<rect width="{W}" height="{H}" fill="#05031a"/>',inner,'</svg>']
open('01-hero.svg','w').write('\n'.join(s))
open('01-hero.html','w').write(f'<html><body style="margin:0;background:#000"><img src="01-hero.svg" width="{W}" height="{H}" style="display:block"></body></html>')
subprocess.run(['google-chrome','--headless','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--window-size={W},{H}',f'--screenshot={os.getcwd()}/01-hero.png',f'file://{os.getcwd()}/01-hero.html'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
os.replace('01-hero.png',f'{OUT}/01-hero.png')

# 02 pipeline
s=head(); title(s,'FROM SONG TO WORLD','Five steps, one rule: algorithms detect, AI interprets')
steps=[('1','Upload','MP3 · WAV · FLAC','wave'),('2','Analysis','Demucs · Basic Pitch<br>librosa','notes'),('3','AI Director','Muse Spark · Claude<br>reads a text summary','spark'),('4','Template','Validated JSON<br>data, never code','json'),('5','3D World','Browser &amp; Meta Quest<br>WebXR','city')]
cw,gap=300,48; x0=(W-(5*cw+4*gap))/2
for i,(n,t,sub,ic) in enumerate(steps):
    x=x0+i*(cw+gap); y=360
    card(s,x,y,cw,520,PAL[i%4][0])
    s.append(f'<circle cx="{x+46}" cy="{y+46}" r="26" fill="{PAL[i%4][1]}"/>'); text(s,x+46,y+57,n,30,'#fff',weight='700')
    cx=x+cw/2; cy=y+210
    if ic=='wave':
        for k in range(15):
            hh=20+70*abs(math.sin(k*.9))*(1-abs(k-7)/10); s.append(f'<rect x="{cx-105+k*15}" y="{cy-hh/2}" width="8" height="{hh}" rx="4" fill="{PAL[k%3][0]}" filter="url(#glow)"/>')
    elif ic=='notes':
        for k in range(5): s.append(f'<line x1="{cx-100}" y1="{cy-40+k*20}" x2="{cx+100}" y2="{cy-40+k*20}" stroke="#7df0ff" stroke-opacity=".5" stroke-width="2"/>')
        for k,(dx,dy) in enumerate([(-70,20),(-25,-10),(20,30),(65,-20)]): s.append(f'<ellipse cx="{cx+dx}" cy="{cy+dy}" rx="13" ry="9.5" fill="{PAL[k][0]}" filter="url(#glow)" transform="rotate(-20 {cx+dx} {cy+dy})"/><rect x="{cx+dx+10}" y="{cy+dy-50}" width="4" height="50" fill="{PAL[k][0]}"/>')
    elif ic=='spark':
        for k in range(8):
            a=k*math.pi/4; s.append(f'<line x1="{cx}" y1="{cy}" x2="{cx+math.cos(a)*(78 if k%2==0 else 48)}" y2="{cy+math.sin(a)*(78 if k%2==0 else 48)}" stroke="#ff8be8" stroke-width="6" stroke-linecap="round" filter="url(#glow)"/>')
        s.append(f'<circle cx="{cx}" cy="{cy}" r="22" fill="#fff" filter="url(#glow)"/>')
    elif ic=='json':
        text(s,cx,cy+35,'{ }',150,'#c9a2ff',weight='700')
    else:
        s.append(mini_world(cx,cy+40,125,PAL,7,4,staff=False))
    text(s,cx,y+360,t,38,'#fff',weight='700')
    for j,l in enumerate(sub.split('<br>')): text(s,cx,y+405+j*34,l,24,'#cbbcf5')
    if i<4:
        ax=x+cw+8; s.append(f'<path d="M{ax},{y+260} h{gap-16}" stroke="url(#wave)" stroke-width="5" filter="url(#glow)"/><polygon points="{ax+gap-16},{y+260-11} {ax+gap-16+16},{y+260} {ax+gap-16},{y+260+11}" fill="#ff8be8"/>')
text(s,W/2,985,'LLM output is data: parsed, validated against a schema, never executed.',30,'#7df0ff')
text(s,W/2,1035,'If a model or key is missing, a deterministic mock and the default template take over.',26,'#cbbcf5',op=.85)
footer(s,'MUSIC WORLD  ·  analysis once, playback with no LLM call'); save('02-pipeline',s)

# 03 notes become a city (4 stages)
s=head(); title(s,'EVERY NOTE BUILDS THE WORLD','Notes drop from the staff and grow into crystals, towers, then a city')
labels=[('Notes','Glowing staff, notes in time'),('Crystals','Notes land and sprout'),('Towers','Pitch = height, chord = colour'),('City','The whole song, built')]
pw=390
for i,(t,sub) in enumerate(labels):
    x=60+i*(pw+40); y=330
    card(s,x,y,pw,640,PAL[i][0]); cx=x+pw/2
    for k in range(5): s.append(f'<line x1="{x+30}" y1="{y+110+k*14}" x2="{x+pw-30}" y2="{y+110+k*14}" stroke="#7df0ff" stroke-opacity=".3" stroke-width="1.5"/>')
    n=[0,3,7,16][i]
    s.append(mini_world(cx,y+430,165,PAL,max(n,1),10+i,staff=False) if i>0 else plate(cx,y+430,165))
    rnd=random.Random(i)
    for k in range(4 if i==0 else 3): s.append(note(x+60+k*90+rnd.randint(0,20),y+118+rnd.randint(-18,10)+(0 if i==0 else 28*i),.8,PAL[k%4][0],-8))
    text(s,cx,y+590,t,40,'#fff',weight='700'); text(s,cx,y+625,sub,22,'#cbbcf5')
footer(s,'Same audio + same template + same seed  =  same world'); save('03-notes-to-city',s)

# 04 pure function of time
s=head(); title(s,'THE WORLD IS A FUNCTION OF TIME','Seek anywhere: you see exactly the world at that moment')
times=[('0:20',4),('1:10',9),('2:35',16)]
for i,(t,n) in enumerate(times):
    x=60+i*570; y=290
    card(s,x,y,540,500,PAL[i][0]); mini=mini_world(x+270,y+280,200,PAL,n,20+i)
    s.append(mini); text(s,x+270,y+60,f't = {t}',40,'#fff',weight='700')
    text(s,x+270,y+455,f'worldStateAt(plan, {t})',26,'#7df0ff')
# timeline
ty=880; s.append(f'<rect x="90" y="{ty}" width="1620" height="10" rx="5" fill="#2a1a63"/>')
rnd=random.Random(5)
for k in range(130):
    x=90+k*12.4; hh=10+60*abs(math.sin(k*.21))*rnd.uniform(.3,1); s.append(f'<rect x="{x:.0f}" y="{ty-hh/2+5}" width="6" height="{hh:.0f}" rx="3" fill="url(#wave)" opacity=".75"/>')
for i,(t,n) in enumerate(times):
    px=90+1620*[.12,.37,.8][i]; s.append(f'<line x1="{px}" y1="{ty-60}" x2="{px}" y2="{ty+70}" stroke="#fff" stroke-width="4" filter="url(#glow)"/><circle cx="{px}" cy="{ty+5}" r="14" fill="{PAL[i][0]}" filter="url(#glow)"/>'); text(s,px,ty+105,t,26,'#fff')
text(s,W/2,1050,'The audio clock is the only time source. No LLM call during playback.',28,'#cbbcf5')
footer(s,'Pure, seeded, reproducible  ·  seek, replay and tests come for free'); save('04-time-function',s)

# 05 templates
s=head(); title(s,'ONE SONG, ANY LOOK','Templates are data: restyle the world, never run code')
tpl=[('Neon Nocturne','the default look',PAL),('Halloween','spooky seasonal template',HAL),('Community store','publish and share yours',OCE)]
for i,(t,sub,pal) in enumerate(tpl):
    x=60+i*570; y=300
    card(s,x,y,540,700,pal[0][0])
    s.append(f'<rect x="{x+20}" y="{y+20}" width="500" height="470" rx="20" fill="#07051a" opacity=".8"/>')
    s.append(mini_world(x+270,y+300,205,pal,12,40+i)); 
    for k,c in enumerate(pal): s.append(f'<circle cx="{x+190+k*54}" cy="{y+535}" r="20" fill="{c[0]}" filter="url(#glow)"/>')
    text(s,x+270,y+610,t,38,'#fff',weight='700'); text(s,x+270,y+655,sub,24,'#cbbcf5')
text(s,W/2,1080,'Palette · terrain · shapes · mappings · effects — all validated JSON',28,'#7df0ff')
footer(s,'MUSIC WORLD  ·  template store'); save('05-templates',s)

# 06 browser + VR
s=head(); title(s,'BROWSER OR VR','Explore with the mouse, or step inside on a Meta Quest')
# browser
card(s,80,300,900,640,'#4de1ff')
s.append('<rect x="80" y="300" width="900" height="64" rx="28" fill="#1d1050"/>')
for k,c in enumerate(['#ff6b6b','#ffd166','#6bff9d']): s.append(f'<circle cx="{125+k*34}" cy="332" r="9" fill="{c}"/>')
s.append('<rect x="250" y="316" width="500" height="32" rx="16" fill="#0b0627"/>'); text(s,500,339,'music world',20,'#8fb6ff')
s.append('<rect x="100" y="380" width="860" height="540" rx="16" fill="#07051a"/>')
s.append(mini_world(530,680,300,PAL,20,60))
for k in range(4): s.append(note(190+k*90,470+ (k%2)*20,.9,PAL[k][0],-8))
text(s,530,985,'Web · mouse, touch, keyboard',30,'#fff',weight='700')
# VR
cx,cy=1400,620
s.append(f'<circle cx="{cx}" cy="{cy}" r="250" fill="#07051a" stroke="#ff8be8" stroke-width="4" filter="url(#glow)"/>')
s.append(f'<clipPath id="vc"><circle cx="{cx}" cy="{cy}" r="246"/></clipPath><g clip-path="url(#vc)">'+mini_world(cx,cy+60,380,PAL,18,70)+'</g>')
s.append(f'<path d="M{cx-300},{cy-60} Q{cx},{cy-330} {cx+300},{cy-60} L{cx+330},{cy+80} Q{cx+250},{cy+190} {cx+120},{cy+160} Q{cx},{cy+110} {cx-120},{cy+160} Q{cx-250},{cy+190} {cx-330},{cy+80} Z" fill="none" stroke="#b86bff" stroke-width="10" stroke-linejoin="round" filter="url(#glow)" opacity=".9"/>')
text(s,cx,985,'Meta Quest · WebXR diorama',30,'#fff',weight='700')
footer(s,'Same world, same audio clock, two ways to be inside'); save('06-browser-vr',s)

# 07 tech
s=head(); title(s,'BUILT TO BE TRUSTED','Deterministic core, creative AI on top, safe by design')
cols=[('Detect','Demucs · Basic Pitch · librosa<br>Python 3.12 · FastAPI · Redis/arq',PAL[0]),('Interpret','Muse Spark or Claude (Bedrock)<br>Schema validation · mock fallback',PAL[1]),('Render','Next.js · TypeScript · Three.js<br>IWSDK · WebXR · Meta Quest',PAL[2]),('Deploy','Docker Compose · Caddy HTTPS<br>OVHcloud · PostgreSQL',PAL[3])]
for i,(t,sub,c) in enumerate(cols):
    x=70+i*(410+20); y=330; card(s,x,y,410,560,c[0])
    s.append(iso(x+205,y+230,70,90+i*30,c,glow=True)); 
    text(s,x+205,y+370,t,44,'#fff',weight='700')
    for j,l in enumerate(sub.split('<br>')): text(s,x+205,y+425+j*36,l,22,'#cbbcf5')
for j,l in enumerate(['No GPL/AGPL dependency  ·  secrets stay server-side  ·  LLM output is never executed','Property-based tests (fast-check, Hypothesis) on the world engine and the analysis']):
    text(s,W/2,985+j*50,l,27,'#7df0ff' if j==0 else '#cbbcf5')
footer(s,'MUSIC WORLD  ·  open source, MIT'); save('07-tech',s)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(f'{OUT}/{f}')//1024,'KB')
