"""Compact search index for every imported runtime source (not raw unimported archives).
Never embed PNG data or secrets. Source files remain authoritative for decoding."""
import json
from pathlib import Path
root=Path('public/assets')
sources=[]
def add(path,records,status):
    rows=[]
    for key,r in records:
        if not isinstance(r,dict):continue
        row={'id':str(r.get('id',key)),'label':str(r.get('subject') or r.get('name') or r.get('path') or key)}
        for k in ('family','view','slot','role','kind','worlds','themes','aliases','keywords','subjectTerms','qualification','status','referenceOnly','artReview','technicalQA','width','height','sourcePage','sourceMember','medium'):
            if k in r:row[k]=r[k]
        f=r.get('frames') or (r if isinstance(r.get('idleBox'),dict) else {})
        if f:
            row['animations']=list(f.get('clips',{}))
            b=f.get('idleBox',{})
            if all(isinstance(b.get(k),(float,int)) for k in ('left','right','top','bottom')):
                row['nativeVisibleWidth']=b['right']-b['left'];row['nativeVisibleHeight']=b['bottom']-b['top']
        rows.append(row)
    sources.append({'source':str(path.relative_to(root)),'status':status,'records':rows})
for folder in ('contextual-variants','source-detail-library','expanded-worlds','catalog-premium','catalog-offline','catalog-native-forest','catalog-retro-ruins','audio-library','native-source-library','native-animation-library'):
    paths=sorted((root/folder).rglob('*.json'))
    for path in paths:
        if path.name.endswith('-assets.json'):continue
        d=json.loads(path.read_text())
        if not isinstance(d,dict):continue
        m=d.get('manifest',d)
        r=m.get('records',[])
        if isinstance(r,list):items=list(enumerate(r))
        elif isinstance(r,dict):items=list(r.items())
        else:items=[]
        if isinstance(m.get('world'),dict):items+=list(m['world'].get('records',{}).items())
        items+=list(m.get('actors',{}).items()) if isinstance(m.get('actors'),dict) else []
        if items:add(path,items,m.get('status','indexed'))
atlas=root/'full-pixel-atlas/manifest.json'
d=json.loads(atlas.read_text())
if d['rows']!=1409404 or len(d['index'])!=6194:raise ValueError('incomplete atlas')
sources.append({'source':'full-pixel-atlas/manifest.json','status':'static-retro-candidates','rows':d['rows'],'records':[{'id':k,'label':k,'family':'retro','count':v['count']} for k,v in d['index'].items()]})
out={'version':1,'scope':'imported-runtime-indexes-only','sources':sources}
(root/'library-search-index.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')))
print('LIBRARY_SEARCH_REPORT '+json.dumps({'sources':len(sources),'records':sum(len(s['records']) for s in sources),'atlasRows':d['rows']}))

# Diagnostic across all imported metadata. No claim that raw archives, artwork
# quality, licensing or actual runtime animation have been fully validated.
import re
queries={'robot':r'robot|mech|android|trooper|soldier','drone':r'drone|uav|sentry','tank':r'tank|armored vehicle|armoured vehicle|panzer','boss':r'command tank|boss|heavy mech'}
report={}
for role,pattern in queries.items():
    found=[]
    for source in sources:
        for record in source['records']:
            text=' '.join(str(record.get(k,'')) for k in ('id','label','keywords','subjectTerms','sourceMember','aliases'))
            if not re.search(pattern,text,re.I):continue
            f=record.get('family');v=record.get('view')
            if f!='cinematic' or v!='topdown':continue
            visible=max(record.get('nativeVisibleWidth',0),record.get('nativeVisibleHeight',0))
            found.append({'source':source['source'],'id':record['id'],'visible':visible,'referenceOnly':bool(record.get('referenceOnly')),'animations':record.get('animations',[])})
    found.sort(key=lambda r:(-r['visible'],r['id']))
    report[role]={'matches':len(found),'resolutionAndMotionCandidates':sum(r['visible']>=64 and ('attack' in r['animations'] or 'fire' in r['animations']) and not r['referenceOnly'] for r in found),'examples':found[:3]}
print('CYBER_CAST_INVENTORY '+json.dumps({'scope':'imported metadata only; not art approval', 'roles':report},ensure_ascii=False),flush=True)
