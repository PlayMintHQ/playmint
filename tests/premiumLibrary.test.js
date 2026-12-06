import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {selectLibraryReference,directCatalogCandidates} from '../src/game/assetPipeline/premiumLibrary.js';
import {qualifiedCatalogMeta,compareLibraryQuality} from '../src/game/assetPipeline/catalogQualification.js';
import {assetNeed} from '../src/game/visualQuality/assetReuseContract.js';
const root=new URL('../public/assets/catalog-premium/',import.meta.url),records=JSON.parse(readFileSync(new URL('index.json',root))).records;
const direction={family:'illustrated',theme:'forest'};
test('reference originals are exact high-resolution licensed images; no false premium approval',()=>{
 assert.equal(records.length,28);
 for(const a of records){const b=readFileSync(new URL('references/'+a.id+'.png',root));assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256);assert.equal(b.readUInt32BE(16),a.width);assert.equal(b.readUInt32BE(20),a.height);assert.equal(a.referenceOnly,true);}
 assert.equal(selectLibraryReference(records,{direction,slot:'obstacle',subject:'large forest boulder'}).id,'kitbitz-ref-2');
 assert.equal(selectLibraryReference(records,{direction,slot:'obstacle',subject:'fallen log'}).id,'kitbitz-ref-14');
 assert.equal(selectLibraryReference(records,{direction:{family:'cinematic',theme:'space'},slot:'obstacle',subject:'cargo crate'}).id,'kitbitz-ref-7');
 assert.equal(selectLibraryReference(records,{direction:{family:'retro',theme:'forest'},slot:'obstacle',subject:'rock'}),null);
});
test('direct reuse requires actual style, identity, geometry, rights and human/technical approval',()=>{
 const d={version:1,family:'cinematic',theme:'forest',mode:'runner',view:'side',style:'painted',material:'wood',composition:'immersive'};
 const need=assetNeed({mode:'runner',slot:'loot_chest',direction:d,identity:'chest',geometryKey:'g',neutral:true});
 assert.ok(need);
 const a={...records[0],referenceOnly:false,family:'cinematic',artReview:'pass',technicalQA:'pass',qualityRank:4,contract:{...need,quality:'pass',width:records[0].width,height:records[0].height,neutralVerified:true}};
 assert.equal(directCatalogCandidates([a],need,'cinematic').length,1);
 assert.equal(directCatalogCandidates([{...a,referenceOnly:true}],need,'cinematic').length,0);
 assert.equal(directCatalogCandidates([{...a,artReview:'pending'}],need,'cinematic').length,0);
 assert.equal(directCatalogCandidates([{...a,license:{...a.license,reviewed:false}}],need,'cinematic').length,0);
 assert.equal(directCatalogCandidates([{...a,contract:{...a.contract,identity:'other'}}],need,'cinematic').length,0);
 assert.equal(directCatalogCandidates(records,need,'cinematic').length,0);
 assert.equal(qualifiedCatalogMeta({provider:'catalog',catalogQualification:{...a,assetId:a.id}}),true);
 assert.equal(qualifiedCatalogMeta({provider:'catalog'}),false);
});
test('artistic qualification outranks source dimensions',()=>{
 const a={id:'a',artReview:'pass',qualityRank:5,width:100,height:100},b={id:'b',artReview:'pass',qualityRank:3,width:4000,height:4000};
 assert.equal([b,a].sort(compareLibraryQuality)[0].id,'a');
});

test('expanded sources provide distinct themed references for non-forest worlds',()=>{
 for(const [theme,slot,subject,id] of [['lava','loot_chest','closed obsidian chest','kitbitz-ref-8'],['desert','obstacle','cactus','kitbitz-ref-21'],['space','platform','metal platform','kitbitz-ref-23'],['ice','obstacle','pine tree','kitbitz-ref-26']])assert.equal(selectLibraryReference(records,{direction:{family:'cinematic',theme},slot,subject}).id,id);
});
