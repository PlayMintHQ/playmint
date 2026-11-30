import Phaser from 'phaser';
import { getMeleeClipPose, MELEE_CLIP_SLOT, resolveMeleeClip } from '../meleeClip';

export default class ActionMeleePlayback {
  static create(scene) {
    if (!scene.useDynPlayer) return null;
    const { assetMeta, preloadedImages, sourcePrompt } = scene.gameConfig;
    const image = preloadedImages?.[MELEE_CLIP_SLOT];
    const clip = resolveMeleeClip(assetMeta?.slots, image, scene.player.frame.realHeight, sourcePrompt);
    if (!clip) return null;

    const { frameWidth, frameHeight } = clip.frames;
    const texture = scene.textures.addSpriteSheet(MELEE_CLIP_SLOT, image, { frameWidth, frameHeight });
    if (!texture) return null;
    return new ActionMeleePlayback(scene, clip);
  }

  constructor(scene, clip) {
    this.scene = scene;
    this.player = scene.player;
    this.clip = clip;
    this.sprite = scene.add.image(0, 0, MELEE_CLIP_SLOT, 0).setVisible(false);
    this.elapsed = 0;
    // Follow the physical player after the physics step, including while airborne.
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
  }

  start(facingLeft) {
    const pose = getMeleeClipPose(this.clip, facingLeft);
    if (!pose || this.scene.isGamePaused || !this.player.visible) return false;

    this.elapsed = 0;
    this.startFrame = pose.startFrame;
    // Lock the pose to the hitbox's direction without touching live movement
    // facing, which is also what the separate projectile button uses.
    this.sprite.setFrame(this.startFrame).setFlipX(pose.flipX).setVisible(true);
    this.syncPose();
    this.player.setVisible(false);
    return true;
  }

  syncPose() {
    const { player, sprite } = this;
    sprite.setPosition(player.x, player.y)
      .setOrigin(player.originX, player.originY)
      .setScale(player.scaleX, player.scaleY)
      .setScrollFactor(player.scrollFactorX, player.scrollFactorY)
      .setDepth(player.depth)
      .setAlpha(player.alpha);
  }

  update(_time, delta) {
    if (!this.sprite.visible) return;
    if (this.scene.isGameOver) {
      this.stop();
      return;
    }
    if (this.scene.isGamePaused) return;

    this.elapsed += delta;
    const { durationMs, frames } = this.clip;
    if (this.elapsed >= durationMs) {
      this.stop();
      return;
    }
    this.sprite.setFrame(this.startFrame + Math.floor(this.elapsed * frames.cols / durationMs));
    this.syncPose();
  }

  stop() {
    if (!this.sprite.visible) return;
    this.sprite.setVisible(false);
    if (this.player.scene) this.player.setVisible(true);
  }

  destroy() {
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.update, this);
    this.stop();
    this.sprite.destroy();
    if (this.scene.textures.exists(MELEE_CLIP_SLOT)) this.scene.textures.remove(MELEE_CLIP_SLOT);
  }
}
