#!/usr/bin/env python3
"""Offline candidate actor sheets. Run against licensed ZIP archives.
Technical clipping and distinct-frame checks are not artistic or gameplay approval.
Usage: python build_retro_actor_candidates.py ARCHIVE_DIRECTORY OUTPUT_DIRECTORY
"""
import sys, io, json, zipfile, posixpath, hashlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
import catalog_actor_factory as af

def read_prop(archive,member):
    with zipfile.ZipFile(archive) as a:
        d=json.loads(a.read(member)); folder=posixpath.dirname(member)
        b=a.read(folder+'/'+d['buffers'][0]['uri'])
        tex=np.asarray(Image.open(io.BytesIO(a.read(folder+'/'+d['images'][0]['uri']))).convert('RGBA'))
    return d,b,tex

MODELS={'quest-player': ('KayKit_Adventurers_2.0_FREE.zip', 'KayKit_Adventurers_2.0_FREE/Characters/gltf/Knight.glb', 'KayKit_Adventurers_2.0_FREE/Assets/gltf/sword_1handed.gltf', 'side'), 'quest-enemy': ('KayKit_Skeletons_1.1_FREE.zip', 'KayKit_Skeletons_1.1_FREE/characters/gltf/Skeleton_Warrior.glb', 'KayKit_Skeletons_1.1_FREE/assets/gltf/Skeleton_Blade.gltf', 'side'), 'quest-boss': ('KayKit_Skeletons_1.1_FREE.zip', 'KayKit_Skeletons_1.1_FREE/characters/gltf/Skeleton_Mage.glb', 'KayKit_Skeletons_1.1_FREE/assets/gltf/Skeleton_Staff.gltf', 'side'), 'arena-player': ('KayKit_Adventurers_2.0_FREE.zip', 'KayKit_Adventurers_2.0_FREE/Characters/gltf/Ranger.glb', 'KayKit_Adventurers_2.0_FREE/Assets/gltf/crossbow_1handed.gltf', 'topdown'), 'arena-enemy': ('KayKit_Skeletons_1.1_FREE.zip', 'KayKit_Skeletons_1.1_FREE/characters/gltf/Skeleton_Rogue.glb', 'KayKit_Skeletons_1.1_FREE/assets/gltf/Skeleton_Crossbow.gltf', 'topdown'), 'arena-boss': ('KayKit_Skeletons_1.1_FREE.zip', 'KayKit_Skeletons_1.1_FREE/characters/gltf/Skeleton_Mage.glb', 'KayKit_Skeletons_1.1_FREE/assets/gltf/Skeleton_Staff.gltf', 'topdown')}

