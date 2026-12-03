import { questAttackCooldown } from '../combat/questAttackTiming.js';

const textureKey = (style, role, width) => `trial-${style}-${role}-${width}`;

function pose(actor, scene, role, count) {
  if (count === 1) return 0;
  const mode = scene.gameModeManager.activeMode;
  if (scene.gameConfig.gameType === 'shooter') {
    return Number(Boolean(actor.encounter?.aim || (actor === scene.player && mode.fireCooldown > mode.fireRate - 90) ||
      (mode.boss?.fighter === actor && mode.boss.context?.phase === 'attack')));
  }
  const moving = Math.abs(actor.body?.velocity.x || 0) > 5;
  const nativeFrame = Math.max(0, (actor.anims?.currentFrame?.index || 1) - 1);
  if (scene.gameConfig.gameType === 'runner') {
    return actor.body?.blocked.down || actor.body?.touching.down ? nativeFrame % 4 : actor.body?.velocity.y < 0 ? 4 : 5;
  }
  if (actor === scene.player) {
    const swing = mode.meleeAttacks?.getFirstAlive();
    if (swing?.body?.enable) return 4 + Math.min(3, Math.max(0, (swing.anims?.currentFrame?.index || 1) - 1));
    return moving ? nativeFrame % 4 : 0;
  }
  if (actor.encounter?.wait > 0) {
    const elapsed = questAttackCooldown(scene.gameConfig.difficulty, role) - actor.encounter.wait;
    if (elapsed >= 0 && elapsed < 180) return 4 + Math.min(3, Math.floor(elapsed / 45));
  }
  if (mode.contextBoss?.fighter === actor && mode.contextBoss.phase === 'attack') return 6;
  return moving ? Math.floor(scene.time.now / 120) % 4 : 0;
}

function positionActor(proxy, actor, mode, slot) {
  const body = actor.body;
  if (mode === 'arena') {
    proxy.setOrigin(.5).setPosition(actor.x, actor.y).setDisplaySize(actor.displayWidth, actor.displayHeight);
    return;
  }
  // Source-space foot anchor from the original Arcade body. Phaser retains
  // ownership of the body, animation, original frame and contact timing.
  const runner = mode === 'runner';
  const foot = body.offset.y + body.sourceHeight;
  const middle = body.offset.x + body.sourceWidth / 2;
  const height = body.sourceHeight * Math.abs(actor.scaleY) / (runner ? .70 : .85);
  proxy.setOrigin(.5, slot.rig.anchorY).setPosition(
    actor.x + (middle - actor.displayOriginX) * actor.scaleX,
    actor.y + (foot - actor.displayOriginY) * actor.scaleY,
  ).setDisplaySize(height * (runner ? 1.65 : 1.07), height);
}

