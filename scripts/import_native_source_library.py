#!/usr/bin/env python3
"""Preview-only native pixel source inventory. No executable archive contents."""
import hashlib, io, json, re, sys, zipfile, urllib.request
from pathlib import Path, PurePosixPath
from PIL import Image
from import_native_pixel_sources import SOURCES, acquire

root=Path(sys.argv[1]); out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
gothic_url='https://opengameart.org/sites/default/files/%20gothicvania%20patreon%20collection.zip'
gothic_page='https://opengameart.org/content/gothicvania-patreons-collection'
rows=[]; reports=[]
def sha(b):return hashlib.sha256(b).hexdigest()
def scan(key,data,source):
    archive_hash=sha(data); count=0; total=0; interesting=[]
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for i in sorted(z.infolist(),key=lambda i:i.filename):
            name=i.filename; parts=PurePosixPath(name).parts; low=name.lower()
            if not low.endswith('.png') or '__macosx' in low or '..' in parts or name.startswith('/') or '\\' in name:continue
            if re.search(r'(^|/)(preview|screenshots?|demo|examples?|ui|interface)(/|[._-])',low):continue
            if i.file_size>4*1024*1024:continue
            if count>=1800 or total+i.file_size>32*1024*1024:raise ValueError('Native archive output bound exceeded')
            b=z.read(i); total+=len(b)
            with Image.open(io.BytesIO(b)) as im:
                if im.format!='PNG' or not (1<=im.width<=4096 and 1<=im.height<=4096):continue
                w,h=im.size; im.verify()
            digest=sha(b); local=key+'-'+digest[:24]+'.png'
            (out/local).write_bytes(b)
            tokens=re.sub(r'[^a-z0-9]+',' ',low).split()
            # Source sheets are inventory only until actual frame semantics are reviewed.
            kind='actor-source' if re.search(r'(^|/)(sprites?|spritesheets?|characters?|animations?)(/|[._-])',low) or re.search(r'(^|[/_-])(idle|attack|walk|run|jump|death|hurt)([/_.-]|$)',low) else 'scenery-source'
            rows.append(dict(id=key+':'+name,label=name,family='retro',view=source.get('view','side'),kind=kind,keywords=tokens,referenceOnly=True,status='source-candidate',width=w,height=h,url='/assets/native-source-library/'+local,sha256=digest,archiveSha256=archive_hash,sourcePage=source['page'],sourceMember=name,license='CC0-1.0',medium='native-pixel-2d'))
            count+=1
            if key=='gothic' and ('hero' in low or 'castle' in low or 'skull' in low or 'ghost' in low or 'demon' in low):interesting.append([name,w,h])
    reports.append(dict(source=key,rows=count,archiveSha256=archive_hash))
    if key=='gothic':print('GOTHIC_NATIVE_INVENTORY '+json.dumps(interesting[:100]),flush=True)
for key,source in SOURCES.items():
    path=acquire(source,root,True); scan(key,path.read_bytes(),source)
# New remote source: bounded, image-only, isolated review. Hash recorded, not
# falsely claimed to be pinned or production-approved. Availability is optional.
try:
    with urllib.request.urlopen(gothic_url,timeout=25) as f:data=f.read(12*1024*1024+1)
    if len(data)>12*1024*1024:raise ValueError('Archive size bound')
    if sha(data)!='081a88f814d1c38b57a97af3659723bb15ed655e00847fcba0d8c08f4b98757f':raise ValueError('Gothic archive hash mismatch')
    scan('gothic',data,{'page':gothic_page,'view':'side'})
except Exception as e:reports.append(dict(source='gothic',error=str(e)[:160]))
(out/'index.json').write_text(json.dumps(dict(version=1,status='source-candidates-only',records=rows,sources=reports),separators=(',',':')))
print('NATIVE_SOURCE_LIBRARY_REPORT '+json.dumps(dict(records=len(rows),sources=reports)),flush=True)
