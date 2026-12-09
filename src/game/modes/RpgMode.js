import Phaser from 'phaser';
import BaseMode from './BaseMode';
import { planRpg, roomPoints } from './rpgPlan.js';
import { getRpgLibrary, installRpgLibrary, setRpgActor, poseRpg } from './rpgLibrary.js';
import { stageRandom } from '../progression.js';

const COLORS={forest:0x305f42,ice:0x6496ad,city:0x3e4567,space:0x303650,lava:0x854735,desert:0x9d7849,water:0x386f78,ruins:0x655a61,default:0x40655a};
const TINT={mage:0xbda2ff,archer:0x93df9c,rogue:0xf5c17a,guardian:0x9fcbff,warrior:0x77edc0};
export default class RpgMode extends BaseMode {
 init(){
  const s=this.scene,c=s.gameConfig;
  this.plan=c.rpg?.version===1?c.rpg:planRpg(c.sourcePrompt,c.themeKey,c.secondaryThemeKey);
  this.stage=1;this.xp=0;this.level=1;this.gold=0;this.potions=2;this.items=0;this.kills=0;this.boon=null;this.energy=5;this.lastAttack=0;this.lastInteract=0;this.move={x:0,y:0};this.inputFlags={};this.labels=[];this.objects=[];this.enemies=[];this.pickups=[];this.width=c.worldWidth||1600;this.height=c.worldHeight||1100;this.fr=this.plan.language==='fr';
  this.msg=this.fr?'Approche le guide.':'Approach the guide.';
 }
 t(fr,en){return this.fr?fr:en;}
 create(){
  const s=this.scene,p=s.player;
  s.physics.world.setBounds(0,0,this.width,this.height);p.body.setAllowGravity(false);p.setCollideWorldBounds(true);p.setDepth(5).setTint(TINT[this.plan.role]||TINT.warrior);
  this.library=installRpgLibrary(s,getRpgLibrary(s.gameConfig));
  setRpgActor(p,this.library.actors.hero,72,this.library.actors.hero?.qualification==='generic-humanoid-fallback'?TINT[this.plan.role]:0xffffff);
  this.decor=s.add.graphics().setDepth(-.5);this.fx=s.add.graphics().setDepth(8);
  this.inputListener=e=>{const d=e.detail||{};if(d.action==='move'){this.move.x=Number(d.x)||0;this.move.y=Number(d.y)||0;}else if(['up','down','left','right'].includes(d.action)){this.inputFlags[d.action]=d.state==='down';}else if(d.state==='down'){if(d.action==='shoot')this.attackQueued=true;if(d.action==='rpg-interact')this.interactQueued=true;if(d.action==='rpg-potion')this.potionQueued=true;if(d.action==='rpg-skill')this.skillQueued=true;}};
  window.addEventListener('game-input',this.inputListener);
  this.makeRoom(1);
  this.publish();
 }
 handleResize(){/* HUD is rendered by the existing React HudHeader. */}
 addLabel(x,y,text,color='#e7fff3'){const a=this.scene.add.text(x,y,text,{fontFamily:'system-ui',fontSize:'16px',fontStyle:'bold',color,stroke:'#101719',strokeThickness:4,align:'center',wordWrap:{width:200}}).setOrigin(.5,1).setDepth(6);this.objects.push(a);return a;}
 makeRoom(stage){
  const s=this.scene,p=s.player;this.stage=stage;
  for(const a of this.objects)if(a.active)a.destroy();for(const e of this.enemies)if(e.sprite.active)e.sprite.destroy();for(const a of this.pickups)if(a.sprite.active)a.sprite.destroy();this.objects=[];this.enemies=[];this.pickups=[];this.npc=null;this.portal=null;
  p.body.reset(145,this.height/2);p.setVelocity(0,0);s.cameras.main.centerOn(p.x,p.y);
  const biome=this.plan.regions[stage-1]||'forest',color=COLORS[biome]||COLORS.default,r=stageRandom(this.plan.seed,stage);
  // Existing arena ground is the base material; the room adds deterministic
  // paths and themed set dressing, not AI-generated images or a second renderer.
  const fallback={forest:'forest_ground',city:'city_ground',space:'space_ground',ice:'ice_tile',lava:'lava_tile',desert:'stone_tile',water:'ice_tile',ruins:'stone_tile'};
  const floor=this.library.grounds[biome]?.key||fallback[biome];
  this.roomFloor?.destroy();
  if(floor&&s.textures.exists(floor)){this.roomFloor=s.add.tileSprite(0,0,this.width,this.height,floor).setOrigin(0,0).setDepth(-.9);const frame=s.textures.getFrame(floor);if(frame?.width<64)this.roomFloor.setTileScale(3);if(['desert','water'].includes(biome))this.roomFloor.setTint(color);}
  this.decor.clear();this.decor.fillStyle(color,.12).fillRect(0,0,this.width,this.height);
  this.decor.fillStyle(0x101d24,.72).fillRect(0,0,this.width,46).fillRect(0,this.height-46,this.width,46).fillRect(0,0,46,this.height).fillRect(this.width-46,0,46,this.height);
  this.decor.fillStyle(0xdac6a0,.18).fillRoundedRect(60,this.height/2-64,this.width-120,128,24).fillRoundedRect(this.width/2-48,60,96,this.height-120,20);
  this.decor.lineStyle(3,0xffffff,.13).strokeRect(48,48,this.width-96,this.height-96);
  // Decorative structures stay out of walk corridors; no misleading collision.
  for(let i=0;i<30;i++){const x=85+r()*(this.width-170),y=80+r()*(this.height-160);if(Math.abs(y-this.height/2)<110||Math.abs(x-this.width/2)<90)continue;this.decor.fillStyle(0x081d22,.25).fillEllipse(x,y+12,68,24);if(biome==='forest'){this.decor.fillStyle(0x203f32,.65).fillCircle(x,y,23);this.decor.fillStyle(0x477a52,.8).fillCircle(x-9,y-9,15);}else if(biome==='city'||biome==='space'){this.decor.fillStyle(0x202c40,.55).fillRoundedRect(x-23,y-20,46,40,5);this.decor.lineStyle(2,0x71d8ee,.3).strokeRoundedRect(x-23,y-20,46,40,5);}else{this.decor.fillStyle(color,.85).fillTriangle(x-23,y+15,x,y-25,x+24,y+15);this.decor.lineStyle(2,0xffffff,.15).strokeTriangle(x-23,y+15,x,y-25,x+24,y+15);}}
  const gate=s.add.rectangle(this.width-115,this.height/2,75,108,0x102e33,.92).setStrokeStyle(4,0xe2bc70).setDepth(1);this.objects.push(gate);this.portal=gate;this.addLabel(gate.x,gate.y-59,this.t('PASSAGE','PASSAGE'),'#ffe4a0');
  if(stage===1||stage===3&&this.plan.quest==='peace'){const x=stage===1?430:this.width-320,y=this.height/2;const a=s.add.sprite(x,y,'topdown_player').setTint(0xd1a2ed).setDisplaySize(56,56).setDepth(4);setRpgActor(a,this.library.actors.npc,76,0xd9c3ff);this.objects.push(a);this.npc=a;this.addLabel(x,y-33,stage===1?this.plan.npc:this.t('Personne à sauver','Lost traveler'),'#f0caff');}
  if(stage===2){const n=this.plan.quest==='peace'?0:Math.max(this.plan.quest==='hunt'?this.plan.goal:0,3+Math.floor(this.plan.difficulty/3));const points=roomPoints(this.plan,stage,n+this.plan.goal);for(let i=0;i<n;i++)this.spawnEnemy(points[i],false,i);if(this.plan.quest!=='hunt')for(let i=0;i<this.plan.goal;i++){const q=points[n+i],sprite=this.library.props.collectible?s.add.image(q.x,q.y,this.library.props.collectible.key).setDisplaySize(42,42).setDepth(3):s.add.star(q.x,q.y,4,8,19,0xffd66d).setStrokeStyle(2,0xfff1b3).setDepth(3);this.pickups.push({sprite});}}
  if(stage===3&&this.plan.quest!=='peace')this.spawnEnemy({x:this.width-350,y:this.height/2},true,0);
  this.msg=stage===1?this.t('Approche le guide pour accepter la quête.','Approach the guide to accept your quest.'):stage===2?this.objective():this.plan.quest==='peace'?this.t('Retrouve le voyageur.','Find the traveler.'):this.t('Vaincs ','Defeat ')+this.plan.boss;
 }
 spawnEnemy(pos,boss,index){const s=this.scene,tex=s.textures.exists('topdown_enemy')?'topdown_enemy':'topdown_player';const sprite=s.physics.add.sprite(pos.x,pos.y,tex).setDepth(4).setTint(boss?0xf3a4ff:[0xff937d,0xc3a3f4,0xe6bc72][index%3]).setDisplaySize(boss?100:52,boss?100:52);const art=this.library.actors[boss?'boss':'enemy'];setRpgActor(sprite,art,boss?104:62,art?.qualification==='generic-humanoid-fallback'?(boss?0xe6a8ff:[0xffb49e,0xc3a3f4,0xe6bc72][index%3]):0xffffff);sprite.body.setAllowGravity(false);sprite.setCollideWorldBounds(true);const hp=boss?12+this.plan.difficulty*2:3+Math.floor(this.plan.difficulty/3);const label=this.addLabel(pos.x,pos.y-(boss?58:32),boss?this.plan.boss:this.plan.enemy,'#ffe0ce');this.enemies.push({sprite,label,hp,max:hp,boss,index,lastHit:0});if(boss)s.setBossHealth(this.plan.boss,hp,hp);}
 objective(){const p=this.plan;return p.quest==='hunt'?this.t('Vaincre ','Defeat ')+p.goal+' '+p.enemy+' · '+this.kills+'/'+p.goal:this.t('Récupérer ','Collect ')+p.goal+' '+p.item+' · '+this.items+'/'+p.goal;}
 ready(){return this.plan.quest==='hunt'?this.kills>=this.plan.goal:this.items>=this.plan.goal;}
 publish(){const s=this.scene;s.progress.rpg={hero:this.plan.hero,level:this.level,xp:this.xp,xpMax:this.level*6,gold:this.gold,potions:this.potions,energy:this.energy,objective:this.msg,room:this.stage,biome:this.plan.regions[this.stage-1],items:this.items,goal:this.plan.goal,assetReport:getRpgLibrary(s.gameConfig)?.report||null};s.publishProgress();}
 award(xp,gold){const s=this.scene;this.xp+=xp;this.gold+=gold;s.score+=gold*10;window.dispatchEvent(new CustomEvent('update-score',{detail:s.score}));if(this.xp>=this.level*6){this.xp-=this.level*6;this.level++;this.energy=5;s.progress.hearts=Math.min(s.progress.maxHearts,s.progress.hearts+1);}}
 jump(){/* no gravity or jump in RPG */}
 interact(time){if(time-this.lastInteract<250)return;this.lastInteract=time;const s=this.scene,p=s.player,d=a=>a?Phaser.Math.Distance.Between(p.x,p.y,a.x,a.y):Infinity;
  if(d(this.npc)<125){if(this.stage===3){s.winGame();return;}if(!this.boon){this.boon='power';this.gold+=5;this.msg=this.t('Quête acceptée. Suis le chemin vers le portail à droite.','Quest accepted. Follow the path to the gate on the right.');s.audio?.play('waveComplete');}else{this.msg=this.t('La porte est à droite.','The gate is on the right.');}this.publish();return;}
  if(d(this.portal)<135){if(this.stage===1&&!this.boon){this.msg=this.t('Parle au guide.','Speak to the guide first.');}else if(this.stage===2&&!this.ready()){this.msg=this.objective();}else if(this.stage<3){const next=this.stage+1;s.completeStage(()=>{this.energy=5;this.makeRoom(next);this.publish();});}else{this.msg=this.t('Accomplis la mission finale.','Finish the final encounter.');}this.publish();return;}
  this.msg=this.t('Approche un guide ou une porte.','Move closer to a guide or gate.');this.publish();
 }
 attack(time,skill){const s=this.scene,p=s.player;if(time-this.lastAttack<(skill?650:340))return;if(skill&&this.energy<1){this.msg=this.t('Mana épuisé.','Not enough mana.');this.publish();return;}const range=skill?340:['mage','archer'].includes(this.plan.role)?255:115;const live=this.enemies.filter(e=>e.hp>0).map(e=>({e,d:Phaser.Math.Distance.Between(p.x,p.y,e.sprite.x,e.sprite.y)})).filter(o=>o.d<=range).sort((a,b)=>a.d-b.d);if(!live.length){this.msg=this.t('Aucune cible à portée.','No target in range.');this.publish();return;}this.lastAttack=time;if(skill)this.energy--;const target=live[0].e;const damage=(skill?4:2)+this.level-1+(this.plan.role==='rogue'&&!skill?1:0);p._rpgAttackUntil=time+430;if(!poseRpg(p,target.sprite.x-p.x,target.sprite.y-p.y,time,'attack'))p.setRotation(Phaser.Math.Angle.Between(p.x,p.y,target.sprite.x,target.sprite.y));this.fx.clear().lineStyle(5,skill?0xb7a6ff:0xffe6aa,.9).lineBetween(p.x,p.y,target.sprite.x,target.sprite.y);s.time.delayedCall(100,()=>this.fx?.clear());target.hp-=damage;s.fx?.enemyHit(target.sprite);if(target.boss)s.setBossHealth(this.plan.boss,Math.max(0,target.hp),target.max);if(target.hp<=0){s.fx?.enemyKilled(target.sprite,100);target.sprite.destroy();target.label.destroy();if(target.boss){this.award(12,30);s.winGame();return;}this.kills++;this.award(3,5);if(this.kills%2===0)this.potions++;this.msg=this.objective();}else this.msg=this.t('Impact : ','Hit: ')+damage;this.publish();
 }
 potion(){const s=this.scene;if(this.potions>0&&s.progress.hearts<s.progress.maxHearts){this.potions--;s.progress.hearts=Math.min(s.progress.maxHearts,s.progress.hearts+2);this.msg=this.t('Potion utilisée.','Potion used.');this.publish();}}
 update(time,delta){const s=this.scene,p=s.player,k=s.keyStates||{};if(!p?.body||s.isGameOver||s.isGamePaused||s.stageComplete)return;let x=this.move.x,y=this.move.y;if(Math.hypot(x,y)<.15){x=(k.ArrowRight||k.KeyD||this.inputFlags.right?1:0)-(k.ArrowLeft||k.KeyA||k.KeyQ||this.inputFlags.left?1:0);y=(k.ArrowDown||k.KeyS||this.inputFlags.down?1:0)-(k.ArrowUp||k.KeyW||k.KeyZ||this.inputFlags.up?1:0);}const len=Math.hypot(x,y);if(len>.05){p.setVelocity(x/len*240,y/len*240);if(!poseRpg(p,x,y,time))p.setRotation(Math.atan2(y,x));}else {p.setVelocity(0,0);poseRpg(p,0,0,time);}
  if(this.npc)poseRpg(this.npc,0,0,time);
  if(this.interactQueued||k._meleeTrigger){this.interactQueued=false;k._meleeTrigger=false;this.interact(time);}
  if(this.attackQueued||k._shootTrigger){this.attackQueued=false;k._shootTrigger=false;this.attack(time,false);}
  if(this.skillQueued||k.KeyG&&!this.gHeld){this.skillQueued=false;this.attack(time,true);}this.gHeld=!!k.KeyG;
  if(this.potionQueued||k.KeyH&&!this.hHeld){this.potionQueued=false;this.potion();}this.hHeld=!!k.KeyH;
  if(s.stageComplete||s.isGameOver)return;
  for(const a of this.pickups){if(a.sprite.active&&Phaser.Math.Distance.Between(p.x,p.y,a.sprite.x,a.sprite.y)<42){a.sprite.destroy();this.items++;this.award(2,2);this.msg=this.objective();this.publish();}}
  for(const e of this.enemies){if(e.hp<=0||!e.sprite.active)continue;const a=e.sprite,dist=Phaser.Math.Distance.Between(p.x,p.y,a.x,a.y),angle=Phaser.Math.Angle.Between(a.x,a.y,p.x,p.y);if(dist<410&&dist>55){const speed=e.boss?90+(e.hp<e.max/2?45:0):85+e.index%3*13;a.setVelocity(Math.cos(angle)*speed,Math.sin(angle)*speed);if(!poseRpg(a,Math.cos(angle),Math.sin(angle),time))a.setRotation(angle);}else {a.setVelocity(0,0);poseRpg(a,0,0,time);}e.label.setPosition(a.x,a.y-(e.boss?58:32));if(dist<64&&time-e.lastHit>1100){e.lastHit=time;s.damagePlayer('hit');this.publish();}}
  if(this.portal)this.portal.setStrokeStyle(4,this.stage===1&&this.boon||this.stage===2&&this.ready()?0x75edb4:0xe2bc70);
 }
 cleanup(){window.removeEventListener('game-input',this.inputListener);for(const a of this.objects||[])if(a.active)a.destroy();for(const e of this.enemies||[])if(e.sprite.active)e.sprite.destroy();for(const a of this.pickups||[])if(a.sprite.active)a.sprite.destroy();this.roomFloor?.destroy();this.decor?.destroy();this.fx?.destroy();}
}
