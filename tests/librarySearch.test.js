import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {searchLibraryIndex,searchImportedLibraries,assetReuseReport,REUSE_TARGET,bestLibraryCandidates,scoreLibraryRecord} from '../src/game/assetPipeline/librarySearch.js';
import {generateHybridCreator,hybridRoute,matchingSourcePreview} from '../src/game/assetPipeline/hybridCreator.js';
const config={gameType:'runner',artFamily:'retro',artFamilyChoice:'retro',themeKey:'forest',sourcePrompt:'forest'};
const index={version:1,scope:'imported-runtime-indexes-only',sources:[{source:'atlas',rows:1409404,records:[{id:'baobab tree',label:'baobab tree',family:'retro'},{id:'rock',label:'rock',family:'retro'}]},{source:'audio',records:[{id:'jump',label:'jump',kind:'effect'}]},{source:'animations',records:[{id:'run',label:'run'}]}]};
test('every prompt scans each source, with explicit scope and unchanged mode',async()=>{
 let loads=0;const load=async()=>{loads++;return index;};
 const a=await searchImportedLibraries(config,'village africain',{enabled:true,load});
 const b=await searchImportedLibraries(config,'rochers',{enabled:true,load});
 assert.equal(loads,2);assert.equal(a.sources.length,3);assert.equal(b.sources.length,3);
 assert.equal(a.mode,'runner');assert.equal(a.sources[0].indexed,1409404);assert.ok(a.sources[0].candidates.some(x=>x.id==='baobab tree'));assert.ok(b.sources[0].candidates.some(x=>x.id==='rock'));assert.equal(a.rawArchivesFullyImported,false);
});
test('unavailable library index aborts before provider; no hidden spend',async()=>{
 let paid=0;
 await assert.rejects(generateHybridCreator(config,'unknown world',{universal:true,aiEnabled:true,searchOptions:{enabled:true,load:async()=>{throw Error('index unavailable');}},generateHybrid:async()=>{paid++;}}),/index unavailable/);
 assert.equal(paid,0);
});
test('90/10 target is telemetry not a random spend quota; pending resources excluded',()=>{
 const images={player:{},floor:{},enemy:{},collectible:{}};
 const c={...config,preloadedImages:images,assetMeta:{slots:{player:{provider:'gemini',source:'cache'},floor:{provider:'catalog'},enemy:{provider:'gemini'},collectible:{provider:'catalog'}},assetPlan:{pendingSlots:['collectible']}}};
 const r=assetReuseReport(c,null);
 assert.equal(r.cache,1);assert.equal(r.library,1);assert.equal(r.gemini,1);assert.equal(r.total,3);assert.equal(r.reuseRate,2/3);assert.equal(r.target.reuse,.9);assert.equal(REUSE_TARGET.gemini,.1);
});
test('compiled metadata includes every imported source family and the entire atlas index',()=>{
 const file=new URL('../public/assets/library-search-index.json',import.meta.url);
 if(!existsSync(file))return;
 const d=JSON.parse(readFileSync(file,'utf8'));
 assert.equal(d.scope,'imported-runtime-indexes-only');
 const atlas=d.sources.find(s=>s.source==='full-pixel-atlas/manifest.json');
 assert.equal(atlas.rows,1409404);assert.equal(atlas.records.length,6194);
 for(const prefix of ['catalog-native-forest','catalog-offline/illustrated','catalog-offline/cinematic','catalog-premium','contextual-variants','audio-library','source-detail-library','expanded-worlds'])assert.ok(d.sources.some(s=>s.source.startsWith(prefix)),prefix);
 for(const s of d.sources)assert.ok(s.records.every(r=>!('png' in r)&&!('dataUrl' in r)));
 const report=searchLibraryIndex(d,config,'Village africain avec monstres');
 assert.equal(report.sources.length,d.sources.length);
});

