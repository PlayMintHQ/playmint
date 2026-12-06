#!/usr/bin/env python3
"""Native UAL mannequin animation -> true overhead robot-style sprites.
Kenney weapon sprites follow the actual animated right wrist. Candidate art only.
Usage: python build_catalog_arena_actors.py ARCHIVE_DIR OUTPUT_DIR
"""
import sys,json,hashlib,zipfile,io,math
from pathlib import Path
import numpy as np
import cv2
from PIL import Image,ImageFilter,ImageOps
import catalog_actor_factory as af

root=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
archive=root/'Universal Animation Library[Standard].zip'
member='Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
doc,buf=af.read_glb(archive,member)
skin=doc['skins'][0]
ib=af.acc(doc,buf,skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
names={n['name']:i for i,n in enumerate(doc['nodes'])}
mesh=[]
for node in doc['nodes']:
    if 'mesh' not in node:continue
    for pr in doc['meshes'][node['mesh']]['primitives']:
        attrs=pr['attributes'];p=af.acc(doc,buf,attrs['POSITION'])
        mesh.append((np.concatenate([p,np.ones((len(p),1))],axis=1),
          af.acc(doc,buf,attrs['WEIGHTS_0']),af.acc(doc,buf,attrs['JOINTS_0']),
          af.acc(doc,buf,pr['indices']).reshape(-1,3),pr.get('material',0)))
ken=zipfile.ZipFile(root/'kenney-main.zip')
srcroot='kenney-main/2d/Topdown Shooter/'
actors={
 'arena-player':((107,170,174),(40,74,89),(221,233,200),'weapon_gun.png',1.0),
 'arena-enemy':((176,107,83),(70,43,48),(237,173,104),None,1.0),
 'arena-ranged':((115,137,156),(39,53,81),(231,159,107),'weapon_silencer.png',1.0),
 'arena-heavy':((139,121,152),(62,46,71),(236,191,105),None,1.16),
 'arena-boss':((171,148,104),(69,52,48),(242,111,85),'weapon_machine.png',1.32),
}
clips=[('run','Jog_Fwd_Loop',6),('idle','Pistol_Idle_Loop',3),('attack','Pistol_Shoot',4),('walk','Walk_Loop',3),('hurt','Hit_Chest',3),('death','Death01',4)]
def posed(t,clip):
    w=af.worlds(doc,af.animation_overrides(doc,buf,clip,t));mat=np.array([w[j] for j in skin['joints']])@ib
    hip=w[names['pelvis']][:3,3];offset=np.array([hip[0],0,hip[2]])
    parts=[]
    for v,weights,joints,idx,mat_id in mesh:
        p=(np.einsum('nkij,nj->nki',mat[joints],v)*weights[:,:,None]).sum(1)[:,:3]-offset
        parts.append((p,idx,mat_id))
    return parts,w[names['hand_r']][:3,3]-offset,w[names['lowerarm_r']][:3,3]-offset

def overhead(parts,colors,scale=60,size=192):
    # Top-down orthographic plane, forward +Z faces screen right. Painter
    # sorting by triangle mean height is adequate for these dense small faces;
    # depth ordering is explicitly a candidate rasterizer, not a QA stamp.
    polys=[];depths=[];cols=[]
    for v,idx,mat_id in parts:
        tri=v[idx];norm=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
        norm/=np.maximum(1e-8,np.linalg.norm(norm,axis=1,keepdims=True))
        light=.57+.43*np.abs(norm@np.array([.38,.88,.27]))
        base=np.repeat(np.array(colors[mat_id],float)[None,:],len(tri),axis=0)
        # Recolor helmet panels on the actual model, not an added placeholder.
        if mat_id==0:
            head=(tri.mean(1)[:,1]>1.57)
            base[head]=colors[2]
        c=np.clip(base*light[:,None],0,255).astype(np.uint8)
        xy=np.stack([size/2+tri[:,:,2]*scale,size/2+tri[:,:,0]*scale],axis=2).round().astype(np.int32)
        polys.extend(xy);depths.extend(tri[:,:,1].mean(1));cols.extend(c)
    canvas=np.zeros((size,size,4),np.uint8)
    for i in np.argsort(depths):
        cv2.fillConvexPoly(canvas,polys[i],tuple(int(n) for n in cols[i])+(255,))
    return Image.fromarray(canvas)
def pose_data(melee):
 pose_cache=[];clip_indices={};sources=[]
 for state,clip,count in clips:
    if melee and state=='attack':clip='Punch_Cross'
    if melee and state=='idle':clip='Idle_Loop'
    end=af.duration(doc,buf,clip);inds=[]
    # Death includes terminal pose instead of looping back to idle.
    times=np.linspace(0,end,count,endpoint=(state=='death'))
    for t in times:
        inds.append(len(pose_cache));pose_cache.append((state,*posed(float(t),clip)))
    clip_indices[state]=inds
    sources.append({'state':state,'archive':archive.name,'member':member,'clip':clip,'retargeted':False})
 return pose_cache,clip_indices,sources
melee_data=pose_data(True);ranged_data=pose_data(False)
records=[]
for key,(*colors,prop,body_scale) in actors.items():
    pose_cache,clip_indices,sources=melee_data if prop is None else ranged_data
    weapon=None
    if prop:
        raw=ken.read(srcroot+prop)
        weapon=Image.open(io.BytesIO(raw)).convert('RGBA')
        weapon=weapon.crop(weapon.getbbox())
        if weapon.width<weapon.height:weapon=weapon.rotate(90,expand=True)
    imgs=[];scale=65
    for state,parts,wrist,forearm in pose_cache:
        if body_scale!=1:
            parts=[(v*body_scale,idx,mat_id) for v,idx,mat_id in parts]
            wrist=wrist*body_scale;forearm=forearm*body_scale
        im=overhead(parts,colors,scale=scale)
        if weapon is not None and state!='death':
            direction=wrist-forearm
            angle=math.degrees(math.atan2(direction[0],direction[2]))
            propim=weapon.copy();propim.thumbnail((31 if key in ['arena-heavy','arena-boss'] else 23,16),Image.Resampling.NEAREST)
            propim=propim.rotate(-angle,expand=True,resample=Image.Resampling.NEAREST)
            cx=96+wrist[2]*scale+math.cos(math.radians(angle))*7
            cy=96+wrist[0]*scale+math.sin(math.radians(angle))*7
            im.alpha_composite(propim,(round(cx-propim.width/2),round(cy-propim.height/2)))
        imgs.append(im)
    boxes=[im.getbbox() for im in imgs]
    half=max(max(96-b[0],b[2]-96,96-b[1],b[3]-96) for b in boxes)+5
    cropbox=(96-half,96-half,96+half,96+half)
    frames=[]
    for im in imgs:
        crop=im.crop(cropbox).resize((96,96),Image.Resampling.NEAREST)
        alpha=crop.getchannel('A');outline=Image.new('RGBA',(96,96),(17,26,34,0));outline.putalpha(alpha.filter(ImageFilter.MaxFilter(3)));outline.alpha_composite(crop)
        final=outline.quantize(colors=80,method=Image.Quantize.FASTOCTREE).convert('RGBA')
        bb=final.getbbox()
        if not bb or bb[0]<=0 or bb[1]<=0 or bb[2]>=96 or bb[3]>=96:raise ValueError(f'{key} clipped {bb}')
        frames.append(final)
    distinct={state:len({hashlib.sha256(frames[i].tobytes()).hexdigest() for i in ids}) for state,ids in clip_indices.items()}
    if not all(n>=2 for n in distinct.values()):raise ValueError(f'{key} frozen action {distinct}')
    sheet=Image.new('RGBA',(96*6,96*4))
    for i,im in enumerate(frames):sheet.alpha_composite(im,((i%6)*96,(i//6)*96))
    path=key+'-retro.png';sheet.save(out/path,optimize=True)
    records.append({'key':key,'path':path,'view':'topdown','modelArchive':archive.name,'modelMember':member,'propMember':srcroot+prop if prop else None,'propArchive':'kenney-main.zip' if prop else None,'clips':clip_indices,'distinctFrames':distinct,'sourceAnimations':sources,'frameWidth':96,'frameHeight':96,'cols':6,'rows':4,'runFrameCount':6,'idleFrameIndex':clip_indices['idle'][0],'attackFrameIndex':clip_indices['attack'][1],'hurtFrameIndex':clip_indices['hurt'][1],'artReview':'pending','gameplayReview':'pending','technicalQA':'nonempty-unclipped-distinct'})
(out/'manifest.json').write_text(json.dumps(records,indent=2))
