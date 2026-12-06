import { contextualWorld } from '../visualQuality/contextualWorld.js';
import { parseArenaHazards } from '../modes/arenaHazards.js';

// Optional source-backed assets for the isolated library preview. All candidate
// PNG bytes are checked before use. The original source index stays private;
// the browser only downloads its chosen family's small reviewed candidate pack.
const bundles = new Map();
const normalize = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function hash(text) {
  let n=2166136261; for(const c of String(text)){ n^=c.charCodeAt(0);n=Math.imul(n,16777619); } return n>>>0;
}
const matchesSubject=(rec,prompt)=>{
 const p=normalize(prompt),s=normalize(rec.subject+' '+rec.member);
 if(/\b(crystal|crystals|cristal|cristaux|gem|gems|gemme)\b/.test(p)&&rec.kind==='collectible')return /crystal|gem/.test(s);
 if(/\b(rock|rocks|stone|stones|rocher|rochers|pierre|pierres)\b/.test(p)&&rec.kind==='obstacle')return /rock|stone/.test(s);
 if(/\b(crate|crates|caisse|caisses)\b/.test(p)&&rec.kind==='obstacle')return /crate/.test(s);
 if(/\b(castle|chateau|fortress|forteresse)\b/.test(p)&&rec.role==='exit')return /castle|medieval|stone gate/.test(s);
 if(/\b(vault|airlock|sas|hatch)\b/.test(p)&&rec.role==='exit')return /vault|airlock|hatch/.test(s);
 return true;
};
export function chooseSourceDetail(records, {family,world,view,role,kind,prompt='',seed=''}) {
 const candidates=(records||[]).filter(r=>r.family===family&&Array.isArray(r.worlds)&&r.worlds.includes(world)&&r.view===view&&r.role===role&&r.kind===kind&&r.qualification==='source-backed-preview-candidate'&&r.license==='CC0-1.0'&&r.tileable===(role==='surface')&&Number.isInteger(r.width)&&r.width>0&&Number.isInteger(r.height)&&r.height>0&&r.width<=256&&r.height<=256&&/^[a-f0-9]{64}$/.test(r.sha256)&&/^[a-f0-9]{64}$/.test(r.sourceSha256)&&typeof r.png==='string'&&matchesSubject(r,prompt));
 if(!candidates.length)return null;
 candidates.sort((a,b)=>a.id.localeCompare(b.id));
 return candidates[hash(normalize(prompt)+'|'+seed+'|'+kind+'|'+world)%candidates.length];
}
// The existing arena layout/physics stay authoritative. Only explicit prompt
// requests for environmental hazards override the old offline safe defaults.
export function sourcePreviewArenaRules(prompt) {
 const p=normalize(prompt);
 if(/\b(no hazards|without hazards|sans danger|sans piege|sans obstacle)\b/.test(p))return {shooterEdge:'wall',shooterHazard:'none'};
 const rules=parseArenaHazards(p);
 let hazard='none';
 if(/\b(lava pools?|lava pits?|molten pools?|bassins? de lave|fosses? de lave)\b/.test(p))hazard='lava';
 else if(/\b(fire pits?|fire pools?|burning ground|flame pools?|brasier[s]?|fosses? de feu|zones? de feu)\b/.test(p))hazard='fire';
 else if(/\b(acid pools?|toxic pools?|bassins? d'acide|bassins? toxiques)\b/.test(p))hazard='acid';
 else if(/\b(water pools?|rivers?|ponds?|river crossing|rivieres?|bassins? d'eau)\b/.test(p))hazard='water';
 else if(/\b(pits?|chasms?|gouffres?|fosses?)\b/.test(p))hazard='pit';
 if(/\b(no|without|sans)\s+(?:any\s+|de\s+)?(?:lava|lave|fire|feu|acid|acide|water|eau|pits?)\b/.test(p))hazard='none';
 return {shooterEdge:rules.edge,shooterHazard:rules.edge==='water'&&hazard==='water'?'none':hazard};
}
export function sourceDetailRequests(config) {
 const {family,world}=contextualWorld(config,config.assetMeta?.visualQuality?.direction);
 const view=config.gameType==='shooter'?'topdown':'side';
 const base={family,world,view,prompt:config.sourcePrompt||'',seed:config.layoutSeed||''};
 const p=normalize(base.prompt);
 const requests=['water','lava','fire','acid'].map(kind=>({...base,role:'surface',kind,slot:'surface_'+kind}));
 if(view==='side')for(const kind of ['exit','finish','boss'])requests.push({...base,role:'exit',kind:'gate',slot:'exit_'+kind,semanticKind:kind});
 // Reuse only source art matching explicit object requests. No visual swap of
 // core geometry, characters, enemy animations or functional rewards.
 if(/\b(rock|rocks|stone|stones|rocher|rochers|pierre|pierres|crate|crates|caisse|caisses)\b/.test(p)&&config.gameType==='runner')requests.push({...base,role:'prop',kind:'obstacle',slot:'obstacle'});
 if(/\b(crystal|crystals|cristal|cristaux|gem|gems|gemme)\b/.test(p))requests.push({...base,role:'prop',kind:'collectible',slot:'collectible'});
 return requests;
}
async function loadFamily(family, fetcher) {
 if(!['retro','illustrated','cinematic'].includes(family))return [];
 if(!bundles.has(family))bundles.set(family,(async()=>{const r=await fetcher('/assets/source-detail-library/'+family+'.json');if(!r.ok)throw Error('Source detail library unavailable');const d=await r.json();if(d.version!==1||d.family!==family||!Array.isArray(d.records))throw Error('Invalid source detail library');return d.records;})().catch(err=>{bundles.delete(family);throw err;}));
 return bundles.get(family);
}
async function decodeDetail(rec) {
 const bytes=Uint8Array.from(atob(rec.png),c=>c.charCodeAt(0));
 if(!globalThis.crypto?.subtle)throw Error('Asset integrity check unavailable');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==rec.sha256)throw Error('Source detail checksum mismatch');
 const img=new Image();img.src='data:image/png;base64,'+rec.png;await img.decode();
 if(img.naturalWidth!==rec.width||img.naturalHeight!==rec.height)throw Error('Source detail size mismatch');
 return img;
}
export async function attachSourceDetails(config,{fetcher=globalThis.fetch,decoder=decodeDetail,enabled=typeof window!=='undefined'&&typeof Image!=='undefined'}={}) {
 if(!enabled||!config.catalogWorldPreview||!['runner','platformer','shooter'].includes(config.gameType))return config;
 const requests=sourceDetailRequests(config);
 const assets={...config.preloadedImages},slots={...config.assetMeta?.slots},selected=[];
 let records;
 try { records=await loadFamily(requests[0].family,fetcher); } catch { return config; }
 await Promise.all(requests.map(async need=>{
   const rec=chooseSourceDetail(records,need);
   if(!rec)return;
   try {
    const img=await decoder(rec);
    if((img.naturalWidth||img.width)!==rec.width||(img.naturalHeight||img.height)!==rec.height)return;
    assets[need.slot]=img;
    slots[need.slot]={provider:'catalog',role:need.slot,kind:need.semanticKind||need.kind,world:need.world,family:need.family,view:need.view,tileable:rec.tileable,width:rec.width,height:rec.height,sourceSha256:rec.sourceSha256,derivedSha256:rec.sha256,sourceArchive:rec.archive,sourceMember:rec.member,qualification:rec.qualification};
    selected.push({slot:need.slot,id:rec.id,archive:rec.archive,member:rec.member});
   }catch{/* An invalid optional detail must not break an existing playable pack. */}
 }));
 selected.sort((a,b)=>a.slot.localeCompare(b.slot));
 return {...config,preloadedImages:assets,assetMeta:{...config.assetMeta,slots,sourceDetails:{version:1,selected,review:'preview-candidate'}}};
}
