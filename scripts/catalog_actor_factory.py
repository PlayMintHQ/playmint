#!/usr/bin/env python3
"""Offline KayKit Rig_Medium / UAL1 GLB -> orthographic RGBA animation candidates.
Requires numpy, scipy, Pillow. This is a technical candidate renderer, not an
artistic approval. Supports native rig and explicit UAL1 rotation retargeting.
"""
import argparse, io, json, math, struct, zipfile, hashlib
import numpy as np
from scipy.spatial.transform import Rotation, Slerp
from PIL import Image

def read_glb(archive, member):
    with zipfile.ZipFile(archive) as z:
        data=z.read(member)
    magic,version,total=struct.unpack_from("<4sII",data)
    if magic!=b"glTF" or version!=2 or total!=len(data):
        raise ValueError("Invalid GLB 2.0")
    size,kind=struct.unpack_from("<II",data,12)
    if kind!=0x4e4f534a: raise ValueError("Missing JSON chunk")
    d=json.loads(data[20:20+size])
    length,kind=struct.unpack_from("<II",data,20+size)
    if kind!=0x004e4942: raise ValueError("Missing BIN chunk")
    return d,data[28+size:28+size+length]

def acc(d,b,i):
 a=d['accessors'][i];v=d['bufferViews'][a['bufferView']]; dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1',5122:'<i2'}[a['componentType']]); k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
 start=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',k*dt.itemsize)
 x=np.ndarray((a['count'],k),dtype=dt,buffer=b,offset=start,strides=(stride,dt.itemsize)).copy()
 if a.get('normalized') and dt.kind in 'ui':x=x/np.iinfo(dt).max
 return x

def node_local(n,override):
 t=override.get('translation',n.get('translation',[0,0,0]))
 r=override.get('rotation',n.get('rotation',[0,0,0,1]))
 s=override.get('scale',n.get('scale',[1,1,1]))
 m=np.eye(4);m[:3,:3]=Rotation.from_quat(r).as_matrix()@np.diag(s);m[:3,3]=t
 if 'matrix' in n and not override: return np.array(n['matrix']).reshape(4,4).T
 return m

def texture(d,b):
 v=d['bufferViews'][d['images'][0]['bufferView']];s=v.get('byteOffset',0);return np.asarray(Image.open(io.BytesIO(b[s:s+v['byteLength']])).convert('RGBA'))

