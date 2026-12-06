#!/usr/bin/env python3
"""Build a source-backed, offline world-art candidate from the supplied libraries.
No generated artwork, no commercial style certification, no legacy game texture.
Usage: python build_catalog_ruins.py ARCHIVE_DIR OUTPUT_DIR
"""
import sys, zipfile, io, random, json, hashlib, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageOps, ImageEnhance, ImageFilter

root=Path(sys.argv[1]); out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
ken=zipfile.ZipFile(root/'kenney-main.zip')
kit=zipfile.ZipFile(root/'Partie 2.zip')
rng=random.Random(7419)
srcs={}
def source(archive,member):
    z=ken if archive=='kenney-main.zip' else kit
    b=z.read(member)
    srcs[(archive,member)]={'archive':archive,'path':member,'sha256':hashlib.sha256(b).hexdigest()}
    return Image.open(io.BytesIO(b)).convert('RGBA')
def k(pack,name):return 'kenney-main/2d/'+pack+'/'+name
def retro_tex(name):return source('kenney-main.zip',k('Retro Textures Fantasy',name))
def kitprop(name):return source('Partie 2.zip','ruins-kit/'+name)
def q(img,n=112):
    return img.convert('RGBA').quantize(colors=n,method=Image.Quantize.FASTOCTREE).convert('RGBA')
def tint(im,low,high,strength=.75):
    a=im.getchannel('A')
    g=ImageOps.grayscale(im)
    col=ImageOps.colorize(g,low,high).convert('RGBA')
    out=Image.blend(im,col,strength);out.putalpha(a)
    return out