test('keyless unmatched Creator uses individual library/cache resolver after exact miss, never paid generator',async()=>{
 const log=[];const error=Object.assign(Error('Missing individual artwork'),{missingSlots:['player']});
 await assert.rejects(generateHybridCreator({...config,artFamily:'illustrated',artFamilyChoice:'illustrated'},'Floating glass kingdom',{universal:true,qualifiedOnly:true,aiEnabled:false,searchOptions:{enabled:true,load:async()=>index},restoreExact:async()=>{log.push('exact');return null;},resolveLibraryOnly:async o=>{log.push('slots');assert.equal(o.libraryOnly,true);assert.equal(o.cacheOnlyOverride,true);assert.equal(o.config.contextualArtQuality,true);assert.equal(o.config.gameType,'runner');throw error;},generateHybrid:async()=>{log.push('paid');throw Error('must never run');}}),e=>e===error&&e.librarySearch.sourceCount===3&&e.missingSlots[0]==='player');
 assert.deepEqual(log,['exact','slots']);
});

test('matching existing premium source previews are accessible to Creator without qualifying unrelated prompts or production art',()=>{
 const i={...config,gameType:'runner',artFamily:'illustrated',artFamilyChoice:'illustrated'};
 const p='Un chevalier dans une forêt enneigée qui ramasse des cristaux';
 const flags={universal:true,offlinePremium:true,qualifiedOnly:true,allowSourcePreview:true};
 assert.equal(matchingSourcePreview(i,p),true);
 assert.equal(hybridRoute(i,p,flags).route,'expanded');
 assert.equal(hybridRoute(i,p,{...flags,allowSourcePreview:false}).route,'unavailable');
 assert.equal(hybridRoute(i,p+' avec des zombies',flags).route,'unavailable');
 assert.equal(hybridRoute(i,p,{...flags,aiEnabled:true}).route,'hybrid');
 const s={...config,gameType:'shooter',artFamily:'cinematic',artFamilyChoice:'cinematic'};
 assert.equal(hybridRoute(s,'Un robot dans une ville futuriste avec des ennemis',flags).route,'expanded');
 assert.equal(hybridRoute(s,'Village africain avec monstres',flags).route,'unavailable');
});

test('runtime relevance prefers matching source metadata and uses global contextual search evidence',()=>{
 const red={id:'a',subject:'crystal',source:{member:'Red_Crystal.png'}},blue={id:'b',subject:'crystal',source:{member:'Blue_Crystal.png'}};
 assert.ok(scoreLibraryRecord(blue,'collect blue crystals')>scoreLibraryRecord(red,'collect blue crystals'));
 assert.deepEqual(bestLibraryCandidates([red,blue],'blue crystals'),[blue]);
 const report={sources:[{source:'contextual-variants/props.json',candidates:[{id:'b',score:4}]}]};
 assert.deepEqual(bestLibraryCandidates([red,blue],'crystal',report),[blue]);
 assert.deepEqual(bestLibraryCandidates([red],'blue crystal',report),[red]); // never imports an unqualified candidate
 assert.deepEqual(bestLibraryCandidates([red,blue],'crystal',{sources:[{source:'catalog-premium/index.json',candidates:[{id:'b',score:100}]}]}),[red,blue]);
});
test('Creator passes the actual global search report to runtime variant selection',async()=>{
 const img={width:16,height:16};let seen;
 const result=await generateHybridCreator(config,'A samurai explores a snowy forest, jumps and collects treasure.',{universal:true,aiEnabled:false,searchOptions:{enabled:true,load:async()=>index},generateExpanded:async()=>({...config,preloadedImages:{player:img},assetMeta:{slots:{player:{provider:'catalog'}}}}),attachVariants:async(base,prompt,opts)=>{seen=opts.searchReport;return base;},attachAtlas:async base=>base,plan:async()=>({visual:{missing:[],upgrades:[],details:[],reused:['player'],pendingAnimatedOrReward:[]}})});
 assert.equal(seen.sourceCount,3);assert.equal(seen.mode,'runner');assert.equal(result.assetMeta.librarySearch.search.prompt,seen.prompt);
});
