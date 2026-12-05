import assert from 'node:assert/strict';
import { premiumPackContract, canReusePremiumPack, isLegacyWorldReference, premiumCoreSlots, referenceInstruction } from '../src/game/visualQuality/coherence.js';
const direction={family:'illustrated',mode:'platformer',view:'side',composition:'immersive'};
const slots=premiumCoreSlots(direction.mode);
const images=Object.fromEntries(slots.map(s=>[s,{}]));
const meta=Object.fromEntries(slots.map(s=>[s,{dropped:false}]));
for(const slot of Object.keys(meta))meta[slot].provider='gemini';
for(const slot of ['player','enemy','boss']){const hero=slot==='player';Object.assign(meta[slot],{motionVerified:true,frames:hero?{cols:7,rows:1,runFrameCount:5,idleFrameIndex:5,jumpFrameIndex:6,frameWidth:128,frameHeight:128}:{cols:3,rows:2,runFrameCount:3,idleFrameIndex:3,attackFrameIndex:4,hurtFrameIndex:5,frameWidth:128,frameHeight:128}});}
for(const slot of ['player','enemy','boss']){const m=meta[slot];m.actionMotionVerified=true;Object.assign(m.frames,{cols:4,rows:4,clips:{attack:[7,8,9],walk:[10,11,12],hurt:[13,14]}});}

const coherence=premiumPackContract({direction,images,meta,backgroundAnchored:true,legacyReferenceId:'original'});
const entry={id:'original',sourcePrompt:'Ice Quest',config:{gameType:'platformer'},assetMeta:{view:'side',visualQuality:{coherence}}};
assert.equal(coherence.complete,true);
assert.equal(canReusePremiumPack(entry,'illustrated','platformer'),true);
assert.equal(canReusePremiumPack(entry,'cinematic','platformer'),false);
assert.equal(canReusePremiumPack(entry,'illustrated','runner'),false);
assert.equal(canReusePremiumPack({},'illustrated','platformer'),false);
assert.equal(canReusePremiumPack({},'retro','platformer'),false);
assert.equal(premiumPackContract({direction,images,meta,backgroundAnchored:false}).complete,false);
assert.equal(premiumPackContract({direction,images:{...images,enemy:null},meta,backgroundAnchored:true}).complete,false);
assert.equal(premiumPackContract({direction,images,meta:{...meta,enemy:{dropped:true}},backgroundAnchored:true}).complete,false);
assert.equal(isLegacyWorldReference(entry,' ICE   QUEST ','platformer'),true);
assert.equal(isLegacyWorldReference(entry,'Lava Quest','platformer'),false);
assert.equal(isLegacyWorldReference(entry,'Ice Quest','runner'),false);
assert.equal(isLegacyWorldReference({...entry,derivedFrom:'x'},'Ice Quest','platformer'),false);
assert.match(referenceInstruction('background_far',true),/recompose/);
assert.match(referenceInstruction('enemy',false),/Do not copy the scenery/);
console.log('PASS premium coherence contract');

assert.equal(premiumCoreSlots('shooter').includes('obstacle'),false);
assert.equal(premiumPackContract({direction,images,meta,backgroundAnchored:true,requiredExtraSlots:['cover']}).complete,false);
assert.equal(premiumPackContract({direction,images,meta:{...meta,background_far:{groundSource:'procedural'}},backgroundAnchored:true}).complete,false);
