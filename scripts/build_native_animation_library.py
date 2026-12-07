#!/usr/bin/env python3
"""Build original native animation candidates from verified source sheets.
No generated poses or invented motion; ambiguous slicing is rejected.
"""
import base64, hashlib, io, json, statistics, sys
from pathlib import Path
from PIL import Image, ImageChops
root=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
index=json.loads((root/'index.json').read_text())
PIN='081a88f814d1c38b57a97af3659723bb15ed655e00847fcba0d8c08f4b98757f'
def sha(b):return hashlib.sha256(b).hexdigest()
def source(suffix):
    a=[r for r in index['records'] if r['id'].startswith('gothic:') and r['archiveSha256']==PIN and r['sourceMember'].endswith(suffix)]
    if len(a)!=1:raise ValueError('Missing unique source '+suffix)
    r=a[0];b=(root/Path(r['url']).name).read_bytes()
    if sha(b)!=r['sha256']:raise ValueError('Native source digest')
    im=Image.open(io.BytesIO(b)).convert('RGBA')
    if im.size!=(r['width'],r['height']):raise ValueError('Native source geometry')
    return im,r
def split(im,min_frames=3):
    w,h=im.size;a=im.getchannel('A');col=[a.crop((x,0,x+1,h)).getbbox() is not None for x in range(w)]
    options=[]
    for n in range(min_frames,25):
        if w%n:continue
        cell=w//n
        if not 16<=cell<=256:continue
        # A boundary must not slice through visible artwork.
        if any(col[x-1] and col[x] for x in range(cell,w,cell)):continue
        frames=[im.crop((i*cell,0,(i+1)*cell,h)) for i in range(n)]
        boxes=[f.getbbox() for f in frames]
        if any(b is None or b[2]-b[0]<8 or b[3]-b[1]<8 for b in boxes):continue
        if len(set(sha(f.tobytes()) for f in frames))<min_frames:continue
        heights=[b[3]-b[1] for b in boxes];widths=[b[2]-b[0] for b in boxes]
        if min(heights)<max(heights)*.45:continue
        # A multi-character cell tends to be disproportionately wide. Reject
        # merged cells by checking for large internal empty strips.
        if any(max((len(s) for s in ''.join('1' if x else '0' for x in col[i*cell+b[0]:i*cell+b[2]]).split('1')),default=0)>max(5,int(cell*.20)) for i,b in enumerate(boxes)):continue
        options.append((n,cell,frames,boxes))
    # Prefer the highest valid count, provided no smaller competing cell
    # explains a different non-dividing grouping. Never invent frames.
    if not options:raise ValueError('No uncut distinct frame grid')
    options.sort(key=lambda t:-t[0]);best=options[0]
    if any(best[0]%x[0]!=0 for x in options[1:]):raise ValueError('Ambiguous frame geometry '+str([(x[0],x[1]) for x in options]))
    return best