export function installArtRenderer(scene, trial) {
  const { styles } = trial;
  for (const [style, slots] of Object.entries(styles)) {
    for (const [role, slot] of Object.entries(slots)) {
      for (const file of slot.files) {
        const key = textureKey(style, role, file.width);
        if (!scene.textures.exists(key)) {
          const texture = scene.textures.addSpriteSheet(key, file.image, { frameWidth: file.width, frameHeight: file.height });
          texture.setFilter(0); // Phaser.Textures.FilterMode.LINEAR
        }
      }
    }
  }

  const bindings = new WeakMap();
  const proxies = new Set();
  function bind(actor, role, kind = 'actor') {
    if (!actor?.texture || !styles.premium[role]) return;
    if (bindings.has(actor)) {
      bindings.get(actor).role = role;
      return;
    }
    const tiled = kind === 'tile';
    const proxy = tiled ? scene.make.tileSprite({ width: 32, height: 32, add: false }) : scene.make.image({ add: false });
    const binding = { role };
    bindings.set(actor, binding);
    proxies.add(proxy);
    actor.once('destroy', () => { if (proxies.delete(proxy)) proxy.destroy(); });
    for (const method of ['renderCanvas', 'renderWebGL']) {
      const original = actor[method];
      actor[method] = function (renderer, sprite, camera, parentMatrix) {
        if (trial.selected === 'current') return original.call(this, renderer, sprite, camera, parentMatrix);
        const id = binding.role;
        const slot = styles[trial.selected][id];
        const target = Math.abs(sprite.displayWidth * camera.zoom) * (window.devicePixelRatio || 1);
        const file = slot.files.find(f => f.width >= target) || slot.files.at(-1);
        const key = textureKey(trial.selected, id, file.width);
        const frame = pose(sprite, scene, id, slot.frames);
        if (proxy.texture.key !== key || proxy.frame.name !== frame) proxy.setTexture(key, frame);
        proxy.setPosition(sprite.x, sprite.y).setOrigin(sprite.originX, sprite.originY)
          .setScrollFactor(sprite.scrollFactorX, sprite.scrollFactorY).setRotation(sprite.rotation)
          .setFlip(sprite.flipX, sprite.flipY).setAlpha(sprite.alpha);
        proxy.blendMode = sprite.blendMode;
        if (sprite.isTinted && kind !== 'backdrop') {
          proxy.setTint(sprite.tintTopLeft, sprite.tintTopRight, sprite.tintBottomLeft, sprite.tintBottomRight);
          proxy.tintFill = sprite.tintFill;
        } else proxy.clearTint();
        if (kind === 'actor') positionActor(proxy, sprite, trial.mode, slot);
        else if (tiled) {
          const w = Math.max(1, Math.round(sprite.width)), h = Math.max(1, Math.round(sprite.height));
          if (w !== proxy.width || h !== proxy.height) proxy.setSize(w, h);
          proxy.setScale(sprite.scaleX, sprite.scaleY);
          const factor = (id === 'ground' ? 115 : 80) / (file.width * Math.abs(sprite.scaleX || 1));
          proxy.setTileScale(factor);
          proxy.tilePositionX = (sprite.tilePositionX || 0) * (sprite.tileScaleX || 1) / factor;
          proxy.tilePositionY = (sprite.tilePositionY || 0) * (sprite.tileScaleY || 1) / factor;
        } else proxy.setDisplaySize(sprite.displayWidth, sprite.displayHeight);
        return proxy[method](renderer, proxy, camera, parentMatrix);
      };
    }
  }

  function bindGroup(group, role, kind) {
    for (const child of group?.getChildren?.() || []) bind(child, role, kind);
  }
  const overlayLayers = new WeakSet();
  function bindBackdrop(layer, index) {
    if (!index) return bind(layer, 'sky', 'backdrop');
    if (!styles.premium.sky || overlayLayers.has(layer)) return;
    overlayLayers.add(layer);
    // The generated panorama contains its own sky, mountains and atmosphere.
    for (const method of ['renderCanvas', 'renderWebGL']) {
      const original = layer[method];
      layer[method] = function (...args) {
        if (trial.selected === 'current') return original.apply(this, args);
      };
    }
  }
  function bindScene() {
    const mode = scene.gameModeManager.activeMode;
    if (!mode) return;
    bind(scene.player, 'hero');
    for (const e of mode.enemies?.getChildren() || []) {
      if (e === mode.boss?.fighter) bind(e, 'boss');
      else if (e === mode.boss) bind(e, mode.contextBoss?.profile?.verified?.id || 'champion');
      else if (e.encounter) bind(e, e.encounter.role);
    }
    scene.bgLayers?.forEach(bindBackdrop);
    bind(scene.arenaFloor, 'floor', 'backdrop');
    const field = mode.terrain?.field || mode.terrain;
    for (const slot of field?.pool || []) bind(slot.tile, 'ground', 'tile');
    bindGroup(mode.platforms, 'ground', 'tile');
    bindGroup(mode.obstacles, 'obstacle', 'image');
    bindGroup(mode.cover, 'obstacle', 'image');
    if (!scene.loot?.state.gear) bindGroup(mode.projectiles, 'bolt', 'image');
  }
  bindScene();
  scene.events.on('postupdate', bindScene);
  scene.events.once('shutdown', () => {
    scene.events.off('postupdate', bindScene);
    for (const proxy of proxies) proxy.destroy();
    proxies.clear();
  });
}
