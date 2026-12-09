import {buildAuthoredRpgSet} from './rpgAuthoredArt.js';
function actorOK(r){const f=r?.frames||r;return r?.view==='topdown'&&Number.isInteger(f.frameWidth)&&Number.isInteger(f.frameHeight)&&f.cols*f.frameWidth===r.width&&f.rows*f.frameHeight===r.height&&Array.isArray(f.clips?.run)&&Array.isArray(f.clips?.idle);}
export function pickRpgActors(plan,records){
 const sci=['city','space'].includes(plan.regions?.[0]);
 const mage=records.find(r=>r.id==='mage-topdown-directional'&&actorOK(r));
 const robot=records.find(r=>r.id==='ual-robot-topdown'&&actorOK(r));
 return {hero:plan.role==='mage'&&!sci?mage:null,npc:!sci?mage:null,enemy:sci?robot:null,boss:sci&&plan.bossKind==='robot'?robot:null};
}
const ready=new Map();
const keyFor=c=>JSON.stringify([c.sourcePrompt,c.rpg?.regions,c.rpg?.role,c.rpg?.bossKind,'retro-v3']);
export const getRpgLibrary=c=>ready.get(keyFor(c));
export async function prepareRpgLibrary(config,onProgress){
 const key=keyFor(config);if(ready.has(key))return ready.get(key);
 const p={...(config.rpg||{role:'warrior',regions:[config.themeKey||'forest'],bossKind:'champion',enemy:'Sentinel'}),art:'retro'};
 onProgress?.('[RPG] Building one coherent 16-bit world',78);
 const set=await buildAuthoredRpgSet(p);
 if(!set)throw Error('This RPG scenario is not supported by the unified art set.');
 const result={art:'retro',actors:set.actors,grounds:set.grounds,props:set.props,aiProps:{},harmony:{directionId:set.directionId,palettes:set.palettes,authored:true},report:{library:set.report,fallback:[],providerCalls:0,harmony:'unified-16-bit',aiPack:'not-used'}};
 ready.set(key,result);onProgress?.('[RPG] Unified 16-bit art ready',95);return result;
}
export function installRpgLibrary(scene,library){
 if(!library)throw Error('RPG art set must be prepared before starting.');
 const out={art:library.art||'retro',actors:{},grounds:{},props:{},aiProps:{},harmony:library.harmony||null};
 for(const [group,slots] of Object.entries({actors:library.actors,grounds:library.grounds,props:library.props,aiProps:library.aiProps||{}})){
  for(const [slot,a] of Object.entries(slots)){
   const key='pm-rpg-'+group+'-'+slot+'-'+a.rec.sha256.slice(0,12);
   const frames=a.rec.frames||(group==='actors'?a.rec:null);
   if(!scene.textures.exists(key)){if(frames)scene.textures.addSpriteSheet(key,a.image,{frameWidth:frames.frameWidth,frameHeight:frames.frameHeight});else if(group==='aiProps'||a.image instanceof HTMLCanvasElement)scene.textures.addCanvas(key,a.image);else scene.textures.addImage(key,a.image);}
   if(group==='props'&&a.qualification==='environment-bank-preview-decoration')scene.textures.get(key).setFilter(1);
   if(group==='actors'||group==='aiProps'||library.harmony)scene.textures.get(key).setFilter(library.art==='retro'?1:0);
   out[group][slot]={key,frames,qualification:a.qualification};
  }
 }
 return out;
}
export function setRpgActor(sprite,a,target,tint){
 if(!a)return false;
 const f=a.frames,b=f.idleBox;
 sprite.setTexture(a.key,f.idleFrameIndex).setRotation(0).setScale(target/Math.max(b.right-b.left,b.bottom-b.top)).setTint(tint||0xffffff);
 if(sprite.body){const r=Math.max(8,Math.min(17,Math.min(b.right-b.left,b.bottom-b.top)*.4));sprite.body.setCircle(r,(b.left+b.right)/2-r,(b.top+b.bottom)/2-r);}
 sprite._rpgArt=a;sprite._rpgDir='down';return true;
}
export function poseRpg(sprite,vx,vy,time,state){
 const a=sprite?._rpgArt;if(!a)return false;
 const f=a.frames,dir=Math.abs(vx)>Math.abs(vy)?(vx<0?'left':'right'):Math.abs(vy)>.01?(vy<0?'up':'down'):sprite._rpgDir||'down';
 if(Math.hypot(vx,vy)>.01)sprite._rpgDir=dir;
 const moving=Math.hypot(vx,vy)>.01;
 const action=state||(sprite._rpgAttackUntil>time?'attack':moving?'walk':'idle');
 const clip=(f.directions?.[dir]||f.clips)?.[action]||f.clips?.[action]||f.clips?.idle;
 if(clip?.length){const frame=clip[Math.floor(time/115)%clip.length];if(sprite.frame?.name!==frame)sprite.setFrame(frame);}
 if(f.directions)sprite.setRotation(0);else if(moving)sprite.setRotation(Math.atan2(vy,vx));
 return true;
}
