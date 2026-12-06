import ShooterMode from './ShooterMode';
import { surfaceAt } from './arenaHazards';
import {createSurvivalState,tickSurvival,hitSurvival,collectSurvival} from './survivalState.js';

// Preview-only variant sharing the top-down rendering, controls and navigation.
export default class SurvivalMode extends ShooterMode {
  init() {
    super.init();
    this.survival = createSurvivalState(this.scene.gameConfig.survivalDurationMs);
    this.nextSupplyAt = 6500;
    this.nextWaveAt = 11000;
    this.lastHudAt = -1000;
    this.supplyGroup = null;
    this.supplyCollider = null;
  }
  create() {
    super.create();
    const {scene} = this;
    this.supplyGroup = scene.physics.add.group({allowGravity:false,immovable:true});
    this.supplyCollider = scene.physics.add.overlap(scene.player,this.supplyGroup,(_p,pickup)=>{
      if (!pickup?.active || scene.isGameOver || scene.isGamePaused || this.falling) return;
      const kind=pickup.getData('kind');
      if(kind==='heal' && this.survival.health===this.survival.maxHealth) return;
      this.survival=collectSurvival(this.survival,kind);
      this.awardScore(kind==='supply'?50:25);
      scene.fx?.pickup(pickup.x,pickup.y,kind==='supply'?50:25);
      pickup.destroy();this.emitHud(true);
    });
    this.spawnSupply('supply');this.spawnSupply('heal');this.emitHud(true);
  }
  waveSize() {
    return Math.max(0,Math.min(12-(this.enemies?.countActive(true)||0),3+Math.floor(this.currentWave/2),5));
  }
  spawnSupply(kind) {
    if(!this.supplyGroup||this.supplyGroup.countActive(true)>=6)return;
    const player=this.scene.player;
    for(let i=0;i<36;i++){
      const angle=Math.random()*Math.PI*2,radius=150+Math.random()*260;
      const x=Math.max(45,Math.min(this.worldWidth-45,player.x+Math.cos(angle)*radius));
      const y=Math.max(45,Math.min(this.worldHeight-45,player.y+Math.sin(angle)*radius));
      if(Math.hypot(x-player.x,y-player.y)<100)continue;
      if([-24,0,24].some(dx=>[-24,0,24].some(dy=>surfaceAt(this.arena,x+dx,y+dy))))continue;
      if(this.coverRects.some(r=>x>=r.x-28&&x<=r.x+r.width+28&&y>=r.y-28&&y<=r.y+r.height+28))continue;
      if(this.supplyGroup.getChildren().some(p=>p.active&&Math.hypot(p.x-x,p.y-y)<55))continue;
      const key=kind==='heal'?'lab_catalog_heart':'lab_catalog_supply';
      const tex=this.scene.textures.exists(key)?key:'coin';
      const pickup=this.supplyGroup.create(x,y,tex);
      pickup.setDisplaySize(64,64).setDepth(2).setData('kind',kind);
      if(tex==='coin')pickup.setTint(kind==='heal'?0xff5555:0x66ffaa);
      pickup.body.setAllowGravity(false);
      pickup.body.setSize(pickup.width*0.62,pickup.height*0.62,true);
      return;
    }
  }
  handlePlayerEnemyCollision(player,enemy) {
    if(!enemy?.active||enemy._dying||this.falling||this.scene.isGameOver||this.scene.isGamePaused)return;
    const next=hitSurvival(this.survival);
    if(next===this.survival)return;
    this.survival=next;this.emitHud(true);
    if(next.status==='lost')this.scene.hitObstacle(player,enemy,'hit');
    else this.scene.fx?.playerHit(player);
  }
  advanceWave(_time,delta) {
    if(this.scene.isGameOver||this.scene.isGamePaused||this.falling)return;
    this.survival=tickSurvival(this.survival,delta);
    this.emitHud(this.survival.status!=='playing');
    if(this.survival.status==='won'){this.scene.winGame();return;}
    if(this.survival.elapsed>=this.nextSupplyAt){
      this.nextSupplyAt+=6500;
      this.spawnSupply(this.survival.health<this.survival.maxHealth?'heal':'supply');
    }
    if(this.enemies.countActive(true)===0||this.survival.elapsed>=this.nextWaveAt){
      this.nextWaveAt=this.survival.elapsed+11000;
      if(this.waveSize()>0)this.spawnWave();
    }
  }
  emitHud(force=false){
    if(!force&&this.survival.elapsed-this.lastHudAt<200)return;
    this.lastHudAt=this.survival.elapsed;
    window.dispatchEvent(new CustomEvent('pm-survival-update',{detail:{
      seconds:Math.ceil((this.survival.duration-this.survival.elapsed)/1000),
      health:this.survival.health,maxHealth:this.survival.maxHealth,supplies:this.survival.supplies
    }}));
  }
  cleanup(){
    this.supplyCollider?.destroy();this.supplyCollider=null;
    if(this.supplyGroup?.scene){try{this.supplyGroup.clear(true,true);this.supplyGroup.destroy();}catch{/* shutdown */}}
    this.supplyGroup=null;super.cleanup();
  }
}
