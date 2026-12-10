"""Paint articulated biped sentries for the side and overhead library slots."""
import hashlib
import json
import sys
from math import cos, sin, tau
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public/assets/advanced'
INK = '#242336'
JOINT = '#444357'
STEEL = '#91a4a8'
# Shell, shade, edge, enamel, lamp. The sand-filter mantle, insulated collar,
# orbital aerial and basalt fins also change the outline at game resolution.
PALETTES = {
    'sahel': ('#cf9664','#4d4856','#f3d09a','#227d80','#b8fff6'),
    'forest': ('#869a75','#465857','#c5cfa0','#9c744b','#fff49b'),
    'ice': ('#a4ced2','#536d87','#e9f4e3','#4c8fa7','#bcffff'),
    'space': ('#b9bec6','#60617f','#e9e9d8','#7c67a7','#80f4f2'),
    'lava': ('#8d7475','#584957','#c69b81','#a65244','#ffe083'),
    'neutral': ('#a2aeb3','#586577','#dfe1c8','#527985','#a4f6e1')
}
# Allied scouts wear a cyan field jacket; opposing breachers have a copper shoulder shroud.
FACTIONS = {
    'scout': ('#62888f','#324359','#d2ede6','#157a81','#8affeb'),
    'breacher': ('#b46757','#593a46','#f7be96','#99434a','#ffb54d'),
}
CLIPS = [('run',6),('idle',3),('jump',3),('attack',4),('walk',4),('hurt',2)]
SIZE = 64


