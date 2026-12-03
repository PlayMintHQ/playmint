"""Bake original articulated arcade figures into bounded 2-D mobile atlases, offline."""
import argparse
import base64
import io
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

OUT = Path(__file__).resolve().parents[2] / 'public/assets/arcade-motion'
S = 104
TAU = math.tau
def v(x,y,z): return np.array([x,y,z],dtype=float)
# Model coordinates: forward, lateral, height. Each segment has its own joints.
class Figure:
    def __init__(self, bearing, arena):
        pitch = .52 if arena else .15
        self.axes = np.array([[math.cos(bearing),-math.sin(bearing),0],
            [pitch*math.sin(bearing),pitch*math.cos(bearing),-math.sqrt(1-pitch*pitch)],
            [math.sin(bearing),math.cos(bearing),pitch/math.sqrt(1-pitch*pitch)]])
        self.faces=[]
        self.light=v(-.48,-.72,.35) @ self.axes
        self.parts=[]
    def rings(self, points, radii, color, sides=8):
        pts=np.array(points)
        axis=pts[-1]-pts[0]
        axis/=np.linalg.norm(axis)
        ref=v(0,1,0) if abs(axis[1])<.9 else v(1,0,0)
        across=np.cross(ref,axis); across/=np.linalg.norm(across)
        other=np.cross(axis,across)
        angles=np.arange(sides)*TAU/sides+math.pi/sides
        verts=np.array([p+np.outer(np.cos(angles)*a,across)+np.outer(np.sin(angles)*b,other)
                        for p,(a,b) in zip(pts,radii)])
        faces=np.concatenate([np.stack([lo,np.roll(lo,-1,axis=0),np.roll(hi,-1,axis=0),hi],axis=1)
                              for lo,hi in zip(verts[:-1],verts[1:])])
        normals=np.cross(faces[:,1]-faces[:,0],faces[:,2]-faces[:,0])
        normals/=np.maximum(1e-8,np.linalg.norm(normals,axis=1)[:,None])
        visible=normals@self.axes[2] > 0
        material=np.array(list(bytes.fromhex(color)))
        for face,normal in zip(faces[visible],normals[visible]):
            pts=face@self.axes.T
            light=max(-.7,min(1,normal@self.light))
            shade=round(light*4)/4
            rgb=np.clip(material*(.77+.62*shade)+np.array([9,4,-6])*shade,0,255).astype(int)
            self.faces.append((pts[:,2].mean(),tuple(rgb),pts[:,:2]))
    def limb(self,a,b,width,color,wide=1):
        d=b-a
        self.rings([a,a+.16*d,a+.74*d,b],[(.3*width,.3*width), (width,width*wide),
                   (.83*width,.83*width*wide),(.12*width,.12*width)],color)
    def plate(self,p,rx,ry,h,color):
        self.rings([p+v(0,0,z*h) for z in [-.5,-.35,.17,.42,.5]],
                   [(rx*k,ry*k) for k in [.35,.96,1,.8,.18]],color)
    def image(self,arena):
        im=Image.new('RGBA',(S,S))
        draw=ImageDraw.Draw(im)
        for _,color,face in sorted(self.faces+self.parts,key=lambda f:f[0]):
            if isinstance(color,Image.Image):
                x,y = np.rint(face+[49,88 if arena else 91]).astype(int)
                im.alpha_composite(color,(x-color.width//2,y-color.height//2))
                continue
            xy=np.rint(face+[49,88 if arena else 91]).astype(int)
            draw.polygon([tuple(pt) for pt in xy],fill=color)
        rim=Image.new('RGBA',im.size,'#221b32')
        rim.putalpha(im.getchannel('A').filter(ImageFilter.MaxFilter(3)))
        rim.alpha_composite(im)
        return rim

QUEST={'idle':4,'walk':8,'run':8,'melee':8,'axe':8,'spear':8,'throw':6,'bow':6,'wand':6,'jump':5,'land':3,'hurt':3,'death':5}
ARENA={'idle':4,'run':8,'fire':4,'hurt':3,'death':5}
COLORS={'knight':('dbaa53','ae3647'),'swordsman':('965d4d','82425c'),'guard':('889ab0','384965'),
        'archer':('869957','56734c'),'operative':('54aeb7','454365'),'raider':('e6b353','59465b')}
def costume_parts(key_file):
    aes=AESGCM(key_file.read_bytes())
    # Polygon vertices measured on the trimmed saved figures at 170 px tall.
    cuts={
      'knight': ('quest','hero',[(14,24),(20,6),(26,0),(40,1),(50,14),(51,33),(40,40),(25,32)],[(24,39),(43,38),(53,47),(55,68),(39,77),(24,68)]),
      'swordsman': ('quest','chaser',[(40,1),(55,0),(67,6),(64,26),(56,35),(44,31)],[(42,31),(61,35),(70,53),(64,70),(37,73),(34,48)]),
      'archer': ('quest','ranged',[(26,18),(36,4),(50,0),(59,4),(51,29),(43,36),(29,31)],[(28,31),(45,32),(60,50),(56,70),(27,70),(19,49)]),
      'guard': ('quest','heavy',[(17,22),(16,7),(23,1),(36,0),(42,10),(44,28),(37,41),(21,34)],[(24,37),(39,37),(51,47),(47,71),(27,75),(19,62)]),
      'operative': ('arena','hero',[(19,13),(23,3),(37,0),(48,7),(50,17),(46,30),(38,33),(24,26)],[(18,32),(38,32),(51,44),(51,60),(18,63)]),
      'raider': ('arena','chaser',[(38,0),(52,0),(61,9),(59,26),(51,34),(39,26)],[(36,32),(58,29),(67,44),(59,64),(39,64),(31,48)])}
    parts={}
    for role,(mode,slot,*polys) in cuts.items():
        raw=(OUT.parent.parent/'art-trial'/f'{mode}.bin').read_bytes()
        pack=json.loads(aes.decrypt(raw[:12],raw[12:],None))
        file=pack['styles']['illustrated'][slot]['files'][-1]
        src=Image.open(io.BytesIO(base64.b64decode(file['data']))).convert('RGBA')
        src=src.crop((0,0,file['width'],file['height']));src=src.crop(src.getbbox())
        src=src.resize((round(src.width*170/src.height),170),Image.Resampling.LANCZOS)
        parts[role]=[]
        for poly,dims in zip(polys,[(24,24),(20,23)]):
            mask=Image.new('L',src.size);ImageDraw.Draw(mask).polygon(poly,fill=255)
            piece=Image.new('RGBA',src.size);piece.paste(src,mask=mask)
            parts[role].append(ImageOps.contain(piece.crop(piece.getbbox()),dims,Image.Resampling.LANCZOS))
    return parts

def figure(role,act,i,n,direction,parts):
    arena=role in ('operative','raider')
    metal,cloth=COLORS[role]
    gunmetal='424761'; gold='e8b972'; joint='474053'
    f=Figure(direction*TAU/8 if arena else .38,arena)
    t=i/n; cycle=math.sin(t*TAU)
    step=act in ('run','walk')
    swing=act in ('melee','spear','axe')
    launch=act in ('throw','bow','wand')
    hit=act in ('hurt','death')
    lean=3 if step else 0
    sink=0
    if act=='jump': sink=[-4,2,4,0,-3][i]
    if act=='land': sink=[-7,-4,-1][i]
    if hit: lean= -[3,9,6,9,13][i]; sink=-(i*6 if act=='death' else i*2)
    if swing: lean=[-2,-4,-5,2,8,7,5,1][i]
    if launch: lean=[-1,-3,-5,1,6,2][i]
    recoil=[0,-4,-2,0][i] if act=='fire' else 0
    z=31+sink+(1.6*math.cos(2*t*TAU) if step else .85*cycle if act=='idle' else 0)
    hip=v(0,0,z); chest=hip+v(lean+recoil,0,18)
    head=chest+v(1,0,15)
    for side in (-1,1):
        leg=cycle*side if step else .17*side
        stride=13 if act=='run' else 9
        ankle=v(stride*leg+3*side,side*4,4+(max(0,math.cos(t*TAU)*side)*9 if step else 0))
        if act=='jump': ankle+=v(3*side,0,6+(i in (1,2))*5)
        if swing or launch: ankle[0]+=side*(4+abs(lean)*.5)
        root=hip+v(0,side*4,0)
        mid=(root+ankle)/2+v(4+max(0,ankle[2]-4)*.7+max(0,31-z)*.33,0,0)
        f.limb(root,mid,4.7,cloth); f.plate(mid,4,4,7,metal)
        f.limb(mid,ankle,3.8,metal); f.plate(ankle+v(2,0,0),6,3.7,6,gunmetal)
    f.plate(hip,6,8,12,cloth)
    f.plate(hip+v(0,0,4),6.8,8.6,4,'784d42')
    f.plate(hip+v(5.5,0,4),2,3,4,gold)
    f.rings([hip+v(lean*a,0,h) for a,h in [(0,5),(.35,11),(1,19),(1,23)]],
            [(5,6),(7,8),(8,11),(4,7)],metal)
    f.plate(chest+v(5,0,-1),4.3,7,9,metal)
    # Separate back equipment and overlapping cloth panels trail the gait.
    if arena:
        f.plate(chest+v(-7,0,-2),4,7,18,gunmetal)
        f.plate(chest+v(-10,0,2),1.6,5,3,'79d7dc')
    else:
        for side in (-1,1):
            start=chest+v(-4,side*5,2)
            tail=hip+v(-9-(5 if step else 0)+3*cycle,side*7,-10+2*cycle*side)
            f.limb(start,tail,5,cloth,1.3)
    # Visor is a separate forward-facing volume; rear views see the helmet shell.
    f.plate(head,8.2,8.7,18,metal)
    f.plate(head+v(5.5,0,0),4.4,8.4,7,joint)
    f.plate(head+v(8,0,.7),2.1,7.3,2,'a4f5f2' if arena else 'ffd798')
    f.plate(head+v(-1,0,7),6,4,4,metal if arena else gold)
    f.plate(chest+v(0,0,5),5.2,6,4,cloth)
    for side in (-1,1):
        shoulder=chest+v(0,side*8,0)
        if arena:
            hand=chest+v((13 if side==1 else 21)+recoil,side*3,-6+(2 if act=='fire' and i==1 else 0))
        elif swing and side==1:
            hand=chest+v([-1,-5,-3,10,19,17,14,9][i],7,[0,8,12,7,-4,-7,-9,-5][i])
        elif launch:
            hand=chest+v(([-2,-6,-8,6,18,12] if side==1 else [9,11,14,13,9,7])[i],side*6,[0,4,7,4,1,-2][i])
        else: hand=chest+v(7-(cycle*side*9 if step else 0),side*8,-13+(3*cycle*side if step else 0))
        elbow=(shoulder+hand)/2+v(-4,side*2,-6)
        f.limb(shoulder,elbow,4,cloth)
        f.plate(shoulder,5.7,5.6,9,metal)
        f.plate(shoulder-v(0,0,2),5.7,5.6,2.4,gold if not arena else gunmetal)
        f.limb(elbow,hand,3.5,metal);f.plate(hand,3.6,3.4,5,joint)
        if side!=1: continue
        if role=='raider':
            tip=hand+v(13 if act=='fire' else 5,0,-12 if act=='fire' else -18)
            f.limb(hand,tip,2.1,'ffaf47')
        elif arena:
            stock=hand+v(-6,0,1); end=hand+v(22,0,3)
            f.limb(stock,end,3,gunmetal);f.limb(stock+v(5,0,2),end-v(3,0,-1),2.3,metal)
            f.limb(end-v(5,0,0),end+v(2,0,0),1.7,'97aabc')
            if act=='fire' and i==0: f.limb(end,end+v(9,0,1),2.7,'ffe5a0')
        elif act=='bow' or role=='archer':
            a=hand+v(-3,0,12); b=hand+v(-4,0,-13)
            f.limb(a,hand+v(4,0,0),1.6,gold);f.limb(hand+v(4,0,0),b,1.6,gold)
            f.limb(a,b,.55,'ede1c7')
        elif act=='wand':
            tip=hand+v(8,0,16);f.limb(hand,tip,1.5,gold);f.plate(tip,3,3,6,'94d7ef')
        elif act!='throw':
            angle=[1.0,1.7,2.3,1.2,.1,-.28,-.45,.24][i] if swing else .92
            axis=v(math.cos(angle),0,math.sin(angle))
            tip=hand+axis*(32 if act=='spear' else 25)
            f.limb(hand,tip,1.4 if act=='spear' else 2.4,'dbe4e6')
            f.limb(hand-axis*3,hand+axis*4,1.8,gold)
            if act=='axe': f.plate(tip-v(2,0,2),5,2,9,'b6c4d2')
            if role=='guard': f.plate(chest+v(5,10,-8),5,3,24,'98a6ba')
    # Paint the identity-bearing details over their articulated attachment points.
    # On a rear view the model's back plate and helmet remain visible.
    forward=not arena or direction in (0,1,2,3,4)
    for pic,point in zip(parts[role],[head,chest-v(0,0,3)]):
        if forward:
            pos=f.axes @ point
            img=pic.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if arena and direction in (3,4) else pic
            f.parts.append((pos[2]+8,img,pos[:2]))
    return f.image(arena)

def bake(parts):
    manifest={}
    for role in COLORS:
        arena=role in ('operative','raider')
        clips=ARENA if arena else QUEST
        frames=[]; info={}
        for name,count in clips.items():
            info[name]=[len(frames),count]
            for d in range(8 if arena else 1):
                frames.extend(figure(role,name,i,count,d,parts) for i in range(count))
        atlas=Image.new('RGBA',(S*12,S*math.ceil(len(frames)/12)))
        for i,frame in enumerate(frames): atlas.paste(frame,(S*(i%12),S*(i//12)))
        atlas.save(OUT/(role+'.png'),optimize=True)
        if role in ('knight','operative'):
            frames[0].save(OUT/(role+'-idle.png'))
        manifest[role]=dict(size=S,directions=8 if arena else 1,clips=info)
    (OUT.parents[2]/'src/game/visualQuality/arcadeClips.js').write_text('export default '+json.dumps(manifest,indent=2)+';\n')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--key-file',type=Path,required=True)
    bake(costume_parts(parser.parse_args().key_file))
