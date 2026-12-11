import { fitGeminiShot } from '../visualQuality/projectileArt.js';
import Projectile from '../objects/Projectile';
import {segmentClear} from './arenaNav';

// Clearance includes the 11 × 7 projectile body and one physics step at the corner.
const shotClearance=8;
const crystalColors = {rim:0x9de8ef, core:0xb28be7};
const warmColors = {rim:0xffe6bc, core:0xe78261};

// Regular side-view opponents share the existing Arcade solids, damage rules and actor clips.
export default class QuestEnemyCombat {
  constructor(mode) {
    this.mode=mode;
    this.scene=mode.scene;
    this.solids=mode.platforms.getChildren().map(p=>p.body);
    const {scene}=this;
    this.markers=scene.add.graphics().setDepth(5);
    this.shots=scene.physics.add.group({classType:Projectile,maxSize:8,allowGravity:false,runChildUpdate:true});
    const absorb=shot=>{if(shot.active)shot.deactivate();};
    this.colliders=[
      scene.physics.add.overlap(this.shots,mode.platforms,absorb),
      scene.physics.add.overlap(this.shots,scene.floor,absorb),
      scene.physics.add.overlap(scene.player,this.shots,(_player,shot)=>{
        if(!shot.active)return;
        shot.deactivate();
        if(this.enabled())scene.damagePlayer();
      }),
    ];
    this.nextAttack=0;
  }

  enabled() {
    const s=this.scene;
    return s.gameConfig.enemyAttacks!==false && !s.stageComplete && !s.isGameOver && !s.isGamePaused;
  }

  beginFrame() {
    this.markers.clear();
    if(!this.enabled())this.clearShots();
  }

  clearShots() {
    for(const shot of this.shots.getChildren())if(shot.active)shot.deactivate();
  }

  clearLine(from,to) {
    return segmentClear(from.x,from.y,to.x,to.y,this.solids,shotClearance);
  }

  motion(enemy,action,fallback='idle') {
    if(!this.scene.playActorMotion(enemy,action))this.scene.playActorMotion(enemy,fallback);
  }

  move(enemy,speed) {
    enemy.setVelocityX(speed);
    if(speed)enemy.setFlipX(speed<0);
    this.motion(enemy,enemy.body.blocked.down?'walk':'jump','run');
  }

  patrol(enemy) {
    const p=enemy.patrolPlatform, b=enemy.body;
    let dir=enemy.flipX?-1:1;
    if(p && Math.abs(b.bottom-p.body.top)<6){
      if(b.right>=p.body.right-2)dir=-1;
      else if(b.left<=p.body.left+2)dir=1;
    }else if(b.blocked.left || b.blocked.right)dir=b.blocked.left?1:-1;
    this.move(enemy,dir*48);
  }

