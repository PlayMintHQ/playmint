import {fitAdvancedPickup} from './pickupSize.js';
import { combatItems, nextCombatDrop } from './combatDrops.js';
import { combatPickupTexture, lootSkin } from './art.js';

const MAX_PICKUPS = 10;
const LIFETIME_MS = 14000;

export default class CombatLoot {
  constructor(scene, carried) {
    this.scene = scene;
    this.state = carried || {drops:0, weapons:0, weapon:null, remaining:0};
    this.skin = lootSkin(scene.gameConfig);
    this.group = scene.physics.add.group({maxSize:MAX_PICKUPS,allowGravity:false});
    this.overlap = scene.physics.add.overlap(scene.player,this.group,(_player,pickup)=>this.collect(pickup));
    this.caption = scene.add.text(0,0,'',{
      fontFamily:'system-ui, sans-serif',fontSize:'18px',fontStyle:'bold',
      backgroundColor:'#101b28',color:'#ffffff',padding:{x:6,y:2}
    }).setResolution(2).setDepth(5).setOrigin(.5,1).setVisible(false);
  }

  get hud() {
    const {weapon, remaining} = this.state;
    return weapon ? {label:combatItems[weapon].label, seconds:Math.ceil(remaining/1000)} : null;
  }

  equip(type) {
    this.state.weapon = type;
    this.state.remaining = combatItems[type].ms;
    this.scene.publishCampaign();
  }

  drop(position) {
    if (!position) return;
    const {scene,group,state} = this;
    const type = nextCombatDrop(scene.gameConfig,scene.combatHealth,state);
    if (!type) return;
    const key = combatPickupTexture(scene,this.skin,type);
    if (group.countActive(true) >= MAX_PICKUPS) {
      const oldest = group.getChildren().reduce((a,b)=>a.ordinal<b.ordinal?a:b);
      oldest.disableBody(true,true);
    }
    const {x,y} = position;
    const pickup = group.get(x,y,key);
    const size = scene.gameConfig.gameType==='shooter' ? 58 : 46;
    pickup.setTexture(key).setDepth(4).setDisplaySize(size,size).setAlpha(1);
    pickup.enableBody(true,x,y,true,true);
    pickup.body.setAllowGravity(false).setCircle(22,10,10);
    fitAdvancedPickup(pickup,'drop');
    pickup.lootType=type;
    pickup.remaining=LIFETIME_MS;
    pickup.ordinal=state.drops;
    scene.fx?.burst(x,y,{color:combatItems[type].color,count:6,speed:57,lifespan:330,gravityY:0});
    return pickup;
  }

  collect(pickup) {
    const {scene} = this;
    if (!pickup.active || scene.isGameOver || scene.isGamePaused || scene.stageComplete) return;
    const {x,y,lootType:type} = pickup;
    pickup.disableBody(true,true);
    let label=combatItems[type].label;
    if (type !== 'energy') {
      this.equip(type);
    } else if (scene.combatHealth.hearts < scene.combatHealth.max) {
      scene.healPlayer();
      label='Energy · +1 heart';
    } else if (!scene.combatHealth.shield && scene.gameConfig.shieldPickups !== false) {
      scene.shieldPlayer();
      label='Energy shield';
    } else {
      scene.gameModeManager.activeMode.awardScore(25);
      label='Energy · +25';
    }
    scene.fx?.pickup(x,y,0);
    scene.fx?.popText(x,y-25,label,'#efffff');
  }

  tick(delta) {
    let nearest=null, closest=200*200;
    const player=this.scene.player.body.center;
    for (const pickup of this.group.getChildren()) {
      if (!pickup.active) continue;
      pickup.remaining -= delta;
      if (pickup.remaining<=0) {pickup.disableBody(true,true);continue;}
      if (pickup.remaining<2000) pickup.alpha=.65+.35*Math.cos(pickup.remaining/140);
      const distance=(pickup.x-player.x)**2+(pickup.y-player.y)**2;
      if (distance<closest) {closest=distance;nearest=pickup;}
    }
    this.caption.setVisible(!!nearest);
    if (nearest) {
      const item=combatItems[nearest.lootType];
      if (this.caption.text!==item.label)
        this.caption.setText(item.label).setColor('#'+item.color.toString(16).padStart(6,'0'));
      this.caption.setPosition(nearest.x,nearest.y-nearest.displayHeight*.48);
    }
    const s = this.state;
    if (!s.weapon) return;
    const before = Math.ceil(s.remaining/1000);
    s.remaining=Math.max(0,s.remaining-delta);
    if (!s.remaining) s.weapon=null;
    if (Math.ceil(s.remaining/1000)!==before) this.scene.publishCampaign();
  }

  destroy() {
    if (this.overlap.active) this.overlap.destroy();
    if (this.group.scene) this.group.destroy(true,true);
    if (this.caption.scene) this.caption.destroy();
  }
}
