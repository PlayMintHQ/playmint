"""Bake the campaign boss cast on the same 30-pose grid as Cinderwing.

All coordinates are in native sprite pixels. Phaser mirrors side views and
rotates overhead actors around the centre of the frame.
"""
from math import cos, sin, tau, radians
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2] / 'public/assets'
CLIPS = [('idle', 6), ('walk', 8), ('prepare', 6), ('attack', 4), ('recover', 6)]
INK = '#1c2032'
# Deep material, exposed face, bevel, trim, energy, hottest highlight.
PALETTES = {
    'forest': ('#34474b','#5d7768','#a6b492','#af864b','#9be9a6','#eff8ba'),
    'medieval': ('#414453','#69717c','#afbac1','#b58b51','#edb675','#fff1bd'),
    'ice': ('#344861','#578294','#a9d8da','#729dad','#70e7ef','#edffec'),
    'lava': ('#493d50','#774d51','#bd8168','#b1644a','#ff965a','#fff3aa'),
    'sahel': ('#533d4a','#96674e','#d1a26d','#427c80','#6ce5ce','#fff2bc'),
    'space': ('#343951','#60657d','#a0adc0','#7368a1','#7ae7ee','#dffffc'),
    'city': ('#30394d','#526479','#98adc0','#8c5879','#fc94ce','#fff2fa'),
    'neutral': ('#3d4153','#666d82','#a9b5b9','#9b7863','#a7dfe4','#f4f4ce')
}
SIZES = {'sorcerer':(70,87), 'champion':(79,82), 'robot':(78,78),
         'guardian':(86,86), 'arena':(80,80), 'district':(128,128)}
BIOMES = {'sorcerer':['forest','medieval'], 'champion':['forest','medieval'],
          'robot':['city','space'], 'district':['city'],
          'guardian':list(PALETTES), 'arena':list(PALETTES)}
ROOFTOP = ROOT/'advanced/rooftop-boss.webp'


class Pose:
    def __init__(self, action, frame, count):
        phase = frame / count
        self.step = sin(tau*phase) if action == 'walk' else 0
        self.lift = cos(tau*phase) if action == 'walk' else 0
        self.sway = sin(tau*phase) if action in ('walk','idle') else 0
        self.tension = (frame/(count-1) if action == 'prepare' else
                        1-frame/(count-1) if action == 'recover' else 0)
        self.hit = (0.72,1,.65,.3)[frame] if action == 'attack' else 0
        self.bob = round(2*abs(self.lift) + self.sway + 2*self.tension)
        self.cycle = tau*phase
        self.roll = frame if action == 'walk' else 0
        self.light = self.tension + self.hit


