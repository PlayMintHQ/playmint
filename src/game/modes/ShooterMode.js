import { catalogActorSlot, fitCatalogActor, actorAim, setActorAim } from '../assetPipeline/catalogWorldPreview.js';
import Phaser from 'phaser';
import BaseMode from './BaseMode';
import Projectile from '../objects/Projectile';
import {activeProjectilePower,weaponProfile,weaponMuzzle,launchWeaponProjectile,powerEffect,applyPowerStatus,advancePowerStatus,chainTargets,projectileImpactFx} from '../combat/weaponProfiles.js';
import { buildNavGrid, computeFlowField, cellOf, segmentClear, steerPoint } from './arenaNav';
import { COVER_BLOCK_PX, layoutArenaCover, resolveArenaRules, layoutArenaHazards, surfaceAt, navBlockRects, spawnRimPoints, SURFACE, isLethalSurface, arenaSurfaceKind, isStarryWorld } from './arenaHazards';
import { drawArenaSurface, getArenaArtPlan } from './arenaSurface';
import { planArenaArt, paintCoverSlab, tonemapCover, relLum, proceduralCoverMaterial } from '../assetPipeline/arenaArt';
import { installArenaDebug } from './arenaDebug';
import { stageWaveLimit } from '../progression';
import ArenaBoss from './ArenaBoss';
import EnemyCombat from './EnemyCombat';
import { installEncounterArtwork } from './enemyArt';
import { planEncounter, resolveEncounterRoster } from './enemyRoster';

// AIM ASSIST is the default; the config flag (or the localStorage dev override,
// same shape as the other PM_* switches) turns on the manual twin-stick scheme.
// Either way the TRIGGER is the player's: nothing is ever fired without input.
function readManualAim(cfg) {
  if (cfg?.shooterManualAim === true) return true;
  try {
    return window.localStorage.getItem('PM_SHOOTER_MANUAL_AIM') === '1';
  } catch {
    return false; // private mode / storage disabled — auto is the default anyway
  }
}

// Top-down arena survival shooter. No gravity, 360° movement.
//
// SHOOTING IS ALWAYS THE PLAYER'S INPUT — the fire button on screen, F, or a
// click. A press fires one shot; holding repeats at shooterFireRate. The mode
// only ever supplies the AIM (client direction 2026-09-28, after the auto-fire
// default was rejected: "the current version removes the fire button and shoots
// automatically by itself"). Two aim schemes, the default one is the assist:
//   ASSIST (config.shooterManualAim !== true, also the PM_SHOOTER_MANUAL_AIM='1'
//          dev override to flip it) — the player turns toward the NEAREST enemy
//          inside shooterFireRange in ANY direction, rate-limited so it reads as
//          a turret tracking rather than a sprite teleporting, with a thin
//          reticle on the lock. A trigger press fires AT that target; with
//          nothing in range the shot goes straight along the current facing, so
//          the button is never dead (v1's tell-tale broken-button behavior).
//   MANUAL — desktop mouse-aim or the right analog stick's deflection drives
//          facing; F / click / the fire button shoots along it, with a cone
//          aim-assist when a touch device fires with no aim input at all.
// Player/enemy art is a single static top-down sprite rotated at render time,
// never a directional sheet — GameManagerScene skips SpriteAlignmentManager's
// ground-anchor/flip logic for this mode and leaves the sprite origin centered.
// Cover layout lives in arenaHazards.js (pure, node-testable); re-exported here.
export { COVER_BLOCK_PX, layoutArenaCover };
const SLAB_PX = COVER_BLOCK_PX / 2; // slabs are baked at half resolution and drawn at 2x (crisp under the pixel-art filter)

export default class ShooterMode extends BaseMode {
  init() {
    const cfg = this.scene.gameConfig;

    this.moveSpeed = cfg.shooterMoveSpeed || 260;
    this.fireRate = cfg.shooterFireRate || 500;
    this.projectileSpeed = cfg.shooterProjectileSpeed || 500;
    this.fireRange = cfg.shooterFireRange || 400;
    this.enemySpeed = cfg.shooterEnemySpeed || 100;
    this.waveCount = cfg.shooterWaveCount || 5;
    this.enemiesPerWave = cfg.shooterEnemiesPerWave || 4;

    this.worldWidth = cfg.worldWidth || 2000;
    this.worldHeight = cfg.worldHeight || 1500;

    this.currentWave = 0;
    this.fireCooldown = 0;
    // One-shot trigger flags (a press, or the scene's click flag) plus the
    // HELD state of the on-screen fire button — holding repeats at fireRate,
    // which is still player input, unlike the auto-fire that was removed.
    this.fireTrigger = false;
    this.shootHeld = false;
    this.mouseAimActive = false;
    this.mouseAiming = false;
    this.manualAim = readManualAim(cfg);
    // rad/s the player turns toward its target. Snappy enough to keep a
    // 100px/s chaser inside a 400px range, smooth enough to read as turning.
    this.turnRate = 7;
    // Auto-aim lock reticle color — a light cyan that reads on all five
    // static themes and on generated art alike.
    this.reticleColor = 0x8ff7ff;
    this.reticle = null;
    this.lockedTarget = null;
    // Touch aim-assist cone: half-angle (radians) around the player's facing
    // direction that an enemy must fall inside to be auto-targeted. ±45° keeps
    // the assist forgiving without snapping shots sideways. MANUAL mode only.
    this.aimAssistCone = Math.PI / 4;
    this.moveInput = { up: false, down: false, left: false, right: false, x: 0, y: 0 };
    // Twin-stick aim (right analog stick, MANUAL mode): deflection vector,
    // whether it is currently deflected, and the angle it produced. AIM ONLY —
    // the stick no longer fires on release; the fire button is the sole trigger.
    this.aimInput = { x: 0, y: 0 };
    this.stickAiming = false;
    this.lastAimAngle = null;

    this.enemies = null;
    this.projectiles = null;
    this.collectibles = null;
    this.cover = null;
    this.coverShadow = null;
    this.coverRects = [];
    // Contextual hazards (2026-11-07, arenaHazards.js): rules from the world —
    // a rooftop has deadly edges, a volcano has lava pools, an arena has walls.
    this.rules = resolveArenaRules(cfg);
    this.arena = null;
    this.arenaView = null;
    this.walkRects = [];      // cover + hazards: what enemies path around
    this.hazardMs = 0;        // time the player has spent on a burning/drowning surface
    this.hazardGraceUntil = 0;
    this.falling = false;
    // Flow-field navigation around cover (arenaNav.js).
    this.navGrid = null;
    this.navDist = null;
    this.navCell = -1;
    this.navAt = 0;
  }

