"""Original PlayMint traveler and kiln beast. Each atlas uses cast.py's action layout."""
from math import sin, pi
from PIL import Image, ImageDraw
from cast import INK, ROOT, limb

TUNIC, INDIGO, SILK = '#2c9890', '#293453', '#ffd17c'
SKIN, LIGHT = '#965536', '#c07a4d'
CLAY, GLAZE, FIRE = '#995d55', '#494260', '#ffe092'


def traveler(d, action, phase, top):
    stride = sin(phase*2*pi) if action in ('walk','run') else 0
    peak = sin(pi*phase)
    bob = round(abs(stride)*2 if stride else peak*2)
    reach = round(6*peak) if action == 'attack' else 0
    recoil = -2 if action == 'hurt' else 0
    if top:
        x = 22+recoil
        for sign in (-1,1):
            y = 23+sign*7
            limb(d,[(x,y),(13+round(sign*stride*4),y+sign*2),(9+round(sign*stride*4),y)],INDIGO,4)
        d.polygon([(9,14),(22,9),(31,13),(34,22),(31,32),(18,36),(10,32),(14,24)],fill=TUNIC,outline=INK,width=2)
        d.line([(13,17),(17,22),(12,32)],fill='#80cab4',width=2)
        for sign in (-1,1):
            y = 23+sign*11
            hand=(31+round(sign*stride*3)+reach,y+sign)
            limb(d,[(22,y),(25,y+sign*3),hand],TUNIC,4)
            d.ellipse((hand[0]-2,hand[1]-2,hand[0]+2,hand[1]+2),fill=LIGHT,outline=INK)
        d.rectangle((31+reach,28,40+reach,30), fill=INDIGO, outline=INK)
        d.ellipse((19+bob,14,34+bob,30),fill=SKIN,outline=INK,width=2)
        d.pieslice((17+bob,13,35+bob,31),66,301,fill='#d18c56',outline=INK)
        d.arc((19+bob,14,32+bob,30),99,259,fill=SILK,width=2)
        return
    for sign,cloth in [(-1,INDIGO),(1,'#42677a')]:
        k=round(stride*8*sign)
        foot=(21-k,43-(5 if k<0 else 0))
        if action=='jump':foot=(20+sign*6,39-round(4*peak))
        limb(d,[(22,29+bob),(23+k,35+bob),foot],cloth,4)
        d.line((foot[0]-2,foot[1]+1,foot[0]+4,foot[1]+1),fill=INK,width=3)
    x,y=21+recoil,bob
    d.polygon([(x-4,17+y),(x+6,17+y),(x+11,31+y),(x+8,35+y),(x+2,33+y),(x-7,36+y),(x-10,32+y)],fill=TUNIC,outline=INK,width=2)
    d.line([(x-5,28+y),(x+6,26+y)],fill=SILK,width=2)
    d.polygon([(x-3,16+y),(x-9,20+y),(x-13,25+y),(x-10,17+y-round(stride*2)),(x-4,13+y)],fill='#e8a153',outline=INK)
    d.polygon([(x-4,8+y),(x+5,6+y),(x+9,10+y),(x+9,12+y),(x+12,14+y),(x+9,15+y),(x+8,18+y),(x+1,19+y),(x-3,16+y)],fill=SKIN,outline=INK)
    d.line((x+4,11+y,x+8,11+y),fill=INK,width=2)
    d.point((x+7,13+y),fill=SILK)
    d.polygon([(x-7,12+y),(x-5,5+y),(x,2+y),(x+7,3+y),(x+10,8+y),(x+4,9+y),(x,11+y)],fill='#cc8457',outline=INK,width=2)
    d.line([(x-5,9+y),(x,7+y),(x+7,6+y)],fill=SILK,width=2)
    hand=(30+reach-round(stride*4),27+y-(4 if reach else 0))
    limb(d,[(x,21+y),(x+1,26+y),hand],TUNIC,4)
    d.ellipse((hand[0]-2,hand[1]-2,hand[0]+2,hand[1]+2),fill=LIGHT,outline=INK)


def beast(d, action, phase, top):
    stride=sin(phase*2*pi)
    bob=round(abs(stride)*2)
    head=round(4*sin(pi*phase)) if action=='attack' else int(action=='hurt')*-2
    for sign in (-1,1):
        for i,x in enumerate((12,28)):
            swing=round(stride*sign*(1 if i else -1)*4)
            if top:
                points=[(x,23+sign*7),(x-2+swing,23+sign*12),(x+4+swing,23+sign*16)]
            else:
                points=[(x,27+bob),(x-1+swing,35),(x+4+swing,40-abs(swing))]
            limb(d,points,CLAY if sign>0 else GLAZE,4)
    y=(15 if top else 19)+bob
    d.polygon([(3,y+1),(9,y-5),(22,y-6),(31,y-1),(33,y+7),(23,y+13),(9,y+12),(3,y+7)],fill=GLAZE,outline=INK,width=2)
    for x in (8,16,24):
        d.polygon([(x-3,y-1),(x,y-8),(x+4,y-5),(x+5,y+2),(x+1,y+5)],fill=CLAY,outline=INK)
        d.line((x,y-5,x+2,y-2),fill='#e4a775',width=2)
        d.line((x,y+7,x+3,y+8),fill='#efad63')
    x=30+head
    d.polygon([(x-7,y),(x-3,y-7),(x+7,y-6),(x+12,y+1),(x+10,y+8),(x+3,y+10),(x-5,y+6)],fill=CLAY,outline=INK,width=2)
    for shift in (0,7):
        d.polygon([(x-4+shift,y-3),(x-7+shift,y-10),(x-4+shift,y-15),(x-2+shift,y-10),(x+2+shift,y-6)],fill='#f0bd88',outline=INK)
    d.line([(x+2,y+1),(x+8,y-1)],fill=INK,width=4)
    d.line((x+4,y+1,x+8,y),fill=FIRE,width=2)
    d.line((x+3,y+6,x+9,y+4),fill=INK,width=2)


def bake_cast():
    from cast import CLIPS
    for name,draw in [('traveler',traveler),('kilnbeast',beast)]:
        for view in ('side','top'):
            atlas=Image.new('RGBA',(288,192))
            index=0
            for action,count in CLIPS:
                for i in range(count):
                    cell=Image.new('RGBA',(48,48))
                    draw(ImageDraw.Draw(cell),action,i/count,view=='top')
                    atlas.paste(cell,((index%6)*48,(index//6)*48))
                    index+=1
            atlas.save(ROOT/f'{name}-{view}.png')