def render(parts,tex,size=128,scale=49,angle=70,elevation=9,center=None):
 # orthographic camera, y is up. slight frontal angle.
 az=math.radians(angle);el=math.radians(elevation)
 toward=np.array([math.sin(az)*math.cos(el),math.sin(el),math.cos(az)*math.cos(el)])
 right=np.array([math.cos(az),0,-math.sin(az)])
 up=np.cross(toward,right)
 img=np.zeros((size,size,4),np.uint8);depth=np.full((size,size),-np.inf)
 for part in parts:
  v,uv,idx=part[:3]; tex2=part[3] if len(part)>3 else tex
  scr=np.stack([size/2+v@right*scale,(size-12 if center is None else center)-v@up*scale,v@toward],axis=1)
  for tri in idx:
   q=scr[tri];x0,y0=np.maximum(np.floor(q[:,:2].min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(q[:,:2].max(0)).astype(int),size-1)
   if x1<x0 or y1<y0:continue
   x,y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
   (ax,ay),(bx,by),(cx,cy)=q[:,:2];den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
   if abs(den)<1e-8:continue
   u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/den;w=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/den;z=1-u-w
   dep=u*q[0,2]+w*q[1,2]+z*q[2,2]; old=depth[y0:y1+1,x0:x1+1]
   mask=(u>=0)&(w>=0)&(z>=0)&(dep>old)
   if not mask.any():continue
   coords=u[mask,None]*uv[tri[0]]+w[mask,None]*uv[tri[1]]+z[mask,None]*uv[tri[2]]
   px=np.clip((coords[:,0]*tex2.shape[1]).astype(int),0,tex2.shape[1]-1);py=np.clip((coords[:,1]*tex2.shape[0]).astype(int),0,tex2.shape[0]-1)
   colors=tex2[py,px].copy()
   # modest directional light
   normal=np.cross(v[tri[1]]-v[tri[0]],v[tri[2]]-v[tri[0]]);norm=np.linalg.norm(normal)
   light=.70+.30*abs(np.dot(normal/(norm or 1),np.array([.35,.86,.37])))
   colors[:,:3]=(colors[:,:3]*light).astype('uint8')
   old[mask]=dep[mask];img[y0:y1+1,x0:x1+1][mask]=colors
 return Image.fromarray(img)

def duration(a,ab,name):
 c=next(x for x in a['animations'] if x['name']==name)
 return max(float(acc(a,ab,s['input']).max()) for s in c['samplers'])


# Rest-pose global rotation retargeting. The two library rigs are explicit, not
# a generic humanoid mapper; translation/root motion is deliberately disabled.
BONE_MAP={'hips':'pelvis','spine':'spine_01','chest':'spine_03','head':'Head',
          **{f'{t}.{s}':f'{v}_{s}' for s in ['l','r'] for t,v in [
          ('upperarm','upperarm'),('lowerarm','lowerarm'),('hand','hand'),
          ('upperleg','thigh'),('lowerleg','calf'),('foot','foot'),('toes','ball')]}}

def worlds(doc,override=None):
    override=override or {}; result={}
    def visit(i,p):
        n=doc['nodes'][i]; m=p@node_local(n,override.get(n['name'],{})); result[i]=m
        for c in n.get('children',[]):visit(c,m)
    for i in doc['scenes'][doc.get('scene',0)]['nodes']:visit(i,np.eye(4))
    return result

def animation_overrides(a,ab,clip,t):
    result={}; anim=next(x for x in a['animations'] if x['name']==clip)
    for ch in anim['channels']:
        s=anim['samplers'][ch['sampler']]
        interpolation=s.get('interpolation','LINEAR')
        if interpolation not in ('LINEAR','STEP'):raise ValueError('Unsupported interpolation')
        ts=acc(a,ab,s['input']).ravel();vs=acc(a,ab,s['output']);path=ch['target']['path'];node=a['nodes'][ch['target']['node']]['name']
        if path not in ('rotation','translation','scale'):raise ValueError('Unsupported channel')
        i=int(np.clip(np.searchsorted(ts,t,side='right')-1,0,len(ts)-1));j=min(i+1,len(ts)-1)
        alpha=0 if i==j else float(np.clip((t-ts[i])/(ts[j]-ts[i]),0,1))
        if interpolation=='STEP' or i==j: val=vs[i]
        elif path=='rotation': val=Slerp([0,1],Rotation.from_quat(vs[[i,j]]))([alpha]).as_quat()[0]
        else: val=vs[i]*(1-alpha)+vs[j]*alpha
        result.setdefault(node,{})[path]=val
    return result

def retarget_worlds(target,source,source_worlds):
    src_names={n['name']:i for i,n in enumerate(source['nodes'])}
    target_names={n['name'] for n in target['nodes']}
    if not set(BONE_MAP.values())<=src_names.keys() or not set(BONE_MAP)<=target_names:
        raise ValueError('Unsupported rig mapping')
    tw,sw=worlds(target),worlds(source); result={}
    def visit(i,p):
        n=target['nodes'][i]; name=n['name']; m=p@node_local(n,{})
        if name in BONE_MAP:
            si=src_names[BONE_MAP[name]]
            r=Rotation.from_matrix(source_worlds[si][:3,:3])*Rotation.from_matrix(sw[si][:3,:3]).inv()*Rotation.from_matrix(tw[i][:3,:3])
            m[:3,:3]=r.as_matrix()
        result[i]=m
        for c in n.get('children',[]):visit(c,m)
    for i in target['scenes'][target.get('scene',0)]['nodes']:visit(i,np.eye(4))
    return result

def posed_worlds(doc,buf,w):
    if len(doc.get('skins',[]))!=1 or len(doc.get('images',[]))!=1:
        raise ValueError('Expected one skin and one texture')
    skin=doc['skins'][0];ib=acc(doc,buf,skin['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
    mat=np.array([w[j] for j in skin['joints']])@ib
    out=[]
    for i,n in enumerate(doc['nodes']):
        if 'mesh' not in n:continue
        for pr in doc['meshes'][n['mesh']]['primitives']:
            a=pr['attributes'];pos=acc(doc,buf,a['POSITION']);v=np.concatenate([pos,np.ones((len(pos),1))],axis=1)
            if 'WEIGHTS_0'in a:
                weights=acc(doc,buf,a['WEIGHTS_0']);joints=acc(doc,buf,a['JOINTS_0'])
                verts=(np.einsum('nkij,nj->nki',mat[joints],v)*weights[:,:,None]).sum(1)[:,:3]
            else: verts=(v@w[i].T)[:,:3]
            uv=acc(doc,buf,a['TEXCOORD_0']);idx=acc(doc,buf,pr['indices']).reshape(-1,3)
            out.append((verts,uv,idx))
    return out

def make_clip(model_archive,model_member,animation_archive,animation_member,clip,output,view='side',retarget=False,frames=6):
    if view not in ('side','topdown') or not 3<=frames<=16:raise ValueError('Invalid view/frame count')
    d,b=read_glb(model_archive,model_member);a,ab=read_glb(animation_archive,animation_member)
    model_names={n['name'] for n in d['nodes']}
    animated={a['nodes'][ch['target']['node']]['name'] for x in a['animations'] if x['name']==clip for ch in x['channels']}
    if not animated or (not retarget and not animated<=model_names):raise ValueError('Incompatible native rig')
    tex=texture(d,b); result=[]; end=duration(a,ab,clip)
    if not np.isfinite(end) or end<=0:raise ValueError('Empty animation')
    for t in np.arange(frames)*end/frames:
        overrides=animation_overrides(a,ab,clip,float(t))
        w=retarget_worlds(d,a,worlds(a,overrides)) if retarget else worlds(d,overrides)
        parts=posed_worlds(d,b,w)
        im=render(parts,tex,size=160,scale=50,angle=70 if view=='side' else 90,
                  elevation=9 if view=='side' else 90,center=None if view=='side' else 80).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        box=im.getbbox()
        if not box or box[0]<2 or box[1]<2 or box[2]>158 or box[3]>158:raise ValueError('Empty or clipped frame')
        result.append(im)
    unique=len({hashlib.sha256(im.tobytes()).hexdigest() for im in result})
    if unique<3:raise ValueError('Insufficient distinct animation frames')
    sheet=Image.new('RGBA',(160*frames,160))
    for i,im in enumerate(result):sheet.alpha_composite(im,(160*i,0))
    sheet.save(output)
    return dict(modelArchive=str(model_archive).split('/')[-1],modelMember=model_member,
                animationArchive=str(animation_archive).split('/')[-1],animationMember=animation_member,
                clip=clip,frameWidth=160,frameHeight=160,frameCount=frames,distinctFrames=unique,
                perspective=view,retargeted=retarget,technicalQA='nonempty-distinct-unclipped',
                artReview='pending',gameplayReview='pending')

if __name__=='__main__':
    p=argparse.ArgumentParser(description='PlayMint: KayKit native or UAL1 retargeted RGBA animation candidates')
    for k in ['model_archive','model_member','animation_archive','animation_member','clip','output']:p.add_argument(k)
    p.add_argument('--view',choices=['side','topdown'],default='side')
    p.add_argument('--retarget',action='store_true');p.add_argument('--frames',type=int,default=6)
    a=p.parse_args()
    print(json.dumps(make_clip(a.model_archive,a.model_member,a.animation_archive,a.animation_member,a.clip,a.output,a.view,a.retarget,a.frames),indent=2))
