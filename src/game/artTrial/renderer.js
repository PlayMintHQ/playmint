import { arcadeStructure } from '../visualQuality/arcadeMaterials.js';
import { drawMotion, previewMotionKit } from '../visualQuality/arcadeMotion.js';
import { registerGameTexture } from '../assetPipeline/registerTexture.js';
import { paintCoverSlab, planArenaArt, relLum, tonemapCover } from '../assetPipeline/arenaArt.js';
import { samplePalette, tileCanvas } from '../assetPipeline/tiling.js';
import { arenaZoom } from '../modes/arenaHazards.js';
import { questAttackCooldown } from '../combat/questAttackTiming.js';

const textureKey = (style, role, width) => `trial-${style}-${role}-${width}`;

function pose(actor, scene, role, count) {
  if (count === 1) return 0;
  const mode = scene.gameModeManager.activeMode;
  if (scene.gameConfig.gameType === 'shooter') {
    const firing = Boolean(actor.encounter?.aim || (actor === scene.player && mode.fireCooldown > mode.fireRate - 90) ||
      (mode.boss?.fighter === actor && mode.boss.context?.phase === 'attack'));
    if (count === 8) {
      const beat = Math.floor(scene.time.now / 90) % 4;
      return firing ? 4 + beat : actor.body?.speed > 5 ? beat : 0;
    }
    return Number(firing);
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

function positionActor(proxy, actor, mode, slot, retro) {
  const body = actor.body;
  if (mode === 'arena') {
    proxy.setOrigin(.5).setPosition(actor.x, actor.y).setDisplaySize(actor.displayWidth * (retro ? 1.55 : 1.24), actor.displayHeight * (retro ? 1.55 : 1.24));
    return;
  }
  // Source-space foot anchor from the original Arcade body. Phaser retains
  // ownership of the body, animation, original frame and contact timing.
  const runner = mode === 'runner';
  const foot = body.offset.y + body.sourceHeight;
  const middle = body.offset.x + body.sourceWidth / 2;
  const standard=mode==='quest' && actor!==actor.scene.gameModeManager.activeMode.boss;
  const height = standard ? 96*90/79 : (retro ? 2.10 : 1.88) * body.sourceHeight * Math.abs(actor.scaleY) / (runner ? .70 : .85);
  proxy.setOrigin(.5, slot.rig.anchorY).setPosition(
    actor.x + (middle - actor.displayOriginX) * actor.scaleX,
    actor.y + (foot - actor.displayOriginY) * actor.scaleY,
  ).setDisplaySize(height * (retro ? slot.files[0].width / slot.files[0].height : runner ? 1.65 : 1.07), height);
}

export function installArtRenderer(scene, trial) {
  const { styles } = trial;
  scene.comparisonGround = () => styles[trial.selected]?.ground?.files[0].image;
  scene.activeArtFamily = () => ({current:'historical', retro:'retro', illustrated:'illustrated', premium:'cinematic'})[trial.selected];
  for (const [style, slots] of Object.entries(styles)) {
    for (const [role, slot] of Object.entries(slots)) {
      for (const file of slot.files) {
        const key = textureKey(style, role, file.width);
        if (!scene.textures.exists(key)) {
          let source = file.image;
          if (role === 'obstacle' && trial.mode === 'runner') {
            const rock = document.createElement('canvas');
            rock.width = file.width;
            rock.height = file.height;
            const ctx = rock.getContext('2d');
            ctx.shadowColor = '#ffc66b';
            ctx.shadowBlur = 7;
            ctx.drawImage(source, 0, 0);
            ctx.shadowBlur = 0;
            ctx.globalCompositeOperation = 'source-atop';
            const light = ctx.createLinearGradient(0, 0, rock.width, rock.height);
            light.addColorStop(0, 'rgba(255,201,125,.55)');
            light.addColorStop(.55, 'rgba(254,138,52,.16)');
            light.addColorStop(1, 'rgba(66,22,25,.22)');
            ctx.fillStyle = light;
            ctx.fillRect(0, 0, rock.width, rock.height);
            source = rock;
          }
          if (role === 'ground') {
            const tile = document.createElement('canvas');
            tile.width = file.width;
            tile.height = file.height;
            tile.getContext('2d').drawImage(source, 0, 0);
            tileCanvas(tile, 'x');
            source = style==='retro' ? arcadeStructure(tile,'ground',scene.gameConfig.themeKey) : tile;
          }
          registerGameTexture(scene.textures, key, source, { frameWidth: file.width, frameHeight: file.height }, style !== 'retro');
        }
      }
    }
  }

  for (const [style, slots] of Object.entries(styles)) {
    if (trial.mode !== 'arena') continue;
    // Use the generator's cover painter, sampled from this foundry's material.
    const size = 128;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.drawImage(slots.floor.files[0].image, 0, 0, size, size);
    const pixels = ctx.getImageData(0, 0, size, size).data;
    const { cover } = planArenaArt({ ground: samplePalette(pixels, size, size).avg });
    const data = tonemapCover(pixels, size, size, relLum(cover.top));
    const slab = paintCoverSlab(size, cover, { data, w: size, h: size });
    ctx.putImageData(new ImageData(slab, size, size), 0, 0);
    const key = textureKey(style, 'cover', size);
    if (!scene.textures.exists(key)) registerGameTexture(scene.textures, key, style==='retro'?arcadeStructure(c,'cover',scene.gameConfig.themeKey):c, { frameWidth: size, frameHeight: size }, true);
    slots.cover = { frames: 1, files: [{ image: c, width: size, height: size }] };
  }

  const bindings = new WeakMap();
  const proxies = new Set();
  function bind(actor, role, kind = 'actor') {
    if (!actor?.texture || (!styles.premium[role] && !styles.retro[role])) return;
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
        if (trial.selected==='retro' && kind==='actor' && drawMotion(proxy,scene,sprite,previewMotionKit(trial.mode,id),method,renderer,camera,parentMatrix)) return;
        const slot = styles[trial.selected][id];
        if (!slot) return original.call(this, renderer, sprite, camera, parentMatrix);
        const target = Math.abs(sprite.displayWidth * camera.zoom) * (window.devicePixelRatio || 1);
        const file = slot.files.find(f => f.width >= target) || slot.files.at(-1);
        const key = textureKey(trial.selected, id, file.width);
        const frame = pose(sprite, scene, id, slot.frames);
        const displayed = tiled ? proxy.displayFrame : proxy.frame;
        if (displayed.texture.key !== key || displayed.name !== frame) proxy.setTexture(key, frame);
        proxy.setPosition(sprite.x, sprite.y).setOrigin(sprite.originX, sprite.originY)
          .setScrollFactor(sprite.scrollFactorX, sprite.scrollFactorY).setRotation(sprite.rotation)
          .setFlip(sprite.flipX, sprite.flipY).setAlpha(sprite.alpha);
        proxy.blendMode = sprite.blendMode;
        if (sprite.isTinted && kind !== 'backdrop') {
          proxy.setTint(sprite.tintTopLeft, sprite.tintTopRight, sprite.tintBottomLeft, sprite.tintBottomRight);
          proxy.tintFill = sprite.tintFill;
        } else proxy.clearTint();
        if (kind === 'actor') {
          positionActor(proxy, sprite, trial.mode, slot, trial.selected === 'retro');
          if (['illustrated','retro'].includes(trial.selected) && trial.mode === 'arena' && ['hero','chaser'].includes(id)) {
            proxy.setRotation(0).setFlipX(Math.cos(sprite.rotation) < 0);
          }
          if (trial.selected !== 'retro' && trial.mode === 'quest' && Math.abs(sprite.body.velocity.x) > 5 && sprite.body.blocked.down) {
            const stride = scene.time.now / 95;
            proxy.y -= 2 * Math.abs(Math.sin(stride));
            proxy.rotation += .035 * Math.sin(stride);
          }
        }
        else if (tiled) {
          const w = Math.max(1, Math.round(sprite.width)), h = Math.max(1, Math.round(sprite.height));
          if (w !== proxy.width || h !== proxy.height) proxy.setSize(w, h);
          proxy.setScale(sprite.scaleX, sprite.scaleY);
          const factor = (id === 'ground' ? 230 : 80) / (file.width * Math.abs(sprite.scaleX || 1));
          proxy.setTileScale(factor);
          proxy.tilePositionX = (sprite.tilePositionX || 0) * (sprite.tileScaleX || 1) / factor;
          proxy.tilePositionY = (sprite.tilePositionY || 0) * (sprite.tileScaleY || 1) / factor;
        } else if (id === 'sky') {
          const scale = Math.max(sprite.displayWidth / file.width, sprite.displayHeight / file.height);
          proxy.setScale(scale);
        } else proxy.setDisplaySize(sprite.displayWidth, sprite.displayHeight);
        if (kind === 'cover') {
          // The lit top sits above the shaded front wall. Its base and shadow
          // meet the actual collidable rectangle.
          proxy.setTint(0x656779);
          proxy[method](renderer, proxy, camera, parentMatrix);
          proxy.clearTint().setY(sprite.y - sprite.displayHeight * .24);
        }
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
  // The Runner keeps the native atlas and animation, including its biped gait.
  // Position the larger rendering around the same foot contact.
  function bindRunner(actor) {
    if (!actor || bindings.has(actor)) return;
    bindings.set(actor, { role: 'hero' });
    const proxy = scene.make.image({ add: false });
    actor.once('destroy', () => proxy.destroy());
    for (const method of ['renderCanvas', 'renderWebGL']) {
      const original = actor[method];
      actor[method] = function (renderer, sprite, camera, parent) {
        if (trial.selected === 'current') return original.call(this, renderer, sprite, camera, parent);
        if (trial.selected === 'retro') {
          const slot = styles.retro.hero;
          const file = slot.files[0];
          const event = sprite.arcadeCue;
          const dt = scene.time.now-(event?.start ?? -1000);
          let name=sprite.frame.name;
          if (scene.isGameOver && scene.progress.hearts===0 || event?.action==='hurt' && dt<160) name=dt<75?'hurt-1':'hurt-2';
          else if (event?.action==='collect' && dt<200) name='shot-'+(1+Math.floor(dt/50));
          else if (event?.action==='land' && dt<120) name='crouch-'+(3-Math.floor(dt/40));
          else if (!(sprite.body.blocked.down || sprite.body.touching.down)) {
            const vy=sprite.body.velocity.y;
            name='jump-'+(vy < -450 ? 1 : vy < -110 ? 2 : vy < 110 ? 3 : vy < 400 ? 4 : 5);
          }
          const index = slot.rig.names.indexOf(name);
          const frame = index >= 0 ? index : slot.frames - 1;
          const height = sprite.body.height * 2.65;
          proxy.setTexture(textureKey('retro', 'hero', file.width), frame)
            .setOrigin(.5,slot.rig.anchorY).setDisplaySize(height,height)
            .setPosition(sprite.body.center.x,sprite.body.bottom).setFlip(sprite.flipX,sprite.flipY)
            .setRotation(sprite.rotation).setAlpha(sprite.alpha);
          proxy.setTint(sprite.tintTopLeft, sprite.tintTopRight, sprite.tintBottomLeft, sprite.tintBottomRight);
          proxy.tintFill = sprite.tintFill;
          return proxy[method](renderer,proxy,camera,parent);
        }
        const foot = sprite.body.bottom;
        proxy.setTexture(sprite.texture.key, sprite.frame.name).setOrigin(sprite.originX, sprite.originY)
          .setScale(sprite.scaleX * 1.36, sprite.scaleY * 1.36)
          .setPosition(sprite.x, foot + (sprite.y - foot) * 1.36)
          .setFlip(sprite.flipX, sprite.flipY).setRotation(sprite.rotation).setAlpha(sprite.alpha);
        proxy.setTint(sprite.tintTopLeft, sprite.tintTopRight, sprite.tintBottomLeft, sprite.tintBottomRight);
        proxy.tintFill = sprite.tintFill;
        proxy[method](renderer, proxy, camera, parent);
      };
    }
  }

  function projectArena() {
    const camera = scene.cameras.main;
    const cfg = scene.gameConfig;
    const normal = arenaZoom(camera.width, camera.height, cfg.worldWidth, cfg.worldHeight);
    // Orthographic pitch across the whole playfield. Input uses Phaser's
    // inverse camera transform; simulation and obstacle footprints stay planar.
    const premium = trial.selected !== 'current';
    const x = normal * (premium ? 1.48 : 1), y = normal * (premium ? 1.08 : 1);
    if (camera.zoomX !== x || camera.zoomY !== y) camera.setZoom(x, y);
  }

  const landmarks = [];
  function updateLandmarks(field) {
    const family = trial.selected === 'current' ? 'premium' : trial.selected;
    const source = styles[family].obstacle?.files[0];
    if (!source || !field?.pool) return;
    // The painted stonework sits behind each continuous stretch of terrain.
    // Reuse markers as the Runner recycles its floor segments.
    field.pool.forEach(({ tile }, i) => {
      let landmark = landmarks[i];
      if (!landmark) {
        landmark = scene.add.image(0, 0, textureKey(family, 'obstacle', source.width), 0)
          .setOrigin(.5, 1).setDepth(-.5).setTint(0x9891a3).setAlpha(.48);
        landmarks[i] = landmark;
      }
      const show = trial.selected !== 'current' && tile.visible && tile.displayWidth > 185;
      landmark.setVisible(show);
      if (show) {
        const key = textureKey(family, 'obstacle', source.width);
        if (landmark.texture.key !== key) landmark.setTexture(key, 0);
        const height = trial.mode === 'runner' ? 77 : 122;
        landmark.setDisplaySize(height * source.width / source.height, height)
          .setPosition(tile.x + tile.displayWidth * .66, tile.y + 3);
      }
    });
  }

  function bindScene() {
    const mode = scene.gameModeManager.activeMode;
    if (!mode) return;
    if (trial.mode === 'arena') projectArena();
    if (trial.mode === 'runner') bindRunner(scene.player);
    else bind(scene.player, 'hero');
    for (const e of mode.enemies?.getChildren() || []) {
      if (e === mode.boss?.fighter) bind(e, 'boss');
      else if (e === mode.boss) bind(e, mode.contextBoss?.profile?.verified?.id || 'champion');
      else if (e.encounter) bind(e, e.encounter.role);
    }
    scene.bgLayers?.forEach(bindBackdrop);
    bind(scene.arenaFloor, 'floor', 'backdrop');
    const field = mode.terrain?.field || mode.terrain;
    updateLandmarks(field);
    for (const slot of field?.pool || []) bind(slot.tile, 'ground', 'tile');
    bind(scene.floor, 'ground', 'tile');
    for (const tile of scene.floorSegments || []) bind(tile, 'ground', 'tile');
    bindGroup(mode.platforms, 'ground', 'tile');
    bindGroup(mode.obstacles, 'obstacle', 'image');
    bindGroup(mode.cover, 'cover', 'cover');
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
