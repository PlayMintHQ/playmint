import test from 'node:test';
import assert from 'node:assert/strict';
import {libraryPackReadiness} from '../src/game/assetPipeline/libraryPackReadiness.js';
import {worldQualityProfile} from '../src/game/visualQuality/worldQuality.js';
test('all established styles and modes reject empty or texture-only packs',()=>{
 for(const mode of ['runner','platformer','shooter','rpg-lite','football-lite','fighting-arena','racing-rush'])
 for(const family of ['retro','illustrated','cinematic']){
  const empty=libraryPackReadiness(null,mode,family);
  assert.equal(empty.ready,false);assert.ok(empty.missing.length>0);
  assert.equal(libraryPackReadiness({slots:{floor:{origin:'catalog-original'}}},mode,family).ready,false);
 }
});
test('synthetic complete contract is accepted but old assets, wrong view and missing motion are rejected',()=>{
 const mode='platformer',family='retro',profile=worldQualityProfile(mode,family);
 const pack={worldKey:'synthetic',worldReview:'pass',mobileReview:'pass',desktopReview:'pass',fallbackSlots:[],slots:{}};
 const required=libraryPackReadiness(null,mode,family).required;
 for(const slot of required)pack.slots[slot]={origin:'catalog-adapted',medium:'native-pixel-2d',family,view:profile.view,worldKey:pack.worldKey,technicalQA:'pass',artReview:'pass',path:'/assets/test.png',width:64,height:64,sources:[{id:'synthetic',medium:'native-pixel-2d',archive:'test.zip',path:'x.png',license:{reviewed:true,commercialUse:true,redistribution:true}}],clips:Object.fromEntries((profile.roles[slot]||[]).map(s=>[s,{verified:true,distinctFrames:3}]))};
 assert.equal(libraryPackReadiness(pack,mode,family).ready,true);
 const rendered=structuredClone(pack);rendered.slots.player.origin='catalog-rendered';assert.equal(libraryPackReadiness(rendered,mode,family).ready,false);
 const source3d=structuredClone(pack);source3d.slots.player.sources[0].medium='3d';assert.equal(libraryPackReadiness(source3d,mode,family).ready,false);
 const wrong=structuredClone(pack);wrong.slots.player.origin='legacy';assert.equal(libraryPackReadiness(wrong,mode,family).ready,false);
 const camera=structuredClone(pack);camera.slots.player.view='topdown';assert.equal(libraryPackReadiness(camera,mode,family).ready,false);
 const motion=structuredClone(pack);delete motion.slots.enemy.clips.attack;assert.equal(libraryPackReadiness(motion,mode,family).ready,false);
 const fallback=structuredClone(pack);fallback.fallbackSlots=['background_far'];assert.equal(libraryPackReadiness(fallback,mode,family).ready,false);
});