def asset(img,height,low,high,strength=.7,flip=False,detail=True):
    box=img.getbbox()
    if box:img=img.crop(box)
    img=img.resize((max(1,round(img.width*height/img.height)),height),Image.Resampling.LANCZOS)
    img=tint(img,low,high,strength)
    if detail and height>=75:
        # Apply actual library material grain as subtle pixel-scale lighting, not a
        # new artificial object. Distant pieces use less contrast.
        name='floor_ground_grass.png' if '4f' in high or '73' in high else 'wall_stone.png'
        mat=retro_tex(name).convert('L').resize((48,48),Image.Resampling.LANCZOS)
        mm=np.asarray(mat,dtype=np.float32);mm=(mm-mm.mean())/max(mm.std(),1)
        a=np.array(img,dtype=np.float32)
        h,w=a.shape[:2]; grain=np.tile(mm,(h//48+1,w//48+1))[:h,:w]
        a[:,:,:3]=np.clip(a[:,:,:3]+grain[:,:,None]*(3 if height<160 else 5),0,255)
        img=Image.fromarray(a.astype(np.uint8))
    if flip:img=ImageOps.mirror(img)
    return q(img,64)
def put(bg,im,x,base):
    bg.alpha_composite(im,(int(x-im.width/2),int(base-im.height)))
def write(name,im,scale=1):
    if scale!=1:im=im.resize((im.width*scale,im.height*scale),Image.Resampling.NEAREST)
    im.save(out/name,optimize=True)
    return {'path':name,'width':im.width,'height':im.height,'sha256':hashlib.sha256((out/name).read_bytes()).hexdigest()}
# A cohesive original composite, authored on a 640 x 320 pixel canvas. Sources
# are neutral Kitbitz plant/ruin pieces. All props live behind the collision plane.
W,H=640,320
rgb=np.zeros((H,W,3),np.uint8)
for y in range(H):
    for x in range(W):
        t=y/(H-1); glow=max(0,1-math.hypot((x-W*.57)/350,(y-H*.24)/220))
        rgb[y,x]=np.clip(np.array([20,34,49])*(1-t)+np.array([36,66,61])*t+np.array([26,44,39])*glow,0,255)
rgb=np.clip(rgb.astype(np.int16)+np.random.default_rng(7419).integers(-2,3,(H,W,1)),0,255).astype(np.uint8)
bg=Image.fromarray(rgb).convert('RGBA');d=ImageDraw.Draw(bg)
# Far moon, layered mountains made from the source rock formations.
d.ellipse((355,29,405,79),fill='#b0c9b3')
mount=kitprop('Mountain.png')
for i,x in enumerate(range(-30,700,110)):
    put(bg,asset(mount,90+rng.randrange(20,65),'#253c4a','#597879',.93,i%2==1),x,198)
trees=[kitprop('Jungle tree large 1.png'),kitprop('Jungle tree large 2.png')]
pine=source('Partie 2.zip','nature-kit/Pine detailed 06.png')
# Distant canopy, mid ruins, then nearer darker trees. No identical repeated
# stamp at one depth; varied scale and horizontal reflection.
for i,x in enumerate(range(-20,690,39)):
    put(bg,asset([pine,*trees][i%3],rng.randrange(110,185),'#183139','#577f73',.92,i%2==0),x+rng.randrange(-8,9),251+rng.randrange(-12,10))
# Floor horizon behind all walkable terrain.
d=ImageDraw.Draw(bg)
d.polygon([(0,243),(90,231),(180,248),(271,236),(373,245),(480,228),(640,239),(640,320),(0,320)],fill='#243f43')
ruins=[kitprop('Ruins.png'),kitprop('Ruins-1.png'),kitprop('Ruins-2.png'),kitprop('Ruins-3.png')]
for i,(x,h) in enumerate([(58,80),(180,69),(328,98),(476,79),(615,88)]):
    put(bg,asset(ruins[i%4],h,'#283638','#9fa697',.9,i%2==1),x,270+rng.randrange(-5,5))
pillars=[kitprop('Pillar large 1.png'),kitprop('Pillar large 2.png')]
for i,(x,h) in enumerate([(114,104),(234,118),(394,132),(540,98)]):
    put(bg,asset(pillars[i%2],h,'#2b4240','#95a18b',.87),x,270)
for i,(x,h) in enumerate([(2,255),(150,225),(303,235),(485,249),(640,247)]):
    put(bg,asset(trees[i%2],h,'#122c2a','#426e4f',.88,i%2==0),x,286)
fern=kitprop('Fern large.png'); rock=kitprop('Rock medium 12.png')
for i in range(32):
    x=rng.randrange(640); y=rng.randrange(286,316)
    put(bg,asset(fern if i%3 else rock,rng.randrange(12,30),'#162a2c','#628459',.8,i%2==1),x,y)
# Deliberate soft atmospheric value band, not painted collision geometry.
d=ImageDraw.Draw(bg,'RGBA')
for i in range(35):
    x=rng.randrange(W);y=rng.randrange(20,220)
    d.rectangle((x,y,x+1,y+1),fill=(156,201,158,rng.randrange(35,90)))
bg=q(bg,224)
records={'side_background':write('side_background.png',bg,2)}
# Walkable stone with a single painted moss lip, not a repeating grass stack.
wall=retro_tex('wall_brick_stone_center.png') if k('Retro Textures Fantasy','wall_brick_stone_center.png') in ken.namelist() else retro_tex('wall_stone.png')
stone=tint(wall.resize((64,64),Image.Resampling.LANCZOS),'#24363b','#a5b3a5',.78)
grass=tint(retro_tex('floor_ground_grass.png').resize((64,64),Image.Resampling.LANCZOS),'#203c31','#85a26d',.8)
floor=stone.crop((0,0,64,32))
floor.alpha_composite(grass.crop((0,0,64,4)),(0,0))
dr=ImageDraw.Draw(floor);dr.line((0,0,63,0),fill='#b2c5a0',width=1)
# Small organic fringe at fixed baseline, no extra runtime lip.
for x in range(64):
    if rng.random()<.54:dr.line((x,3,x,3+rng.randrange(1,4)),fill=['#56754b','#3e6042','#71935b'][rng.randrange(3)])
records['floor']=write('floor.png',q(floor,80),2)
platform=floor.crop((0,0,64,20));records['platform']=write('platform.png',q(platform,80),2)
obs=asset(kitprop('Rock formation.png'),45,'#28373c','#9ba89a',.9)
records['obstacle']=write('obstacle.png',obs,2)
# Directly overhead ground MATERIAL only. No painted walls, props or cliffs.
tile=retro_tex('floor_stone_pattern_small.png')
tile=q(tint(tile.resize((64,64),Image.Resampling.LANCZOS),'#263b3b','#69827c',.9),48)
ground=Image.new('RGBA',(768,576))
for y in range(0,576,64):
    for x in range(0,768,64): ground.alpha_composite(tile,(x,y))
records['arena_background']=write('arena_background.png',ground)
records['arena_floor']=write('arena_floor.png',tile,2)
cover=q(tint(retro_tex('wall_stone.png').resize((64,64),Image.Resampling.LANCZOS),'#374c47','#aebcad',.83),48)
records['cover']=write('cover.png',cover,2)
# Edge, surround and hazard candidates, still require gameplay review.
records['rim']=write('rim.png',q(floor.crop((0,0,64,12)),64),2)
records['surround']=write('surround.png',q(tint(retro_tex('floor_ground_dirt.png').resize((64,64),Image.Resampling.LANCZOS),'#13282b','#40564e',.9),48),2)
records['hazard']=write('hazard.png',q(tint(retro_tex('floor_ground_water.png').resize((64,64),Image.Resampling.LANCZOS),'#16333f','#5b9e9a',.85),48),2)
# Loot icon palette harmonized in one consistent geometry. Original CC0 source
# sprites are cropped and resized; composites are explicitly marked adapted.
newpack='New Platformer Pack'
def item(name):
    im=source('kenney-main.zip',k(newpack,'Sprites/Tiles/'+name+'.png'))
    im=im.crop(im.getbbox()); im.thumbnail((22,22),Image.Resampling.NEAREST)
    a=Image.new('RGBA',(28,28));a.alpha_composite(im,((28-im.width)//2,(28-im.height)//2));return q(a,36)
for slot,name in [('collectible','coin_gold'),('loot_heart','heart'),('loot_gem','gem_green')]:
    records[slot]=write(slot+'.png',item(name))
# Use actual source equipment, not old PlayMint glyphs.
def prop_icon(name,rot=0):
    im=kitprop(name);im=im.rotate(rot,expand=True,resample=Image.Resampling.BICUBIC)
    im=im.crop(im.getbbox());im.thumbnail((22,22),Image.Resampling.LANCZOS)
    a=Image.new('RGBA',(28,28));a.alpha_composite(im,((28-im.width)//2,(28-im.height)//2));return q(a,48)
arrow=kitprop('Arrows.png').rotate(-90,expand=True,resample=Image.Resampling.BICUBIC)
arrow=arrow.crop(arrow.getbbox());arrow.thumbnail((44,14),Image.Resampling.LANCZOS)
records['projectile']=write('projectile.png',q(arrow,48),1)
# Shield from the actual medieval source pack; select a specific object.
shield=source('Partie 2.zip','medieval-kit/ShieldPointedClub-Metal-V-M-Grass800@2x.png')
shield=shield.crop(shield.getbbox());shield.thumbnail((22,22),Image.Resampling.LANCZOS)
a=Image.new('RGBA',(28,28));a.alpha_composite(shield,((28-shield.width)//2,(28-shield.height)//2));records['loot_shield']=write('loot_shield.png',q(a,48))
sword=source('Partie 2.zip','medieval-kit/Sword-Metal-V-M-Slate500@2x.png')
sword=sword.crop(sword.getbbox());sword.thumbnail((22,22),Image.Resampling.LANCZOS)
a=Image.new('RGBA',(28,28));a.alpha_composite(sword,((28-sword.width)//2,(28-sword.height)//2));records['loot_melee']=write('loot_melee.png',q(a,48))
def combine(base,second,placement):
    a=Image.new('RGBA',(28,28))
    for pos in placement:a.alpha_composite(base.resize((16,16),Image.Resampling.NEAREST),pos)
    return q(a,48)
gem=item('gem_green');coin=item('coin_gold')
records['loot_double']=write('loot_double.png',combine(coin,coin,[(0,3),(12,9)]))
mag=Image.new('RGBA',(28,28)); md=ImageDraw.Draw(mag);md.arc((4,5,23,24),0,180,fill='#203339',width=8);md.arc((4,4,23,23),0,180,fill='#a4b9ae',width=5);md.rectangle((4,5,9,13),fill='#b85555');md.rectangle((19,5,24,13),fill='#57a5a9');md.rectangle((5,5,8,7),fill='#e8a29a');md.rectangle((20,5,23,7),fill='#9fd3ce');records['loot_magnet']=write('loot_magnet.png',mag)
records['loot_triple']=write('loot_triple.png',combine(prop_icon('Arrows.png',-90),None,[(0,0),(7,6),(12,12)]))
records['loot_rapid']=write('loot_rapid.png',combine(prop_icon('Arrows.png',-90),None,[(0,2),(12,10)]))
records['loot_pierce']=write('loot_pierce.png',prop_icon('Arrows.png',-90))
manifest={'worldKey':'verdant-ruins-candidate-v1','family':'retro','status':'candidate-not-approved','notes':'Art composed from supplied library resources, except palette, layout, atmospheric decoration and the original magnet icon; loot identity and whole-world QA pending.','records':records,'sources':list(srcs.values())}
(out/'world-manifest.json').write_text(json.dumps(manifest,indent=2))