def actor(name,subject,files,role='player',aliases=None):
    aliases=aliases or {}
    clips={};source_rows={};frames={}
    for action,suffix in files.items():
        try:
            im,r=source(suffix);n,cell,arr,boxes=split(im,2 if action in ('idle','hurt') else 3)
            frames[action]=arr;source_rows[action]={'member':r['sourceMember'],'sha256':r['sha256'],'frameWidth':cell,'frameHeight':im.height,'count':n}
        except Exception as e:print('NATIVE_ANIMATION_MISS '+name+' '+action+' '+str(e),flush=True)
    # Gameplay aliases are explicit: a hovering ghost uses its hover loop
    # while moving, and the hound's original leap is its contact attack.
    for target,original in aliases.items():
        if original in frames:
            frames[target]=frames[original];source_rows[target]={**source_rows[original],'authoredAction':original}
    required=('run','idle','jump') if role=='player' else ('run','idle','attack')
    if not all(x in frames for x in required):return None
    fw=max(f.width for arr in frames.values() for f in arr);fh=max(f.height for arr in frames.values() for f in arr)
    sequence=[]
    for action in ('run','idle','jump','attack','hurt','walk','death'):
        if action not in frames:continue
        clips[action]=[]
        for f in frames[action]:
            c=Image.new('RGBA',(fw,fh));c.alpha_composite(f,((fw-f.width)//2,fh-f.height))
            clips[action].append(len(sequence));sequence.append(c)
    cols=min(8,len(sequence));rows=(len(sequence)+cols-1)//cols
    sheet=Image.new('RGBA',(fw*cols,fh*rows))
    for i,f in enumerate(sequence):sheet.alpha_composite(f,((i%cols)*fw,(i//cols)*fh))
    idle=clips['idle'][0];box=sequence[idle].getbbox();buf=io.BytesIO();sheet.save(buf,format='PNG');data=buf.getvalue();path=name+'.png';(out/path).write_bytes(data)
    rec={'id':name,'label':subject,'subject':subject,'family':'retro','view':'side','slot':role,'medium':'native-pixel-2d','kind':'actor','referenceOnly':True,'status':'preview-candidate','width':sheet.width,'height':sheet.height,'url':'/assets/native-animation-library/'+path,'sha256':sha(data),'archiveSha256':PIN,'sourceClips':source_rows,'license':'CC0-1.0','frames':{'view':'side','frameWidth':fw,'frameHeight':fh,'cols':cols,'rows':rows,'clips':clips,'runFrameCount':len(clips['run']),'idleFrameIndex':idle,'idleBox':dict(zip(['left','top','right','bottom'],box)),**({'jumpFrameIndex':clips['jump'][0]} if 'jump' in clips else {}),**({'attackFrameIndex':clips['attack'][0]} if 'attack' in clips else {}),**({'hurtFrameIndex':clips['hurt'][0]} if 'hurt' in clips else {})},'worlds':['gothic','castle','medieval','fantasy'],'motionAliases':aliases,'artReview':'pending','technicalQA':'source-grid-checked','gameplayReview':'pending'}
    return rec
records=[]
r=actor('gothic-hero','gothic adventurer',{'run':'Gothic-hero-Files/PNG/gothic-hero-run.png','idle':'Gothic-hero-Files/PNG/gothic-hero-idle.png','jump':'Gothic-hero-Files/PNG/gothic-hero-jump.png','attack':'Gothic-hero-Files/PNG/gothic-hero-attack.png','hurt':'Gothic-hero-p2-Files/PNG/spritesheets/gothic-hero-hurt.png'})
if r:records.append(r)
for name,subject,files,aliases in [
 ('gothic-hound','hell hound',{'run':'Hell-Hound-Files/PNG/hell-hound-run.png','idle':'Hell-Hound-Files/PNG/hell-hound-idle.png','walk':'Hell-Hound-Files/PNG/hell-hound-walk.png','jump':'Hell-Hound-Files/PNG/hell-hound-jump.png'},{'attack':'jump'}),
 ('gothic-ghost','castle ghost',{'idle':'Ghost-Files/PNG/ghost-idle.png','attack':'Ghost-Files/PNG/ghost-shriek.png'},{'run':'idle'}),
 ('gothic-demon','castle demon',{'idle':'demon-Files/PNG/demon-idle.png','attack':'demon-Files/PNG/demon-attack-no-breath.png'},{'run':'idle'})
]:
    candidate=actor(name,subject,files,'boss' if name=='gothic-demon' else 'enemy',aliases)
    if candidate:records.append(candidate)
(out/'index.json').write_text(json.dumps({'version':1,'status':'source-animation-candidates-only','records':records},separators=(',',':')))
print('NATIVE_ANIMATION_REPORT '+json.dumps([{'id':r['id'],'clips':{k:v['count'] for k,v in r['sourceClips'].items()},'geometry':[r['frames']['frameWidth'],r['frames']['frameHeight']]} for r in records]),flush=True)
