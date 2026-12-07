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
        if r.get('frames'):row['animations']=list(r['frames'].get('clips',{}))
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
