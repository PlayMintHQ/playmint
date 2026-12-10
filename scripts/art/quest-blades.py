"""Draw the six poses of the leading arm and sword around the actor's chest."""
from math import cos, sin, radians
from pathlib import Path
from PIL import Image, ImageDraw

# Hand position, elbow position and blade angle through anticipation, contact and recovery.
poses = [((3, -9), (-5, -4), -138), ((5, -16), (-6,-9), -105),
         ((18,-10), (6,-3), -47), ((26, 1), (12,2), 5),
         ((22,10), (9,5), 43), ((12,7), (3,7), 59)]
palettes = [('#76b4c6','#e4fbff','#f2bd6d'), ('#d4a454','#fff2c4','#ffcb63'),
            ('#fa7141','#fff2b0','#ff974c'), ('#a28afa','#f5efff','#b9acff')]
W,H=176,142
sheet=Image.new('RGBA',(W*len(poses),H*len(palettes)))
for row,(steel,edge,glow) in enumerate(palettes):
    for frame,(hand,elbow,angle) in enumerate(poses):
        cell=Image.new('RGBA',(W,H))
        d=ImageDraw.Draw(cell);a=radians(angle);cx,cy=W//2,H//2
        hx,hy=cx+hand[0],cy+hand[1]
        def tip(length,width=0):
            return (round(hx+length*cos(a)-width*sin(a)),round(hy+length*sin(a)+width*cos(a)))
        def blade(pts,fill):
            d.polygon([tip(t,v) for t,v in pts], fill=fill)
        if frame in (2,3,4):
            prev=radians(poses[frame-1][2])
            for radius,width,alpha in [(54,3,155),(47,2,110),(36,1,80)]:
                stops=[(hx+cos(prev+(a-prev)*i/8)*radius,hy+sin(prev+(a-prev)*i/8)*radius) for i in range(9)]
                d.line(stops,fill=tuple(bytes.fromhex(glow[1:]))+(alpha,),width=width)
        arm=[(cx+1,cy+1),(cx+elbow[0],cy+elbow[1]),(hx,hy)]
        d.line(arm,fill='#202538',width=8,joint='curve');d.line(arm,fill='#596273',width=5,joint='curve')
        blade([(4,-4),(44,-4),(58,0),(44,4),(4,4)],'#243347')
        blade([(7,-3),(43,-3),(56,0),(7,1)],edge)
        blade([(7,1),(53,0),(42,3),(7,3)],steel)
        blade([(-6,-2),(6,-2),(6,2),(-6,2)],'#704836')
        blade([(3,-8),(7,-7),(8,7),(4,8)],glow)
        d.rounded_rectangle((hx-3,hy-3,hx+3,hy+3),2,fill='#a6917a',outline='#303143')
        sheet.paste(cell,(frame*W,row*H))
sheet.save(Path(__file__).resolve().parents[2]/'public/assets/advanced/quest-blades.png',optimize=True)