def paint(world, view, action, i, count, faction=None):
    im = Image.new('RGBA',(SIZE,SIZE))
    d = ImageDraw.Draw(im)
    shell,shade,edge,enamel,lamp=FACTIONS[faction] if faction else PALETTES[world]
    skin,lit,hair=('#b77655','#f1b58a','#242a3b') if faction=='scout' else ('#965d49','#dca57e','#462d39')
    t=i/count
    gait=sin(t*tau) if action in ('walk','run') else 0
    lift=cos(t*tau) if action in ('walk','run') else 0
    bob=round(abs(gait)*2) if gait or lift else round(sin(t*tau))
    extend=(-3,-5,9,4)[i] if action=='attack' else 0
    lean=-3 if action=='hurt' else round(extend*.36)

    if faction and action=='hurt':
        lean=-4+3*i
    if faction and action=='jump':
        bob-=2*i
    def line(points,color,width=1):
        d.line([(round(x),round(y)) for x,y in points],color,width,joint='curve')
    def plate(points,color,highlight=edge):
        pts=[(round(x),round(y)) for x,y in points]
        d.polygon(pts,fill=color,outline=INK)
        d.line(pts[:3],fill=highlight,width=1)
    def pivot(x,y,r):
        x,y=round(x),round(y)
        d.ellipse((x-r,y-r,x+r,y+r),fill=JOINT,outline=INK)
        d.line((x-1,y-1,x+1,y-1),fill=STEEL)
    def arm(points,width,metal):
        line(points,INK,width+3)
        line(points,metal,width)
        line([(x-1,y-1) for x,y in points[:2]],edge,1)
    if view=='top':
        for side in (-1,1):
            # Two separate striding boots behind girdle and shoulder pads.
            swing=side*gait*6
            foot=(16+swing,32+side*9)
            arm([(27,32+side*6),(23+swing*.4,32+side*11),foot],5,shade)
            plate([(foot[0]-5,foot[1]-3),(foot[0]+5,foot[1]-4),(foot[0]+8,foot[1]),(foot[0]+5,foot[1]+4),(foot[0]-5,foot[1]+3)],shell)
            y=32+side*13
            hx=41-side*gait*4+(extend if side==1 else 0)
            arm([(33,y),(33-side*3,32+side*19),(hx,32+side*17)],5,shade)
            plate([(hx-4,32+side*14),(hx+4,32+side*14),(hx+7,32+side*17),(hx+4,32+side*20),(hx-3,32+side*20)],shell)
            plate([(25,y-side*3),(29,y+side*6),(38,y+side*7),(41,y+side*2),(37,y-side*3)],shell)
            line([(29,y+side*4),(36,y+side*5)],enamel,2)
        plate([(20,25),(26,21),(37,23),(42,28),(42,37),(34,42),(23,40),(18,36)],shade)
        plate([(16,25),(22,24),(24,38),(18,39),(14,36)],enamel)
        for k in (0,3,6):line([(17,28+k),(21,27+k)],edge)
        x=32+lean
        if faction:
            # Exposed scalp, ear and nose, a unilateral implant, and an arm-mounted emitter.
            h=32+round(gait)+bob
            plate([(x-8,h-5),(x-4,h-9),(x+3,h-9),(x+8,h-5),(x+10,h),(x+8,h+5),(x+2,h+8),(x-6,h+6)],skin,lit)
            plate([(x-9,h-4),(x-6,h-9),(x,h-11),(x+6,h-7),(x+1,h-4),(x-2,h+1),(x-7,h+3)],hair,shade)
            plate([(x-5,h+2),(x+2,h+4),(x+7,h+2),(x+8,h+5),(x,h+8),(x-6,h+5)],STEEL)
            line([(x-4,h+4),(x+1,h+6),(x+6,h+4)],lamp,2)
            line([(x+7,h-3),(x+9,h-1)],lit,2)
            reach=round(extend*.75+gait*2)
            plate([(38+reach,44),(48+reach,44),(51+reach,47),(50+reach,50),(37+reach,50)],shade)
            line([(42+reach,46),(49+reach,46)],lamp,2)
            if faction=='breacher':
                plate([(23,16),(25,9),(30,12),(37,10),(40,15),(35,18)],enamel)
        else:
            plate([(x-6,29),(x-4,25),(x+3,23),(x+9,27),(x+11,34),(x+6,38),(x-3,38),(x-7,35)],shell)
            line([(x+7,27),(x+9,31),(x+9,35)],INK,3)
            line([(x+8,29),(x+9,34)],lamp,2)
        if world=='sahel':
            plate([(27,22),(25,18),(20,13),(19,17),(22,23)],enamel)
            line([(20,15),(24,20)],edge)
        elif world=='space':line([(26,26),(18,17),(15,17)],STEEL,2);pivot(15,17,2)
        elif world=='lava':plate([(23,26),(13,19),(14,27),(21,30)],shade)
        elif world=='ice':line([(25,24),(21,23),(20,28)],edge,3)
        return im

    for side in (-1,1):
        stride=side*gait*(8 if action=='walk' else 10)
        rise=max(0,side*lift)*6
        if action=='jump':
            stride=side*(4+i);rise=6+i
        hip=(29+side*4,40+bob);knee=(hip[0]+1+stride*.6,48+bob-rise*.6)
        ankle=(hip[0]-1+stride,56-rise)
        arm([hip,knee,ankle],5,shell if side==1 else shade)
        pivot(*knee,3)
        ax,ay=ankle
        plate([(ax-3,ay-4),(ax+3,ay-5),(ax+3,ay),(ax+7,ay+2),(ax+8,ay+4),(ax-4,ay+4)],shell if side==1 else shade)
        line([(ax-2,ay+2),(ax+3,ay+1)],STEEL)
    x,y=29+lean,bob
    def shape(points,fill,highlight=edge):plate([(x+a,y+b) for a,b in points],fill,highlight)
    def seam(points,fill,width=1):line([(x+a,y+b) for a,b in points],fill,width)
    arm([(x+2,24+y),(x+11+gait*3,31+y),(x+12-gait*3,37+y)],4,shade)
    shape([(-12,21),(-8,18),(-5,21),(-3,34),(-11,37),(-15,32)],shade)
    for k in range(3):seam([(-12,24+k*3),(-7,23+k*3)],STEEL)
    shape([(-8,21),(1,18),(10,22),(11,27),(6,34),(4,39),(-4,40),(-10,34)],shell)
    shape([(-7,25),(1,24),(8,23),(9,27),(3,31),(-5,30)],enamel)
    seam([(0,33),(6,31)],INK,2);seam([(-1,36),(5,34)],edge)
    shape([(-7,36),(2,37),(6,35),(5,41),(0,43),(-8,40)],shade)
    pivot(x-3,y+40,2)
    if world=='sahel':
        # Wind scarf, ceramic shoulder and a brass dust intake.
        shape([(-4,20),(-11,21),(-16,18),(-19,15+gait*2),(-17,22),(-10,25),(-3,24)],enamel)
        seam([(-15,20),(-10,22),(-7,22)],edge)
        seam([(-7,27),(-4,25),(-1,27),(2,25)],edge)
    elif world=='space':
        seam([(-11,23),(-14,12),(-16,10)],STEEL,2);pivot(x-16,y+10,2)
    elif world=='forest':shape([(-6,21),(-13,15),(-14,10),(-9,12),(-4,17)],enamel)
    elif world=='ice':shape([(-9,23),(-11,17),(-6,15),(4,17),(7,21),(-3,24)],edge)
    elif world=='lava':
        for k in range(2):shape([(-9-k*4,25),(-12-k*4,15),(-8-k*4,19),(-6-k*4,24)],shade)
    # Distinct head, slot visor, ear bearing and neck piston.
    seam([(-1,18),(0,21)],JOINT,4)
    if faction:
        shape([(-7,9),(-5,5),(3,3),(8,5),(8,8),(11,11),(8,12),(7,16),(2,19),(-4,17)],skin,lit)
        shape([(-8,12),(-10,7),(-7,2),(-2,1),(4,2),(8,5),(6,7),(0,6),(-3,10),(-3,14)],hair,shade)
        seam([(4,8),(7,8)],INK,2)
        seam([(7,12),(9,11)],lit)
        shape([(-7,10),(-3,8),(0,10),(1,13),(6,15),(2,18),(-4,16),(-7,14)],STEEL)
        seam([(-6,11),(-3,10),(0,12),(4,13)],lamp,2)
        seam([(-6,15),(-7,20),(-11,23)],INK,2)
        seam([(0,23),(3,25),(8,23)],lamp,2)
        if faction=='breacher':
            shape([(-12,23),(-14,18),(-8,19),(-5,15),(-1,21),(-5,25)],enamel)
    else:
        # A rectangular sensor housing, a recessed optic and an exposed neck
        # piston distinguish the head from a helmet even at patrol size.
        shape([(-10,6),(-7,3),(7,3),(12,7),(12,15),(8,17),(-7,17),(-10,14)],shade)
        shape([(-8,5),(6,4),(10,6),(10,8),(-7,9)],shell)
        shape([(-4,8),(10,7),(12,9),(11,14),(7,16),(-4,15)],INK,STEEL)
        seam([(0,10),(8,10),(9,12),(1,13)],enamel,4)
        seam([(2,10),(8,10),(8,12),(2,12)],lamp,2)
        pivot(x-7,y+11,3)
        seam([(-4,17),(3,17)],STEEL,2)
    if world=='sahel':
        # Brass dust intake with three dark slots. A turquoise signal mast
        # and a pale chest diode separate the sentry from the adobe backdrop.
        seam([(-8,8),(-12,5),(-12,0)],INK,3)
        seam([(-12,1),(-12,3)],lamp,2)
        for k in (0,3,6):seam([(-9+k,6),(-8+k,6)],INK)
        seam([(0,10),(8,10),(8,12),(1,12)],'#4ce7e1',3)
        seam([(4,10),(8,10)],lamp,2)
        seam([(-4,27),(1,26)],lamp,2)
        seam([(-8,30),(-8,34),(-4,35)],STEEL,2)
    hx=x+7+extend-round(gait*5);hy=y+36-round(max(0,extend)*.7)
    elbow=(x-5-round(extend*.2),31+y-round(gait*2))
    arm([(x-5,y+24),elbow,(hx,hy)],5,shade)
    pivot(*elbow,3)
    shape([(-10,21),(-6,18),(-1,20),(1,24),(-4,27),(-10,25)],shell)
    seam([(-8,22),(-4,21),(-2,22)],enamel,2)
    plate([(hx-4,hy-3),(hx+2,hy-4),(hx+5,hy-2),(hx+5,hy+2),(hx+2,hy+4),(hx-4,hy+3)],shell)
    line([(hx+1,hy-1),(hx+4,hy-1)],lamp)
    if faction:
        plate([(hx-4,hy-3),(hx+7,hy-4),(hx+10,hy-2),(hx+10,hy+1),(hx-2,hy+3)],shade)
        line([(hx+3,hy-2),(hx+9,hy-2)],lamp,2)
    return im


def bake(cyborgs=False):
    path=ROOT/'src/game/advanced/assets.json'
    records=json.loads(path.read_text())
    variants=[('neutral',f) for f in FACTIONS] if cyborgs else [(w,None) for w in PALETTES]
    for world,faction in variants:
        for view in ('side','top'):
            key='robot-'+view if world=='neutral' else 'robot-'+world+'-'+view
            if faction:key=('cyborg-scout-' if faction=='scout' else 'cyborg-')+view
            atlas=Image.new('RGBA',(SIZE*6,SIZE*4))
            n=0
            for action,count in CLIPS:
                for i in range(count):
                    atlas.paste(paint(world,view,action,i,count,faction),((n%6)*SIZE,(n//6)*SIZE))
                    n+=1
            output=ART/(key+'.webp')
            atlas.save(output,lossless=True,method=6)
            records[key]=dict(file=output.name,width=atlas.width,height=atlas.height,
                hash=hashlib.sha256(output.read_bytes()).hexdigest(),
                poseSet='biped64')
    path.write_text(json.dumps(records,indent=2,sort_keys=True,ensure_ascii=False)+'\n')

if __name__=='__main__':
    bake(cyborgs='--cyborgs' in sys.argv)
