"""Separate the approved amethyst panorama from its painted platforms and bake its playable surfaces."""
import json
from hashlib import sha256
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'public/assets/advanced'
PILOT = ROOT / 'public/comparisons/gemini-preview'
SOURCE = Image.open(PILOT/'art.png').convert('RGB')
SOURCE_HASH = json.loads((PILOT/'receipt.json').read_text())['sha256']
assert sha256((PILOT/'art.png').read_bytes()).hexdigest() == SOURCE_HASH


def panorama():
    # Extend the sky above the composition to leave breathing room on phones.
    # Fade out before the original image's baked-in horizontal ledges.
    w, h = 768, 588
    rng = Random(501)
    im = Image.new('RGB',(w,h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        f = min(y/80,1)
        d.line((0,y,w,y),fill=(int(5+3*f),int(7+1*f),int(21+10*f)))
    for _ in range(330):
        x,y = rng.randrange(w),rng.randrange(115)
        c=rng.randrange(26,113)
        d.point((x,y),fill=(c,c+2,min(255,c+33)))
    im.paste(SOURCE.crop((0,0,w,336)), (0,88),
             Image.fromarray(np.repeat(np.clip(np.arange(336)*10,0,255).astype('uint8')[:,None],w,axis=1)))
    # Below the distant forest the player reads real floor geometry against a cool haze.
    arr=np.array(im)
    for y in range(88+282,h):
        f=min(1,(y-(88+282))/54)
        f=f*f*(3-2*f)
        v=max(0,1-abs(y-449)/115)
        tone=np.array((9+4*v,12+11*v,27+15*v))
        arr[y]=np.round(arr[y]*(1-f)+tone*f)
    return Image.fromarray(arr)


def shard(d,x,y,w,h,bright=True):
    colors=('#251740','#553185','#8960bb','#c1a7ef') if bright else ('#1a1730','#31254c','#574170','#786493')
    tip=(x+w//3,y-h); shoulder=(x+w//2,y-h*2//3)
    d.polygon([(x-w//2,y), (x-w//2,y-h//2),tip,shoulder,(x+w//2,y-2)],fill=colors[1],outline=colors[0])
    d.polygon([(x-1,y-2),(x,y-h//2),tip,shoulder,(x+w//2-1,y-3)],fill=colors[2])
    d.line([(x-w//2+1,y-h//2),tip,(x,y-h//2)], fill=colors[3])

def standing_stone():
    # Isolate a weathered crystal already painted into the Gemini bank.
    stone=SOURCE.crop((71,284,112,345)).convert('RGBA')
    mask=Image.new('L',stone.size)
    ImageDraw.Draw(mask).polygon([(1,56),(8,40),(10,32),(14,30),(17,11),(20,4),
                                  (33,1),(38,4),(38,12),(34,22),(35,35),(32,47),
                                  (36,57),(29,58),(14,59)],fill=255)
    stone.putalpha(mask)
    return stone


def understory():
    rng=Random(708)
    w,h=768,288
    im=Image.new('RGBA',(w,h))
    d=ImageDraw.Draw(im)
    # Ground-hugging crystal seams and wild grasses leave the painting's canopy intact.
    stone=standing_stone()
    for start in range(0,w,96):
        ridge=[(x,h-rng.randint(9,17)) for x in range(start,start+97,6)]
        d.polygon([*ridge,(start+96,h),(start,h)],fill='#18182c')
        for _ in range(15):
            x=start+rng.randrange(92); y=h-rng.randrange(8,15)
            d.line([(x,y),(x-2,y-7),(x-5,y-rng.randrange(8,17))],fill=rng.choice(('#234052','#264456','#292e47')))
        if start%288!=0:
            x=start+rng.randrange(17,67)
            for dx,sw,sh in [(-9,11,17),(4,16,26),(0,9,13)]:
                chip=stone.resize((sw,sh),Image.Resampling.NEAREST)
                im.alpha_composite(chip,(x+dx,h-10-sh))
        # Fern fronds bend toward the clearings, leaving open lanes between clumps.
        for _ in range(3):
            x=start+rng.randrange(7,87); base=h-rng.randrange(3,10)
            direction=rng.choice((-1,1))
            for j in range(8):
                fx=x+direction*j; fy=base-j*2
                d.point((fx,fy),fill='#488092')
                d.line((fx-3,fy-3,fx,fy),fill='#294f67')
                d.line((fx,fy,fx+3,fy-4),fill='#336178')
        for _ in range(7):
            x=start+rng.randrange(94); y=h-rng.randrange(15,26)
            d.point((x,y),fill='#567a83')
    return im


def surface(height):
    # The upper lip and rock grain come from the illuminated ledge in the source PNG.
    # Mirror the cross-section for a seamless repeat and keep the physical top horizontal.
    # Different banks share a contact height, but have different strata and roots.
    cuts=[(232,343,80),(11,342,80),(659,343,84)]
    sections=[SOURCE.crop((x,y,x+w,y+height)) for x,y,w in cuts]
    im=Image.new('RGBA',(sum(s.width-6 for s in sections),height))
    x=0
    for i,stone in enumerate(sections):
        body=stone.crop((0,0,stone.width-6,height))
        im.paste(body,(x,0))
        fade=Image.fromarray(np.tile(np.arange(6,dtype='uint8')*51,(height,1)))
        previous=sections[i-1]
        im.paste(previous.crop((previous.width-6,0,previous.width,height)),(x,0),Image.eval(fade,lambda v:255-v))
        x+=body.width
    d=ImageDraw.Draw(im)
    rng=Random(height)
    for x in range(im.width):
        cap=rng.choice(('#467d91','#588aa3','#578da2','#82b8bc')) if x%31<19 else '#596e91'
        d.line((x,0,x,1+(x%13==3)), fill=cap)
    # Faceted mineral seams are set into the bank, well below its contact edge.
    for x,y in [(15,15),(49,10),(109,17),(143,11)]:
        shard(d,x,y+7,5,8,False)
        d.point((x+1,y-1),fill='#aab4d6')
    if height<40:
        for x in range(im.width):
            cut=int(4+3*np.cos(x*np.pi/20)+2*np.sin(x*np.pi/8))
            d.line((x,height-cut,x,height),fill=(0,0,0,0))
    return im


def gate():
    im=Image.new('RGBA',(96,104));d=ImageDraw.Draw(im)
    d.polygon([(12,97),(17,48),(32,30),(48,19),(66,30),(83,48),(87,97)],fill=(14,16,42,235))
    for sign in (-1,1):
        for dx,y,w,h in [(32,98,15,51),(24,67,13,38),(15,45,11,26),(8,31,9,15)]:
            shard(d,48+dx*sign,y,w,h)
    d.line([(30,78),(31,48),(39,37),(48,31),(58,38),(65,48),(65,78)],fill='#578899',width=2)
    d.line([(41,88),(48,84),(55,88)],fill='#8ddfd4',width=2)
    return im


def crystal():
    im=Image.new('RGBA',(56,48));d=ImageDraw.Draw(im)
    for x,y,w,h in [(11,43,13,21),(32,43,14,30),(22,46,16,41),(46,44,10,19)]:
        shard(d,x,y,w,h)
    return im


def relight(name):
    """Preserve the source atlas, alpha, pose registration and animation timing."""
    original=Image.open(ART/(name+'.png')).convert('RGBA')
    px=np.array(original); rgb=px[:,:,:3].astype(float)
    if name=='knight-side':
        r,g,b=rgb.transpose(2,0,1)
        metal=(b>=r)&(g>=r)
        cloth=(r>g*1.6)&(g<b*1.48)
        y=.24*r+.56*g+.2*b
        colors=('#111329','#283053','#484d81','#717bb3','#a6b3db','#d7ecf2')
        ramp=np.array([list(bytes.fromhex(c[1:])) for c in colors])
        ramp_at=[18,64,92,115,142,188]
        for ch in range(3):
            px[:,:,ch][metal]=np.interp(y[metal],ramp_at,ramp[:,ch])
        px[:,:,:3][cloth]=np.stack((40+.38*r,20+.20*r,61+.48*r),axis=2)[cloth].clip(0,255)
        # Directional cool edge light on exposed upper left edges of steel.
        mask=px[:,:,3]>195
        up=np.zeros_like(mask);up[1:]=mask[:-1]
        left=np.zeros_like(mask);left[:,1:]=mask[:,:-1]
        px[:,:,:3][metal&mask&(~up|~left)&(y>35)]=[150,210,220]
        # Light the brow over the original face in each pose, including reversed
        # and tilted helmets. Work only inside existing opaque steel pixels.
        for top in range(0,px.shape[0],96):
            for left_x in range(0,px.shape[1],96):
                sl=np.s_[top:top+96,left_x:left_x+96]
                skin=(r[sl]>g[sl]*1.18)&(g[sl]>b[sl]*1.1)&(r[sl]>145)&mask[sl]
                sy,sx=np.where(skin)
                if len(sy)<5:continue
                cy,cx=int(np.percentile(sy,24))-2,int(np.median(sx))
                yy,xx=np.indices((96,96)); dx=xx-cx; dy=yy-cy
                crest=metal[sl]&mask[sl]&(abs(dx+5)+abs(dy+7)<4)
                visor=metal[sl]&mask[sl]&(dy>=-2)&(dy<=0)&(abs(dx)<9)
                px[sl][:,:,:3][crest]=[123,110,211]
                px[sl][:,:,:3][visor]=[150,248,237]
    else:
        for src,target in [((24,27,51),(25,16,46)),((131,87,123),(124,74,175)),
                           ((223,152,137),(190,157,222)),((255,206,107),(129,255,234))]:
            px[:,:,:3][np.all(rgb==src,axis=2)]=target
        mask=np.all(rgb==(131,87,123),axis=2)
        yy,xx=np.indices(mask.shape)
        # Local facets follow the shell of each pose, including the attack and hurt rows.
        xx=xx%48;yy=yy%48
        glint=mask & (xx>=6)&(xx<23)&(yy>13)&(yy<27)&((2*xx+yy)%17<3)
        px[:,:,:3][glint]=[174,128,212]
        gem=mask & (abs(xx-14)+abs(yy-20)<4)
        px[:,:,:3][gem]=[104,205,207]
    return Image.fromarray(px)


if __name__=='__main__':
    cat=ROOT/'src/game/advanced/assets.json'
    records=json.loads(cat.read_text())
    assets={'amethyst-sky':panorama(),'amethyst-near':understory(),'amethyst-floor':surface(80),
            'amethyst-ledge':surface(31),'amethyst-exit':gate(),'amethyst-obstacle':crystal(),
            'knight-amethyst-side':relight('knight-side'),'spider-amethyst-side':relight('spider-side')}
    for name,im in assets.items():
        path=ART/(name+'.webp');im.save(path,lossless=True,method=6)
        row=dict(file=path.name,width=im.width,height=im.height,view='side',hash=sha256(path.read_bytes()).hexdigest())
        if name in ('amethyst-sky','amethyst-floor','amethyst-ledge'):
            row['derivedFrom']=SOURCE_HASH
        if name=='amethyst-sky':row['cropAnchorX']=.22
        if name=='knight-amethyst-side':
            row.update(frames=records['knight-side']['frames'],derivedFrom=records['knight-side']['hash'],license='CC0-1.0')
        if name=='spider-amethyst-side':row['derivedFrom']=records['spider-side']['hash']
        records[name]=row
    cat.write_text(json.dumps(records,indent=2,sort_keys=True)+'\n')
