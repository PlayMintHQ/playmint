import test from 'node:test';
import assert from 'node:assert/strict';
import {correctLibraryGame,correctionSearchPrompt} from '../src/game/assetPipeline/libraryCorrection.js';
import {interpretEditPrompt} from '../src/game/gameEditor.js';
function base(){
 return {gameType:'runner',artFamily:'retro',artFamilyChoice:'retro',themeKey:'forest',sourcePrompt:'forest runner',layoutSeed:'test',runSpeed:400,catalogWorldPreview:'native-mist-forest-v1',
 preloadedImages:{collectible:{width:64,height:64},floor:{width:128,height:64},player:{width:128,height:128}},
 assetMeta:{slots:{collectible:{provider:'catalog',width:64,height:64},floor:{provider:'catalog',width:128,height:64},player:{provider:'catalog',width:128,height:128}}}};
}
const search=async()=>({sourceCount:3,scope:'imported-runtime-indexes-only'});
test('historical editor recognizes targeted French pickup replacement with no paid text call',async()=>{
 const b=base(),edit=await interpretEditPrompt(b,'Remplace les pièces par des cristaux violets',{localOnly:true});
 assert.equal(edit.intent,'restyle');assert.deepEqual(edit.assetTargets,['collectibles']);
 assert.equal(correctionSearchPrompt('Remplace les pièces par des cristaux violets',['collectible']),'collect des cristaux violets');
});
test('correction changes only the requested art and keeps gameplay; all indexes queried before matching',async()=>{
 const b=base(),log=[],image={width:64,height:64};
 const r=await correctLibraryGame(b,'Remplace les pièces par des cristaux violets',{search:async()=>{log.push('search');return search();},attachVariants:async(c,q)=>{log.push('variants');assert.match(q,/cristaux violets/);return c;},attachAtlas:async c=>({...c,preloadedImages:{...c.preloadedImages,collectible:image},assetMeta:{...c.assetMeta,fullPixelAtlas:{status:'selected-preview-candidate'}}}),generatePartial:async()=>{throw Error('must not spend')}});
 assert.equal(r.applied,true);assert.equal(r.restart,true);assert.equal(r.config.preloadedImages.collectible,image);assert.equal(r.config.preloadedImages.floor,b.preloadedImages.floor);assert.equal(r.config.layoutSeed,b.layoutSeed);assert.equal(r.config.sourcePrompt,b.sourcePrompt);assert.deepEqual(log,['search','variants']);
});
test('missing targeted artwork keeps original game when AI off; scoped provider receives only unresolved slot',async()=>{
 const b=base(),opts={search,attachVariants:async c=>c,attachAtlas:async c=>c};let calls=0;
 const r=await correctLibraryGame(b,'Remplace les pièces par des cristaux violets',{...opts,generatePartial:async()=>{calls++;}});
 assert.equal(r.applied,false);assert.equal(calls,0);
 const out=await correctLibraryGame(b,'Remplace les pièces par des cristaux violets',{...opts,aiEnabled:true,generatePartial:async({slots})=>{calls++;assert.deepEqual(slots,['collectible']);return {preloadedImages:{collectible:{width:64,height:64}},meta:{collectible:{provider:'gemini',width:64,height:64}}};}});
 assert.equal(out.applied,true);assert.equal(calls,1);assert.equal(out.config.preloadedImages.player,b.preloadedImages.player);
});
