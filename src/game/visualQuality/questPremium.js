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
 const [obstacle,platform,finish]=motifs[direction?.theme]||motifs.default;
 return {obstacle:namedHazard||obstacle,platform:platform+'; material: '+String(direction?.material||'world material').slice(0,160),
 loot_heart:'one unmistakable red heart-shaped healing relic, three-dimensional painted facets, '+finish,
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