def model_frames(key):
    archive,model,prop,view=models[key]
    doc,buf=af.read_glb(archive,model)
    zz=zipfile.ZipFile(archive)
    movement=next(n for n in zz.namelist() if n.endswith('Rig_Medium_MovementBasic.glb'))
    general=next(n for n in zz.namelist() if n.endswith('Rig_Medium_General.glb'))
    move,mbuf=af.read_glb(archive,movement);general_doc,g_buf=af.read_glb(archive,general)
    tex=af.texture(doc,buf)
    pd,pb,pt=read_prop(archive,prop)
    pparts=[]
    pw=af.worlds(pd)
    for i,n in enumerate(pd['nodes']):
      if 'mesh' not in n:continue
      for pr in pd['meshes'][n['mesh']]['primitives']:
        attrs=pr['attributes'];pos=af.acc(pd,pb,attrs['POSITION'])
        vertices=(np.concatenate([pos*.6,np.ones((len(pos),1))],axis=1)@pw[i].T)
        pparts.append((vertices,af.acc(pd,pb,attrs['TEXCOORD_0']),af.acc(pd,pb,pr['indices']).reshape(-1,3),pt))
    hs=next(i for i,n in enumerate(doc['nodes']) if n['name']=='handslot.r')
    clip_defs=[('run','Running_A',move,mbuf,6,False,movement),('idle','Idle_A',general_doc,g_buf,3,False,general),
               ('jump','Jump_Full_Short',move,mbuf,3,False,movement),
               ('attack','Sword_Attack' if view=='side' and key!='quest-ranged' else 'Pistol_Shoot',u,ub,4,True,u_member),
               ('walk','Walking_A',move,mbuf,3,False,movement),('hurt','Hit_A',general_doc,g_buf,3,False,general),
               ('death','Death_A',general_doc,g_buf,4,False,general)]
    images=[];clips={};sources=[]
    for state,clip,a,ab,count,retarget,member in clip_defs:
      inds=[]
      end=af.duration(a,ab,clip)
      for t in np.arange(count)*end/count:
        o=af.animation_overrides(a,ab,clip,float(t))
        w=af.retarget_worlds(doc,a,af.worlds(a,o)) if retarget else af.worlds(doc,o)
        parts=af.posed_worlds(doc,buf,w)
        for v,uv,idx,texture in pparts:parts.append(((v@w[hs].T)[:,:3],uv,idx,texture))
        # The gameplay engine owns root displacement. Remove horizontal root motion
        # while preserving bone pose, vertical motion and the original source action.
        hip=next(i for i,n in enumerate(doc['nodes']) if n['name']=='hips')
        offset=np.array([w[hip][0,3],0,w[hip][2,3]])
        parts=[(v-offset,*rest) for v,*rest in parts]
        img=af.render(parts,tex,size=400,scale=48 if view=='side' else 62,angle=-70 if view=='side' else -90,elevation=9 if view=='side' else 90,center=330 if view=='side' else 200)
        bx=img.getbbox()
        if not bx or bx[0]<=1 or bx[1]<=1 or bx[2]>=399 or bx[3]>=399: raise ValueError(f'{key}: {state} clipped {bx}')
        inds.append(len(images));images.append(img)
      clips[state]=inds
      sources.append({'state':state,'archive':Path(u1 if retarget else archive).name,'member':member,'clip':clip,'retargeted':retarget})
    # Stable camera anchor (projected world origin at x=200), fixed foot
    # baseline and envelope across all poses. Retain the full death silhouette.
    boxes=[i.getbbox() for i in images]
    x0=min(b[0] for b in boxes); y0=min(b[1] for b in boxes)
    x1=max(b[2] for b in boxes); y1=max(b[3] for b in boxes)
    if view=='side':
      cx=200; foot=max(y1,330)+3
      ch=foot-y0+3
      cw=2*max(cx-x0,x1-cx)+8
      cropbox=(cx-cw//2,foot-ch,cx+(cw+1)//2,foot)
      fh=96;fw=max(16,int(np.ceil(cw*fh/ch/4))*4)
    else:
      cx=cy=200
      half=max(cx-x0,x1-cx,cy-y0,y1-cy)+4
      cropbox=(cx-half,cy-half,cx+half,cy+half)
      fw=fh=96
    pixels=[]
    for img in images:
      crop=img.crop(cropbox).resize((fw,fh),Image.Resampling.NEAREST)
      a=crop.getchannel('A'); expanded=a.filter(ImageFilter.MaxFilter(3))
      outline=Image.new('RGBA',(fw,fh),(20,27,34,0));outline.putalpha(expanded);outline.alpha_composite(crop)
      final=outline.quantize(colors=64,method=Image.Quantize.FASTOCTREE).convert('RGBA')
      bb=final.getbbox()
      if not bb or bb[0]<=0 or bb[1]<=0 or bb[2]>=fw or bb[3]>=fh:
        raise ValueError(f'{key}: final sprite clipped {bb} / {fw}x{fh}')
      pixels.append(final)
    distinct={state:len({hashlib.sha256(pixels[i].tobytes()).hexdigest() for i in indices}) for state,indices in clips.items()}
    for state,n in distinct.items():
      if n<(1 if state=='idle' else 2):raise ValueError(f'{key}: insufficient motion {state} {n}')
    cols=7;rows=(len(pixels)+cols-1)//cols
    sheet=Image.new('RGBA',(fw*cols,fh*rows))
    for i,im in enumerate(pixels):sheet.alpha_composite(im,((i%cols)*fw,(i//cols)*fh))
    sheet.save(folder/f'{key}-retro.png',optimize=True)
    return dict(key=key,path=f'{key}-retro.png',view=view,modelArchive=Path(archive).name,modelMember=model,propMember=prop,
                clips=clips,distinctFrames=distinct,sourceAnimations=sources,frameWidth=fw,frameHeight=fh,cols=cols,rows=rows,
                runFrameCount=len(clips['run']),idleFrameIndex=clips['idle'][0],jumpFrameIndex=clips['jump'][1],attackFrameIndex=clips['attack'][1],hurtFrameIndex=clips['hurt'][1],
                artReview='pending',gameplayReview='pending')


if __name__=='__main__':
    MODELS.update({
      'quest-chaser':('KayKit_Skeletons_1.1_FREE.zip','KayKit_Skeletons_1.1_FREE/characters/gltf/Skeleton_Minion.glb','KayKit_Skeletons_1.1_FREE/assets/gltf/Skeleton_Blade.gltf','side'),
      'quest-ranged':('KayKit_Skeletons_1.1_FREE.zip','KayKit_Skeletons_1.1_FREE/characters/gltf/Skeleton_Rogue.glb','KayKit_Skeletons_1.1_FREE/assets/gltf/Skeleton_Crossbow.gltf','side')
    })
    root=Path(sys.argv[1]); folder=Path(sys.argv[2]); folder.mkdir(parents=True,exist_ok=True)
    u1=str(root/'Universal Animation Library[Standard].zip')
    u_member='Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
    u,ub=af.read_glb(u1,u_member)
    models={k:(str(root/archive),model,prop,view) for k,(archive,model,prop,view) in MODELS.items()}
    records=[model_frames(key) for key in models if key in ('quest-chaser','quest-ranged')]
    (folder/'manifest.json').write_text(json.dumps(records,indent=2))
