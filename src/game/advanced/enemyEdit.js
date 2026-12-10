import { enemySheetId, enemyCatalog } from './enemyCatalog.js';
import records from './assets.json' with {type:'json'};

function skinRecord(config) {
  const view=config.gameType==='shooter'?'top':'side';
  const id=enemySheetId(config.quickEnemy,view);
  if (!id) return null;
  return {id,key:'edit-'+id,record:records[id]};
}

// A shared link has just the species. Rehydrate the same sheet on a cold boot.
export function preloadEnemyEdit(scene) {
  const skin=skinRecord(scene.gameConfig);
  if (!skin || scene.textures.exists(skin.key)) return;
  const {record,key}=skin;
  const frames=record.frames ?? {frameWidth:48,frameHeight:48};
  scene.load.spritesheet(key,'assets/advanced/'+record.file+'?v='+record.hash,frames);
}

export async function prepareEnemyEdit(scene,species) {
  const {key,id}=skinRecord({...scene.gameConfig,quickEnemy:species});
  if (scene.textures.exists(key)) return;
  const {loadEnemySheet}=await import('./library.js');
  const {images,slots}=await loadEnemySheet(id);
  if (!scene.sys?.isActive() || scene.isGameOver) throw Error('Open Quick Edit in an active game.');
  if (!scene.textures.exists(key)) scene.textures.addSpriteSheet(key,images.enemy,slots.enemy.frames);
}

export function applyEnemyEdit(scene,enemy) {
  const skin=skinRecord(scene.gameConfig);
  if (!skin || !enemy?.active || !scene.textures.exists(skin.key) || enemy.texture.key===skin.key) return;
  const {record,key}=skin;
  const {displayWidth,displayHeight,body}=enemy;
  const oldWidth=enemy.width,oldHeight=enemy.height;
  const size=[body.sourceWidth/oldWidth,body.sourceHeight/oldHeight];
  const offset=[body.offset.x/oldWidth,body.offset.y/oldHeight];
  enemy.anims?.stop();
  enemy.setTexture(key,0).setDisplaySize(displayWidth,displayHeight).clearTint();
  body.setSize(size[0]*enemy.width,size[1]*enemy.height,false);
  body.setOffset(offset[0]*enemy.width,offset[1]*enemy.height);
  enemy._editFrames=record.frames || {cols:6,rows:4,clips:{run:[0,1,2,3,4,5],idle:[6,7,8],attack:[12,13,14,15],walk:[16,17,18,19],hurt:[20,21]}};
}

export function enemyEditNotice(scene,species) {
  const mode=scene.gameModeManager.activeMode;
  if (scene.gameConfig.gameType!=='platformer' || mode.remainingQuestEnemies>0 && !mode.boss) return '';
  const label=enemyCatalog[species].label;
  const name=label[0].toUpperCase()+label.slice(1);
  return scene.progress.stage<scene.progress.levels
    ? name+' appear in the next level. Follow the exit →'
    : name+' are saved for your next playthrough.';
}
