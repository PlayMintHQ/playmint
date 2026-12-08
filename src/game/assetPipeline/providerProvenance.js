// Keep compatibility provider tags for existing quality contracts, expose actual
// upstream attribution separately. Unknown stays unknown, not Gemini by default.
export function upstreamOf(record){
 if(record?.upstreamProvider)return record.upstreamProvider;
 const m=String(record?.model||'');
 if(m.startsWith('@cf/'))return 'cloudflare';
 if(/pixellab/i.test(m)||record?.animSource==='pixellab'||record?.provider==='pixellab')return 'pixellab';
 if(/gemini/i.test(m)||record?.provider==='gemini')return 'gemini';
 return 'other';
}
export function assetOrigin(m){
 if(m?.originalLocalArt)return 'other';
 if(m?.source==='cache'||m?.fromCheckpoint)return 'cache';
 if(m?.source==='catalog'||m?.provider==='catalog')return 'library';
 const p=m?.animSource==='pixellab'?'pixellab':upstreamOf(m);
 return ['gemini','cloudflare','pixellab'].includes(p)?p:'other';
}
export function providerRollup(calls=[],slots={}){
 const byProvider={},byOrigin={library:0,cache:0,gemini:0,cloudflare:0,pixellab:0,other:0};
 for(const c of calls){
  const key=c.kind==='recovered'?'cache':upstreamOf(c);
  const a=byProvider[key]??={records:0,completed:0,failed:0,unknownCost:0,estimatedUsd:0,recovered:0};
  a.records++;
  if(c.kind==='recovered'){a.recovered++;continue;}
  if(c.failed)a.failed++;else a.completed++;
  if(c.costUnknown===true||(c.failed&&c.costUnknown!==false))a.unknownCost++;
  else if(Number.isFinite(c.estUsd))a.estimatedUsd+=c.estUsd;
 }
 for(const m of Object.values(slots))if(m&&!m.dropped)byOrigin[assetOrigin(m)]++;
 return {byProvider,byOrigin};
}