  update(enemy) {
    const scene=this.scene, now=scene.time.now;
    const state=enemy.encounter ??= {phase:'seek',ready:now+650,drop:null};
    const b=enemy.body, from=b.center, to=scene.player.body.center;
    const dx=to.x-from.x,dy=to.y-from.y;
    if(!this.enabled()){
      state.phase='seek';state.drop=null;state.ready=now+650;enemy.setAngle(0);
      this.patrol(enemy);return;
    }

    if(state.phase==='prepare'){
      const authored=scene.playActorMotion(enemy,'prepare');
      if(!authored)this.motion(enemy,'idle');
      const progress=1-(state.until-now)/state.windup;
      if(!authored)enemy.setAngle(-state.dir*8*Math.min(1,Math.max(0,progress)));
      const mouth=from.x+state.dir*b.halfWidth;
      const color=state.attack==='ranged'?0x9de8ef:0xffcc98;
      this.markers.lineStyle(2,color,.9).strokeCircle(mouth,from.y,3+Math.max(0,progress)*5);
      if(now<state.until)return;
      enemy.setAngle(0);
      state.phase='strike';
      state.until=now+(state.attack==='ranged'?385:205);
      if(state.attack==='ranged')this.throw(enemy,state);
      else enemy.setVelocityX(state.dir*235);
    }
    if(state.phase==='strike'){
      this.motion(enemy,state.attack==='ranged'?'cast':'attack','attack');
      if(state.attack==='melee' && !state.hit && dx*state.dir>=-b.halfWidth &&
         Math.abs(dx)<b.halfWidth+scene.player.body.halfWidth+15 && Math.abs(dy)<38 && this.clearLine(from,to)){
        state.hit=true;
        scene.damagePlayer();
      }
      if(now<state.until)return;
      enemy.setVelocityX(0);
      state.phase='recover';state.until=now+305;
    }
    if(state.phase==='recover'){
      this.motion(enemy,'recover');
      if(now<state.until)return;
      state.phase='seek';state.ready=now+900;
    }
    if(Math.abs(dx)>400 || Math.abs(dy)>295){
      state.drop=null;this.patrol(enemy);return;
    }

    // Commit past the ledge before turning. Recomputing the nearest edge while
    // falling sends an opponent back into the side of its own platform.
    if(state.drop && (b.top>state.drop.bottom || b.blocked.down && b.bottom>state.drop.top+6))state.drop=null;
    const aimedAt=dy < -38 ? {x:to.x,y:scene.player.body.top+Math.min(7,scene.player.body.halfHeight)} : to;
    const clear=this.clearLine(from,aimedAt);
    if(!state.drop && dy>40 && !clear && b.blocked.down){
      const ledge=this.solids.find(s=>Math.abs(s.top-b.bottom)<6 && b.right>s.left && b.left<s.right);
      if(ledge){
        const viaLeft=Math.abs(from.x-ledge.left)+Math.abs(to.x-ledge.left);
        const viaRight=Math.abs(from.x-ledge.right)+Math.abs(to.x-ledge.right);
        state.drop={dir:viaLeft<=viaRight?-1:1,top:ledge.top,bottom:ledge.bottom};
      }
    }
    if(state.drop){this.move(enemy,state.drop.dir*120);return;}

    if(dy < -38 && !clear && b.blocked.down){
      // A hero on an overhead shelf can be hit from the flank, never through the shelf.
      const shelf=this.solids.find(s=>s.top<from.y && s.bottom>aimedAt.y &&
        !segmentClear(from.x,from.y,aimedAt.x,aimedAt.y,[s],shotClearance));
      if(shelf && Math.abs(dx)<310){
        const left=from.x<shelf.center.x || from.x===shelf.center.x && dx>0;
        this.move(enemy,(left?-1:1)*105);return;
      }
    }
    const dir=dx<0?-1:1;
    const visible=scene.cameras.main.worldView.contains(from.x,from.y);
    const melee=Math.abs(dx)<69 && Math.abs(dy)<37;
    const ranged=Math.abs(dx)<(dy < -38?320:215) && Math.hypot(dx,dy)>88;
    if(visible && b.blocked.down && clear && (melee || ranged) && now>=state.ready && now>=this.nextAttack){
      state.phase='prepare';
      state.attack=melee?'melee':'ranged';state.dir=dir;
      state.aim={x:aimedAt.x,y:aimedAt.y};state.hit=false;
      state.windup=melee?440:620;state.until=now+state.windup;
      this.nextAttack=state.until+320;
      enemy.setVelocityX(0).setFlipX(dir<0);
      this.motion(enemy,'prepare');
      return;
    }
    if(dy < -38 && ranged && clear && visible){
      enemy.setVelocityX(0).setFlipX(dir<0);
      this.motion(enemy,'idle');return;
    }
    if(Math.abs(dx)>20){this.move(enemy,dir*115);return;}
    enemy.setVelocityX(0);
    this.motion(enemy,'idle');
  }

  throw(enemy,state) {
    const {scene}=this;
    const from=enemy.body.center, aim=state.aim;
    if(!this.clearLine(from,aim))return;
    const shot=this.shots.get();
    if(!shot)return;
    const lunar=scene.gameConfig.assetMeta?.advancedWorld?.brief.environment==='amethyst';
    const texture=lunar?'quest-silk-crystal':'quest-thrown-dart';
    if(!scene.textures.exists(texture)){
      const colors=lunar?crystalColors:warmColors;
      const g=scene.make.graphics({add:false});
      g.lineStyle(2,colors.rim,.65).lineBetween(0,5,13,6).lineBetween(3,10,14,7);
      g.fillStyle(colors.core).fillTriangle(8,3,27,6,9,10);
      g.lineStyle(1,colors.rim).lineBetween(8,3,27,6).lineBetween(12,7,27,6);
      g.generateTexture(texture,28,12);g.destroy();
    }
    const angle=Math.atan2(aim.y-from.y,aim.x-from.x), offset=enemy.body.halfWidth+5;
    shot.setTexture(texture).setDepth(enemy.depth+1);
    shot.fireAt(from.x+Math.cos(angle)*offset,from.y+Math.sin(angle)*offset,aim.x,aim.y,250);
    shot.body.setSize(11,7,true);
    fitGeminiShot(shot, 'enemy');
    shot.body.updateFromGameObject();
    for(const prev of [shot.body.prev,shot.body.prevFrame,shot.body.autoFrame])prev.copy(shot.body.position);
  }

  destroy() {
    for(const collider of this.colliders)if(collider.active)collider.destroy();
    if(this.shots.scene)this.shots.destroy(true,true);
    if(this.markers.scene)this.markers.destroy();
  }
}
