import { questPropSubjects } from './questPremium.js';
import { findGameMode } from '../modes/catalog.js';
export const WORLD_QUALITY_REV=1;
export const isCoherentFamily=family=>['retro','illustrated','cinematic'].includes(family);
const styles={retro:'High-detail SNES/Neo Geo 16-bit pixel art; intentional pixel clusters, controlled palette ramps, crisp pixel edges, dithered depth, no antialiasing or smooth painting',illustrated:'Detailed hand-painted illustration, layered materials and consistent contours',cinematic:'Cinematic stylized realism, believable anatomy, material detail and directional film lighting'};
const profiles={
 'action-quest':{environment:['background_far','floor','platform','obstacle'],roles:{player:['idle','walk','run','jump','attack','hurt','death'],enemy:['idle','walk','run','attack','hurt','death'],boss:['idle','walk','run','attack','hurt','death']},items:['collectible','loot_heart','loot_shield','loot_melee','projectile']},
 runner:{environment:['background_far','floor','platform','obstacle'],roles:{player:['idle','run','jump','hurt','death']},items:['collectible','loot_shield','loot_gem','loot_magnet','loot_double']},
 'shooter-arena':{environment:['background_far','floor','cover','rim','surround','hazard'],roles:{player:['idle','walk','run','fire','hurt','death'],enemy:['idle','walk','run','attack','hurt','death'],boss:['idle','move','attack','hurt','death']},items:['projectile','collectible','loot_heart','loot_shield','loot_triple','loot_rapid','loot_pierce']},
 'rpg-lite':{environment:['background_far','floor','obstacle','building','prop'],roles:{player:['idle','walk','run','attack','hurt','death'],npc:['idle','walk','interact'],enemy:['idle','walk','run','attack','hurt','death'],boss:['idle','move','attack','hurt','death']},items:['loot_heart','loot_shield','loot_melee','relic']},
 'football-lite':{environment:['background_far','field','goal','stadium'],roles:{player:['idle','walk','run','kick','pass','tackle','hurt'],opponent:['idle','walk','run','kick','tackle'],goalkeeper:['idle','move','dive','save']},items:['ball']},
 'fighting-arena':{environment:['background_far','floor','stage_prop'],roles:{player:['idle','walk','run','attack','block','dodge','jump','hurt','death'],enemy:['idle','walk','attack','block','dodge','hurt','death']},items:['effect']},
 'racing-rush':{environment:['background_far','road','barrier','obstacle'],roles:{vehicle:['idle','drive','turn','brake','boost','damage','crash'],opponent:['drive','turn','brake','crash']},items:['boost','repair']}
};
export function worldQualityProfile(mode,family){const m=findGameMode(mode);if(!m||!isCoherentFamily(family))return null;return {...profiles[m.id],mode:m.id,view:m.view,playable:m.playable,family,style:styles[family],revision:WORLD_QUALITY_REV};}
export function qualityStyle(family){return styles[family]||'';}
export function qualityComposition(mode,prompt=''){const m=findGameMode(mode);if(m?.view==='topdown')return 'overhead';return /\b(panorama|panoramic|wide vista|distant vista|vue panoramique|grand panorama)\b/i.test(prompt)?'panorama':'immersive';}
export function validClip(frames,clip,min=2){const n=(frames?.cols||0)*(frames?.rows||0);return Array.isArray(clip)&&clip.length>=min&&new Set(clip).size===clip.length&&clip.every(i=>Number.isInteger(i)&&i>=0&&i<n);}
export function actionFrames(frames,action){const clip=frames?.clips?.[action];return validClip(frames,clip)?clip:null;}
export function actionPose(frames,{attackElapsed=null,hurt=false,hurtElapsed=0,moving=false,walking=false,attackDuration=300}={}){if(hurt&&Number.isInteger(frames?.hurtFrameIndex)){const clip=actionFrames(frames,'hurt');return {frame:clip?clip[Math.max(0,Math.min(clip.length-1,Math.floor(hurtElapsed*clip.length/160)))]:frames.hurtFrameIndex};}if(attackElapsed!==null&&attackElapsed>=0&&attackElapsed<attackDuration){const clip=actionFrames(frames,'attack');if(clip)return {frame:clip[Math.min(clip.length-1,Math.floor(attackElapsed*clip.length/attackDuration))]};if(Number.isInteger(frames?.attackFrameIndex))return {frame:frames.attackFrameIndex};}if(moving)return {action:walking&&actionFrames(frames,'walk')?'walk':'run'};return {frame:frames?.idleFrameIndex??0};}

export const modeLootSlots = mode => (worldQualityProfile(mode,'retro')?.items||[]).filter(s=>s.startsWith('loot_'));
export const allLootSlots=[...new Set([...['platformer','runner','shooter'].flatMap(modeLootSlots),'loot_chest','loot_chest_open'])];
const rewardShapes={loot_heart:'red heart-shaped healing relic',loot_shield:'compact defensive shield',loot_melee:'clearly readable sword power-up',loot_gem:'faceted gemstone',loot_magnet:'U-shaped attraction relic or magnetic device',loot_double:'matching pair of scoring tokens',loot_triple:'three-pronged projectile upgrade relic',loot_rapid:'double-chevron rapid-fire upgrade device',loot_pierce:'pointed piercing-projectile upgrade relic'};
export function modeLootSubjects(mode,direction){const shared=questPropSubjects(direction);return Object.fromEntries(modeLootSlots(mode).map(slot=>[slot,shared[slot]||('One isolated '+rewardShapes[slot]+'; readable silhouette, no text, world material: '+String(direction?.material||'world material').slice(0,100)+'; '+qualityStyle(direction?.family))]));}
// Deliberate icon projection, never a camera-dependent scene or actor. These
// slots are already rendered as collectible icons in the current engines.
export const neutralLootSlot=(slot,direction)=>isCoherentFamily(direction?.family)&&(modeLootSlots(direction?.mode).includes(slot)||(['runner','platformer','shooter'].includes(direction?.mode)&&['loot_chest','loot_chest_open'].includes(slot)));
export function neutralLootStyle(slot,direction){if(!neutralLootSlot(slot,direction))return null;return `${qualityStyle(direction.family)}. Isolated front-facing collectible icon, readable from any game camera, centered symmetrical projection with no perspective depth, no ground contact, no scene or cast shadow. Match the world palette ${direction.palette||'restrained palette'}, accent ${direction.accent||'world accent'} and ${direction.lighting||'world lighting'}. Respect the requested object's own material and silhouette.`;}

// Drive actual delivered frame indices with the scene clock. Repeated update
// calls never reset the cycle; slow and fast movement share a stable gait.
export function verifiedLocomotionFrame(frames,elapsedMs,{walking=false,speedRatio=1}={}){
 const n=(frames?.cols||0)*(frames?.rows||0),count=frames?.runFrameCount;
 if(!Number.isInteger(count)||count<3||count>=n||!Number.isFinite(elapsedMs))return null;
 const clip=walking? actionFrames(frames,'walk') : null;
 const indices=clip||Array.from({length:count},(_,i)=>i);
 const fps=(walking?8:12)*Math.max(.7,Math.min(1.3,Number.isFinite(speedRatio)?speedRatio:1));
 return indices[Math.floor(Math.max(0,elapsedMs)*fps/1000)%indices.length];
}
