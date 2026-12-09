#!/usr/bin/env python3
"""Build a native 2D candidate for the isolated PlayMint visual review.
Only PNG artwork is imported from pinned CC0 sources. Missing motion is explicit.
"""
import base64, hashlib, io, json, sys, zipfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
from import_native_pixel_sources import SOURCES, acquire

archive_root=Path(sys.argv[1])
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
z={k:zipfile.ZipFile(acquire(v,archive_root,True)) for k,v in SOURCES.items()}
records={}; actors={}; bundles={'world':{},'side':{},'arena':{}}
N=Image.Resampling.NEAREST
def src(key,suffix):
    paths=[n for n in z[key].namelist() if n.endswith(suffix) and not n.startswith('__MACOSX/') and (key!='top' or '/PNG/' in n)]
    if not paths: raise ValueError(key+': '+suffix)
    return Image.open(io.BytesIO(z[key].read(paths[0]))).convert('RGBA')
def put(name,im,group='world',meta=None):
    f=io.BytesIO();im.save(f,format='PNG',optimize=True);data=f.getvalue();path=name+'.png'
    bundles[group][path]=base64.b64encode(data).decode()
    rec={'path':path,'width':im.width,'height':im.height,'sha256':hashlib.sha256(data).hexdigest(),'medium':'native-pixel-2d',**(meta or {})}
    (records if group=='world' else actors)[name]=rec
    return name
def repeat(base,im,y=0):
    for x in range(0,base.width,im.width):
        base.alpha_composite(im,(x,y))
def side_layer(name):return src('side','mist-forest-background/layers/mist-forest-background-'+name+'.png')
bg=Image.new('RGBA',(768,224),'#5f8990')
repeat(bg,side_layer('back'))
repeat(bg,side_layer('back-trees'))
repeat(bg,side_layer('rocks'))
repeat(bg,side_layer('tree'))
put('side_background',bg)
# A separate authored environment from the same pinned native pixel archive.
road=Image.new('RGBA',(768,224),'#5f8990')
for layer in ('back','middle','front'):
    repeat(road,src('side','forest-road-background/PNG/'+layer+'.png'))
put('side_road_background',road)
tiles=side_layer('tiles')
# Native mossy terrain, cropped from the pack's interior tile (no legacy lip).
floor=tiles.crop((80,28,96,64))
# Ensure the floor's body has no transparent holes; top border may be transparent.
canvas=Image.new('RGBA',floor.size,'#102b28');canvas.alpha_composite(floor)
put('floor',canvas)
put('platform',canvas.crop((0,0,16,16)))
rock=src('top','/sliced-objects/rock.png')
put('obstacle',rock)
put('hazard',src('top','/sliced-objects/trunk.png'))
# The source demo map's most common floor tile; use only the solid ground and
# put collision-bearing rocks/trees in the engine's actual cover slots.
toptiles=src('top','PNG/environment/tileset.png')
idx=634-9; x=idx%34*16;y=idx//34*16
grass=toptiles.crop((x,y,x+16,y+16))
base=Image.new('RGBA',(128,128),'#284239')
for yy in range(0,128,16):
    for xx in range(0,128,16):base.alpha_composite(grass,(xx,yy))
