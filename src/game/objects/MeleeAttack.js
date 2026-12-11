import {GEMINI_ART_POLICY} from '../advanced/geminiArt.js';
import Phaser from 'phaser';

// The chest anchors the drawing and the physical swing, even during a jump.
// Six 55 ms poses fit inside the existing 400 ms attack cooldown.
const reach=[0,0,45,63,52,0];
const heights=[0,0,-12,0,12,0];
const bladeRow={melee:1,ember:2,arc:3};

export default class MeleeAttack extends Phaser.Physics.Arcade.Sprite {
  constructor(scene,x,y) {
    const gemini=scene.gameConfig.artPolicy===GEMINI_ART_POLICY;
    super(scene,x,y,gemini?'__WHITE':'quest-blades',0);
    this.actorAttack=gemini;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body.setAllowGravity(false);
  }

  swingFrom(player) {
    this.wielder=player;
    this.left=player.flipX;
    this.elapsed=0;
    this.hasHit=false;
    this.row=bladeRow[this.weapon] || 0;
    this.setActive(true).setVisible(!this.actorAttack).setFlipX(this.left).setDepth(player.depth+1);
    this.pose();
  }

  pose() {
    const frame=Math.min(5,Math.floor(this.elapsed/55));
    const {x,y}=this.wielder.body.center;
    if(!this.actorAttack)this.setFrame(this.row*6+frame);
    this.setPosition(x,y);
    this.body.enable=reach[frame]>0 && !this.hasHit;
    if (!this.body.enable) return;
    // Keep visual world coordinates and the Arcade body on the same actor.
    this.body.setSize(55,46,false);
    this.body.setOffset(this.width/2-27.5+(this.left?-1:1)*reach[frame],this.height/2-23+heights[frame]);
    this.body.updateFromGameObject();
  }

  preUpdate(time,delta) {
    super.preUpdate(time,delta);
    if (!this.active || !this.wielder || this.scene.isGamePaused) return;
    if (this.scene.isGameOver || this.scene.stageComplete || !this.wielder.active || (this.elapsed+=delta)>=330) {
      this.disableBody(true,true);
      this.wielder=null;
      return;
    }
    this.pose();
  }
}
