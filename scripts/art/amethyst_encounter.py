"""Pixel artwork for the moonlit geode weaver and the root-grown lunar arch."""
from math import cos, sin, tau, pi
from random import Random

from PIL import Image, ImageDraw

FRAME = (88, 56)
CLIPS = dict(walk=list(range(8)), run=list(range(8)), idle=[8, 9, 10, 11],
             jump=[12, 13, 14, 15], prepare=[16, 17, 18, 19, 20], attack=[21, 22, 23, 24],
             cast=[25, 26, 27, 28, 29], recover=[30, 31], hurt=[32, 33, 34])
FRAMES = dict(cols=8, rows=5, frameWidth=88, frameHeight=56, runFrameCount=8,
              idleFrameIndex=8, jumpFrameIndex=13, clips=CLIPS)


def spider_frame(i):
    im = Image.new('RGBA', FRAME)
    d = ImageDraw.Draw(im)
    gait = tau * i / 8 if i < 8 else 0
    rear = [1, 3, 5, 7, 9][i-16] if 16 <= i <= 20 else 0
    thrust = [4, 9, 11, 5][i-21] if 21 <= i <= 24 else 0
    cast = [6, 9, 4, -2, 0][i-25] if 25 <= i <= 29 else 0
    recoil = [5, 2][i-30] if i in (30, 31) else ([4, 6, 2][i-32] if 32 <= i <= 34 else 0)
    x = thrust - recoil
    y = (round(1.7*sin(2*gait)) if i < 8 else (i-8)%3-1 if i < 12 else 0)
    lift = rear + cast
    def shell(points, color, outline=None):
        d.polygon([(a+x, b+y) for a,b in points], fill=color, outline=outline)

    # The far legs are cool shadow silhouettes. Two opposing tetrapods alternate
    # their stance; the planted half of each stride stays on the contact line.
    def legs(far):
        for j,(knee,foot) in enumerate([(18,5),(26,16),(50,56),(59,76)]):
            phase = gait + pi*((j+int(far))%2)
            step = round(5*cos(phase)) if i < 8 else 0
            rise = round(8*max(0,sin(phase))) if i < 8 else (5 if 12 <= i <= 15 else 0)
            front = j >= 2
            ky = [27,18,18,24][j] - (lift if front else 0) + round(rise*.3)
            fy = (46 if far else 51) - rise - (lift*2 if j==3 else 0)
            kx = knee + x + step//2 + (3 if far else 0)
            tx = foot + step + (4 if far else 0) + (thrust//2 if front else 0)
            root = (43+x, 33+y)
            joint = (kx, ky+y)
            ankle = (round((kx+tx)/2)+(2 if front else -2), fy-11)
            tip = (tx,fy)
            d.line([root,joint,ankle,tip],fill='#18112e',width=4 if not far else 3)
            d.line([root,joint,ankle],fill='#594171' if far else '#9370aa',width=2)
            d.line([joint,(joint[0]+(ankle[0]-joint[0])//2,(joint[1]+ankle[1])//2)],
                   fill='#756396' if far else '#c2b9de',width=1)
            if not far:
                d.point(joint,fill='#98f5ee')
                d.line([ankle,tip],fill='#6d538d')
    legs(True)
    # Large tapered abdomen, overlapping vitreous plates, narrow waist and low head.
    shell([(9,25),(13,19),(24,17),(33,18),(43,25),(45,32),(39,37),(24,38),(15,34)],'#211938','#21132f')
    shell([(11,24),(18,20),(26,22),(35,20),(40,25),(32,30),(19,30)],'#5d4586')
    shell([(15,30),(25,32),(36,27),(40,31),(33,36),(23,36)],'#42315f')
    for sx,sy,w,h in [(13,26,10,9),(20,23,11,13),(27,25,11,15),(35,26,9,10),(19,31,9,6),(29,30,9,9)]:
        tip=(sx+2,sy-h)
        shell([(sx-3,sy),(sx-4,sy-4),tip,(sx+w//2,sy-3),(sx+1,sy+2)],'#8555b0')
        shell([tip,(sx+w//2,sy-3),(sx+1,sy+2)],'#4c3375')
        d.line([(sx-3+x,sy-5+y),(tip[0]+x,tip[1]+y),(sx+2+x,sy-2+y)],fill='#c7b5ee')
        d.point((tip[0]+x,tip[1]+y),fill='#a5ffef')
    legs(False)
    head_y = y - lift//2
    hx = 48+x
    d.polygon([(hx-8,head_y+28),(hx-2,head_y+23),(hx+7,head_y+24),
               (hx+14,head_y+30),(hx+12,head_y+37),(hx+1,head_y+39),(hx-7,head_y+34)],fill='#352744',outline='#21182f')
    d.line([(hx-6,head_y+28),(hx,head_y+24),(hx+7,head_y+25)],fill='#9387b4',width=2)
    for ox,oy,r in [(8,29,2),(13,31,1),(4,29,1)]:
        d.ellipse((hx+ox-r,head_y+oy-r,hx+ox+r,head_y+oy+r),fill='#72ddd9')
        d.point((hx+ox,head_y+oy-1),fill='#ddfff1')
    for ox in (7,12):
        d.line([(hx+ox,head_y+35),(hx+ox+2+thrust//2,head_y+39),
                (hx+ox+thrust,head_y+42)],fill='#c5abdb',width=2)
    return im


def spider_sheet():
    w,h=FRAME
    sheet=Image.new('RGBA',(8*w,5*h))
    for i in range(40):
        sheet.paste(spider_frame(min(i,34)),((i%8)*w,(i//8)*h))
    return sheet


def lunar_arch():
    im=Image.new('RGBA',(116,112))
    d=ImageDraw.Draw(im)
    rng=Random(72)
    # Moonlight hangs inside the aperture. The actual forest remains visible.
    d.ellipse((24,14,92,109), fill=(71,68,146,42))
    for j in range(28):
        xx=rng.randint(35,81); yy=rng.randint(31,100)
        d.point((xx,yy),fill=(156,216,240,rng.randint(70,170)))
    for side in (-1,1):
        def pts(pairs):return [(57+side*x,y) for x,y in pairs]
        # Bark wraps around the jambs in branching, irregular interlaced strands.
        for j in range(6):
            dx=j*1.6
            path=pts([(49-dx,108),(39-dx,93),(43-dx,76),(42-dx,61),
                      (33-dx,47),(29-dx,33),(19-dx,24),(4,16+j)])
            d.line(path,fill='#21182f',width=6)
            d.line(path,fill=['#4a3555','#624667','#483454'][j%3],width=3)
            d.line(path[2:5],fill='#897299',width=1)
        for j in range(18):
            y=rng.randint(33,104); x=37-max(0,55-y)//2+rng.randint(-6,7)
            d.line(pts([(x,y),(x+6,y-8),(x+9,y-9)]),fill='#79608a')
        # Crystal voussoirs follow the curve, each with a lit face, inclusion and dark rim.
        for x,y,w,h,lean in [(42,106,12,30,7),(33,102,12,36,-4),(36,80,10,31,4),
                              (30,60,11,27,0),(22,44,10,20,-7),(12,30,10,16,-7)]:
            p=[(x-w//2,y),(x-w//2-1,y-h//2),(x+lean,y-h),(x+w//2,y-h//2-2),(x+w//2,y-3)]
            d.polygon(pts(p),fill='#65437f',outline='#302443')
            d.polygon(pts([(x-2,y-3),(x-2,y-h//2),(x+lean,y-h+1),(x+w//2-1,y-h//2),(x+3,y-3)]),fill='#9a6ac0')
            d.line(pts([(x-w//2,y-h//2),(x+lean,y-h),(x-2,y-h//2+2)]),fill='#c9bcf0')
            d.line(pts([(x-2,y-h//2+3),(x,y-h//2+5),(x-2,y-6)]),fill='#b294ce')
        for x in range(15,53,5):
            d.line(pts([(x,108),(x+5,106),(x+8,104)]),fill='#6d728b',width=2)
    # Crescent cut directly out of the keystone; no icon panel across the opening.
    d.polygon([(39,24),(47,14),(56,10),(68,14),(77,24),(67,21),(56,18),(45,23)],fill='#453252')
    d.line([(40,24),(51,16),(62,14),(73,19)],fill='#9276a7',width=2)
    moon=[(59,7),(53,8),(48,12),(46,17),(47,22),(51,26),(58,27),(65,23),
          (59,23),(54,21),(52,17),(53,13),(56,10)]
    d.polygon(moon,fill='#b5f7ea',outline='#3a435f')
    d.line((32,108,84,108),fill='#59869a',width=1)
    return im
