"""Bake original PlayMint scenery once. The browser only decodes finished layers."""
from math import cos, sin, tau, sqrt
from random import Random
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / "public/assets/advanced"
W, H = 1024, 576

def color(a, b, t):
    return tuple(int(x+(y-x)*max(0,min(1,t))) for x,y in zip(a,b))

def noise(w,h,seed):
    rng=np.random.default_rng(seed)
    field=np.zeros((h,w))
    for spacing,weight in [(140,.42),(53,.29),(23,.16),(9,.09),(3,.04)]:
        tile=Image.fromarray(rng.integers(0,255,(h//spacing+2,w//spacing+2),dtype=np.uint8))
        field+=np.asarray(tile.resize((w,h),Image.Resampling.BICUBIC))/255*weight
    return field

def sky(forest):
    yy,xx=np.mgrid[0:H,0:W]; y=yy/H; x=xx/W
    n=noise(W,H,11 if forest else 7)
    high,low=((8,27,43),(111,178,143)) if forest else ((9,14,43),(164,99,130))
    rgb=np.zeros((H,W,3))
    for c in range(3):rgb[:,:,c]=high[c]+(low[c]-high[c])*y**.86
    if forest:
        mist=np.exp(-((x-.59)/.34)**2-((y-.4)/.32)**2)
        rgb+=mist[:,:,None]*[52,64,33]
        rays=np.maximum(0,np.sin(40*x+17*y+1.4*np.sin(x*11)))**16
        rgb+=(rays*(1-y)*mist)[:,:,None]*[19,20,11]
    else:
        trail=np.exp(-((y-.26-.14*np.sin(4*x)-.13*x)/.15)**2)
        clouds=trail*np.maximum(0,n-.27)*2.1
        rgb+=clouds[:,:,None]*[77,40,81]
        rgb+=(np.exp(-((x-.73)/.4)**2-((y-.65)/.19)**2))[:,:,None]*[37,21,6]
    rgb+=(n[:,:,None]-.45)*17
    return Image.fromarray(np.uint8(np.clip(rgb,0,255))).convert('RGBA')

def planet(im):
    x0,y0,r=665,178,95
    yy,xx=np.mgrid[0:H,0:W]; x=(xx-x0)/r;y=(yy-y0)/r
    rad=x*x+y*y; z=np.sqrt(np.clip(1-rad,0,1))
    band=y+.2*x+.09*np.sin(x*3+y*3)+.085*z
    n=noise(W,H,39)
    stripe=np.sin(band*21+n*2.7)*.5+np.sin(band*58+n*3.1)*.18
    light=np.clip(-.57*x-.55*y+.52*z,0,1)
    rim=(1-z)**3.8
    # Rings project onto the plane of the sky at a fixed inclination.
    u=x*.966-y*.259; v=x*.259+y*.966
    orbit=np.sqrt(u*u+(v/.23)**2)
    ring=(orbit>1.18)&(orbit<1.78)&~((orbit>1.54)&(orbit<1.59))
    def rings(a,mask):
        k=(.38+.17*np.sin(orbit*118)+.19*(1.8-orbit))
        a[mask]=a[mask]*(1-k[mask,None])+np.array([237,193,166])*k[mask,None]
    a=np.asarray(im.convert('RGB')).astype(float)
    rings(a,ring)
    halo=np.exp(-np.maximum(0,np.sqrt(rad)-1)*19)*.36
    a+=halo[:,:,None]*[55,30,44]
    globe=np.stack([52+139*light+26*stripe,42+75*light+20*stripe,79+49*light+14*stripe],axis=-1)
    globe+=rim[:,:,None]*np.minimum(1,light+.16)[:,:,None]*[91,70,62]
    a[rad<=1]=globe[rad<=1]
    rings(a,ring&(v>=0)&(rad<=1))
    return Image.fromarray(np.uint8(np.clip(a,0,255))).convert('RGBA')

def ridge(d,rng,baseline,relief,fill,high,period=1024):
    ys=[]
    for x in range(0,W+1,8):
        t=tau*x/period
        ys.append((x,round(baseline+relief*(.35*sin(t*3)+.22*cos(t*7)+.21*sin(t*13)+.09*cos(t*29)))))
    d.polygon(ys+[(W,H),(0,H)],fill)
    for (x,y),(nx,ny) in zip(ys,ys[1:]):
        if ny>y:
            d.polygon([(x,y),(nx,ny),(x+14,y+rng.randint(10,45))],high)

def spire(d,x,y,h,c,lit):
    width=max(5,int(h*.19))
    d.polygon([(x-width,y),(x-width*.42,y-h*.38),(x-width*.56,y-h*.68),(x+2,y-h),(x+width*.37,y-h*.52),(x+width,y)],c)
    d.polygon([(x+2,y-h),(x+width*.37,y-h*.52),(x+width,y),(x+width*.22,y-.16*h),(x-2,y-h*.64)],lit)
    for k in (.32,.48,.61):
        d.line([(x-2,y-k*h),(x+width*.24,y-k*h+3)],fill=lit,width=2)

def pine(d,x,y,h,col):
    d.line([(x,y),(x+2,y-h)],fill=col,width=max(2,int(h*.026)))
    for i in range(8):
        a=(i+1)/9; top=y-h+h*a*.81; wide=h*(.035+.16*a)
        d.polygon([(x,top-h*.23),(x-wide,top+h*.08),(x-wide*.45,top+h*.04),(x,top+h*.1),(x+wide,top+h*.06)],col)

def mushroom(d,x,y,h,col,cap,rng):
    w=h*.40
    d.polygon([(x-h*.09,y),(x-h*.04,y-h*.69),(x+h*.05,y-h*.72),(x+h*.09,y)],col)
    shape=[(x-w,y-h*.65),(x-w*.72,y-h*.86),(x-w*.23,y-h),(x+w*.31,y-h*1.03),(x+w*.75,y-h*.86),(x+w,y-h*.69),(x+w*.45,y-h*.66),(x,y-h*.71)]
    d.polygon(shape,cap);d.line(shape[0:5],fill=col,width=max(1,int(h*.03)))
    for j in range(6):
        xx=x+(j-2.5)*w*.23;d.line([(xx,y-h*.71),(x+(xx-x)*.3,y-h*.62)],fill=col)

def observatory(d,x,y,scale):
    def xy(a,b):return (round(x+a*scale),round(y+b*scale))
    def box(a,b,c,e,col):d.rectangle([xy(a,b),xy(c,e)],fill=col)
    def line(points,col,width=1):d.line([xy(a,b) for a,b in points],fill=col,width=width)
    dark='#34334f'; metal='#645875'; lit='#998194'
    d.pieslice([xy(-40,-63),xy(40,-5)],180,360,fill=metal,outline=lit,width=2)
    for k in (18,32):d.arc([xy(-k,-61),xy(k,-9)],180,355,fill=dark,width=2)
    box(-42,-33,42,-25,dark);box(-39,-28,40,-24,lit);box(-32,-23,34,-4,metal)
    for a in range(-27,29,8):box(a,-20,a+3,-16,'#d7b1a3')
    box(-45,-8,48,1,dark);box(-83,-24,-48,0,metal)
    line([(-85,-25),(-45,-25),(-41,-21)],lit,2)
    for a in (-71,57):
        box(a-3,-35,a+3,0,dark);line([(a,-58),(a,-31)],lit)
        box(a-2,-58,a+1,-56,'#ffa598')
    line([(-76,-17),(-42,-13),(-24,-16)],dark,2)
    line([(34,-18),(62,-14),(81,-22)],dark,2)
    box(78,-23,96,-4,metal)

def deck_markings(d,size,rng):
    # Flush access plates and painted navigation lines stay below collision contrast.
    for a in range(32,size,128):
        for b in (30,688):
            d.rounded_rectangle((a,b,a+71,b+23),radius=4,fill='#393848',outline='#686675',width=2)
            for k in range(9):d.line((a+7+k*7,b+6,a+4+k*7,b+16),fill='#646275',width=2)
    for mirror in (False,True):
        def pt(x,y):return (size-x if mirror else x,y)
        d.line([pt(68,73),pt(68,219),pt(111,262),pt(111,530),pt(73,568),pt(73,658)],fill='#827787',width=4)
        for k in range(7):
            x,y=pt(79,98+k*13);d.line((x,y,x,y+5),fill='#86b3ac',width=2)
        for y in (209,539):
            for k in range(5):
                x,_=pt(172+k*11,y);d.line((x,y,x+8,y-8),fill='#998477',width=3)
    for r in (148,158,174):
        d.arc((384-r,384-r,384+r,384+r),17,151,fill='#848495',width=2 if r!=158 else 5)
        d.arc((384-r,384-r,384+r,384+r),200,327,fill='#748b96',width=3)
    # Landing-deck insignia and weathering printed into the surface.
    d.line([(353,401),(385,349),(415,401),(386,387),(353,401)],fill='#798491',width=5)
    d.line([(366,405),(386,397),(400,406)],fill='#798491',width=3)
    for i in range(1300):
        x=rng.randrange(768);y=rng.randrange(768)
        d.line((x,y,x+rng.randrange(1,6),y-1),fill=rng.choice(('#44475a','#52566a','#4d5267')))

def side(world):
    forest=world=='forest';rng=Random(73 if forest else 114)
    im=sky(forest);d=ImageDraw.Draw(im)
    if not forest:
        for i in range(650):
            x=rng.randrange(W);y=rng.randrange(H);v=rng.randint(75,212)
            d.point((x,y),(v,v-7,min(255,v+27)))
            if i%49==0:d.line((x-2,y,x+2,y),fill=(156,148,185));d.line((x,y-2,x,y+2),fill=(135,136,172))
        im=planet(im);d=ImageDraw.Draw(im)
    else:
        for i in range(70):
            x0=rng.randrange(W);y0=rng.randint(307,388);height=rng.randint(40,158)
            pine(d,x0,y0,height,(69,113,112))
            d.line((x0,y0-4,x0,450),fill=(69,113,112),width=max(2,int(height*.026)))
    ridge(d,rng,359,73,(83,112,111) if forest else (100,81,117),(111,142,126) if forest else (158,110,139))
    ridge(d,rng,411,61,(56,87,86) if forest else (74,61,97),(81,111,101) if forest else (115,80,113))
    im.convert('RGB').save(ROOT/f'{world}-sky.webp',quality=93)
    for near in (False,True):
        h=272;layer=Image.new('RGBA',(W,h));d=ImageDraw.Draw(layer)
        col=('#193a3e' if near else '#315958') if forest else ('#2e2f52' if near else '#584666')
        lit=('#375c51' if near else '#52756d') if forest else ('#535273' if near else '#846382')
        base=243 if near else 221
        ridge(d,rng,base,27,col,lit)
        for i in range(25 if forest else 15):
            x=rng.randrange(18,W-20);height=rng.randint(28,114 if near else 151)
            if forest:
                pine(d,x,base+6,height,col)
                if i%2==0:mushroom(d,x+14,base+17,height*.62,lit,'#437e76' if near else '#5f8e85',rng)
            else:
                spire(d,x,base+12,height,col,lit)
                if i%4==0:
                    d.line((x,base-height*.62,x,base-height*.45),fill='#a4949b',width=2)
        if not forest:
            for a,k in ([(212,.76),(835,.52)] if near else [(128,.50),(696,.88)]):
                # A foundation meets the ridge even where its silhouette dips.
                platform_y=base+3
                d.polygon([(a-86*k,platform_y-3),(a+97*k,platform_y-3),(a+115*k,272),(a-104*k,272)],col)
                observatory(d,a,platform_y,k)
        layer.save(ROOT/f'{world}-{"near" if near else "mid"}.png')

def ground(world):
    forest=world=='forest';rng=Random(130 if forest else 98)
    colors=['#20312f','#3d4940','#6d6850','#89a763','#d1dca3'] if forest else ['#202337','#3d3b53','#6c5972','#ac8c9a','#f6c6a9']
    im=Image.new('RGB',(256,80),colors[0]);d=ImageDraw.Draw(im)
    for i in range(105):
        x=rng.randrange(-10,256);y=rng.randrange(4,77);w=rng.randrange(7,28)
        for dx in (-256,0,256):
            px=x+dx;d.polygon([(px,y+2),(px+4,y-2),(px+w,y),(px+w-3,y+5),(px+3,y+6)],rng.choice(colors[1:3]))
    for j in range(2):
        pts=[(x,8+j*10+int(3*sin(tau*x/64)+2*sin(tau*x/32))) for x in range(257)]
        d.line(pts,fill=colors[3-j],width=3)
    d.rectangle((0,0,255,3),fill=colors[3]);d.line((0,0,255,0),fill=colors[4])
    im.save(ROOT/f'{world}-floor.png');im.crop((0,0,256,31)).save(ROOT/f'{world}-ledge.png')
    size=768;n=noise(size,size,52);yy,xx=np.mgrid[0:size,0:size]
    v=n*.63+.20*np.cos((xx-yy)/98)+.14*np.sin((xx+yy)/69)
    base=np.array([35,62,54] if forest else [51,54,76]);pixels=np.clip(base+v[:,:,None]*[34,37,42],0,255)
    im=Image.fromarray(pixels.astype('uint8'));d=ImageDraw.Draw(im)
    if forest:
        for i in range(430):
            x=rng.randrange(size);y=rng.randrange(size)
            d.line([(x-3,y),(x,y-5),(x+1,y)],fill=(65,84,66))
    else:
        for x in range(-96,size,96):
            for y in range(-96,size,96):
                a=x+(y//96%2)*48
                d.line([(a,y+9),(a+8,y),(a+91,y),(a+96,y+5),(a+96,y+86),(a+86,y+96),(a+9,y+96)],fill='#33384f',width=2)
                for k in range(5):d.line((a+12+k*4,y+12,a+14+k*4,y+12),fill='#64667c')
        d.ellipse((185,185,583,583),outline='#54576d',width=5)
        for ang in range(0,360,15):
            v=ang*tau/360;d.line((384+197*cos(v),384+197*sin(v),384+180*cos(v),384+180*sin(v)),fill='#65677b',width=3)
    if not forest:deck_markings(d,size,rng)
    im.save(ROOT/f'{world}-arena.webp',quality=91)

if __name__=='__main__':
    for world in ('space','forest'):
        side(world);ground(world)

def extremes(world):
    ice=world=='ice'
    rng=Random(81 if ice else 18)
    yy,xx=np.mgrid[0:H,0:W]; y=yy/H;x=xx/W;n=noise(W,H,91)
    top=np.array([9,30,62] if ice else [43,27,48])
    bottom=np.array([146,205,213] if ice else [206,101,77])
    rgb=top+(bottom-top)*y[:,:,None]**.85
    if ice:
        arc=.30+.15*np.sin(6*x+y)
        ribbon=np.exp(-((y-arc)/.069)**2)*(.62+.32*np.sin(92*x+11*y))
        rgb+=ribbon[:,:,None]*[46,121,73]
    else:
        smoke=np.exp(-((x-.65-.22*(.5-y))/.095)**2)*(n+.2)*np.minimum(1,y*4)
        rgb+=smoke[:,:,None]*[86,44,32]
    im=Image.fromarray(np.uint8(np.clip(rgb+(n[:,:,None]-.45)*22,0,255))).convert('RGBA');d=ImageDraw.Draw(im)
    if ice:
        d.ellipse((690,65,737,112),fill='#dce6d6')
    else:
        d.polygon([(431,371),(557,307),(629,205),(652,190),(681,199),(708,190),(765,264),(897,347)],fill='#674350')
        for k in range(10):
            x0=rng.randint(637,696);d.line([(x0,199),(x0-18,225),(x0-7,229),(x0-47,279)],fill='#dda07a',width=2)
    ridge(d,rng,365,101,('#7893ae' if ice else '#854f54'),('#c4dce0' if ice else '#b3685c'))
    ridge(d,rng,442,90,('#4b6986' if ice else '#593d4d'),('#889fb0' if ice else '#844d55'))
    im.convert('RGB').save(ROOT/f'{world}-sky.webp',quality=93)
    for layer in ('mid','near'):
        im=Image.new('RGBA',(W,272));d=ImageDraw.Draw(im)
        col=('#3e5873' if ice else '#503442') if layer=='mid' else ('#2e485b' if ice else '#322939')
        lit=('#8cb2c3' if ice else '#80514f')
        ridge(d,rng,227,39,col,lit)
        for i in range(18):
            spire(d,rng.randint(20,1002),235,rng.randint(22,109),col,lit)
        im.save(ROOT/f'{world}-{layer}.png')
    from PIL import ImageOps
    for role in ('floor','ledge','obstacle','arena'):
        ext='webp' if role=='arena' else 'png'
        src=Image.open(ROOT/f'space-{role}.{ext}').convert('RGBA')
        if role=='arena':
            n=noise(768,768,333);yy,xx=np.mgrid[0:768,0:768]
            fissure=np.abs(np.sin(xx/69+(n-.5)*8+yy/106))
            stone=45+n*72+np.maximum(0,(.063-fissure)/.063)*64
            src=Image.fromarray(np.uint8(stone)).convert('RGBA')
        tone=ImageOps.colorize(src.convert('L'),black='#172e48' if ice else '#281f30',mid='#6997ac' if ice else '#874d4a',white='#efffff' if ice else '#ffba6f',midpoint=125)
        tone.putalpha(src.getchannel('A'));tone.save(ROOT/f'{world}-{role}.{ext}')

if __name__=='__main__':
    for world in ('ice','lava'):
        extremes(world)
