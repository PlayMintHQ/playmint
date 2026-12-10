"""Original 48px performance sprites. Clips share a foot anchor in every cell."""
from math import sin, pi
from pathlib import Path
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[2]/'public/assets/advanced'
INK='#181b33'
SHELL='#e9cfaa'
SHADOW='#717086'
GOLD='#df9358'
TEAL='#5cdfdc'

def limb(d,points,color,width):
    d.line(points,fill=INK,width=width+3,joint='curve')
    d.line(points,fill=color,width=width,joint='curve')

def astronaut(d,action,phase,top):
    stride=sin(phase*2*pi) if action in ('walk','run') else 0
    lift=round(abs(stride)*2) if stride else round(sin(phase*pi)*2)
    if top:
        for sign in (-1,1):
            y=23+sign*10
            limb(d,[(21,y),(15+round(4*stride*sign),y+sign*2),(9+round(4*stride*sign),y+sign)],SHADOW,5)
            d.rounded_rectangle((14,y-4,27,y+4),3,fill=SHELL,outline=INK,width=2)
        d.rounded_rectangle((9,13,22,34),4,fill='#a26348',outline=INK,width=2)
        d.rounded_rectangle((18,10,35,35),6,fill=SHELL,outline=INK,width=2)
        d.ellipse((17,12,38,33),fill=GOLD,outline=INK,width=2)
        d.pieslice((21,14,37,31),-83,83,fill='#21596b')
        d.line([(31,15),(35,18),(36,22)],fill=TEAL,width=2)
        length=2 if action=='attack' and phase<.6 else 0
        d.rectangle((29+length,28,44+length,31),fill='#53677a',outline=INK)
        d.point((43+length,29),fill=TEAL)
        return
    hip=(23,30+lift)
    for sign,fill in [(-1,SHADOW),(1,SHELL)]:
        k=round(8*stride*sign)
        if action=='jump':k=sign*(4+round(4*sin(phase*pi)))
        knee=(hip[0]+k,35+lift-(3 if k>2 else 0));toe=(21-k,44-(5 if k<0 else 0))
        limb(d,[hip,knee,toe],fill,5)
        d.rectangle((toe[0]-3,toe[1]-2,toe[0]+5,toe[1]+1),fill=INK)
        d.line((toe[0]-1,toe[1]-2,toe[0]+4,toe[1]-2),fill=GOLD)
    x=1 if action=='hurt' else 0;y=lift
    d.rounded_rectangle((9+x,17+y,18+x,32+y),3,fill='#ae7054',outline=INK,width=2)
    d.line((10+x,19+y,10+x,27+y),fill='#fbb574')
    d.polygon([(17,17+y),(29,17+y),(33,22+y),(28,31+y),(16,31+y),(15,24+y)],fill=SHELL,outline=INK,width=2)
    d.line((17,29+y,28,29+y),fill=SHADOW,width=3)
    d.rectangle((22,20+y,28,24+y),fill='#386373');d.point((25,21+y),fill=TEAL)
    d.ellipse((15+x,2+y,36+x,21+y),fill=SHELL,outline=INK,width=2)
    d.polygon([(23+x,6+y),(32+x,6+y),(35+x,10+y),(34+x,15+y),(29+x,18+y),(22+x,16+y),(21+x,10+y)],fill='#22576a',outline=INK)
    d.line([(23+x,10+y),(25+x,7+y),(31+x,7+y)],fill='#b9ffff',width=2)
    d.line((25+x,16+y,31+x,15+y),fill='#438aa2',width=2)
    reach=round(8*sin(phase*pi)) if action=='attack' else round(-4*stride)
    hand=(29+reach,25+y if action=='attack' else 29+y)
    limb(d,[(21,21+y),(20+reach//2,26+y),hand],GOLD,4)
    d.rectangle((hand[0]-1,hand[1]-2,min(47,hand[0]+7),hand[1]),fill=INK)
    d.point((min(47,hand[0]+7),hand[1]-1),fill=TEAL)

def creature(d,action,phase,top,spider):
    carapace='#83577b' if spider else '#a65160'
    edge='#df9889' if spider else '#ffba78'
    eye='#ffce6b' if spider else '#b3ffba'
    gait=phase*2*pi; bob=round(abs(sin(gait))*2)
    lunge=round(4*sin(phase*pi)) if action=='attack' else 0
    legs=4 if spider else 3
    for side in (-1,1):
        for j in range(legs):
            swing=round(sin(gait+(j%2)*pi+side)*3)
            if top:
                base=(14+j*4,24+side*5);knee=(8+j*7+swing,24+side*(12+j%2*3));tip=(4+j*10+swing,24+side*(17+j%2*3))
            else:
                base=(14+j*4,27+bob);knee=(9+j*7+side*2,25+j%2*3+bob);tip=(4+j*10+swing,41-abs(swing))
            limb(d,[base,knee,tip],carapace if side<0 else edge,2)
    y=(15 if top else 19)+bob
    d.ellipse((5,y-3,26,y+12),fill=carapace,outline=INK,width=2)
    for j in range(3):d.arc((6+j*4,y-2,20+j*3,y+11),210,295,fill=edge,width=2)
    d.polygon([(19,y+1),(26,y-6),(35+lunge,y-5),(41+lunge,y+2),(35+lunge,y+10),(25,y+11),(19,y+6)],fill=carapace,outline=INK,width=2)
    d.line([(23,y),(27,y-4),(34+lunge,y-4)],fill=edge,width=2)
    if not spider:
        for sign in (-1,1):
            d.polygon([(27,y),(21,y-8),(18,y-12+sign*2),(28,y-7),(32,y)],fill=edge,outline=INK)
    d.polygon([(30,y+1),(38+lunge,y),(35+lunge,y+5),(30,y+5)],fill=INK)
    d.line((32,y+2,36+lunge,y+1),fill=eye,width=2)
    for j in range(2):
        x=34+j*4+lunge;d.line([(x,y+6),(x+1,y+11),(x+4,y+8)],fill=edge,width=2)

def actors():
    clips=[('run',6),('idle',3),('jump',3),('attack',4),('walk',4),('hurt',2)]
    for actor in ('astronaut','alien','spider'):
        for view in ('side','top'):
            atlas=Image.new('RGBA',(48*6,48*4));i=0
            for action,count in clips:
                for k in range(count):
                    cell=Image.new('RGBA',(48,48));d=ImageDraw.Draw(cell);phase=k/count
                    if actor=='astronaut':astronaut(d,action,phase,view=='top')
                    else:creature(d,action,phase,view=='top',actor=='spider')
                    atlas.paste(cell,((i%6)*48,(i//6)*48));i+=1
            atlas.save(ROOT/f'{actor}-{view}.png')

def props():
    for world in ('space','forest'):
        im=Image.new('RGBA',(56,48));d=ImageDraw.Draw(im)
        for x,y,h in [(13,43,23),(33,44,31),(23,43,39),(44,44,18)]:
            if world=='space':
                d.polygon([(x-7,y-3),(x-4,y-h+5),(x+2,y-h),(x+7,y-7),(x+3,y)],fill='#786a99',outline=INK,width=2)
                d.polygon([(x-3,y-5),(x-2,y-h+6),(x+2,y-h+2),(x+1,y-6)],fill='#98bbce')
            else:
                d.polygon([(x-7,y-1),(x-5,y-h//2),(x+5,y-h),(x+6,y-2)],fill='#756153',outline=INK,width=2)
                d.line((x-2,y-6,x+2,y-h+8),fill='#c18d63',width=2)
        im.save(ROOT/f'{world}-obstacle.png')
    im=Image.new('RGBA',(34,14));d=ImageDraw.Draw(im)
    d.polygon([(0,7),(15,2),(27,3),(33,7),(26,11),(12,11)],fill='#3bb6bd',outline=INK)
    d.polygon([(6,7),(20,4),(27,5),(30,7),(25,8)],fill='#d3ffe1');im.save(ROOT/'pulse.png')
    im=Image.new('RGBA',(9,9));d=ImageDraw.Draw(im)
    d.ellipse((2,2,6,6),fill='#ffffff');d.point((4,1),fill='#c6ebff');im.save(ROOT/'mote.png')

if __name__=='__main__':
    actors();props()
