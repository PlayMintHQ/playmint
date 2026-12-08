// Revision 3 changes only premium Action Quest. Existing saved art is not rewritten.
export const QUEST_LOOT_SLOTS=Object.freeze(['loot_heart','loot_shield','loot_melee']);
const motifs={
 forest:['moss-covered fallen stone or thick exposed root','ancient carved mossy stone ledge','carved relic and bronze leaf ornament'],
 desert:['weathered sandstone ruin or broken pillar','carved sandstone ruin ledge','engraved bronze and amber ornament'],
 ice:['jagged ice-covered stone outcrop','frosted rock ledge with crystalline edges','silver and frosted crystal ornament'],
 lava:['basalt boulder or obsidian outcrop','solid basalt ledge with ember-lit edges','dark metal and ember crystal ornament'],
 city:['solid industrial barrier or damaged machinery','structural metal ledge with bolts and light accents','machined alloy and illuminated inlay'],
 space:['solid meteor rock or mechanical debris','solid space-station alloy ledge','polished alloy and energy inlay'],
 default:['solid isolated rock or ancient architectural debris','solid carved material ledge','engraved metal and gemstone ornament']
};
export function questPropSubjects(direction, namedHazard=null){
 const treatment=direction?.family==='retro'?'detailed crisp 16-bit pixel clusters, limited palette ramps':'three-dimensional painted facets';
 const theme=direction?.world?.startsWith('desert')?'desert':direction?.world?'default':direction?.theme;
 const [obstacle,platform,finish]=motifs[theme]||motifs.default;
 return {obstacle:namedHazard||obstacle,platform:platform+'; material: '+String(direction?.material||'world material').slice(0,160),
 loot_heart:'one unmistakable red heart-shaped healing relic, '+treatment+', '+finish,
 loot_shield:'one unmistakable compact defensive shield, readable shield silhouette, '+finish,
 loot_melee:'one unmistakable sword power-up with a clear blade, guard and hilt, '+finish};
}
export function motionEvidence(steps,minFrames=3){
 const usable=Array.isArray(steps)&&steps.length>=minFrames&&steps.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
 const moving=usable?steps.filter(x=>x>=.035).length:0;
 const peak=usable?Math.max(...steps):0;
 return {pass:!!usable&&moving>=Math.ceil(steps.length*.5)&&peak>=.08,moving,peak};
}
export function validQuestAnimation(frames,minRun=3){
 if(!frames||!Number.isInteger(frames.runFrameCount)||frames.runFrameCount<minRun||
 !Number.isInteger(frames.cols)||!Number.isInteger(frames.rows)||frames.cols<1||frames.rows<1||
 !Number.isInteger(frames.frameWidth)||frames.frameWidth<1||!Number.isInteger(frames.frameHeight)||frames.frameHeight<1)return false;
 const n=frames.cols*frames.rows;
 return frames.runFrameCount<n&&Number.isInteger(frames.idleFrameIndex)&&frames.idleFrameIndex>=frames.runFrameCount&&frames.idleFrameIndex<n;
}
export function questActorPose(frames,phase,moving,hurt){
 if(hurt&&Number.isInteger(frames?.hurtFrameIndex))return {frame:frames.hurtFrameIndex};
 if(['attack','charge','prepare','windup'].includes(phase)&&Number.isInteger(frames?.attackFrameIndex))return {frame:frames.attackFrameIndex};
 if(moving&&validQuestAnimation(frames))return {run:true};
 return {frame:frames?.idleFrameIndex??0};
}

export const QUEST_UPGRADE_KEEP=Object.freeze(['background_far','floor','enemy','boss','projectile','collectible']);
export const QUEST_UPGRADE_REDRAW=Object.freeze(['platform','obstacle','player_sheet',...QUEST_LOOT_SLOTS]);
export const QUEST_UPGRADE_IMAGE_LIMIT=9;
const normQuestPrompt = value=>String(value||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
export function questUpgradeCandidate(entry,config,prompt){
 const p=entry?.assetMeta?.visualQuality?.coherence;
 return !!entry?.id&&!!normQuestPrompt(prompt)&&normQuestPrompt(entry.sourcePrompt)===normQuestPrompt(prompt)&&
 config?.gameType==='platformer'&&entry.config?.gameType==='platformer'&&
 ['illustrated','cinematic'].includes(config.artFamily)&&p?.mode==='platformer'&&p?.family===config.artFamily&&p?.view==='side'&&p?.composition===config.worldComposition&&[2,3].includes(p?.revision)&&p?.complete===true&&p?.backgroundAnchored===true&&!entry.derivedFrom&&!entry.assetMeta?.derivedFrom;
}
export function questUpgradeReady(entry,images,config,prompt){
 if(!questUpgradeCandidate(entry,config,prompt))return false;
 const a=entry.assetMeta,d=a.visualQuality.direction;
 return !!a.design?.subjects?.player&&!!a.design?.styleGuide&&!!d?.material&&d.family===config.artFamily&&d.composition===config.worldComposition&&d.mode==='platformer'&&!!a.bossDesign&&
 QUEST_UPGRADE_KEEP.every(s=>images?.[s]&&a.slots?.[s]&&!a.slots[s].dropped&&!a.slots[s].procedural&&a.slots[s].visualQuality?.status!=='invalid')&&
 !!images?.player&&validQuestAnimation(a.slots?.player?.frames,5)&&
 (a.visualQuality.coherence.revision===2?['enemy','boss'].every(s=>!a.slots[s].frames):[...QUEST_LOOT_SLOTS,'platform','obstacle'].every(s=>images[s]&&a.slots?.[s]?.provider==='gemini'&&!a.slots[s].dropped)&&['enemy','boss'].every(s=>validQuestAnimation(a.slots[s].frames,3)));
}