put('arena_floor',base);put('arena_background',base)
put('cover',src('top','/sliced-objects/rock-monument.png'))
put('road_cover',src('top','/sliced-objects/tree-orange.png'))
put('road_obstacle',src('top','/sliced-objects/trunk.png'))
# The alternative arena uses its own ground layout, native rock and grass
# tiles. Collision-bearing objects are still created by the original engine.
road_ground=base.copy()
for yy in range(0,128,16):
    for xx in range(48,80,16):
        # Use the same native grass tile with the source rock prop as a
        # small decorative marking; no invented collision geometry.
        if (yy//16+xx//16)%4==0:
            mark=rock.resize((12,12),N)
            road_ground.alpha_composite(mark,(xx+2,yy+2))
put('arena_road_floor',road_ground)
put('rim',canvas);put('surround',base)
gem=src('top','/misc/gem.png').crop((0,0,7,7))
put('collectible',gem)
# New hand-authored pixel icons in the same restrained palette.
patterns={
 'loot_heart':['.rr.rr.','rrrrrrr','rrrrrrr','.rrrrr.','..rrr..','...r...'],
 'loot_shield':['bbbbbbb','bgggggb','bgglggb','bgglggb','.bgggb.','..bbb..'],
 'loot_melee':['.....l.','....ll.','...ll..','..ll...','.bl....','b.b....'],
 'loot_magnet':['r.....r','r.....r','r.....r','l.....l','lllllll','..lll..'],
 'loot_double':['.gg.gg.','gllgllg','gllgllg','.gg.gg.'],
 'loot_triple':['...l...','l..l..l','.l.l.l.','..lll..','...g...'],
 'loot_rapid':['.g.....','..g.g..','...g.g.','..g.g..','.g.....'],
 'loot_pierce':['....l..','.....l.','lllllll','.....l.','....l..'],
 'projectile':['...ll..','..lggl.','.lggggl','..lggl.','...ll..']
}
palette={'r':'#d65c68','g':'#e5bc66','l':'#fff0c0','b':'#4a6975'}
for name,rows in patterns.items():
    im=Image.new('RGBA',(9,9));d=ImageDraw.Draw(im)
    for yy,row in enumerate(rows):
        for xx,p in enumerate(row):
            if p!='.':d.point((xx+1,yy+1),fill=palette[p])
    put(name,im)
# Original hand-authored pixel chest pair, not imported artwork.
def chest_image(opened):
    im=Image.new('RGBA',(24,24));d=ImageDraw.Draw(im)
    d.rectangle((3,12,20,20),fill='#372b2c')
    d.rectangle((4,13,19,19),fill='#795337')
    d.rectangle((5,14,18,17),fill='#a36f44')
    d.line((4,19,19,19),fill='#4e3931')
    for x in (6,17):
        d.rectangle((x,12,x+1,19),fill='#c89548')
        d.point((x,13),fill='#ffe1a0')
    if opened:
        d.rectangle((3,4,20,10),fill='#372b2c')
        d.rectangle((4,5,19,9),fill='#a36f44')
        d.rectangle((6,6,17,8),fill='#795337')
        d.rectangle((4,11,19,14),fill='#342a2b')
        for x,y in [(8,12),(12,11),(15,13)]:
            d.rectangle((x,y,x+2,y+2),fill='#f4cf67')
            d.point((x,y),fill='#fff0c0')
    else:
        d.rectangle((3,8,20,13),fill='#372b2c')
        d.rectangle((5,6,18,11),fill='#a36f44')
        d.rectangle((6,7,17,8),fill='#c18b53')
        d.line((4,12,19,12),fill='#e1b45c')
        d.rectangle((11,11,13,15),fill='#f4cf67')
        d.point((12,13),fill='#372b2c')
    return im

# Original artwork with shared geometry for both states. Palette changes
# reflect materials, not unrelated scene graphics. Never claim art approval.
CHEST_PALETTES={
 'forest':None,
 'default':('#302e3a','#626576','#9396a4','#454856','#b88e56','#ffe6b1','#a6a9b5','#e7c67d','#ffda76','#fff4d6'),
 'future':('#202b40','#3e607b','#729ab6','#30435b','#4ec8cf','#c2faff','#a0d4e5','#52b2c2','#f1c96e','#fff4c2'),
 'ice':('#263d56','#527e9d','#8fc7df','#385c79','#add9ef','#e4faff','#c0e8fa','#77b6da','#d5edff','#ffffff'),
 'lava':('#352230','#69404c','#a55b4b','#452a3d','#d67d46','#ffd6a2','#df895c','#ee9d5a','#ffce63','#fff0b0'),
 'desert':('#463631','#896747','#ba9565','#634d3d','#cda855','#ffebbb','#d8b27f','#e3c184','#f0d182','#fff2c6'),
 'egypt':('#38323b','#60716d','#91a08e','#424e50','#cba34e','#fff0c1','#b7bda0','#e4c371','#f4d276','#fff4ce'),
 'ocean':('#243b48','#3c6672','#63969c','#2c4f5c','#b2a46e','#e8f6dd','#90bcab','#c2cba0','#f0d88d','#fff3d4'),
 'japan':('#382a32','#75404a','#ac6558','#542f3a','#c9a071','#ffedc8','#cc8b6a','#e1b186','#f4d078','#fff3c8'),
 'sahel':('#49342f','#98623f','#bc8752','#69452f','#c6a15f','#ffebbe','#d5a573','#dfba7c','#f0ce72','#fff2c9')
}
base_colors=['#372b2c','#795337','#a36f44','#4e3931','#c89548','#ffe1a0','#c18b53','#e1b45c','#f4cf67','#fff0c0']
# Map the dark interior too, to maintain the same authored contrast.
from PIL import ImageColor
chest_variants={}
for world,palette in CHEST_PALETTES.items():
    pair={}
    for opened in (False,True):
        im=chest_image(opened)
        if palette:
            colors={ImageColor.getrgb(k):ImageColor.getrgb(v) for k,v in zip(base_colors,palette)}
            colors[ImageColor.getrgb('#342a2b')]=ImageColor.getrgb(palette[0])
            im.putdata([(*colors.get(px[:3],px[:3]),px[3]) for px in im.getdata()])
        slot='loot_chest_open' if opened else 'loot_chest'
        key=slot if world=='forest' else slot+'_'+world
        pair[slot]=put(key,im,meta={'origin':'original-pixel-art','artReview':'pending','role':slot,'family':'retro','world':world,'view':'neutral','pairId':'original-chest-v2-'+world})
    chest_variants[world]=pair
put('loot_gem',gem)
put('arena_projectile',Image.open(io.BytesIO(base64.b64decode(bundles['world']['projectile.png']))))
def strip(im,w):
    if im.width%w:raise ValueError('bad frame width')
    return [im.crop((i,0,i+w,im.height)) for i in range(0,im.width,w)]
def actor(name,clips,group,view,directions=None):
    # Shared cell, no per-frame zoom; bottom-center registration.
    all_frames=[]; indices={};width=max(im.width for arr in clips.values() for im in arr);height=max(im.height for arr in clips.values() for im in arr)
    for key,arr in clips.items():
        ids=[]
        for im in arr:
            if not im.getbbox():continue
            c=Image.new('RGBA',(width,height));c.alpha_composite(im,((width-im.width)//2,height-im.height));ids.append(len(all_frames));all_frames.append(c)
        if ids:indices[key]=ids
    # run first so the existing runtime's contiguous run-cycle API is valid.
    cols=min(8,len(all_frames));rows=(len(all_frames)+cols-1)//cols;sheet=Image.new('RGBA',(cols*width,rows*height))
    for i,im in enumerate(all_frames):sheet.alpha_composite(im,((i%cols)*width,(i//cols)*height))
    idle=indices.get('idle',indices['run'])[0]; box=all_frames[idle].getbbox()
    fields={'view':view,'frameWidth':width,'frameHeight':height,'cols':cols,'rows':rows,'clips':indices,'runFrameCount':len(indices['run']),'idleFrameIndex':idle,'idleBox':dict(zip(['left','top','right','bottom'],box)),'jumpFrameIndex':indices.get('jump',[idle])[0],'attackFrameIndex':indices.get('attack',[idle])[0],'artReview':'pending','gameplayReview':'pending'}
    if 'hurt' in indices:fields['hurtFrameIndex']=indices['hurt'][0]
    if directions:
        fields['directions']={d:{action:indices[k] for action,k in mapping.items() if k in indices} for d,mapping in directions.items()}
    return put(name,sheet,group,fields)
def sam(action):return [src('sam','1x/'+action+'_'+str(i)+'.png') for i in range({'run':6,'idle':4,'jump':4,'attack':8,'x':4}[action])]
actor('side-hero',{'run':sam('run'),'walk':sam('run'),'idle':sam('idle'),'jump':sam('jump'),'attack':sam('attack')},'side','side')
def monster(name,action,w):return strip(src('side','Grotto-escape-2-'+name+'/PNG/spritesheets/'+action+'.png'),w)
actor('side-lizard',{'run':monster('lizzard','run',32),'walk':monster('lizzard','walk',32),'idle':monster('lizzard','idle',32),'attack':monster('lizzard','tongue',32),'hurt':monster('lizzard','hurt',32)},'side','side')
actor('side-snake',{'run':monster('snake','walk',18),'walk':monster('snake','walk',18),'idle':monster('snake','idle',20),'attack':monster('snake','shoot',18),'hurt':monster('snake','hurt',18)},'side','side')
actor('side-dragon',{'run':monster('boss-dragon','idle',144),'idle':monster('boss-dragon','idle',144),'attack':monster('boss-dragon','breath',144)},'side','side')
def top_actor(name,who,width,tint=False):
    clips={};dirs={};walknames={'hero':{'front':'hero-walk-front.png','back':'hero-back-walk.png','side':'hero-walk-side.png'}}
    for d,source in [('right','side'),('left','side'),('down','front'),('up','back')]:
        # Source sheets are side-facing left; mirror for right.
        def images(action):
            if action=='idle':return [src('top','/'+who+'-idle-'+source+'.png')]
            if action=='walk':
                tail=walknames.get(who,{}).get(source,who+'-walk-'+source+'.png')
                return strip(src('top','/'+tail),width)
            if action=='attack' and who=='hero':
                body=strip(src('top','/hero-attack-'+source+'.png'),32)
                weapon=strip(src('top','/hero-attack-'+source+'-weapon.png'),32)
                for im,wp in zip(body,weapon):im.alpha_composite(wp)
                return body
            return []
        mapping={}
        for a in ('walk','idle','attack'):
            arr=images(a)
            if not arr:continue
            if d=='right':arr=[ImageOps.mirror(i) for i in arr]
            if tint:
                # A restrained palette variant of the source sprite for ranged units.
                colored=[]
                for im in arr:
                    p=im.load()
                    for y in range(im.height):
                        for x in range(im.width):
                            r,g,b,al=p[x,y]
                            if al:p[x,y]=(min(255,int(r*.82)),min(255,int(g*.9)),min(255,int(b*1.22+10)),al)
                    colored.append(im)
                arr=colored
            key=d+'_'+a;clips[key]=arr;mapping[a]=key
        mapping['run']=mapping['walk'];mapping['move']=mapping['walk']
        if 'attack' in mapping:mapping['fire']=mapping['attack']
        dirs[d]=mapping
    first=dirs['down'];ordered={'run':clips[first['walk']],'idle':clips[first['idle']]}
    ordered.update(clips)
    if 'attack' in first:ordered['attack']=clips[first['attack']]
    actor(name,ordered,'arena','topdown',dirs)
top_actor('arena-hero','hero',32)
top_actor('arena-mole','mole',24)
top_actor('arena-ranged','mole',24,True)
top_actor('arena-treant','treant',31)
common={'background_far':'side_background','player':'side-hero','floor':'floor','platform':'platform','obstacle':'obstacle','collectible':'collectible','loot_shield':'loot_shield','hazard':'hazard'}
quest={**common,'enemy':'side-lizard','enemy_chaser':'side-lizard','enemy_ranged':'side-snake','boss':'side-dragon','projectile':'projectile','loot_heart':'loot_heart','loot_melee':'loot_melee'}
runner={**common,**{k:k for k in ['loot_gem','loot_magnet','loot_double']}}
shooter={'background_far':'arena_background','floor':'arena_floor','cover':'cover','rim':'rim','surround':'surround','hazard':'hazard','player':'arena-hero','enemy':'arena-mole','enemy_chaser':'arena-mole','enemy_ranged':'arena-ranged','boss':'arena-treant','projectile':'arena_projectile','collectible':'collectible',**{k:k for k in ['loot_heart','loot_shield','loot_triple','loot_rapid','loot_pierce']}}
for pack in (quest,runner,shooter):
    pack.update({'loot_chest':'loot_chest','loot_chest_open':'loot_chest_open'})
manifest={'version':1,'worldKey':'native-mist-forest-v1','family':'retro','status':'candidate-not-approved','medium':'native-pixel-2d','modes':{'platformer':quest,'runner':runner,'shooter':shooter},'world':{'records':records},'actors':actors,'sources':SOURCES,'notes':'Native sprites; missing action/death/hurt source clips remain unqualified. Existing combat mechanics remain active. No 3D conversion.'}
manifest['chestVariants']=chest_variants
manifest['variants']={'forest-road':{
 'platformer':{'background_far':'side_road_background','obstacle':'road_obstacle','enemy':'side-snake','enemy_chaser':'side-lizard','enemy_ranged':'side-snake'},
 'runner':{'background_far':'side_road_background','obstacle':'road_obstacle'},
 'shooter':{'background_far':'arena_road_floor','floor':'arena_road_floor','surround':'arena_road_floor','cover':'road_cover'}
}}
for k,v in bundles.items():(out/(k+'-assets.json')).write_text(json.dumps(v,separators=(',',':')))
(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
print('Native pack:',len(records),'world images;',len(actors),'actor sheets')

