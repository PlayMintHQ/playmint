import {exitDesigns} from './exitDesigns.js';
import { actorSheetId,framesFor,sceneWorld } from './actorLibrary.js';
import { enemyCatalog } from './enemyCatalog.js';
import { visibleBounds } from '../modes/platformerPlacement.js';
import records from './assets.json' with {type:'json'};

function skinRecord(config,role,species) {
  if(typeof species!=='string')return null;
  const view=config.gameType==='shooter'?'top':'side';
  const id=actorSheetId(species,view,sceneWorld(config),role);
  return id && {id,key:'edit-'+id,record:records[id],frames:framesFor(id)};
}

export function preloadActorEdits(scene) {
  const {gameConfig:cfg}=scene;
  if(Object.values(exitDesigns).some(d=>d.id===cfg.quickExit) && !scene.textures.exists('exit-design-'+cfg.quickExit)){
    const record=records[cfg.quickExit];
    scene.load.image('exit-design-'+cfg.quickExit,'assets/advanced/'+record.file+'?v='+record.hash);
  }
  const queued=new Set();
  for(const [role,id] of [['player',cfg.quickPlayer],['enemy',cfg.quickEnemy]]){
    const skin=skinRecord(cfg,role,id);
    if (!skin || queued.has(skin.key) || scene.textures.exists(skin.key))continue;
    scene.load.spritesheet(skin.key,'assets/advanced/'+skin.record.file+'?v='+skin.record.hash,skin.frames);
    queued.add(skin.key);
  }
}

// Load both sheets before an atomic edit touches either actor. The same decoded
// library entry serves role changes, new games and repeated requests.
export async function prepareActorEdits(scene,request) {
  const {loadActorSheet}=await import('./library.js');
  const exit=request.changes?.quickExit;
  if(exit && Object.values(exitDesigns).some(d=>d.id===exit) && !scene.textures.exists('exit-design-'+exit)){
    const image=await loadActorSheet(exit);
    if(!scene.sys?.isActive() || scene.isGameOver)throw Error('The active scene changed. Your edit is kept.');
    if(!scene.textures.exists('exit-design-'+exit))scene.textures.addImage('exit-design-'+exit,image);
  }
  const pending=new Map();
  for(const role of ['player','enemy']){
    if(!request[role])continue;
    const skin=skinRecord(scene.gameConfig,role,request[role]);
    if(!skin)throw Error('Missing '+role+' artwork for this view.');
    if(!scene.textures.exists(skin.key))pending.set(skin.key,skin);
  }
  await Promise.all([...pending.values()].map(async skin=>{
    const image=await loadActorSheet(skin.id);
    if(!scene.sys?.isActive() || scene.isGameOver)throw Error('The active scene changed. Your edit is kept.');
    if(!scene.textures.exists(skin.key))scene.textures.addSpriteSheet(skin.key,image,skin.frames);
  }));
}

export function alignEditedFacing(actor){
  const anchor=actor?._editAnchor;
  if(!anchor || anchor.flipped===actor.flipX)return;
  // Phaser mirrors a frame about its midpoint. Some third-party atlases have
  // asymmetric transparent padding, so keep the visible actor over its body.
  const center=actor.flipX?actor.width-anchor.center:anchor.center;
  const originX=center-anchor.relativeCenter/actor.scaleX;
  actor.setDisplayOrigin(originX,actor.displayOriginY);
  actor.body.setOffset(originX+anchor.left/actor.scaleX,actor.body.offset.y);
  anchor.flipped=actor.flipX;
}

function applySkin(scene,actor,role,species) {
  if(!species || !actor?.active || !actor.body)return;
  const skin=skinRecord(scene.gameConfig,role,species);
  if(!skin || actor.texture.key===skin.key || !scene.textures.exists(skin.key))return;
  const {body}=actor;
  const top=scene.gameConfig.gameType==='shooter';
  const original=visibleBounds(actor.frame);
  const size=actor._baseArtSize || {
    height:(original.bottom-original.top)*actor.scaleY,
    width:(original.right-original.left)*actor.scaleX,
  };
  actor._baseArtSize=size;
  // Preserve the entire collision shape, including its world-space offset
  // relative to the sprite. Changing a texture must not teleport the fighter.
  const width=body.sourceWidth*actor.scaleX, height=body.sourceHeight*actor.scaleY;
  const left=(body.offset.x-actor.displayOriginX)*actor.scaleX;
  const upper=(body.offset.y-actor.displayOriginY)*actor.scaleY;
  const circle=body.isCircle;
  actor.anims?.stop();
  actor.setTexture(skin.key,skin.frames.idleFrameIndex ?? 0);
  const bounds=visibleBounds(actor.frame);
  const artHeight=bounds.bottom-bounds.top, artWidth=bounds.right-bounds.left;
  const target=top ? Math.max(size.height,size.width)
    : role==='enemy' && species==='robot' ? Math.max(size.height, Math.min(height*1.15,size.height*1.18)) : size.height;
  const scale=target/Math.max(1,top?Math.max(artHeight,artWidth):artHeight);
  actor.setScale(scale);
  const baseY=top?(bounds.top+bounds.bottom)/2:bounds.bottom;
  const originY=baseY-(upper+height*(top ? 0.5 : 1))/scale;
  actor.setDisplayOrigin(actor.width/2,originY);
  if(circle)body.setCircle(width/(2*scale));
  else body.setSize(width/scale,height/scale,false);
  body.setOffset(actor.displayOriginX+left/scale,originY+upper/scale);
  actor._editAnchor={center:(bounds.left+bounds.right)/2,relativeCenter:left+width/2,left};
  alignEditedFacing(actor);
  body.updateFromGameObject();
  actor._editFrames=skin.frames;
  actor._pmMotionState=null;
}

export function applyPlayerEdit(scene) {
  applySkin(scene,scene.player,'player',scene.gameConfig.quickPlayer);
}
export function applyEnemyEdit(scene,enemy) {
  applySkin(scene,enemy,'enemy',scene.gameConfig.quickEnemy);
}

export function enemyEditNotice(scene,species) {
  if (!species) return '';
  const mode=scene.gameModeManager.activeMode;
  if (scene.gameConfig.gameType!=='platformer' || mode.remainingQuestEnemies>0 && !mode.boss) return '';
  const label=enemyCatalog[species]?.label || species;
  const name=label[0].toUpperCase()+label.slice(1);
  return scene.progress.stage<scene.progress.levels
    ? name+' appear in the next level. Follow the exit →'
    : name+' are saved for your next playthrough.';
}
