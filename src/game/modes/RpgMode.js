import {compileRpgStory,rpgObjective,bossStrike} from './rpgStory.js';
import {rpgBiomeProp} from './rpgHarmony.js';
import Phaser from 'phaser';
import BaseMode from './BaseMode';
import { planRpg, roomPoints } from './rpgPlan.js';
import { getRpgLibrary, installRpgLibrary, setRpgActor, poseRpg } from './rpgLibrary.js';
import { drawRpgTerrain } from './rpgWorld.js';
import { rpgArt } from './rpgArt.js';

const COLORS={forest:0x305f42,ice:0x6496ad,city:0x3e4567,space:0x303650,lava:0x854735,desert:0x9d7849,water:0x386f78,ruins:0x655a61,default:0x40655a};
const TINT={mage:0xbda2ff,archer:0x93df9c,rogue:0xf5c17a,guardian:0x9fcbff,warrior:0x77edc0};
export default class RpgMode extends BaseMode {
 init(){
  const s=this.scene,c=s.gameConfig;
  this.plan=c.rpg?.version===1?c.rpg:planRpg(c.sourcePrompt,c.themeKey,c.secondaryThemeKey);
  this.stage=1;this.xp=0;this.level=1;this.gold=0;this.potions=2;this.items=0;this.kills=0;this.boon=null;this.energy=5;this.lastAttack=0;this.lastInteract=0;this.lastMana=0;this.move={x:0,y:0};this.inputFlags={};this.labels=[];this.objects=[];this.enemies=[];this.pickups=[];this.width=c.worldWidth||1600;this.height=c.worldHeight||1100;this.fr=this.plan.language==='fr';
  this.story=compileRpgStory(this.plan,c.sourcePrompt||this.plan.seed);this.dialogue=null;this.finished=false;this.chestsOpened=0;this.notice='';this.msg=this.story.chapters[0].goal;
 }
 t(fr,en){return this.fr?fr:en;}
 create(){
  const s=this.scene,p=s.player;
  s.physics.world.setBounds(45,45,this.width-90,this.height-90);p.body.setAllowGravity(false);p.setCollideWorldBounds(true);p.setDepth(5).setTint(TINT[this.plan.role]||TINT.warrior);
  this.library=installRpgLibrary(s,getRpgLibrary(s.gameConfig));
  setRpgActor(p,this.library.actors.hero,this.library.harmony?.authored?104:94,this.library.actors.hero?.qualification?.includes('fallback')?TINT[this.plan.role]:0xffffff);
  this.decor=s.add.graphics().setDepth(-.5);this.fx=s.add.graphics().setDepth(8);this.danger=s.add.graphics().setDepth(3.1);
  this.inputListener=e=>{const d=e.detail||{};if(d.action==='move'){this.move.x=Number(d.x)||0;this.move.y=Number(d.y)||0;}else if(['up','down','left','right'].includes(d.action)){this.inputFlags[d.action]=d.state==='down';}else if(d.state==='down'){if(d.action==='shoot')this.attackQueued=true;if(d.action==='rpg-interact')this.interactQueued=true;if(d.action==='rpg-potion')this.potionQueued=true;if(d.action==='rpg-skill')this.skillQueued=true;}};
  window.addEventListener('game-input',this.inputListener);
  this.makeRoom(1);
  this.publish();
 }
 handleResize(){/* HUD is rendered by the existing React HudHeader. */}
 addLabel(x,y,text,color='#e7fff3'){const a=this.scene.add.text(x,y,text,{fontFamily:'system-ui',fontSize:'16px',fontStyle:'bold',color,stroke:'#101719',strokeThickness:4,align:'center',wordWrap:{width:200}}).setOrigin(.5,1).setDepth(6);this.objects.push(a);return a;}
 makeRoom(stage){
  const s=this.scene,p=s.player;this.stage=stage;
  for(const c of this.roomColliders||[])c.destroy();this.roomColliders=[];
  for(const a of this.objects)if(a.active)a.destroy();for(const e of this.enemies)if(e.sprite.active)e.sprite.destroy();for(const a of this.pickups)if(a.sprite.active)a.sprite.destroy();this.objects=[];this.enemies=[];this.pickups=[];this.npc=null;this.portal=null;this.chest=null;this.chestLabel=null;this.notice='';this.danger?.clear();
  p.body.reset(145,this.height/2);p.setVelocity(0,0);s.cameras.main.centerOn(p.x,p.y);
  this.roomFloor?.destroy();this.decor.clear();
  const visual=drawRpgTerrain(s,this.plan,stage,this.width,this.height,this.library);
  this.roomFloor=visual.floor;this.objects.push(...visual.scenery);
  this.chest=visual.chest||null;if(this.chest)this.chestLabel=this.addLabel(this.chest.x,this.chest.y-48,this.t('COFFRE','CHEST'),'#ffe4a0');
  for(const b of visual.blockers||[])this.roomColliders.push(s.physics.add.collider(p,b));
  const gate=s.add.rectangle(this.width-115,this.height/2,80,100,0x102e33,.32).setStrokeStyle(3,0xe2bc70).setDepth(2);
  this.objects.push(gate);this.portal=gate;
  const gateArt=visual.gate&&rpgBiomeProp(this.library,this.plan.regions[stage-1],visual.gate);
  if(gateArt){const art=s.add.image(gate.x,gate.y,gateArt.key).setDisplaySize(122,122).setDepth(3);this.objects.push(art);gate.setFillStyle(0x102e33,.05);if(this.library.harmony?.authored){art.setDisplaySize(154,154).setDepth(4);gate.setStrokeStyle(1,0xe2bc70,.35);}}else{const ring=s.add.ellipse(gate.x,gate.y,95,120,0x2d99c0,.22).setStrokeStyle(5,0x81f1ff).setDepth(3);this.objects.push(ring);}
  this.addLabel(gate.x,gate.y-78,stage===3?this.t('FIN DE QUÊTE','QUEST END'):this.t('PASSAGE','PASSAGE'),'#ffe4a0');
  if(stage===1||stage===3&&this.plan.quest==='peace'){const x=stage===1?430:this.width-320,y=this.height/2;const a=s.add.sprite(x,y,'topdown_player').setTint(0xd1a2ed).setDisplaySize(56,56).setDepth(4);setRpgActor(a,this.library.actors.npc,this.library.harmony?.authored?98:88,this.library.harmony?0xffffff:0xe6bf91);this.objects.push(a);this.npc=a;this.addLabel(x,y-56,stage===1?this.plan.npc:this.t('Personne à sauver','Lost traveler'),'#f0caff');}
  if(stage===2){const n=this.plan.quest==='peace'?0:Math.max(this.plan.quest==='hunt'?this.plan.goal:0,3+Math.floor(this.plan.difficulty/3));const points=roomPoints(this.plan,stage,n+this.plan.goal);for(let i=0;i<n;i++)this.spawnEnemy(points[i],false,i);if(this.plan.quest!=='hunt')for(let i=0;i<this.plan.goal;i++){const q=points[n+i],pickupArt=rpgBiomeProp(this.library,this.plan.regions[stage-1],'collectible'),sprite=pickupArt?s.add.image(q.x,q.y,pickupArt.key).setDisplaySize(52,52).setDepth(3):s.add.star(q.x,q.y,4,8,19,0xffd66d).setStrokeStyle(2,0xfff1b3).setDepth(3);this.pickups.push({sprite});}}
  if(stage===3&&this.plan.quest!=='peace')this.spawnEnemy({x:this.width-350,y:this.height/2},true,0);
  this.msg=this.objective();this.openDialogue(this.story.chapters[stage-1].title,this.story.chapters[stage-1].intro,'chapter');
 }
 spawnEnemy(pos,boss,index){const s=this.scene,tex=s.textures.exists('topdown_enemy')?'topdown_enemy':'topdown_player';const sprite=s.physics.add.sprite(pos.x,pos.y,tex).setDepth(4).setTint(boss?0xf3a4ff:[0xff937d,0xc3a3f4,0xe6bc72][index%3]).setDisplaySize(boss?100:52,boss?100:52);const art=this.library.actors[boss?'boss':'enemy'];setRpgActor(sprite,art,boss?(this.library.harmony?.authored?176:135):92,art?.qualification==='generic-humanoid-fallback'?(boss?0xe6a8ff:[0xffb49e,0xc3a3f4,0xe6bc72][index%3]):0xffffff);sprite.body.setAllowGravity(false);sprite.setCollideWorldBounds(true);const hp=boss?12+this.plan.difficulty*2:3+Math.floor(this.plan.difficulty/3);const label=this.addLabel(pos.x,pos.y-(boss?58:32),boss?this.plan.boss:this.plan.enemy,'#ffe0ce');this.enemies.push({sprite,label,hp,max:hp,boss,index,lastHit:0,nextStrike:0,strike:null});if(boss)s.setBossHealth(this.plan.boss,hp,hp);}
 objective(){return rpgObjective(this.plan,this.story,this.stage,this);}
 openDialogue(title,text,kind='info'){this.dialogue={title,text,kind,action:kind==='ending'?this.t('Terminer la quête','Finish quest'):kind==='briefing'?this.t('Accepter la quête','Accept quest'):this.t('Continuer','Continue')};this.scene.player?.setVelocity(0,0);for(const e of this.enemies)if(e.sprite?.active&&e.sprite.body)e.sprite.setVelocity(0,0);this.move={x:0,y:0};this.inputFlags={};this.publish();}
 advanceDialogue(){const d=this.dialogue;if(!d)return;this.dialogue=null;if(d.kind==='briefing'){this.boon='power';this.gold+=5;this.notice=this.t('Quête acceptée','Quest accepted');this.scene.audio?.play('waveComplete');}if(d.kind==='ending'){this.finishStory();return;}this.msg=this.objective();this.publish();}
 finishStory(){const s=this.scene;if(this.finished||s.isGameOver)return;this.finished=true;this.dialogue=null;this.msg=this.t('Quête accomplie','Quest complete');this.notice='';s.rpgEnding={title:this.story.title,text:this.story.final,language:this.story.language};try{this.danger?.clear();this.fx?.clear();if(s.player?.body)s.player.setVelocity(0,0);this.publish();}catch(e){console.warn('[RPG] Victory presentation cleanup:',e);}finally{s.winGame();}}
 openChest(){if(!this.chest?.active||this.chest._opened)return;this.chest._opened=true;this.chest.setAlpha(.38);this.chestLabel?.setText(this.t('VIDE','EMPTY'));this.chestsOpened++;this.potions++;this.award(2,8);this.showHarmonyFx('pickup',this.chest.x,this.chest.y,100);this.notice=this.t('Coffre ouvert : +1 potion, +8 or','Chest opened: +1 potion, +8 gold');this.publish();}
 ready(){return this.plan.quest==='hunt'?this.kills>=this.plan.goal:this.items>=this.plan.goal;}
 publish(){const s=this.scene;s.progress.rpg={hero:this.plan.hero,level:this.level,xp:this.xp,xpMax:this.level*6,gold:this.gold,potions:this.potions,energy:this.energy,objective:this.msg,chapter:this.story.chapters[this.stage-1]?.title,storyTitle:this.story.title,stakes:this.story.stakes,notice:this.notice,dialogue:this.dialogue,chestsOpened:this.chestsOpened,room:this.stage,biome:this.plan.regions[this.stage-1],items:this.items,goal:this.plan.goal,art:rpgArt(this.plan.art).label,assetReport:getRpgLibrary(s.gameConfig)?.report||null};s.publishProgress();}
 award(xp,gold){const s=this.scene;this.xp+=xp;this.gold+=gold;s.score+=gold*10;window.dispatchEvent(new CustomEvent('update-score',{detail:s.score}));if(this.xp>=this.level*6){this.xp-=this.level*6;this.level++;this.energy=5;s.progress.hearts=Math.min(s.progress.maxHearts,s.progress.hearts+1);}}
 jump(){/* no gravity or jump in RPG */}
 interact(time){if(time-this.lastInteract<250)return;this.lastInteract=time;const s=this.scene,p=s.player,d=a=>a?Phaser.Math.Distance.Between(p.x,p.y,a.x,a.y):Infinity;
  if(this.dialogue){this.advanceDialogue();return;}
  if(d(this.npc)<125){if(this.stage===3){this.finishStory();return;}if(!this.boon)this.openDialogue(this.plan.npc,this.story.briefing,'briefing');else this.openDialogue(this.plan.npc,this.t('Suis le chemin vers le passage à l’est. '+this.story.stakes+'.','Follow the path east. '+this.story.stakes+'.'));return;}
  if(this.chest&&!this.chest._opened&&d(this.chest)<110){this.openChest();return;}
  if(d(this.portal)<135){if(this.stage===1&&!this.boon){this.notice=this.t('Parle au guide avant de partir.','Speak to the guide before leaving.');}else if(this.stage===2&&!this.ready()){this.msg=this.objective();}else if(this.stage<3){const next=this.stage+1;s.completeStage(()=>{this.energy=5;this.makeRoom(next);this.publish();});}else{this.notice=this.t('Accomplis la mission finale.','Finish the final encounter.');}this.publish();return;}
  this.notice=this.t('Approche un guide, un coffre ou un passage.','Move closer to a guide, chest or gate.');this.publish();
 }
 showHarmonyFx(slot,x,y,size=110){const s=this.scene,a=this.library.harmony&&this.library.props['fx:'+slot];if(!a)return false;const image=s.add.image(x,y,a.key).setDisplaySize(size,size).setDepth(9);s.tweens.add({targets:image,alpha:0,scaleX:image.scaleX*1.35,scaleY:image.scaleY*1.35,duration:280,onComplete:()=>{if(image.active)image.destroy()}});return true;}
 attack(time,skill){const s=this.scene,p=s.player;if(time-this.lastAttack<(skill?650:340))return;if(skill&&this.energy<1){this.notice=this.t('Mana épuisé.','Not enough mana.');this.publish();return;}const range=skill?340:['mage','archer'].includes(this.plan.role)?255:115;const live=this.enemies.filter(e=>e.hp>0).map(e=>({e,d:Phaser.Math.Distance.Between(p.x,p.y,e.sprite.x,e.sprite.y)})).filter(o=>o.d<=range).sort((a,b)=>a.d-b.d);if(!live.length){this.notice=this.t('Aucune cible à portée.','No target in range.');this.publish();return;}this.lastAttack=time;if(skill)this.energy--;const target=live[0].e;const damage=(skill?4:2)+this.level-1+(this.plan.role==='rogue'&&!skill?1:0);p._rpgAttackUntil=time+430;if(!poseRpg(p,target.sprite.x-p.x,target.sprite.y-p.y,time,'attack'))p.setRotation(Phaser.Math.Angle.Between(p.x,p.y,target.sprite.x,target.sprite.y));if(!this.showHarmonyFx(skill?'skill':'attack',target.sprite.x,target.sprite.y,skill?145:95))this.fx.clear().lineStyle(5,skill?0xb7a6ff:0xffe6aa,.9).lineBetween(p.x,p.y,target.sprite.x,target.sprite.y);s.time.delayedCall(100,()=>this.fx?.clear());target.hp=Math.max(0,target.hp-damage);if(target.boss)s.setBossHealth(this.plan.boss,target.hp,target.max);if(target.hp===0){this.resolveDefeat(target);return;}try{s.fx?.enemyHit(target.sprite);}catch(e){console.warn('[RPG] Optional hit effect:',e);}this.notice=this.t('Impact : ','Hit: ')+damage;this.publish();
 }
 resolveDefeat(target){if(target.defeated)return;target.defeated=true;target.hp=0;target.strike=null;const s=this.scene;const safe=(fn)=>{try{fn();}catch(e){console.warn('[RPG] Optional defeat effect or cleanup:',e);}};safe(()=>{if(target.sprite?.body)target.sprite.setVelocity(0,0);});safe(()=>s.fx?.enemyKilled(target.sprite,100));safe(()=>{if(target.sprite?.active)target.sprite.setVisible(false).setActive(false);if(target.sprite?.body)target.sprite.body.enable=false;});safe(()=>target.sprite?.destroy());safe(()=>{if(target.label?.active)target.label.destroy();});this.enemies=this.enemies.filter(e=>e!==target);if(target.boss){try{this.award(12,30);}finally{this.finishStory();}return;}this.kills++;this.award(3,5);if(this.kills%2===0)this.potions++;this.msg=this.objective();this.publish();}
 potion(){const s=this.scene;if(this.potions>0&&s.progress.hearts<s.progress.maxHearts){this.potions--;this.showHarmonyFx('heal',s.player.x,s.player.y,120);s.progress.hearts=Math.min(s.progress.maxHearts,s.progress.hearts+2);this.notice=this.t('Potion utilisée.','Potion used.');this.publish();}}
 update(time,delta){const s=this.scene,p=s.player,k=s.keyStates||{};if(!p?.body||s.isGameOver||s.isGamePaused||s.stageComplete||this.finished)return;
  const defeatedBoss=this.enemies.find(e=>e.boss&&e.hp<=0);if(defeatedBoss){this.resolveDefeat(defeatedBoss);return;}
  if(this.dialogue){p.setVelocity(0,0);for(const e of this.enemies)if(e.sprite.active)e.sprite.setVelocity(0,0);this.attackQueued=false;this.skillQueued=false;this.potionQueued=false;k._shootTrigger=false;if(this.interactQueued||k._meleeTrigger){this.interactQueued=false;k._meleeTrigger=false;this.advanceDialogue();}return;}
  let x=this.move.x,y=this.move.y;if(Math.hypot(x,y)<.15){x=(k.ArrowRight||k.KeyD||this.inputFlags.right?1:0)-(k.ArrowLeft||k.KeyA||k.KeyQ||this.inputFlags.left?1:0);y=(k.ArrowDown||k.KeyS||this.inputFlags.down?1:0)-(k.ArrowUp||k.KeyW||k.KeyZ||this.inputFlags.up?1:0);}const len=Math.hypot(x,y);if(len>.05){p.setVelocity(x/len*240,y/len*240);if(!poseRpg(p,x,y,time))p.setRotation(Math.atan2(y,x));}else {p.setVelocity(0,0);poseRpg(p,0,0,time);}
  if(this.library.harmony?.authored){p.setDepth(2+p.y/this.height*3);if(this.npc)this.npc.setDepth(2+this.npc.y/this.height*3);}
  if(this.npc)poseRpg(this.npc,0,0,time);
  if(time-this.lastMana>5000){this.lastMana=time;if(this.energy<5){this.energy++;this.publish();}}
  if(this.interactQueued||k._meleeTrigger){this.interactQueued=false;k._meleeTrigger=false;this.interact(time);}
  if(this.dialogue||this.finished||s.stageComplete)return;
  if(this.attackQueued||k._shootTrigger){this.attackQueued=false;k._shootTrigger=false;this.attack(time,false);}
  if(s.isGameOver||this.finished)return;
  if(this.skillQueued||k.KeyG&&!this.gHeld){this.skillQueued=false;this.attack(time,true);}this.gHeld=!!k.KeyG;
  if(this.potionQueued||k.KeyH&&!this.hHeld){this.potionQueued=false;this.potion();}this.hHeld=!!k.KeyH;
  if(s.stageComplete||s.isGameOver||this.dialogue||this.finished)return;
  for(const a of this.pickups){if(a.sprite.active&&Phaser.Math.Distance.Between(p.x,p.y,a.sprite.x,a.sprite.y)<42){this.showHarmonyFx('pickup',a.sprite.x,a.sprite.y,90);a.sprite.destroy();this.items++;this.award(2,2);this.msg=this.objective();this.publish();}}
  this.danger?.clear();
  for(const e of this.enemies){if(e.hp<=0||!e.sprite.active)continue;const a=e.sprite,dist=Phaser.Math.Distance.Between(p.x,p.y,a.x,a.y),angle=Phaser.Math.Angle.Between(a.x,a.y,p.x,p.y);if(e.boss){const act=bossStrike(time,e,p);if(act.type==='begin'){e.strike=act.strike;this.notice=this.t('Attaque imminente ! Sors du cercle.','Incoming attack! Leave the circle.');this.publish();}if(act.type==='resolve'){e.strike=null;e.nextStrike=time+1800;this.showHarmonyFx('skill',act.strike.x,act.strike.y,act.strike.radius*2);if(act.hit)s.damagePlayer('hit');this.notice=act.hit?this.t('Attaque subie','Attack hit'):this.t('Attaque esquivée !','Attack dodged!');this.publish();}if(e.strike){a.setVelocity(0,0);poseRpg(a,p.x-a.x,p.y-a.y,time,'attack');this.danger.fillStyle(0xfa6b42,.25).fillCircle(e.strike.x,e.strike.y,e.strike.radius).lineStyle(3,0xffd074,.95).strokeCircle(e.strike.x,e.strike.y,e.strike.radius);e.label.setPosition(a.x,a.y-98);continue;}}if(dist<410&&dist>55){const speed=e.boss?90+(e.hp<e.max/2?45:0):85+e.index%3*13;a.setVelocity(Math.cos(angle)*speed,Math.sin(angle)*speed);if(!poseRpg(a,Math.cos(angle),Math.sin(angle),time))a.setRotation(angle);}else {a.setVelocity(0,0);poseRpg(a,0,0,time);}if(this.library.harmony?.authored)a.setDepth(2+a.y/this.height*3);e.label.setPosition(a.x,a.y-(e.boss?98:55));if(!e.boss&&dist<64&&time-e.lastHit>1100){e.lastHit=time;s.damagePlayer('hit');this.publish();}}
  if(this.portal)this.portal.setStrokeStyle(this.library.harmony?.authored?1:3,this.stage===1&&this.boon||this.stage===2&&this.ready()?0x75edb4:0xe2bc70);
 }
 cleanup(){for(const c of this.roomColliders||[])c.destroy();this.roomColliders=[];window.removeEventListener('game-input',this.inputListener);for(const a of this.objects||[])if(a.active)a.destroy();for(const e of this.enemies||[])if(e.sprite.active)e.sprite.destroy();for(const a of this.pickups||[])if(a.sprite.active)a.sprite.destroy();this.roomFloor?.destroy();this.decor?.destroy();this.fx?.destroy();this.danger?.destroy();}
}