class Painter:
    def __init__(self, size, colors):
        self.image = Image.new('RGBA',size)
        self.draw = ImageDraw.Draw(self.image)
        self.dark,self.mid,self.edge,self.trim,self.glow,self.hot = colors

    def line(self, pts, fill, width=1):
        self.draw.line([(round(x),round(y)) for x,y in pts],fill,width,joint='curve')

    def face(self, pts, fill, edge=None):
        pts = [(round(x),round(y)) for x,y in pts]
        self.draw.polygon(pts,fill,INK)
        self.draw.line(pts[:max(2,len(pts)//2)],edge or self.edge,1)

    def jewel(self, x, y, radius, hot=False):
        self.face([(x-radius,y),(x-1,y-radius),(x+radius,y),(x+1,y+radius)],self.glow,self.hot)
        self.line([(x-1,y-1),(x,y+1)],self.hot, 3 if hot else 1)

    def limb(self, pts, width, metal):
        self.line(pts,INK,width+3)
        self.line(pts,metal,width)
        self.line([(x-1,y-2) for x,y in pts[:2]],self.edge,2)


def boots(p, q, waist, foot, large=False):
    for side in (-1,1):
        x,y = waist
        dx = side*q.step*9
        up = max(0,side*q.lift)*6
        knee = (x+side*7+dx*.6+2,y+9-up*.6)
        ankle = (x+side*8+dx,foot-5-up)
        p.limb([(x+side*5,y),knee,ankle],9 if large else 6,p.mid if side==1 else p.dark)
        a,b = ankle
        p.face([(a-4,b-3),(a+3,b-4),(a+5,b),(a+9,b+2),(a+9,b+5),(a-5,b+5)],p.mid if side==1 else p.dark)
        p.line([(a-3,b+1),(a+3,b),(a+6,b+1)],p.trim)


def sorcerer(p,q):
    b = q.bob
    boots(p,q,(29,62+b),83)
    hem = round(q.sway*4)
    # Back of the hood and a split, wind-drawn train behind the boots.
    p.face([(26,23+b),(16,30+b),(13,46+b),(7+hem,60),(2+hem,74),(14,72),(20,77),(33,68),(39,40+b)],'#42324e','#906888')
    p.face([(22,39+b),(37,34+b),(42,49+b),(41,62),(46,76),(33,72),(28,80),(19,74),(10+hem,75),(17,56)],'#65506c','#b28baa')
    p.face([(24,43+b),(30,45+b),(26,65),(20+hem,73),(18,72)],p.dark,p.trim)
    p.line([(15+hem,72),(20,70),(26,74),(31,68),(40,71)],p.trim,2)
    p.face([(20,29+b),(28,22+b),(40,27+b),(42,38+b),(32,44+b),(24,38+b)],p.mid)
    p.line([(21,33+b),(31,41+b),(40,32+b)],p.trim,2)
    p.line([(19,48+b),(16,61),(12+hem,69)],'#96788c',2)
    p.line([(27,48+b),(23,59),(26,65)],'#ab8399',2)
    for x,y in [(15,66),(19,69),(29,65),(33,68)]:
        p.line([(x-2,y),(x,y-2),(x+2,y)],p.trim)
    p.face([(24,48+b),(37,46+b),(37,50+b),(23,52+b)],p.trim)
    p.face([(24,51+b),(29,50+b),(29,56+b),(24,57+b)],p.dark,p.trim)
    p.jewel(31,40+b,3)
    p.face([(18,26+b),(21,15+b),(30,7+b),(36,9+b),(43,19+b),(43,27+b),(36,32+b),(25,32+b)],'#55405e','#c194a5')
    p.face([(24,24+b),(29,15+b),(36,14+b),(41,22+b),(36,28+b),(28,28+b)],INK,'#ad8098')
    p.line([(33,22+b),(35,21+b)],p.hot,2)
    p.line([(38,21+b),(39,21+b)],p.glow)
    p.line([(23,18+b),(29,11+b),(33,10+b)],p.trim)
    # The upper arm and wrist drive a staff arc during the cast.
    hand=(47+round(5*q.hit-4*q.tension),45+b-round(9*q.tension+2*q.hit))
    hx,hy=hand
    p.limb([(36,32+b),(40,45+b),hand],6,'#765b76')
    tilt=round(11*q.hit-6*q.tension+q.sway)
    tip=(hx+5+tilt,hy-29)
    tx,ty=tip
    p.line([(hx-5-tilt,hy+32),tip],INK,5)
    p.line([(hx-5-tilt,hy+31),tip],p.trim,3)
    p.face([(tx-6,ty),(tx-4,ty+6),(tx,ty+10),(tx+5,ty+3),(tx+6,ty-1),(tx,ty+4)],p.trim)
    p.jewel(tx,ty-1,4+round(2*q.light),q.light>.55)
    p.line([(hx-3,hy),(hx+2,hy-1)],'#e4b899',3)
    for k in range(round(3*q.light)):
        p.jewel(tx-8+k*7,ty+4-(k%2)*13,1)


def champion(p,q):
    b=q.bob
    boots(p,q,(32,54+b),78,True)
    p.face([(23,29+b),(41,24+b),(51,33+b),(46,49+b),(37,58+b),(24,55+b),(18,44+b)],p.mid)
    for i in range(3):
        y=36+b+i*6
        p.face([(23,y),(35,y+2),(43,y-2),(42,y+2),(35,y+6),(24,y+3)],p.dark)
    p.face([(24,26+b),(23,19+b),(27,11+b),(37,7+b),(45,12+b),(48,22+b),(42,29+b),(33,32+b)],p.mid)
    p.face([(29,20+b),(43,16+b),(48,19+b),(45,25+b),(32,27+b)],p.dark)
    p.line([(34,22+b),(45,20+b)],p.glow,2)
    p.line([(29,15+b),(35,10+b),(40,11+b)],p.hot)
    p.face([(26,12+b),(19,9+b),(16,5+b),(28,5+b),(34,9+b)],p.trim)
    # Sword swept about the hand: upright on guard, wound back then extended.
    hand=(49+4*q.hit-4*q.tension,39+b+3*q.hit-7*q.tension)
    p.limb([(41,31+b),(47,43+b),hand],7,p.mid)
    angle=radians(-67-35*q.tension+66*q.hit+q.sway*3)
    dx,dy=cos(angle),sin(angle)
    hx,hy=hand
    def at(a,n): return (hx+a*dx-n*dy,hy+a*dy+n*dx)
    p.face([at(3,-2),at(22,-3),at(29,0),at(22,3),at(3,3)],'#d9dddd',p.hot)
    p.line([at(5,0),at(24,0)],p.edge)
    p.line([at(2,-6),at(2,6)],INK,4)
    p.line([at(2,-6),at(2,6)],p.trim,2)
    sx=round(4*q.tension+6*q.hit)
    shield=[(8,33),(21,27),(34,31),(32,49),(25,59),(19,64),(9,53),(5,42)]
    p.face([(x+sx,y+b) for x,y in shield],p.trim,p.hot)
    p.face([(x+sx,y+b) for x,y in [(10,36),(21,30),(30,33),(28,48),(20,59),(12,51)]],p.dark,p.edge)
    p.line([(13+sx,38+b),(16+sx,33+b),(24+sx,32+b)],p.edge)
    p.line([(14+sx,47+b),(20+sx,54+b),(26+sx,44+b)],p.trim,2)
    p.line([(16+sx,47+b),(20+sx,51+b),(23+sx,46+b)],p.edge)
    p.jewel(20+sx,43+b,5)
    for x,y in [(10,37),(29,34),(19,56)]:p.draw.point((x+sx,y+b),p.hot)


def guardian(p,q,biome):
    b=q.bob
    boots(p,q,(38,56+b),81,True)
    p.face([(23,32+b),(31,21+b),(47,21+b),(58,29+b),(55,48+b),(44,60+b),(29,55+b),(21,43+b)],p.mid)
    for x,y in [(30,36),(41,34),(33,46),(44,45)]:
        p.face([(x-6,y+b),(x,y-5+b),(x+7,y-3+b),(x+3,y+3+b),(x-4,y+4+b)],p.dark)
    p.jewel(41,40+b,5+round(q.light*2),q.light>.6)
    # Silhouette changes with the region: crystals, basalt chimneys, growth
    # or ceramic fins. The arms counter-swing and brace for the contact charge.
    crowns={'ice':[(17,3),(32,8),(39,1)],'lava':[(19,8),(26,4),(40,9)],
            'forest':[(14,10),(25,5),(42,4)],'sahel':[(19,11),(29,5),(42,10)],
            'space':[(11,8),(29,3),(45,7)]}
    for x,y in crowns.get(biome,[(17,10),(29,7),(41,10)]):
        p.face([(x-1,30+b),(x-6,y+5+b),(x-4,y+b),(x+5,y+5+b),(x+8,26+b)],p.dark,p.edge)
        p.line([(x-4,y+2+b),(x+2,y+8+b),(x+4,18+b)],p.trim,2)
    p.face([(33,15+b),(45,11+b),(54,17+b),(55,26+b),(48,31+b),(37,28+b)],p.mid)
    p.face([(36,18+b),(44,13+b),(51,17+b),(46,18+b),(39,21+b)],p.dark)
    p.line([(40,23+b),(51,20+b)],p.glow,3)
    p.line([(43,27+b),(48,25+b),(50,26+b)],p.trim)
    for x,y in [(28,29),(34,48),(50,38)]:
        p.line([(x,y+b),(x+3,y+1+b),(x+1,y+4+b),(x+4,y+6+b)],p.trim)
        p.line([(x+3,y+1+b),(x+5,y+b)],p.edge)
    for side in (-1,1):
        x=37+side*17
        hand=(x+(side*q.step*6)+q.hit*11,51+b-9*q.tension-5*q.hit)
        p.limb([(x,31+b),(x+side*6,39+b),hand],10,p.dark)
        hx,hy=hand
        p.face([(hx-7,hy-6),(hx+3,hy-8),(hx+9,hy-3),(hx+7,hy+6),(hx+1,hy+8),(hx-7,hy+5)],p.mid)
        p.line([(hx-4,hy-3),(hx+2,hy-5),(hx+6,hy-2)],p.glow)


def overhead(p,q,tracked,biome):
    cy=p.image.height//2
    for side in (-1,1):
        def hull(points,color,edge=None):
            p.face([(x,cy+side*y) for x,y in points],color,edge)
        if tracked:
            hull([(6,18),(12,13),(51,13),(60,19),(58,28),(51,32),(13,32),(5,27)],p.dark)
            for x in range(10,52,6):
                xx=x+(q.roll%4)
                p.line([(xx,cy+side*22),(xx+2,cy+side*28)],p.mid,3)
            hull([(10,21),(15,14),(48,14),(56,18),(49,22),(17,23)],p.mid)
            p.line([(18,cy+side*17),(33,cy+side*17)],p.trim,2)
        else:
            reach=round(3*q.sway+4*q.tension-5*q.hit)
            hull([(19,7),(13,13),(5,23+reach),(8,31+reach),(23,26),(35,17)],p.dark)
            hull([(20,12),(12,23+reach),(13,28+reach),(24,22),(31,13)],p.mid)
            hull([(46,8),(51,17),(68,24+reach),(62,14),(58,8)],p.mid)
            p.line([(13,cy+side*(24+reach)),(22,cy+side*20)],p.glow,2)
        hull([(15,8),(20,4),(47,4),(54,11),(48,16),(22,15)],p.mid)
        for x in (23,28,33):p.line([(x,cy+side*10),(x+2,cy+side*13)],p.dark,2)
    recoil=round(5*q.hit-2*q.tension)
    p.face([(12,cy-5),(20,cy-14),(40,cy-16),(54,cy-8),(57,cy),(51,cy+10),(33,cy+15),(21,cy+12),(12,cy+5)],p.mid)
    for side in (-1,1):
        def panel(points,fill):
            p.face([(x,cy+side*y) for x,y in points],fill)
        panel([(19,8),(25,11),(36,12),(32,7),(23,5)],p.dark)
        panel([(48,9),(54,6),(59,8),(55,12),(49,13)],p.trim)
        p.line([(23,cy+side*9),(28,cy+side*10)],p.edge)
        if tracked:
            for x in (11,45,51):
                p.line([(x,cy+side*20),(x+1,cy+side*19)],p.edge,2)
            p.line([(13,cy+side*16),(22,cy+side*16)],p.glow,2)
        elif biome in ('ice','lava'):
            panel([(10,25),(8,19),(5,15),(14,18),(20,21)],p.mid)
            p.line([(9,cy+side*18),(15,cy+side*21)],p.glow)
        elif biome=='forest':
            panel([(13,26),(10,22),(11,14),(15,18),(18,23)],p.mid)
            p.line([(12,cy+side*17),(15,cy+side*24)],p.trim)
        elif biome in ('sahel','medieval'):
            for j in range(3):
                x=13+j*3
                p.line([(x,cy+side*25),(x+3,cy+side*20)],p.trim)
    for j in range(3):
        x=16+j*4
        p.line([(x,cy-5),(x,cy+5)],p.dark,2)
    p.face([(35,cy-8),(43,cy-11),(53,cy-7),(55,cy+1),(50,cy+8),(38,cy+8),(33,cy+3)],p.dark)
    for k in range(3):
        angle=q.cycle+k*tau/3
        px,py=round(43+7*cos(angle)),round(cy+7*sin(angle))
        p.line([(px,py),(px+1,py)],p.glow)
    p.jewel(43,cy,5+round(2*q.light),q.light>.6)
    p.face([(50-recoil,cy-4),(65-recoil,cy-4),(70-recoil,cy-2),(70-recoil,cy+4),(50-recoil,cy+5)],p.mid)
    for x in (54,58,62):
        p.line([(x-recoil,cy-3),(x-recoil,cy+3)],p.glow if q.light>.4 else p.trim)
    p.line([(68-recoil,cy-2),(68-recoil,cy+2)],p.hot,2)
    if q.hit:
        p.face([(70-recoil,cy-3),(74,cy-2),(77,cy),(74,cy+2),(70-recoil,cy+3)],p.glow,p.hot)


def district(q,source):
    # Retain the rooftop's hand-painted chassis. Composite its own tread
    # and cannon tiles separately so the barrel can recoil under load.
    i=q.roll%4 if q.roll else 4
    x,y=i%4*192,i//4*192
    frame=source.crop((x,y,x+192,y+192)).resize((128,128),Image.Resampling.NEAREST)
    plate=frame.crop((83,54,119,74))
    recoil=round(7*q.hit-2*q.tension)
    frame.paste((0,0,0,0),(95,54,119,74))
    frame.alpha_composite(plate,(83-recoil,54))
    d=ImageDraw.Draw(frame)
    for side in (-1,1):
        for j in range(5):
            x=39+j*6
            d.line([(x,64+side*30),(x+2,64+side*32)],fill='#fff5bd' if j<round(q.light*5) else '#a87951',width=2)
        y=64+side*15
        d.line([(87-recoil,y),(102-recoil,y)],fill='#ffcf80' if q.light>.4 else '#88674e',width=2)
    d.ellipse((41,60,44,63),fill='#ffdc8c' if q.sway>=0 else '#b97651')
    if q.hit:
        d.polygon([(107-recoil,59),(117,62),(124,64),(117,66),(107-recoil,69)],'#ffaf66')
        d.line([(106-recoil,64),(119,64)],'#fff0be',3)
    return frame


def bake():
    with Image.open(ROOFTOP) as rooftop:
        source=rooftop.convert('RGBA')
    for actor,biomes in BIOMES.items():
        w,h=SIZES[actor]
        for biome in biomes:
            atlas=Image.new('RGBA',(8*w,4*h))
            number=0
            for action,count in CLIPS:
                for i in range(count):
                    q=Pose(action,i,count)
                    p=Painter((w,h),PALETTES[biome])
                    if actor=='champion':champion(p,q)
                    elif actor=='sorcerer':sorcerer(p,q)
                    elif actor=='guardian':guardian(p,q,biome)
                    elif actor=='district':p.image=district(q,source)
                    else:overhead(p,q,actor=='robot',biome)
                    atlas.paste(p.image,((number%8)*w,(number//8)*h))
                    number+=1
            atlas.save(ROOT/'bosses'/f'{actor}-{biome}.webp',lossless=True,exact=True,method=6)


if __name__=='__main__':
    bake()