  create() {
    const { scene } = this;
    const player = scene.player;

    // World bounds/camera are already configured by GameManagerScene/cameraManager
    // before this runs — no gravity, full 360° movement, clamped to the arena.
    player.body.setAllowGravity(false);
    player.setCollideWorldBounds(true);
    player.setPosition(this.worldWidth / 2, this.worldHeight / 2);
    // Rotation 0 = facing RIGHT: the generated art is drawn (and QA-rotated) to
    // point right, and so are the placeholder SVGs. Spawn facing up.
    setActorAim(player, -Math.PI / 2);

    this.enemies = scene.physics.add.group();
    this.projectiles = scene.physics.add.group({
      classType: Projectile,
      maxSize: 20,
      runChildUpdate: true
    });
    this.collectibles = scene.physics.add.group();
    if(scene.gameConfig.assetMeta?.modeReview==='cyber-arena'&&scene.gameConfig.assetMeta.reviewCast?.player==='source robot')this.playerWeaponArt=scene.add.graphics().setDepth(4);
    this.scorePickupOrdinal=0;

    // Arena cover (2026-11-04, client: "the map was almost empty apart from the
    // characters"): solid themed props — the generated obstacle art, drawn from
    // overhead for this world — that block movement and stop shots.
    this.buildArena();
    this.buildCover();
    this.buildNav();
    // Dev builds only: the no-spend arena harness (arenaDebug.js).
    if (import.meta.env.DEV) this.removeArenaDebug = installArenaDebug(this);
    this.encounterRoster = resolveEncounterRoster(scene.gameConfig, scene.textures, scene.catalogWorldPreview);
    if (this.encounterRoster) {
      installEncounterArtwork(scene.textures, this.encounterRoster);
      this.enemyCombat = new EnemyCombat(scene, {
        roster: this.encounterRoster, solids: () => this.coverRects,
        collisionTargets: this.cover ? [this.cover] : [],
        playerSpeed: () => this.moveSpeed,
      });
    }
    if (this.cover) {
      scene.physics.add.collider(player, this.cover);
      scene.physics.add.collider(this.enemies, this.cover);
      scene.physics.add.overlap(this.projectiles, this.cover, (proj) => {
        if (!proj.active) return;
        projectileImpactFx(scene,proj);
        if (proj.deactivate) proj.deactivate();
      });
    }

    scene.physics.add.overlap(player, this.enemies, this.handlePlayerEnemyCollision, null, this);

    scene.physics.add.overlap(this.projectiles, this.enemies, (proj, enemy) => {
      if (!proj.active || !enemy.active || enemy._dying) return;
      const shot = proj.lootShot;
      if (shot?.targets?.has(enemy)) return;
      if (enemy === this.boss?.fighter && shot?.volley) {
        if (shot.volley.hitBoss) {
          proj.deactivate();
          return;
        }
        shot.volley.hitBoss = true;
      }
      const power=proj._weaponPower;
      projectileImpactFx(scene,proj);
      if(power){
        const origin={x:enemy.body.center.x,y:enemy.body.center.y};
        applyPowerStatus(enemy,power,scene.time.now,proj.body.velocity.x);
        if(power==='wind'&&enemy._powerStatus?.push){
          const v=proj.body.velocity,mag=Math.hypot(v.x,v.y)||1;
          enemy._powerStatus.push.vector={x:v.x/mag,y:v.y/mag};
        }
        if(power==='lightning'){
          for(const target of chainTargets(origin,this.enemies.getChildren(),enemy,(a,b)=>this.hasLineOfSight(a.x,a.y,b.x,b.y))){
            scene.fx?.burst(target.body.center.x,target.body.center.y,{color:powerEffect(power).color,count:6,speed:100,lifespan:200,gravityY:0});
            this.damageEnemy(target);
          }
        }
      }
      if (!shot?.targets || --shot.remaining === 0) proj.deactivate();
      else shot.targets.add(enemy);
      this.damageEnemy(enemy);
    });

    scene.physics.add.overlap(player, this.collectibles, (p, collectible) => {
      if (!collectible || !collectible.active) return;
      const value = scene.gameConfig.coinValue ?? 25;
      scene.fx?.pickup(collectible.x, collectible.y, value);
      this.awardScore(value);
      collectible.destroy();
    });

    // Auto-aim lock indicator. One persistent Graphics, cleared and restroked
    // each frame, created only in the default ASSIST scheme (the manual scheme
    // never has a target until the trigger is pulled, so there is nothing to
    // draw). Depth 5 so the ring draws over the enemy it brackets.
    if (!this.manualAim) {
      this.reticle = scene.add.graphics().setDepth(5);
    }

    this.gameInputListener = (e) => {
      if (!e.detail) return;
      const { action, state } = e.detail;
      const isDown = state === 'down';
      if (action === 'up') this.moveInput.up = isDown;
      else if (action === 'down') this.moveInput.down = isDown;
      else if (action === 'left') this.moveInput.left = isDown;
      else if (action === 'right') this.moveInput.right = isDown;
      else if (action === 'shoot') {
        // The on-screen fire button: 'down' is both an instant shot and the
        // start of hold-to-repeat. A fast tap can start and end in one frame,
        // so releasing only clears the hold. The frame consumes the shot.
        if (isDown) this.fireTrigger = true;
        this.shootHeld = isDown;
      } else if (action === 'move') {
        // Left analog stick (twin-stick). x/y are normalized -1..1; the
        // boolean d-pad flags above stay supported for any legacy dispatcher.
        this.moveInput.x = e.detail.x || 0;
        this.moveInput.y = e.detail.y || 0;
      } else if (action === 'aim' && this.manualAim) {
        // Right analog stick: deflection drives facing ONLY. It used to fire on
        // release, which duplicated the fire button and made adjusting an aim
        // spend a shot — the button is the sole trigger now.
        this.aimInput.x = e.detail.x || 0;
        this.aimInput.y = e.detail.y || 0;
        const mag = Math.hypot(this.aimInput.x, this.aimInput.y);
        if (mag > 0.2) {
          this.stickAiming = true;
          this.lastAimAngle = Math.atan2(this.aimInput.y, this.aimInput.x);
        } else if (state === 'up') {
          this.stickAiming = false;
        }
      }
    };
    window.addEventListener('game-input', this.gameInputListener);

    // Mouse aim engages on the first real (non-touch) pointer move — guards
    // against snapping the player to face (0,0) before the mouse has ever
    // moved, and keeps touch devices (which never fire a non-touch move) on
    // the assisted movement-facing/nearest-enemy behavior below. The default
    // ASSIST mode never registers the pointer at all: it owns rotation outright.
    if (this.manualAim) {
      this.pointerMoveHandler = (pointer) => {
        if (pointer.wasTouch) return;
        this.mouseAimActive = true;
      };
      scene.input.on('pointermove', this.pointerMoveHandler, this);
    }

    this.resizeListener = (gameSize) => {
      if (this.resizeTimeout) clearTimeout(this.resizeTimeout);
      this.resizeTimeout = setTimeout(() => {
        this.handleResize(gameSize);
      }, 150);
    };
    scene.scale.on('resize', this.resizeListener, this);

    this.spawnWave();
  }

