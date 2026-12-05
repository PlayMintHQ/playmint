import assert from 'node:assert/strict';
import {worldComposition,compositionInstruction,premiumCoreSlots,premiumPackContract,canReusePremiumPack,PREMIUM_PACK_REV} from '../src/game/visualQuality/coherence.js';
assert.equal(worldComposition('platformer','ancient forest'),'immersive');
assert.equal(worldComposition('platformer','vue panoramique'),'panorama');
assert.equal(worldComposition('shooter','panorama'),'overhead');
assert.match(compositionInstruction('immersive'),/Minimize empty sky/);
const direction={family:'illustrated',mode:'platformer',view:'side',composition:'immersive'};
const images=Object.fromEntries(premiumCoreSlots('platformer').map(s=>[s,{}]));
const meta=Object.fromEntries(Object.keys(images).map(s=>[s,{}]));
for(const slot of Object.keys(meta))meta[slot].provider='gemini';
for(const slot of ['player','enemy','boss']){const hero=slot==='player';Object.assign(meta[slot],{motionVerified:true,frames:hero?{cols:7,rows:1,runFrameCount:5,idleFrameIndex:5,jumpFrameIndex:6,frameWidth:128,frameHeight:128}:{cols:3,rows:2,runFrameCount:3,idleFrameIndex:3,attackFrameIndex:4,hurtFrameIndex:5,frameWidth:128,frameHeight:128}});}
for(const slot of ['player','enemy','boss']){const m=meta[slot];m.actionMotionVerified=true;Object.assign(m.frames,{cols:4,rows:4,clips:{attack:[7,8,9],walk:[10,11,12],hurt:[13,14]}});}

const good=premiumPackContract({direction,images,meta,backgroundAnchored:true});
assert.equal(good.complete,true);
assert.equal(premiumPackContract({direction,images:{...images,boss:null},meta,backgroundAnchored:true}).complete,false);
assert.equal(premiumPackContract({direction,images,meta:{...meta,player:{visualQuality:{issues:['backdrop-residue']}}},backgroundAnchored:true}).complete,false);
assert.equal(canReusePremiumPack({assetMeta:{visualQuality:{coherence:good}}},'illustrated','platformer','panorama'),false);
assert.equal(canReusePremiumPack({assetMeta:{visualQuality:{coherence:good}}},'illustrated','platformer','immersive'),true);
assert.equal(canReusePremiumPack({assetMeta:{visualQuality:{coherence:{...good,revision:1}}}},'illustrated','platformer'),false);
assert.equal(PREMIUM_PACK_REV,2);
console.log('PASS premium composition, boss and cache contract');
assert.equal(premiumPackContract({direction,images,meta:{...meta,player:{animationFailed:'bad frames'}},backgroundAnchored:true}).complete,false);
