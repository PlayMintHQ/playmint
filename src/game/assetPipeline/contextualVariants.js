import { contextualWorld } from '../visualQuality/contextualWorld.js';
import { bestLibraryCandidates } from './librarySearch.js';
import { worldQualityProfile, validClip } from '../visualQuality/worldQuality.js';
const ROOT='/assets/contextual-variants/';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const singular=s=>norm(s).replace(/\b([a-z]+)s\b/g,'$1');
const contains=(text,term)=>(' '+singular(text)+' ').includes(' '+singular(term)+' ');
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const validSource=s=>s&&typeof s.archive==='string'&&typeof s.member==='string'&&/^[a-f0-9]{64}$/.test(s.sha256);
const aliases={mage:['mage','wizard','magicien','sorcier'],barbarian:['barbarian','barbare'],knight:['knight','chevalier'],robot:['robot','android','androide']};
const objectAliases={rock:['rock','stone','rocher','pierre'],crate:['crate','caisse','container','conteneur'],barrel:['barrel','tonneau'],coin:['coin','piece'],crystal:['crystal','gem','cristal','cristaux','gemme'],energy:['energy cell','battery','cellule energetique','batterie']};
const matches=(p,list)=>list.some(s=>contains(p,s));
const identify=(p,map)=>Object.keys(map).filter(k=>matches(p,map[k])).sort((a,b)=>Math.max(...map[b].map(x=>x.length))-Math.max(...map[a].map(x=>x.length)))[0];
export function contextualVariantNeeds(config,prompt=config.sourcePrompt){
 const p=norm(prompt),profile=worldQualityProfile(config.gameType,config.artFamily),needs=[];
 if(!profile?.playable)return needs;
 const {family,world,theme}=contextualWorld(config,config.assetMeta?.visualQuality?.direction);
 const base={family,world,theme,view:profile.view,mode:config.gameType,prompt:p,seed:config.layoutSeed||p};
 const add=(slot,subject,terms,explicit=true,subjectPhrase='')=>{if(config.preloadedImages?.[slot])needs.push({...base,slot,subject,terms,explicit,subjectPhrase});};
 // Side obstacles and square overhead cover are distinct roles.
 if(['runner','platformer','shooter'].includes(config.gameType)){
  const phrase=p.match(/\b(?:jump(?:s|ing)? over|avoid(?:s|ing)?|dodge(?:s|ing)?|hide(?:s|ing)? behind|take cover behind|saute(?:r|s)? par dessus|evite(?:r|s)?|esquive(?:r|s)?|se cache derriere|se protege derriere)\s+(.{2,85}?)(?=\s+(?:and|then|et|puis|while|pour|collect|ramasse)\b|$)/)?.[1];
  const subject=phrase&&identify(phrase,objectAliases);
  if(['rock','crate','barrel'].includes(subject)&&!/\b(?:no|without|sans)\s+(?:obstacle|rock|crate|barrel|rocher|caisse|tonneau)/.test(p))add(config.gameType==='shooter'?'cover':'obstacle',subject,objectAliases[subject],true,phrase);
 }
 const pickup=p.match(/\b(?:collect(?:s|ing)?|pick up|ramasse(?:r|s|nt)?|collecte(?:r|s|nt)?|recupere(?:r|s|nt)?)\s+(.{2,85}?)(?=\s+(?:and|then|et|puis|while|pour|before|avant|with|avec|from|dans|in)\b|$)/)?.[1];
 const item=pickup&&identify(pickup,objectAliases);
 if(['coin','crystal','energy'].includes(item)&&!/\b(?:no|without|sans|never)\s+(?:collect|collecting|ramasser|collecter|pickup)/.test(p))add('collectible',item,objectAliases[item],true,pickup);
 // Rewards remain semantic icons. Do not assign new powers to a picture.
 if(/\b(?:shield|bouclier)\s+(?:power up|bonus|pickup)\b|\b(?:bonus|power up)\s+(?:de\s+)?(?:shield|bouclier)\b/.test(p))add('loot_shield','shield',['shield','bouclier']);
 if(/\b(?:sword|epee)\s+(?:power up|bonus|pickup)\b|\b(?:bonus|power up)\s+(?:de\s+)?(?:sword|epee)\b/.test(p))add('loot_melee','sword',['sword','epee']);
 // Role-specific actor changes require authored source clips. Mage uses Throw,
 // not a fabricated sword strike. Runner can accept non-combat animated casts.
 const hero=p.match(/^(?:(?:a|an|the|un|une|le|la|play as|joue avec)\s+)?(?:[a-z]+\s+){0,2}(mage|wizard|magicien|sorcier|barbarian|barbare|knight|chevalier|robot|android|androide)\b/)?.[1];
 const subject=hero&&identify(hero,aliases);
 if(config.gameType==='runner'&&subject)add('player',subject,aliases[subject]);
 if(config.gameType==='platformer'&&subject==='robot'&&family==='cinematic'&&!/\b(sword|epee|axe|hache|rifle|fusil)\b/.test(p))add('player',subject,aliases[subject]);
 if(config.gameType==='shooter'&&((subject==='robot'&&family==='cinematic')||(subject==='mage'&&family==='illustrated'&&/\b(magic|magie|magique|spell|sortilege)\b/.test(p))))add('player',subject,aliases[subject]);
 if(config.gameType==='platformer'&&/\b(?:mage|wizard|magicien|sorcier)\s+(?:ranged enem(?:y|ies)|ennemi(?:s)? a distance)\b|\b(?:ranged enem(?:y|ies)|ennemi(?:s)? a distance)\s+(?:mage|wizard|magicien|sorcier)\b/.test(p))add('enemy_ranged','mage',aliases.mage);
 return needs;
}
export function actorVariantCompatible(rec,need,profile){
 const f=rec.frames,roles=profile.roles[need.slot]||(need.slot.startsWith('enemy_')?profile.roles.enemy:null);
 if(!roles||!rec.roles?.includes(need.slot)||rec.view!==profile.view||rec.medium!=='library-rendered-2d'||!rec.sources?.every(validSource)||rec.sources.length<2||!f||f.view!==profile.view||!Number.isInteger(f.frameWidth)||!Number.isInteger(f.frameHeight)||f.frameWidth<16||f.frameHeight<16||f.cols*f.frameWidth!==rec.width||f.rows*f.frameHeight!==rec.height||!roles.every(a=>validClip(f,f.clips?.[a],a==='idle'?1:2))||!f.idleBox)return false;
 const b=f.idleBox;if(![b.left,b.top,b.right,b.bottom].every(Number.isFinite)||b.left<0||b.top<0||b.right>f.frameWidth||b.bottom>f.frameHeight||b.left>=b.right||b.top>=b.bottom)return false;
 if(f.clips.run.length!==f.runFrameCount||f.clips.run.some((n,i)=>n!==i)||!f.clips.idle.includes(f.idleFrameIndex))return false;
 // A top-down sheet must contain real separate directional motion for every required action.
 if(profile.view==='topdown'){
  const dirs=['up','down','left','right'];
  if(!f.directions||!dirs.every(d=>roles.every(a=>validClip(f,f.directions[d]?.[a],a==='idle'?1:2))))return false;
  if(new Set(dirs.map(d=>f.directions[d].idle[0])).size!==4)return false;
 }else if(profile.view!=='side')return false;
 if(need.slot==='enemy_ranged'&&!['Throw','Pistol_Shoot'].includes(rec.clipSources?.attack))return false;
 return true;
}
export function chooseContextualVariant(records,need,profile,searchReport=null){
 const p=need.subjectPhrase||'';
 const colors=['red','blue','green','purple','pink','yellow','white','black','orange','golden','gold','silver'];
 const color=colors.find(c=>contains(p,c)||contains(p,({red:'rouge',blue:'bleu',green:'vert',purple:'violet',pink:'rose',yellow:'jaune',white:'blanc',black:'noir',golden:'dore',gold:'or',silver:'argent'})[c]||c)); // conservative: a named color is never silently ignored
 let eligible=(records||[]).filter(r=>r.status==='preview-candidate'&&r.family===need.family&&r.worlds?.includes(need.world)&&r.license==='CC0-1.0'&&Number.isInteger(r.width)&&Number.isInteger(r.height)&&r.width>0&&r.height>0&&r.width<=(r.frames?2048:1024)&&r.height<=(r.frames?2048:1024)&&/^[a-f0-9]{64}$/.test(r.sha256)&&typeof r.png==='string'&&
 (r.frames?r.subject===need.subject&&actorVariantCompatible(r,need,profile):r.slot===need.slot&&validSource(r.source)&&(need.slot!=='cover'||(r.coverFootprint==='square'&&r.sourceProjection==='direct-overhead'&&r.width===r.height))&&(r.view===need.view||r.view==='neutral'&&['collectible','loot_shield','loot_melee'].includes(need.slot))&&need.terms.some(t=>r.aliases?.some(a=>singular(a)===singular(t)))));
 // Distinguish futuristic city props from the space outpost when both use 'future'.
 if(need.family==='cinematic'&&need.slot==='obstacle'){
  const preferred=eligible.filter(r=>need.theme==='city'?r.source?.member.startsWith('cyberpunk-kit/'):r.source?.member.startsWith('space-kit/'));
  if(preferred.length)eligible=preferred;
 }
 if(color&&['collectible','loot_shield','loot_melee'].includes(need.slot)){
  const fromColor={red:'red',blue:'blue',green:'teal',purple:'purple',golden:'coin',gold:'coin'};
  eligible=eligible.filter(r=>norm(r.source?.member+' '+r.subject).includes(fromColor[color]||color));
 }
 if(!eligible.length)return null;
 // Keep deterministic variation only between equally relevant, compatible candidates.
 eligible=bestLibraryCandidates(eligible,need.subjectPhrase||need.prompt||need.subject,searchReport);
 eligible.sort((a,b)=>a.id.localeCompare(b.id));return eligible[hash(need.seed+'|'+need.slot+'|'+need.subject)%eligible.length];
}
const loads=new Map();
async function load(kind,fetcher){
 if(!loads.has(kind))loads.set(kind,fetcher(ROOT+kind+'.json',{cache:'force-cache'}).then(async r=>{if(!r.ok)throw Error('Variant pack unavailable');const d=await r.json();if(d.version!==1||!Array.isArray(d.records))throw Error('Invalid variant pack');return d.records;}).catch(e=>{loads.delete(kind);throw e;}));
 return loads.get(kind);
}
async function decode(r){
 const bytes=Uint8Array.from(atob(r.png),c=>c.charCodeAt(0));
 if(!globalThis.crypto?.subtle)throw Error('Integrity verification unavailable');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==r.sha256)throw Error('Variant checksum mismatch');
 const img=new Image();img.src='data:image/png;base64,'+r.png;await img.decode();return img;
}
export async function attachContextualVariants(config,prompt,{enabled=typeof window!=='undefined'&&typeof Image!=='undefined',fetcher=globalThis.fetch,decoder=decode,records,cancelToken,onProgress,searchReport=null}={}){
 if(!enabled||!config.catalogWorldPreview||!config.assetMeta?.slots)return config;
 const needs=contextualVariantNeeds(config,prompt),profile=worldQualityProfile(config.gameType,config.artFamily);
 if(!needs.length||!profile)return config;
 const selected=[],pending=[],images={...config.preloadedImages},slots={...config.assetMeta.slots};
 const kindFor=n=>n.slot==='cover'?'covers':['player','enemy','enemy_chaser','enemy_ranged','boss'].includes(n.slot)?(n.view==='topdown'||n.subject==='robot'?'advanced-actors':'actors'):'props';
 for(const n of needs){
  // Retro side art remains native/atlas-backed. Only square overhead cover is eligible here.
  if(config.artFamily==='retro'&&n.slot!=='cover')continue;
  if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
  try{
   const primary=kindFor(n);
   // Both animation packs and both static prop packs are queried before a miss.
   const packs=['actors','advanced-actors'].includes(primary)?['actors','advanced-actors']:['props','covers'];
   const candidates=records||(await Promise.all(packs.map(k=>load(k,fetcher)))).flat();
   const r=chooseContextualVariant(candidates,n,profile,searchReport);
   if(!r){pending.push({slot:n.slot,subject:n.subject,reason:'no-compatible-candidate'});continue;}
   const img=await decoder(r);
   if((img.naturalWidth||img.width)!==r.width||(img.naturalHeight||img.height)!==r.height)throw Error('Incorrect image size');
   if(cancelToken?.cancelled)throw Object.assign(Error('Cancelled'),{cancelled:true});
   images[n.slot]=img;slots[n.slot]={provider:'catalog',role:n.slot,width:r.width,height:r.height,family:r.family,world:n.world,view:r.view,medium:r.medium,sourceSha256:r.sha256,variantSubject:r.subject,variantId:r.id,qualification:'preview-candidate',...(r.frames?{frames:r.frames,facingVerified:true,sources:r.sources,clipSources:r.clipSources,animationSource:r.animationSource||'kaykit'}:{sourceArchive:r.source.archive,sourceMember:r.source.member,originalSha256:r.source.sha256,...(r.coverFootprint?{coverFootprint:r.coverFootprint,sourceProjection:r.sourceProjection,sources:r.sources}: {})})};
   selected.push({slot:n.slot,id:r.id,subject:r.subject});
  }catch(e){if(e?.cancelled)throw e;pending.push({slot:n.slot,subject:n.subject,reason:'asset-unavailable'});}
 }
 if(selected.length)onProgress?.('[LIBRARY] '+selected.length+' contextual props or actor sheets selected.',90);
 return {...config,preloadedImages:images,assetMeta:{...config.assetMeta,slots,contextualVariants:{selected,pending}}};
}