  // Deterministic per game (seeded from the game's id/name): the same game
  // always has the same arena. 6-9 anchors, a third of them short 2-3 block walls,
  // kept clear of the player's centre spawn and of the enemy spawn ring, with
  // spacing so there is always a way around every piece.
  buildCover() {
    const { scene } = this;
    const cfg = scene.gameConfig || {};
    // layoutSeed (Quick Start) varies the arena per game; saved games keep theirs.
    const rnd = new Phaser.Math.RandomDataGenerator([String(cfg.layoutSeed || cfg.gameId || cfg.gameName || 'arena')]);
    const placements = layoutArenaCover({
      width: this.worldWidth,
      height: this.worldHeight,
      rnd: () => rnd.frac(),
      bounds: this.arena && this.arena.edge !== 'wall' ? this.arena.platform : null,
      avoid: this.arena ? this.arena.pools.flatMap((pool) => pool.rects) : []
    });
    if (!placements.length) return;
    // Cover is a code-drawn top-down SLAB (Readability Contract, arenaArt.js): a flat top face with an
    // outline, bevel and contact shadow, lighter than the ground by a measured contrast. The picture
    // is exactly the collider, and its perspective cannot be wrong (the generated crate sprites came
    // out 3/4 isometric in a straight-down game).
    const plan = scene.arenaArt || (this.arena ? getArenaArtPlan(scene, this.arena) : planArenaArt({}));
    const key = 'pm_cover_slab';
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, SLAB_PX, SLAB_PX);
    // The generated cover MATERIAL (slot `cover`, gated) supplies the grain, tone-mapped to the plan's
    // cover luminance so the contrast contract holds whatever the model drew; without one (older sets,
    // a rejected swatch) a procedural grain in the plan's colour is used.
    let material = null;
    try {
      if (cfg.dynamicAssetUrls && scene.textures.exists('dyn_cover')) {
        const src = scene.textures.get('dyn_cover').getSourceImage();
        // Sampled at the slab's own size, area-averaged by the browser (no nearest-pixel blotches).
        const side = SLAB_PX;
        const c = document.createElement('canvas');
        c.width = side; c.height = side;
        const cx = c.getContext('2d', { willReadFrequently: true });
        cx.imageSmoothingEnabled = cfg.artFamily!=='retro';
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(src, 0, 0, side, side);
        const px = cx.getImageData(0, 0, side, side).data;
        material = { data: tonemapCover(px, side, side, relLum(plan.cover.top)), w: side, h: side };
      }
    } catch { material = null; }
    if (!material) material = proceduralCoverMaterial(16, plan.cover);
    tex.getContext().putImageData(new ImageData(paintCoverSlab(SLAB_PX, plan.cover, material), SLAB_PX, SLAB_PX), 0, 0);
    if(cfg.assetMeta?.modeReview==='cyber-arena'){
      // Re-skin only the existing solid rectangle. No new collision geometry.
      const x=tex.getContext(),n=SLAB_PX;x.save();x.scale(n/96,n/96);x.clearRect(0,0,96,96);
      x.fillStyle='#0c1521';x.fillRect(1,1,94,94);const m=x.createLinearGradient(6,5,90,90);m.addColorStop(0,'#718697');m.addColorStop(.18,'#43586c');m.addColorStop(.75,'#29394d');m.addColorStop(1,'#152332');x.fillStyle=m;x.fillRect(4,4,88,88);x.fillStyle='#152332';x.fillRect(13,13,70,70);x.fillStyle='#40566b';x.fillRect(17,17,62,62);
      for(let i=0;i<5;i++){x.fillStyle='#223345';x.fillRect(23,24+i*10,50,5);x.fillStyle='#536a80';x.fillRect(23,23+i*10,50,1);}
      x.fillStyle='#71d9e7';x.fillRect(7,8,24,3);x.fillRect(65,85,24,3);x.fillStyle='#e3a65c';x.fillRect(85,7,3,15);x.fillRect(8,75,3,13);
      for(const [a,b] of [[7,7],[89,7],[7,89],[89,89]]){x.fillStyle='#c2ccd1';x.beginPath();x.arc(a,b,1.8,0,Math.PI*2);x.fill();}x.restore();
    }
    tex.refresh();
    this.cover = scene.physics.add.staticGroup();
    for (const p of placements) {
      const block = this.cover.create(p.x, p.y, key);
      block.setScale(COVER_BLOCK_PX / SLAB_PX);
      block.setDepth(1);
      block.refreshBody();
      this.coverRects.push(new Phaser.Geom.Rectangle(
        block.x - block.displayWidth / 2, block.y - block.displayHeight / 2, block.displayWidth, block.displayHeight));
    }
    this.drawCoverShadows();
  }

  // One soft contact shadow under every slab (offset down-right: the light is top-left, like the bevel).
  drawCoverShadows() {
    const { scene } = this;
    if (this.coverShadow) { try { this.coverShadow.destroy(); } catch { /* scene already torn down */ } this.coverShadow = null; }
    if (!this.coverRects.length) return;
    const g = scene.add.graphics().setDepth(0.9);
    for (let i = 3; i >= 1; i--) {
      g.fillStyle(0x000000, 0.12);
      for (const r of this.coverRects) g.fillRoundedRect(r.x + 3 + i * 2, r.y + 4 + i * 2, r.width, r.height, 8);
    }
    this.coverShadow = g;
  }

  // Cover and hazards are static for the run: the walkable grid is built once
  // (again only when a live edit changes the arena rules). The path margin must be
  // at least the enemy body's half size (Arcade bodies are boxes) or waypoints sit
  // where the body cannot reach and enemies grind along walls; the sight margin
  // stays a little smaller so the path ahead is visible. Enemies are drawn 50px
  // tall (spawnWave), so their width follows the art. Lethal pools and the void
  // band are in the grid too: enemies route round lava and never walk off a roof.
  buildNav() {
    const { scene } = this;
    this.walkRects = [...this.coverRects, ...navBlockRects(this.arena, this.worldWidth, this.worldHeight)];
    this.navDist = null;
    this.navCell = -1;
    if (!this.walkRects.length) { this.navGrid = null; return; }
    const eFrame = scene.textures.exists('dyn_enemy') ? scene.textures.get('dyn_enemy').get(0) : null;
    const halfSize = eFrame ? Math.max(25, (eFrame.width * 50 / eFrame.height) / 2) : 25;
    this.navInflate = Math.min(34, Math.ceil(halfSize) + 3);
    this.navPad = this.navInflate - 3;
    this.navGrid = buildNavGrid({ width: this.worldWidth, height: this.worldHeight, rects: this.walkRects, inflate: this.navInflate, cell: 16 });
  }

  // The arena's surface rules (arenaHazards.js) and their visuals (arenaSurface.js).
  // `avoid` keeps new pools off existing cover and the player on a live rebuild.
  buildArena(avoid = []) {
    const { scene } = this;
    const cfg = scene.gameConfig || {};
    const rnd = new Phaser.Math.RandomDataGenerator([`${cfg.layoutSeed || cfg.gameId || cfg.gameName || 'arena'}|hazards`]);
    this.arena = layoutArenaHazards({ width: this.worldWidth, height: this.worldHeight, ...this.rules, rnd: () => rnd.frac(), avoid });
    const words = `${cfg.sourcePrompt || ''} ${cfg.gameName || ''}`.toLowerCase();
    const slots = cfg.assetMeta?.slots || {};
    const hazardKind = slots.hazard?.kind || null;
    const hasPits = this.arena.pools.some((pool) => pool.kind === 'pit');
    this.arenaView = drawArenaSurface(scene, this.arena, {
      width: this.worldWidth,
      height: this.worldHeight,
      starry: isStarryWorld(words),
      hazardKind: hazardKind && hazardKind === arenaSurfaceKind(this.rules) ? hazardKind : null,
      // Generated surround (the drop), used only while it still fits the CURRENT rules: a live
      // edge change must never put a city street under water. The edge itself is drawn by code
      // (arenaSurface.js, Readability Contract); the generated rim strip is no longer used.
      useSurround: !!slots.surround && !slots.surround.dropped && (this.arena.edge === 'void' || hasPits)
    });
    console.info(`[Shooter] arena rules: edge=${this.arena.edge}, hazard=${this.arena.hazard} ×${this.arena.pools.length}`);
  }

  // A live edit changed the rules ("make the edges deadly", "add lava pools"):
  // rebuild the hazards around the existing cover, never under the player, and
  // give the player a moment before any new surface can hurt.
  rebuildArena() {
    const { scene } = this;
    const player = scene.player;
    if (this.arenaView) { this.arenaView.destroy(); this.arenaView = null; }
    const here = player ? [{ x: player.x - 110, y: player.y - 110, width: 220, height: 220 }] : [];
    const boss = this.boss?.context?.fighter;
    const keepBossClear = boss?.active ? [{ x: boss.x - 62, y: boss.y - 62, width: 124, height: 124 }] : [];
    this.buildArena([...this.coverRects, ...here, ...keepBossClear]);
    // Cover left standing in a new void band would float in the air: drop it.
    if (this.cover && this.arena.edge !== 'wall') {
      const p = this.arena.platform;
      for (const block of [...this.cover.getChildren()]) {
        if (block.x < p.x || block.y < p.y || block.x > p.x + p.width || block.y > p.y + p.height) block.destroy();
      }
      this.coverRects = this.cover.getChildren().map((block) => new Phaser.Geom.Rectangle(
        block.x - block.displayWidth / 2, block.y - block.displayHeight / 2, block.displayWidth, block.displayHeight));
      this.drawCoverShadows();
    }
    this.buildNav();
    this.hazardGraceUntil = scene.time.now + 1500;
    scene.cameraManager?.applyArenaBounds?.();
  }

  // Off the roof / into a pit: the player drops away, then the run ends.
  fallPlayer() {
    const { scene } = this;
    const player = scene.player;
    if (this.falling || scene.isGameOver) return;
    this.falling = true;
    player.body.setVelocity(0, 0);
    player.body.enable = false;
    scene.tweens.add({
      targets: player,
      scaleX: player.scaleX * 0.2,
      scaleY: player.scaleY * 0.2,
      alpha: 0,
      angle: player.angle + 220,
      duration: 450,
      ease: 'Quad.easeIn',
      onComplete: () => scene.hitObstacle(player, null, 'fall')
    });
  }

  // Burned (lava/acid) or drowned (deep water) after the surface's grace time.
  hazardDeath(kind) {
    const { scene } = this;
    const player = scene.player;
    scene.fx?.burst?.(player.x, player.y, {
      color: kind === 'drown' ? 0x8fd8ff : 0xff7a1a, count: 16, speed: 180, gravityY: 0, scale: 1
    });
    scene.hitObstacle(player, null, kind === 'drown' ? 'drown' : 'burn');
  }

  // An enemy pushed onto a lethal surface is lost to it (the player scores).
  environmentKill(enemy, surface) {
    const { scene } = this;
    enemy._dying = true;
    scene.audio?.play('enemyDefeat');
    if (enemy.body) enemy.body.enable = false;
    const fall = SURFACE[surface]?.kind === 'fall';
    if (!fall) enemy.setTint(surface === 'acid' ? 0x9dff3a : surface === 'deep' ? 0x6ab8ff : 0xff6a2a);
    scene.tweens.add({
      targets: enemy,
      scaleX: enemy.scaleX * (fall ? 0.2 : 0.6),
      scaleY: enemy.scaleY * (fall ? 0.2 : 0.6),
      alpha: 0,
      angle: enemy.angle + (fall ? 200 : 0),
      duration: fall ? 450 : 300,
      onComplete: () => { if (enemy.scene) enemy.destroy(); }
    });
    this.awardScore(50);
  }

  // Shared distance map toward the player, refreshed when the player changes cell
  // (and at most ~7×/s) — every enemy reads it.
  refreshNav(player, time) {
    if (!this.navGrid) return;
    const c = cellOf(this.navGrid, player.x, player.y);
    if (c === this.navCell && this.navDist) return;
    if (this.navDist && time - this.navAt < 140) return;
    this.navDist = computeFlowField(this.navGrid, player.x, player.y);
    this.navCell = c;
    this.navAt = time;
  }

  // Line of sight for the aim assist: a target behind cover is not a target.
  hasLineOfSight(x1, y1, x2, y2) {
    if (!this.coverRects.length) return true;
    const line = new Phaser.Geom.Line(x1, y1, x2, y2);
    return !this.coverRects.some((r) => Phaser.Geom.Intersects.LineToRectangle(line, r));
  }

  handleResize(gameSize) {
    if (!this.scene || !this.scene.cameras || !this.scene.cameras.main) return;
    const safeWidth = Math.max(1, gameSize.width);
    const safeHeight = Math.max(1, gameSize.height);
    if (this.scene.cameraManager) {
      this.scene.cameraManager.handleResize({ width: safeWidth, height: safeHeight });
    }
  }

  // Places enemies at randomized points on the arena perimeter, clear of the
  // camera's current framing, clamped inside the world bounds.
  spawnWave() {
    const { scene } = this;
    if (this.encounterRoster) {
      this.spawnEncounterWave();
      this.currentWave += 1;
      return;
    }
    const count = this.enemiesPerWave + this.currentWave;
    const centerX = this.worldWidth / 2;
    const centerY = this.worldHeight / 2;
    const radius = Math.min(this.worldWidth, this.worldHeight) / 2 - 40;
    // Arrival points sit just inside the walkable platform and never on a hazard
    // (or in cover); a walled arena keeps the old perimeter ring.
    const campaign = scene.progress.levels > 0;
    const clearance = campaign ? [...this.coverRects, {
      x: scene.player.x - 105, y: scene.player.y - 105, width: 210, height: 210,
    }] : this.coverRects;
    const points = (this.arena && (campaign || this.arena.edge !== 'wall' || this.arena.pools.length))
      ? spawnRimPoints(this.arena, count, { width: this.worldWidth, height: this.worldHeight, clearOf: clearance })
      : null;
    for (let i = 0; i < count; i++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const x = points ? points[i].x : Phaser.Math.Clamp(centerX + Math.cos(angle) * radius, 20, this.worldWidth - 20);
      const y = points ? points[i].y : Phaser.Math.Clamp(centerY + Math.sin(angle) * radius, 20, this.worldHeight - 20);

      this.createEnemy(x, y);
    }

    this.currentWave += 1;
  }

  spawnEncounterWave() {
    const { player } = this.scene;
    const roles = planEncounter(this.enemiesPerWave, this.currentWave + 1, this.encounterRoster);
    const p = this.arena?.platform || { x: 0, y: 0, width: this.worldWidth, height: this.worldHeight };
    const cyberReview=this.scene.gameConfig.assetMeta?.modeReview==='cyber-arena';
    const initialRadius = cyberReview?Math.min(290,Math.min(p.width,p.height)*.34):Math.min(p.width,p.height)*.34;
    const centerX = cyberReview?player.x:p.x+p.width/2, centerY = cyberReview?player.y:p.y+p.height/2;
    const grid = this.navGrid;
    const reachable = grid && computeFlowField(grid, player.x, player.y);
    const placed = [];
    const safe = (x, y) => {
      if (x < p.x + 30 || y < p.y + 30 || x > p.x + p.width - 30 || y > p.y + p.height - 30) return false;
      if (Math.hypot(x - player.x, y - player.y) < 170) return false;
      if (placed.some((point) => Math.hypot(point.x - x, point.y - y) < 58)) return false;
      if (!segmentClear(x, y, x, y, this.walkRects, 31)) return false;
      return !grid || Number.isFinite(reachable[cellOf(grid, x, y)]);
    };
    // Sample rings around the arena center. A rejected cell never falls back to a
    // blind point that could overlap a hazard, cover, the player or another actor.
    const shift = this.currentWave * 0.71;
    let slot = 0;
    for (const radius of [initialRadius, initialRadius * 1.25, initialRadius * 0.72,...(cyberReview?[initialRadius*1.7]:[])]) {
      for (let i = 0; i < 48 && slot < roles.length; i++) {
        const angle = shift + i * Math.PI * 2 / 48;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;
        if (!safe(x, y)) continue;
        const enemy = this.createEnemy(x, y, roles[slot]);
        this.enemyCombat.arm(enemy, roles[slot], slot);
        placed.push({ x, y });
        slot++;
      }
    }
  }

  createEnemy(x, y, role = null) {
    const { scene } = this;
    const useTopdownPlaceholder = !scene.gameConfig.dynamicAssetUrls && scene.textures.exists('topdown_enemy');
    const useDynEnemy = scene.gameConfig.dynamicAssetUrls && scene.textures.exists('dyn_enemy');
    const texture = role ? this.encounterRoster.actors[role].texture
      : useDynEnemy ? 'dyn_enemy'
      : useTopdownPlaceholder ? 'topdown_enemy'
      : (scene.activeTheme?.enemyTexture || 'dude');
    const enemy = this.enemies.create(x, y, texture);
    enemy.health = 3;
    enemy.body.setAllowGravity(false);
    if (scene.catalogWorldPreview && role) {
      const cyber=scene.gameConfig.assetMeta?.modeReview==='cyber-arena';
      fitCatalogActor(enemy,scene.gameConfig.assetMeta.slots[catalogActorSlot(texture,true)].frames,cyber?(role==='heavy'?76:60):role==='heavy'?54:44,true,false,cyber?3.2:1.35);
      enemy.setCollideWorldBounds(true);
    } else if (role) {
      enemy.body.setCircle(role === 'heavy' ? 24 : 20, role === 'heavy' ? 3 : 7, role === 'heavy' ? 0 : 4);
      enemy.setCollideWorldBounds(true);
    } else if (scene.gameConfig.dynamicAssetUrls) {
      const frame = scene.textures.get(texture)?.get(0);
      enemy.setScale(50 / (frame?.height || 128));
      enemy.body.setSize(enemy.width, enemy.height);
      enemy.body.setOffset(0, 0);
    } else if (useTopdownPlaceholder) {
      enemy.body.setSize(enemy.width, enemy.height);
      enemy.body.setOffset(0, 0);
    } else {
      enemy.setFrame(5).setTint(0xff0000);
      enemy.body.setSize(20, 42);
      enemy.body.setOffset(6, 6);
    }
    setActorAim(enemy, -Math.PI / 2);
    return enemy;
  }

  update(time, delta) {
    const { scene } = this;
    if (scene.isGameOver || scene.isGamePaused) return;
    const player = scene.player;
    this.arenaView?.update(time, scene.cameras?.main);
    if (this.falling) return;
    // The surface under the player (forgiving: the rule fires a few px past the edge).
    const surface = this.arena ? surfaceAt(this.arena, player.x, player.y, 6) : null;
    const surfaceRule = surface ? SURFACE[surface] : null;

    const keys = scene.keyStates || {};
    const pointer = scene.input.activePointer;
    const dt = delta / 1000;
    this.mouseAiming = this.manualAim && this.mouseAimActive && !pointer.wasTouch;

    // Movement: the left analog stick (twin-stick) wins when deflected; the
    // keyboard/d-pad boolean flags remain the fallback (and the only path on
    // desktop). Both produce a normalized vector.
    let vx = 0;
    let vy = 0;
    const stickMag = Math.hypot(this.moveInput.x, this.moveInput.y);
    if (stickMag > 0.15) {
      vx = this.moveInput.x;
      vy = this.moveInput.y;
    } else {
      vx = (keys.ArrowRight || keys.KeyD || this.moveInput.right ? 1 : 0)
        - (keys.ArrowLeft || keys.KeyA || this.moveInput.left ? 1 : 0);
      vy = (keys.ArrowDown || keys.KeyS || this.moveInput.down ? 1 : 0)
        - (keys.ArrowUp || keys.KeyW || this.moveInput.up ? 1 : 0);
    }

    const moving = vx !== 0 || vy !== 0;
    if (moving) {
      const len = Math.hypot(vx, vy);
      vx /= len; vy /= len;
      const speed = this.moveSpeed * (surfaceRule?.slow || 1);
      player.body.setVelocity(vx * speed, vy * speed);
    } else {
      player.body.setVelocity(0, 0);
    }
    const travelAngle = moving ? Phaser.Math.Angle.Between(0, 0, vx, vy) : null;

    // ASSIST: the nearest live enemy anywhere inside fireRange, 360°. This
    // supplies the AIM only — the shot itself still waits for the trigger.
    const autoTarget = this.manualAim ? null : this.findTargetInRange();
    this.lockedTarget = autoTarget;

    // Facing is written in exactly ONE place, in priority order, each step
    // overriding the last: movement -> auto-target -> right stick -> mouse.
    if (this.manualAim) {
      if (this.mouseAiming) {
        // Face the cursor every frame, independent of movement.
        setActorAim(player, Phaser.Math.Angle.Between(player.x, player.y, pointer.worldX, pointer.worldY));
      } else if (this.stickAiming && this.lastAimAngle !== null) {
        setActorAim(player, this.lastAimAngle);
      } else if (travelAngle !== null) {
        setActorAim(player, travelAngle);
      }
    } else if (autoTarget) {
      const desired = Phaser.Math.Angle.Between(player.x, player.y, autoTarget.x, autoTarget.y);
      setActorAim(player, Phaser.Math.Angle.RotateTo(actorAim(player), desired, this.turnRate * dt));
    } else if (travelAngle !== null) {
      setActorAim(player, Phaser.Math.Angle.RotateTo(actorAim(player), travelAngle, this.turnRate * dt));
    }
    this.drawLockReticle(autoTarget);
    if(this.playerWeaponArt){
      const a=actorAim(player),dx=Math.cos(a),dy=Math.sin(a),x=player.body.center.x+dx*10-dy*7,y=player.body.center.y+dy*10+dx*7;
      const g=this.playerWeaponArt;g.clear().lineStyle(10,0x142536,1).lineBetween(x,y,x+dx*23,y+dy*23).lineStyle(6,0x869eae,1).lineBetween(x,y,x+dx*21,y+dy*21).lineStyle(3,0x74e6ff,1).lineBetween(x+dx*14,y+dy*14,x+dx*25,y+dy*25);
    }

    // Enemy AI: chase the player around cover (flow field, arenaNav.js), facing
    // its travel direction (rotate-at-render-time, like the player). Heading is
    // rate-limited so turns read as turns, enemies keep a little distance from
    // each other, and one that has not moved for a moment gets a sideways nudge.
    this.refreshNav(player, time);
    const enemies = this.enemies.getChildren().filter((e) => e && e.active && !e._dying);
    this.enemyCombat?.beginFrame(enemies);
    for (const enemy of enemies) {
      if (enemy === this.boss?.fighter) continue;
      const b = enemy.body;
      if (!b) continue;
      const role = enemy.encounter?.role;
      if (role && (role !== 'chaser'||scene.gameConfig.assetMeta?.modeReview==='cyber-arena') && this.enemyCombat.update(enemy, delta)) {
        const { aim } = enemy.encounter;
        setActorAim(enemy, Phaser.Math.Angle.Between(enemy.x, enemy.y, aim.x, aim.y));
        b.setVelocity(0, 0);
        continue;
      }
      let tx = player.x, ty = player.y;
      if (this.navDist && this.walkRects.length) {
        if (!enemy._wp || time >= enemy._wpUntil) {
          enemy._wp = steerPoint(this.navGrid, this.navDist, this.walkRects, enemy.x, enemy.y, player.x, player.y, { pad: this.navPad || 25 });
          enemy._wpUntil = time + (enemy._wp.direct ? 120 : 200);
        }
        if (!enemy._wp.direct) { tx = enemy._wp.x; ty = enemy._wp.y; }
      }
      let desired = Phaser.Math.Angle.Between(enemy.x, enemy.y, tx, ty);
      // Separation: a soft push away from enemies closer than 40px.
      let sx = 0, sy = 0;
      for (const other of enemies) {
        if (other === enemy) continue;
        const dx = enemy.x - other.x, dy = enemy.y - other.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < 1600) { const d = Math.sqrt(d2); sx += dx / d * (40 - d) / 40; sy += dy / d * (40 - d) / 40; }
      }
      // Stuck: barely moved over ~0.5s while chasing → sideways nudge for 300ms.
      if (!enemy._lastPos || time - enemy._lastPos.t > 500) {
        const moved = enemy._lastPos ? Math.hypot(enemy.x - enemy._lastPos.x, enemy.y - enemy._lastPos.y) : 99;
        if (moved < 8 && Phaser.Math.Distance.Between(enemy.x, enemy.y, player.x, player.y) > 60) {
          enemy._nudgeUntil = time + 300;
          enemy._nudgeSide = enemy._nudgeSide === 1 ? -1 : 1;
          enemy._wpUntil = 0; // re-plan right away
        }
        enemy._lastPos = { x: enemy.x, y: enemy.y, t: time };
      }
      if (enemy._nudgeUntil > time) desired += enemy._nudgeSide * Math.PI / 2;
      if (sx || sy) {
        const vx = Math.cos(desired) + sx * 0.8, vy = Math.sin(desired) + sy * 0.8;
        desired = Math.atan2(vy, vx);
      }
      const heading = enemy._heading == null ? desired : Phaser.Math.Angle.RotateTo(enemy._heading, desired, 6 * dt);
      enemy._heading = heading;
      const enemySurface = this.arena ? surfaceAt(this.arena, enemy.x, enemy.y, 8) : null;
      if (enemySurface && isLethalSurface(enemySurface) && time >= this.hazardGraceUntil) {
        this.environmentKill(enemy, enemySurface);
        continue;
      }
      const speedScale = role ? this.enemyCombat.speed(role) : 1;
      let enemySpeed = this.enemySpeed * speedScale * (enemySurface ? (SURFACE[enemySurface]?.slow || 1) : 1);
      if (role === 'ranged') {
        const distance = Math.hypot(player.x - enemy.x, player.y - enemy.y);
        if (distance < 150 && distance > 0 &&
            this.hasLineOfSight(enemy.x, enemy.y, player.x, player.y)) {
          const awayX = (enemy.x - player.x) / distance, awayY = (enemy.y - player.y) / distance;
          if (segmentClear(enemy.x, enemy.y, enemy.x + awayX * 28, enemy.y + awayY * 28, this.walkRects, this.navPad || 25)) {
            b.setVelocity(awayX * enemySpeed, awayY * enemySpeed);
            setActorAim(enemy, Phaser.Math.Angle.Between(enemy.x, enemy.y, player.x, player.y));
            continue;
          }
          enemySpeed = 0;
        } else if (distance < 280 && this.hasLineOfSight(enemy.x, enemy.y, player.x, player.y)) {
          enemySpeed = 0;
        }
      }
      b.setVelocity(Math.cos(heading) * enemySpeed, Math.sin(heading) * enemySpeed);
      setActorAim(enemy, heading);
    }
    this.boss?.update(time, delta);
    // Same status rules as Action Quest; push follows the top-down shot vector.
    for(const enemy of enemies){
      if(!enemy.active||enemy._dying||!enemy.body?.enable||!enemy._powerStatus)continue;
      const effect=advancePowerStatus(enemy,time);
      for(let i=0;i<effect.damage&&enemy.active&&!enemy._dying;i++)this.damageEnemy(enemy);
      if(!enemy.active||enemy._dying||!enemy.body?.enable)continue;
      if(effect.slow<1)enemy.body.setVelocity(enemy.body.velocity.x*effect.slow,enemy.body.velocity.y*effect.slow);
      const push=enemy._powerStatus.push?.vector;
      if(push&&enemy!==this.boss?.fighter&&this.hasLineOfSight(enemy.x,enemy.y,enemy.x+push.x*28,enemy.y+push.y*28))enemy.body.setVelocity(push.x*190,push.y*190);
    }

    // Hazards (the player). One-hit death is unchanged; a fall is instant, a burn
    // or drowning needs `lethalAfter` ms on the surface, so brushing an edge of a
    // pool is survivable. A rule change mid-run gives 1.5s before anything bites.
    if (this.arena && time >= this.hazardGraceUntil) {
      if (surfaceRule?.kind === 'fall') { this.fallPlayer(); return; }
      if (surfaceRule && surfaceRule.lethalAfter != null) {
        this.hazardMs += delta;
        player.setTint(Math.floor(time / 80) % 2 ? (surfaceRule.kind === 'drown' ? 0x7ac8ff : 0xff6a3a) : 0xffffff);
        if (this.hazardMs >= surfaceRule.lethalAfter) { this.hazardDeath(surfaceRule.kind); return; }
      } else if (this.hazardMs) {
        this.hazardMs = 0;
        player.clearTint();
      }
      // Deadly edge close by: pulse the rim.
      if (this.arenaView && this.arena.edge !== 'wall') {
        const p = this.arena.platform;
        const d = Math.min(player.x - p.x, p.x + p.width - player.x, player.y - p.y, p.y + p.height - player.y);
        this.arenaView.warn(d < 50 ? 1 - Math.max(0, d) / 50 : 0);
      }
    }

    if (this.fireCooldown > 0) this.fireCooldown -= delta;
    const canFire = this.fireCooldown <= 0;

    // THE ONLY WAY TO SHOOT. Three input sources, one gate: the on-screen fire
    // button (gameInputListener: 'down' fires and starts the hold, 'up' stops
    // it), the F key (a real held key state, so holding F repeats too) and a
    // click (the scene's one-shot _shootTrigger). A press always produces a
    // shot, a hold repeats it at fireRate, and with NO input at all the gun
    // stays silent — the previous default fired by itself, which the client
    // rejected (2026-09-28).
    const triggerDown = this.shootHeld || !!keys.KeyF;
    const triggerPressed = this.fireTrigger || !!keys._shootTrigger;
    if ((triggerDown || triggerPressed) && canFire) {
      if (this.manualAim && this.mouseAiming) {
        // Desktop: an explicit cursor aim wins — a real shot along the facing.
        this.fireInDirection(actorAim(player));
      } else {
        // ASSIST: the locked target (already computed this frame, and it is the
        // one the reticle is bracketing) — the projectile flies at its own
        // position while the rate-limited turn above owns the sprite. MANUAL
        // touch: a cone-assist pick around the current facing. Either way an
        // assist that finds nothing falls back to a straight shot along the
        // facing, because a trigger that does nothing reads as a broken button.
        const target = this.manualAim ? this.findTargetInRange(this.aimAssistCone) : autoTarget;
        if (target) this.fireAt(target);
        else this.fireInDirection(actorAim(player));
      }
      this.fireCooldown = scene.loot?.has('rapid') ? Math.max(90, this.fireRate * 0.60) : this.fireRate;
    }
    if(scene.coherentWorld){scene.playQuestActor?.(player);for(const enemy of enemies)if(enemy?.active)scene.playQuestActor?.(enemy,enemy===this.boss?.fighter?(this.boss.context?.phase||(this.boss.releaseAt?'windup':'idle')):enemy.encounter?.aim?'windup':'idle');}
    if (scene.keyStates) scene.keyStates._shootTrigger = false;
    this.fireTrigger = false;

    if (this.enemies.countActive(true) === 0) this.clearWave();
  }

  clearWave() {
    const { scene } = this;
    const { stage, levels, bossEnabled } = scene.progress;
    if (!this.boss) this.enemyCombat?.clear();
    if (this.currentWave < this.waveCount) {
      if (stage < levels && this.currentWave >= stageWaveLimit(stage, levels, this.waveCount)) {
        scene.completeStage(() => {
          this.shootHeld = false;
          this.fireTrigger = false;
          this.moveInput = { up: false, down: false, left: false, right: false, x: 0, y: 0 };
          this.spawnWave();
        });
      } else {
        scene.audio?.play('waveComplete');
        this.spawnWave();
      }
    } else if (bossEnabled) {
      this.boss ??= new ArenaBoss(this);
    } else {
      scene.winGame();
    }
  }

  /**
   * Nearest live enemy within fireRange, measured edge to edge.
   *
   * `cone` optionally restricts candidates to that half-angle around the
   * player's facing (the MANUAL touch aim-assist). Omit it (or pass Math.PI)
   * for an unrestricted 360° pick — which is what the default ASSIST aim uses,
   * so the turret can lock a target behind the player.
   */
  findTargetInRange(cone = Math.PI) {
    if (!this.enemies || !this.scene || !this.scene.player) return null;
    const player = this.scene.player;
    const halfWidth = (player.displayWidth || player.width || 0) / 2;
    const halfHeight = (player.displayHeight || player.height || 0) / 2;
    let nearest = null;
    let nearestDist = Infinity;
    this.enemies.children.iterate((enemy) => {
      if (!enemy || !enemy.active || enemy._dying) return;
      // Edge-to-edge, not center-to-center: a 50px-wide enemy must be in
      // range when its edge is, not half a body too late.
      const dist = Phaser.Math.Distance.Between(player.x, player.y, enemy.x, enemy.y)
        - (enemy.displayWidth || enemy.width || 0) / 2
        - Math.max(halfWidth, halfHeight);
      if (dist > this.fireRange) return;
      if (!this.hasLineOfSight(player.x, player.y, enemy.x, enemy.y)) return;
      if (cone < Math.PI) {
        const toEnemy = Phaser.Math.Angle.Between(player.x, player.y, enemy.x, enemy.y);
        if (Math.abs(Phaser.Math.Angle.Wrap(toEnemy - actorAim(player))) > cone) return;
      }
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = enemy;
      }
    });
    return nearest;
  }

  // Auto-aim lock indicator: a thin ring with four ticks on the current target.
  // Cleared every frame (including when the target is lost) so it can never
  // linger on a dead enemy.
  drawLockReticle(target) {
    const g = this.reticle;
    if (!g || !g.scene) return;
    g.clear();
    if (!target) return;
    const r = Math.max(22, (target.displayWidth || target.width || 40) * 0.7);
    g.lineStyle(2, this.reticleColor, 0.85);
    g.strokeCircle(target.x, target.y, r);
    g.lineStyle(2, this.reticleColor, 0.45);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      g.lineBetween(
        target.x + cos * (r + 3), target.y + sin * (r + 3),
        target.x + cos * (r + 9), target.y + sin * (r + 9)
      );
    }
  }

  fireAt(target) {
    this.spawnProjectileToward(target.x, target.y);
  }

  // Directional fire: no target sprite, just a travel direction — project a
  // point far along it and reuse the same spawn path as fireAt().
  fireInDirection(angle) {
    const player = this.scene.player;
    this.spawnProjectileToward(
      player.x + Math.cos(angle) * this.fireRange,
      player.y + Math.sin(angle) * this.fireRange
    );
  }

  spawnProjectileToward(targetX, targetY) {
    const { scene } = this;
    const player = scene.player;
    const useDynamic = scene.gameConfig.dynamicAssetUrls && scene.textures.exists('dyn_projectile');
    const textureKey = useDynamic ? 'dyn_projectile' : 'projectile';
    const center = Phaser.Math.Angle.Between(player.x, player.y, targetX, targetY);
    const volley = scene.loot?.has('triple') ? { hitBoss: false } : null;
    const power=activeProjectilePower(scene.gameConfig,scene.loot?.state)||(scene.gameConfig.assetMeta?.modeReview==='cyber-arena'?weaponProfile('firearm'):null);
    const piercing = scene.loot?.has('pierce')||(power&&powerEffect(power.id).pierce>1);
    let fired = false;
    for (const offset of volley ? [0, -0.17, 0.17] : [0]) {
      const projectile = this.projectiles.get();
      if (!projectile) break;
      const angle = center + offset;
      const aim={x:player.x+Math.max(200,this.fireRange)*Math.cos(angle),y:player.y+Math.max(200,this.fireRange)*Math.sin(angle)};
      if(power){
        const muzzle=weaponMuzzle(player.body,aim,power);
        if(!this.hasLineOfSight(player.body.center.x,player.body.center.y,muzzle.x,muzzle.y)){projectile.deactivate();continue;}
        if(!launchWeaponProjectile(scene,projectile,power,muzzle,aim,Math.max(power.speed,this.projectileSpeed))){projectile.deactivate();continue;}
      }else{
        projectile.setTexture(textureKey);
        projectile.setScale(useDynamic ? 32 / projectile.frame.width : 1).setFlipX(false);
        projectile.fireAt(player.x,player.y,aim.x,aim.y,this.projectileSpeed);
      }
      projectile.lootShot = piercing ? { targets:new WeakSet(),remaining:3,volley } : volley ? {volley} : null;
      fired = true;
    }
    if (fired) {player._artAttackAt=scene.time.now;if(!power)scene.audio?.play('arenaShot');}
    // No rotation write here: facing belongs to update() alone (the rate-limited
    // assist turn, the aim stick, or the mouse), so a shot never snaps the
    // sprite out from under the aim the player is holding.
  }

  jump() {
    // No-op — shooter has no jump concept. Inherited BaseMode default is fine
    // too, but kept explicit for clarity since GameManagerScene's Space/W
    // handler unconditionally calls gameModeManager.jump().
  }

  damageEnemy(enemy) {
    if (!enemy || !enemy.active || enemy._dying) return;
    const { scene } = this;

    enemy.health -= 1;
    const boss = enemy === this.boss?.fighter;
    if (boss) this.boss.publish();
    this.awardScore(10);

    if (enemy.health <= 0) {
      if(!boss){
        const landing=this.lootLanding(enemy);
        if(scene.loot)scene.loot.dropEnemy(enemy,landing);
        if(landing&&scene.gameConfig.dynamicAssetUrls&&scene.textures.exists('dyn_collectible')&&++this.scorePickupOrdinal%3===0&&this.collectibles.countActive(true)<4){
          const token=this.collectibles.create(landing.x,landing.y,'dyn_collectible');
          if(token){token.setDepth(3);token.setScale(28/Math.max(token.width,token.height));token.body.setAllowGravity(false);}
        }
      }
      enemy._dying = true;
      if (enemy.body) enemy.body.enable = false;

      scene.fx?.enemyKilled(enemy, 100);
      scene.fx?.hitstop(60);
      if (boss) this.boss.finish();
      if (enemy.scene) enemy.destroy();

      this.awardScore(100);
      if (boss) scene.winGame();
    } else {
      if (boss) this.boss.context?.hurt();
      enemy._premiumHurtUntil=scene.time.now+160;
      scene.fx?.enemyHit(enemy);
      enemy.setTintFill(0xffffff);
      scene.time.delayedCall(70, () => {
        if (!enemy.active) return;
        if (boss && this.boss.context) this.boss.context.restoreTint();
        else if (enemy.encounter||scene.coherentWorld) enemy.clearTint();
        else enemy.setTint(boss ? 0xf3a1ff : 0xff0000);
      });
    }
  }

  lootLanding(enemy) {
    const { x, y } = enemy.body.center;
    for (const [dx, dy] of [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]]) {
      const px = x + dx, py = y + dy;
      if (px < 22 || py < 22 || px > this.worldWidth - 22 || py > this.worldHeight - 22) continue;
      if (this.arena && surfaceAt(this.arena, px, py, -20)) continue;
      if (!segmentClear(px, py, px, py, this.walkRects, 20)) continue;
      if (this.navGrid && !Number.isFinite(this.navDist?.[cellOf(this.navGrid, px, py)])) continue;
      return { x: px, y: py };
    }
    return null;
  }

  handlePlayerEnemyCollision(_player, enemy) {
    if (!enemy.active || enemy._dying || this.falling || this.scene.isGameOver) return;
    this.scene.enemyContacts.touch(enemy, enemy === this.boss?.fighter ? 2 : 1);
    if(this.scene.coherentWorld&&enemy!==this.boss?.fighter&&this.scene.time.now>=(enemy._nextContactArt||0)){enemy._artAttackAt=this.scene.time.now;enemy._nextContactArt=this.scene.time.now+600;}
  }

  onConfigUpdate(newConfig) {
    const nextRules = resolveArenaRules(newConfig);
    if (this.arena && (nextRules.edge !== this.rules.edge || nextRules.hazard !== this.rules.hazard || nextRules.count !== this.rules.count)) {
      this.rules = nextRules;
      this.rebuildArena();
    }
    this.moveSpeed = newConfig.shooterMoveSpeed || 260;
    this.fireRate = newConfig.shooterFireRate || 500;
    this.projectileSpeed = newConfig.shooterProjectileSpeed || 500;
    this.fireRange = newConfig.shooterFireRange || 400;
    this.enemySpeed = newConfig.shooterEnemySpeed || 100;
    // Wave/enemy-count changes apply starting the next wave, not mid-wave.
    this.waveCount = newConfig.shooterWaveCount || 5;
    const progress = this.scene.progress;
    if (progress.bossEnabled) {
      progress.levels = Math.max(progress.stage, Math.min(newConfig.progression.levels, this.waveCount));
      this.scene.publishProgress();
    }
    this.enemiesPerWave = newConfig.shooterEnemiesPerWave || 4;
    // The aim mode is read once at init: switching it mid-run would leave a
    // half-wired input scheme (a right stick that no longer aims, a mouse that
    // no longer rotates), so a change takes effect on the next boot.
  }

  awardScore(points) {
    if (!points) return;
    this.scene.score += points;
    window.dispatchEvent(new CustomEvent('update-score', { detail: this.scene.score }));
  }

  cleanup() {
    this.playerWeaponArt?.destroy();this.playerWeaponArt=null;
    this.enemyCombat?.destroy();
    this.enemyCombat = null;
    if (this.removeArenaDebug) { this.removeArenaDebug(); this.removeArenaDebug = null; }
    if (this.resizeTimeout) clearTimeout(this.resizeTimeout);
    if (this.resizeListener) this.scene.scale.off('resize', this.resizeListener, this);
    if (this.pointerMoveHandler && this.scene?.input) {
      this.scene.input.off('pointermove', this.pointerMoveHandler, this);
      this.pointerMoveHandler = null;
    }
    if (this.reticle) {
      this.reticle.destroy();
      this.reticle = null;
    }

    if (this.scene && this.scene.cameras && this.scene.cameras.main) {
      this.scene.cameras.main.stopFollow();
      if (this.scene.cameras.main.removeBounds) this.scene.cameras.main.removeBounds();
    }

    if (this.enemies && this.enemies.scene) {
      try { this.enemies.clear(true, true); } catch { /* scene already torn down */ }
    }
    if (this.projectiles && this.projectiles.scene) {
      try { this.projectiles.clear(true, true); } catch { /* scene already torn down */ }
    }
    if (this.collectibles && this.collectibles.scene) {
      try { this.collectibles.clear(true, true); } catch { /* scene already torn down */ }
    }
    if (this.cover && this.cover.scene) {
      try { this.cover.clear(true, true); } catch { /* scene already torn down */ }
    }
    this.coverRects = [];
    this.walkRects = [];
    if (this.coverShadow) { try { this.coverShadow.destroy(); } catch { /* scene already torn down */ } this.coverShadow = null; }
    if (this.arenaView) { this.arenaView.destroy(); this.arenaView = null; }

    if (this.gameInputListener) {
      window.removeEventListener('game-input', this.gameInputListener);
      this.gameInputListener = null;
    }
  }
}
