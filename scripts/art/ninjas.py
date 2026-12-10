"""Original PlayMint shinobi. Both views use the existing 48px performance rig."""
from math import cos, sin, tau
from PIL import Image, ImageDraw
from cast import CLIPS, ROOT, limb

INK, DARK, CLOTH, SEAM = '#18172c', '#283049', '#43516c', '#8290a1'
RED, RIM, SKIN, EYE = '#ad3e51', '#fd8162', '#d2a37d', '#fff1aa'
STEEL = '#bfd6d2'

def draw(d, action, t, top):
    gait=sin(t*tau) if action in ('walk','run') else 0
    lift=round(abs(gait)*2) if gait else round(1-cos(t*tau))
    strike=(0,-3,8,4)[int(t*4)] if action=='attack' else 0
    shift=-2 if action=='hurt' else 0
    x=23+shift; y=lift
    if top:
        for sign in (-1,1):
            limb(d,[(x,24+sign*7),(x-7,24+sign*10),(x-13+round(sign*4*gait),24+sign*8)],DARK,5)
        d.polygon([(x-11,13),(x,10),(x+8,15),(x+10,29),(x+1,36),(x-10,32)],fill=CLOTH,outline=INK,width=2)
        d.line([(x-8,14),(x+4,32)],fill=RED,width=3)
        blade=(33+strike,31-round(2*gait))
        limb(d,[(x+1,34),(x+5,37),blade],CLOTH,4)
        d.polygon([blade,(blade[0]+2,blade[1]+1),(min(47,blade[0]+13),blade[1]-10)],fill=STEEL,outline=SEAM)
        d.polygon([(x,16),(x-14,13+y),(x-18,11+y),(x-10,17+y)],fill=RED,outline=INK)
        d.ellipse((x-5,15,x+13,32),fill=DARK,outline=INK,width=2)
        d.arc((x-5,15,x+13,32),176,283,fill=SEAM,width=2)
        d.line([(x+5,16),(x+8,20),(x+9,27)],fill=RED,width=3)
        d.line([(x+10,20),(x+12,24),(x+11,27)],fill=SKIN,width=2)
        d.point((x+12,24),fill=EYE)
        return
    for side in (-1,1):
        k=round(side*7*gait)
        foot=(x-2-k,44-(max(0,k//2) if gait else 0))
        if action=='jump':foot=(x+side*7,38+side*2)
        knee=(x+side*3+k,35+y)
        limb(d,[(x,29+y),knee,foot],DARK if side<0 else CLOTH,5)
        d.line([(knee[0]-1,knee[1]+2),(knee[0]+2,knee[1]+3)],fill=SEAM,width=2)
        d.line([(foot[0]-2,foot[1]+1),(foot[0]+5,foot[1]+1)],fill=INK,width=3)
    d.polygon([(x-4,17+y),(x+4,17+y),(x+8,24+y),(x+5,33+y),(x-8,32+y),(x-9,24+y)],fill=CLOTH,outline=INK,width=2)
    d.line([(x-3,19+y),(x+4,26+y)],fill=SEAM,width=2)
    d.line([(x-7,27+y),(x+5,26+y)],fill=RED,width=3)
    d.polygon([(x-2,17+y),(x-10,15+y),(x-16,16+y+round(2*gait)),(x-22,12+y),(x-15,20+y),(x-7,19+y)],fill=RED,outline=INK)
    d.line([(x-15,17+y),(x-10,16+y)],fill=RIM)
    d.polygon([(x-6,9+y),(x-2,4+y),(x+5,3+y),(x+10,7+y),(x+11,13+y),(x+8,18+y),(x+1,20+y),(x-5,16+y)],fill=DARK,outline=INK,width=2)
    d.line([(x-4,9+y),(x-1,6+y),(x+4,5+y)],fill=SEAM)
    d.line([(x-5,11+y),(x+4,8+y),(x+9,9+y)],fill=RED,width=2)
    d.polygon([(x+1,11+y),(x+9,10+y),(x+9,12+y),(x+4,14+y)],fill=SKIN)
    d.point((x+7,11+y),fill=EYE);d.line([(x+3,16+y),(x+8,14+y)],fill=CLOTH)
    hx=x+7+strike-round(gait*2);hy=27+y-(4 if action=='attack' else 0)
    limb(d,[(x-2,20+y),(x-3+strike//2,25+y),(hx,hy)],CLOTH,4)
    d.line((hx-4,hy-2,hx-2,hy+2),fill=SEAM,width=2)
    d.polygon([(hx,hy),(hx+2,hy+1),(min(47,hx+12),hy-(11 if strike<=0 else 3))],fill=STEEL,outline=SEAM)
    d.line((hx-1,hy-2,hx+2,hy+2),fill='#e8a45e',width=2)

if __name__=='__main__':
    for top in (False,True):
        sheet=Image.new('RGBA',(288,192));i=0
        for action,count in CLIPS:
            for k in range(count):
                frame=Image.new('RGBA',(48,48))
                draw(ImageDraw.Draw(frame),action,k/count,top)
                sheet.paste(frame,((i%6)*48,(i//6)*48));i+=1
        sheet.save(ROOT/('ninja-top.png' if top else 'ninja-side.png'),optimize=True)
