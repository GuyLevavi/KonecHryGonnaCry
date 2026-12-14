# Draws the 15 Flash-style power-up icons (Konec Hry's own drawings) and prints a preview.
# Usage: python3 scripts/draw-flash-icons.py  (writes iconNN.png and preview.png in the current folder;
# the icons are pasted into web/images/bonus.png at sprite slots 18-32)
import math, sys
from PIL import Image, ImageDraw, ImageFont
S=400; Y=(255,236,40,255); W=26
COL={'self':((120,255,120),(0,120,0),(40,200,40)),'enemy':((255,120,120),(130,0,0),(220,40,40)),'game':((120,140,255),(0,0,140),(60,80,230))}
def disc(kind, split=False):
    im=Image.new('RGBA',(S,S),(0,0,0,0)); px=im.load(); c=S/2; r=S/2-8
    for y in range(S):
        for x in range(S):
            d=math.hypot(x-c*0.82,y-c*0.78)/ (r*1.35); d=min(d,1)
            k=kind
            if split: k='self' if (x-y)>0 else 'enemy'
            a,b,_=COL[k]
            if math.hypot(x-c,y-c)<=r:
                px[x,y]=tuple(int(a[i]*(1-d)+b[i]*d) for i in range(3))+(255,)
    dr=ImageDraw.Draw(im); dr.ellipse([8,8,S-8,S-8],outline=COL['self' if split else kind][2]+(255,),width=7)
    return im,dr
def line(dr,pts,w=W): 
    dr.line(pts,fill=Y,width=w,joint='curve')
    for p in (pts[0],pts[-1]): dr.ellipse([p[0]-w/2,p[1]-w/2,p[0]+w/2,p[1]+w/2],fill=Y)
def arrow(dr,a,b,w=W,h=46):
    line(dr,[a,b],w); ang=math.atan2(b[1]-a[1],b[0]-a[0])
    p1=(b[0]-h*math.cos(ang-0.6),b[1]-h*math.sin(ang-0.6)); p2=(b[0]-h*math.cos(ang+0.6),b[1]-h*math.sin(ang+0.6))
    line(dr,[p1,b,p2],w)
F=lambda s: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
def fast(dr): # two forward chevrons
    for dx in (-50,50): line(dr,[(140+dx,120),(220+dx,200),(140+dx,280)],34)
def slow(dr): # a snail-ish spiral shell on a base line
    cx,cy=200,205; pts=[]
    for i in range(160):
        t=i/159*4.2*math.pi; rr=8+70*t/(4.2*math.pi); pts.append((cx+rr*math.cos(t),cy+rr*math.sin(t)))
    line(dr,pts,20); line(dr,[(105,292),(300,292)],20)
def thin(dr):
    arrow(dr,(80,200),(165,200),20,34); arrow(dr,(320,200),(235,200),20,34); line(dr,[(200,95),(200,305)],10)
def thick(dr):
    arrow(dr,(170,200),(85,200),20,34); arrow(dr,(230,200),(315,200),20,34); dr.rounded_rectangle([168,95,232,305],radius=20,fill=Y)
def ghost(dr): # a line with a long gap
    line(dr,[(85,270),(140,230)],22); line(dr,[(265,165),(315,125)],22)
    for t in range(3): x=165+t*30; y=212-t*22; dr.ellipse([x-11,y-11,x+11,y+11],fill=Y)
def tunnel(dr):
    dr.rectangle([125,125,275,275],outline=Y,width=16)
    arrow(dr,(200,200),(330,200),22,36); line(dr,[(70,200),(110,200)],22)
def reverse(dr):
    arrow(dr,(110,155),(290,155),24,40); arrow(dr,(290,250),(110,250),24,40)
def borders(dr):
    for i in range(4):
        for j in range(3):
            s=105+j*70
            seg=[(s,105),(s+40,105)],[(295,s),(295,s+40)],[(s+40,295),(s,295)],[(105,s+40),(105,s)]
            line(dr,seg[i],16)
def clear(dr):
    dr.rectangle([110,110,290,290],outline=Y,width=16)
    for a,b in [((150,250),(250,150)),((185,265),(265,185)),((135,215),(215,135))]: line(dr,[a,b],12)
def square(dr):
    line(dr,[(85,290),(85,200),(165,200),(165,120),(245,120),(245,230),(315,230)],24)
def random(dr):
    dr.text((200,205),'?',font=F(230),fill=Y,anchor='mm',stroke_width=4,stroke_fill=(90,70,0,255))
def more(dr):
    for (x,y) in [(200,135),(135,255),(265,255)]: dr.ellipse([x-48,y-48,x+48,y+48],fill=Y)
    dr.text((200,215),'',font=F(10))
icons=[('self',fast),('self',slow),('self',thin),('self',ghost),('self',tunnel),('enemy',slow),('enemy',thick),('enemy',reverse),('game',borders),('game',clear),('self',square),('enemy',square),('enemy',fast),('rand',random),('game',more)]
out=[]
for kind,fn in icons:
    im,dr=disc('self' if kind=='rand' else kind, kind=='rand'); fn(dr); out.append(im.resize((100,100),Image.LANCZOS))
sheet=Image.new('RGBA',(5*110,3*110),(0,0,0,255))
for i,im in enumerate(out): sheet.alpha_composite(im,((i%5)*110+5,(i//5)*110+5))
sheet.save('preview.png')
import pickle; [im.save(f'icon{i:02d}.png') for i,im in enumerate(out)]
