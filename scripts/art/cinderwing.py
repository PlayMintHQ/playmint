"""Paint Cinderwing's side-view poses on the original 122×82 encounter grid."""
from math import cos, sin, tau
from pathlib import Path
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[2]/'public/assets/bosses'
W,H=122,82
INK='#241e33'
ACTIONS=[('idle',6),('walk',8),('prepare',6),('attack',4),('recover',6)]
VOLCANIC=dict(shadow='#3b3044',rock='#504253',light='#84717a',edge='#ad8181',
              hide='#a5534a',copper='#cc7351',belly='#e69b63',membrane='#863c4c',vein='#db7957')
COPPER=dict(shadow='#463044',rock='#6f474a',light='#a66b59',edge='#d5956a',
            hide='#ad614b',copper='#d48659',belly='#e7ae76',membrane='#844552',vein='#d38567')

def paint(action,index,count,p):
    im=Image.new('RGBA',(W,H))
    d=ImageDraw.Draw(im)
    phase=index/count
    step=phase*tau
    walk=action=='walk'
    charge=phase if action=='prepare' else (1-phase if action=='recover' else int(action=='attack'))
    bob=round((1-cos(step*2))*1.2) if walk else round(sin(step)) if action=='idle' else round(charge*2)
    stretch=round((0,3,4,1)[index]) if action=='attack' else -round(3*charge)
    rise=-round(3*charge)
    def poly(points,fill,outline=None):
        d.polygon([(round(x),round(y)) for x,y in points],fill=fill,outline=outline)
    def line(points,fill,width=1):
        d.line([(round(x),round(y)) for x,y in points],fill=fill,width=width,joint='curve')
    def leg(cx,cy,phase_offset,near,fore):
        w=step+phase_offset
        stride=9*sin(w) if walk else 0
        lift=6*max(0,cos(w)) if walk else 0
        hip=(cx,cy+bob)
        knee=(cx+(3 if fore else 7)+stride*.45,61+bob-lift*.45)
        ankle=(cx+(-2 if fore else -6)+stride,72-lift)
        foot=(ankle[0]+2,78-lift)
        cloth=p['rock'] if near else p['shadow']
        line([hip,knee,ankle,foot],INK,9 if near else 7)
        line([hip,knee,ankle,foot],cloth,6 if near else 4)
        line([(hip[0]+2,hip[1]),(knee[0]+1,knee[1]-1)],p['hide'] if near else p['rock'],3)
        line([(knee[0],knee[1]+1),(ankle[0]+1,ankle[1])],p['light'] if near else p['rock'],2)
        poly([(foot[0]-3,foot[1]-3),(foot[0]+3,foot[1]-4),(foot[0]+8,foot[1]-1),(foot[0]+9,foot[1]+1),(foot[0]-4,foot[1]+1)],cloth,INK)
        for claw in (2,6):
            poly([(foot[0]+claw,foot[1]-1),(foot[0]+claw+4,foot[1]+1),(foot[0]+claw+1,foot[1]+1)],'#e4b993' if near else '#98817d')
    # Rear limbs read behind raised front knees.
    leg(53,50,3.7,False,False);leg(77,47,.65,False,True)
    wave=round(4*sin(step)) if walk or action=='idle' else -round(4*charge)
    tail=[(56,44+bob),(46,42+bob),(36,48+bob),(28,54),(18,58+wave),(7,55+wave),(1,50+wave),
          (5,59+wave),(17,65+wave),(30,63),(42,58+bob),(56,58+bob)]
    poly(tail,p['rock'],INK)
    line(tail[1:7],p['edge'])
    line([(9,59+wave),(18,62+wave),(29,60),(39,54+bob)],p['copper'],2)
    for x,y in [(15,58+wave),(24,56+wave),(33,51+bob),(41,47+bob)]:
        poly([(x-2,y),(x-5,y-6),(x+3,y-1)],p['shadow'],INK)
        line([(x-4,y-5),(x+1,y-1)],p['light'])
    # Segmented underbelly and a ridge of angular basalt scales.
    body=[(38,48),(43,38),(53,33),(65,34),(74,30),(81,30),(86,38),(83,50),(77,59),(64,63),(51,61),(41,55)]
    poly([(x,y+bob) for x,y in body],p['hide'],INK)
    poly([(46,51+bob),(58,54+bob),(72,50+bob),(80,43+bob),(78,55+bob),(68,61+bob),(55,60+bob)],p['belly'])
    for n in range(5):
        x=53+n*4;y=56+bob-abs(2-n)
        line([(x,y),(x+3,y+3),(x+2,y+5)],p['hide'])
    # The far wing is darker and partly occluded by the articulated nearer wing.
    wing=round(3*sin(step)) if walk or action=='idle' else -round(6*charge)
    poly([(68,42+bob),(57,17+wing),(39,7+wing),(44,18+wing),(37,16+wing),(49,34+bob),(55,45+bob)],p['shadow'],INK)
    line([(39,7+wing),(55,19+wing),(64,36+bob)],p['light'])
    shoulder=(66,41+bob)
    tip=(23,8+wing); elbow=(49,22+wing)
    fringe=[(22,16+wing),(27,27+wing),(24,33+wing),(34,31+wing),(39,39+wing),(39,45+wing),(49,41+bob),(56,48+bob)]
    poly([shoulder,elbow,tip,*fringe],p['membrane'],INK)
    for notch in [(25,32+wing),(39,44+wing),(55,46+bob)]:
        poly([elbow,(notch[0]-4,notch[1]-5),notch],p['shadow'])
        line([elbow,notch],p['vein'])
    line([tip,elbow,shoulder],INK,6);line([tip,elbow,shoulder],p['rock'],4)
    line([(tip[0],tip[1]-1),(elbow[0],elbow[1]-2),(64,37+bob)],p['edge'],2)
    poly([(47,23+wing),(46,15+wing),(49,10+wing),(50,20+wing)],'#d9b8a4',INK)
    for x,y in [(43,44),(51,42),(57,47),(66,44),(72,40)]:
        poly([(x-4,y+bob),(x,y-4+bob),(x+5,y-3+bob),(x+2,y+2+bob)],p['rock'],INK)
        line([(x-2,y-2+bob),(x,y-3+bob),(x+3,y-3+bob)],p['light'])
    # Jagged copper rims and narrow glowing seams separate the flanks from the wing.
    line([(44,50+bob),(48,52+bob),(50,50+bob)],p['copper'])
    line([(59,49+bob),(62,51+bob),(67,49+bob)],p['belly'])
    for x,y in [(51,48),(61,47),(71,43)]:
        line([(x,y+bob),(x+2,y+bob-1)],'#ffb16d')
    leg(47,51,.4,True,False);leg(73,48,3.55,True,True)
    # Neck, mineral horns, cheek plates and opening jaws. Head travels on the neck.
    nx,ny=stretch,bob+rise
    def head(points,fill,outline=None):
        poly([(x+nx,y+ny) for x,y in points],fill,outline)
    def ridge(points,fill,width=1):
        line([(x+nx,y+ny) for x,y in points],fill,width)
    poly([(69,44+bob),(74,33+bob),(82+nx,23+ny),(92+nx,23+ny),(100+nx,34+ny),(92+nx,43+ny),(84,51+bob),(77,57+bob),(72,53+bob)],p['copper'],INK)
    for x,y in [(74,37),(78,32),(82,27)]:
        head([(x-3,y),(x-8,y-7),(x-2,y-5),(x+2,y-1)],p['rock'],INK)
        ridge([(x-7,y-6),(x-2,y-3)],p['light'])
    heat='#fff2ae' if charge>.55 else '#ffba6f'
    for k in range(4):
        x=79+3*k+nx;y=51-3*k+ny
        line([(x-2,y-2),(x+2,y),(x+4,y-1)],heat if k%2==0 else p['belly'],2)
    head([(81,28),(77,22),(77,13),(82,19),(89,22),(89,27)],p['edge'],INK)
    head([(85,23),(87,14),(93,8),(92,17),(91,23)],'#dfbd93',INK)
    ridge([(88,20),(90,13),(92,10)],'#fff0bc')
    head([(84,27),(87,21),(96,18),(103,22),(107,27),(112,29),(116,33),(115,37),(106,37),(100,39),(94,43),(86,39)],p['copper'],INK)
    head([(83,31),(87,24),(96,21),(101,22),(95,26),(91,30)],p['rock'])
    ridge([(84,29),(89,24),(96,22)],p['light'])
    head([(89,28),(96,25),(105,26),(102,30),(96,32)],p['shadow'],INK)
    ridge([(96,28),(102,27)],heat,2);ridge([(100,27),(100,29)],INK);ridge([(97,28),(98,28)],'#fff0a8')
    head([(105,29),(112,30),(115,33),(108,32)],p['belly'])
    ridge([(111,32),(113,33)],INK);ridge([(86,35),(92,32),(96,33)],p['edge'])
    jaw=round(6*charge) if action!='attack' else 6-index//2
    head([(96,36),(105,35),(114,35),(111,40+jaw),(101,42+jaw),(94,40)],'#582d3c',INK)
    if jaw>=2:
        ridge([(101,39),(108,38),(112,37)],heat,2)
        for x in (103,109):head([(x,35),(x+2,35),(x+1,38)],'#f5d6a8')
    ridge([(96,39),(102,41+jaw),(111,39+jaw)],p['belly'],2)
    return im

if __name__=='__main__':
    for style,palette in [('volcanic',VOLCANIC),('copper',COPPER)]:
        atlas=Image.new('RGBA',(W*8,H*4));n=0
        for action,count in ACTIONS:
            for i in range(count):
                atlas.paste(paint(action,i,count,palette),((n%8)*W,(n//8)*H));n+=1
        atlas.save(ROOT/f'cinderwing-{style}.png',optimize=True)
