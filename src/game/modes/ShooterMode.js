import { fitGeminiShot } from '../visualQuality/projectileArt.js';
import { fitGeminiActor } from '../visualQuality/actorReadability.js';
import {setupArenaFacing,arenaHeading,setArenaHeading,arenaVisualDepth,setArenaActorDepth} from './arenaFacing.js';
import {isThreeQuarter} from '../advanced/arenaPerspective.js';
import {fitAdvancedPickup,pickupSize} from '../loot/pickupSize.js';
import {applyEnemyEdit} from '../advanced/actorEdits.js';
import { usesRooftopArt } from '../advanced/rooftop.js';
import ArenaEnemyCombat from './ArenaEnemyCombat';
import ArenaBoss from './ArenaBoss.js';
import { arenaWaveCount, stageWaveLimit } from '../progression.js';
import Phaser from 'phaser';
import BaseMode from './BaseMode';
import Projectile from '../objects/Projectile';
import { buildNavGrid, computeFlowField, cellOf, segmentClear, steerPoint } from './arenaNav';
import { combatItems } from '../loot/combatDrops.js';
import { COVER_BLOCK_PX, layoutArenaCover, resolveArenaRules, layoutArenaHazards, surfaceAt, navBlockRects, spawnRimPoints, SURFACE, isLethalSurface, arenaSurfaceKind, isStarryWorld } from './arenaHazards';
import { drawArenaSurface, getArenaArtPlan } from './arenaSurface';
import { planArenaArt, paintCoverSlab, tonemapCover, relLum, proceduralCoverMaterial } from '../assetPipeline/arenaArt';
import { installArenaDebug } from './arenaDebug';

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
    this.waveCount = arenaWaveCount(cfg,this.scene.progress.levels);
    this.enemiesPerWave = cfg.shooterEnemiesPerWave || 4;

    this.worldWidth = cfg.worldWidth || 2000;
    this.worldHeight = cfg.worldHeight || 1500;

    this.currentWave = 0;
    this.stageStartWave = 0;
    this.boss=null;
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
    setupArenaFacing(player,'player');
    setArenaHeading(player,-Math.PI / 2);
    setArenaActorDepth(player,this.worldHeight);

    this.enemies = scene.physics.add.group();
    this.projectiles = scene.physics.add.group({
      classType: Projectile,
      maxSize: 20,
      runChildUpdate: true
    });
    this.collectibles = scene.physics.add.group();

    // Arena cover (2026-11-04, client: "the map was almost empty apart from the
    // characters"): solid themed props — the generated obstacle art, drawn from
    // overhead for this world — that block movement and stop shots.
    this.buildArena();
    this.buildCover();
    this.buildNav();
    this.configureEnemyCombat();
    // Dev builds only: the no-spend arena harness (arenaDebug.js).
    if (import.meta.env.DEV) this.removeArenaDebug = installArenaDebug(this);
    if (this.cover) {
      scene.physics.add.collider(player, this.cover);
      scene.physics.add.collider(this.enemies, this.cover);
      scene.physics.add.overlap(this.projectiles, this.cover, (proj) => {
        if (!proj.active) return;
        scene.fx?.projectileImpact(proj.x, proj.y);
        if (proj.deactivate) proj.deactivate();
      });
    }

    scene.physics.add.overlap(player, this.enemies, this.handlePlayerEnemyCollision, null, this);

    scene.physics.add.overlap(this.projectiles, this.enemies, (proj, enemy) => {
      if (!proj.active || !enemy.active || enemy._dying || proj.hitTargets?.has(enemy)) return;
      if (proj.volley && enemy===this.boss?.fighter) {
        if (proj.volley.hitBoss) { proj.deactivate(); return; }
        proj.volley.hitBoss=true;
      }
      scene.fx?.projectileImpact(proj.x, proj.y);
      proj.hitTargets?.add(enemy);
      if (!proj.hitTargets || proj.hitTargets.size>=3) proj.deactivate();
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
        // start of hold-to-repeat, 'up' stops the repeat. Nothing else in this
        // mode can produce a shot.
        // A short touch can begin and end between two rendered frames.
        // Keep its leading edge until update consumes it.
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
    const rooftop = usesRooftopArt(cfg);
    const cover=cfg.assetMeta?.slots?.cover;
    const authoredOverhead=cfg.assetMeta?.advancedWorld && cover?.origin==='playmint' && cover.perspective==='top';
    const nativeCover=(cover?.origin==='generated' || cover?.sourcePack || authoredOverhead) && scene.textures.exists('dyn_cover');
    const slab = nativeCover?'dyn_cover':rooftop?null:this.makeCoverSlab();
    this.cover = scene.physics.add.staticGroup();
    for (const [index,p] of placements.entries()) {
      const key = rooftop ? (index % 3 === 1 ? 'dyn_obstacle' : 'dyn_cover') : slab;
      const block = this.cover.create(p.x, p.y, key);
      block.setDisplaySize(COVER_BLOCK_PX,COVER_BLOCK_PX);
      block.setDepth(isThreeQuarter(cover)?arenaVisualDepth(block.y,this.worldHeight):1);
      block.refreshBody();
      this.coverRects.push(new Phaser.Geom.Rectangle(
        block.x - block.displayWidth / 2, block.y - block.displayHeight / 2, block.displayWidth, block.displayHeight));
    }
    this.drawCoverShadows();
  }

  makeCoverSlab() {
    const {scene} = this;
    const cfg = scene.gameConfig || {};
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
        cx.imageSmoothingEnabled = true;
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(src, 0, 0, side, side);
        const px = cx.getImageData(0, 0, side, side).data;
        material = { data: tonemapCover(px, side, side, relLum(plan.cover.top)), w: side, h: side };
      }
    } catch { material = null; }
    if (!material) material = proceduralCoverMaterial(16, plan.cover);
    tex.getContext().putImageData(new ImageData(paintCoverSlab(SLAB_PX, plan.cover, material), SLAB_PX, SLAB_PX), 0, 0);
    tex.refresh();
    return key;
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
    this.buildArena([...this.coverRects, ...here]);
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
    if (scene.loot) scene.loot.drop(this.lootLanding(enemy));
    enemy._dying = true;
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

  createEnemy(x,y){const scene=this.scene;const key=scene.gameConfig.dynamicAssetUrls&&scene.textures.exists('dyn_enemy')?'dyn_enemy':scene.textures.exists('topdown_enemy')?'topdown_enemy':'dude';const e=this.enemies.create(x,y,key);e.setScale(50/Math.max(1,e.height));e.body.setAllowGravity(false).setSize(e.width,e.height);e.health=3;return e;}
  configureEnemyCombat() {
    const cfg = this.scene.gameConfig;
    const enabled = cfg.enemyAttacks !== false && (usesRooftopArt(cfg) || cfg.assetMeta?.advancedWorld || cfg.enemyAttacks === true);
    if (enabled && !this.enemyCombat) {
      this.enemyCombat = new ArenaEnemyCombat(this);
      this.enemies.getChildren().forEach((enemy, index) => {
        if (enemy !== this.boss?.fighter) this.armEnemy(enemy, index);
      });
    } else if (!enabled && this.enemyCombat) {
      this.enemyCombat.destroy();
      this.enemyCombat = null;
      this.enemies.getChildren().forEach(enemy => { delete enemy.encounter; });
    }
  }

  armEnemy(enemy,index) {
    const slot = enemy.texture.key === 'dyn_heavy' ? 'heavy' : 'enemy';
    this.enemyCombat?.arm(enemy,this.scene.gameConfig.assetMeta?.slots?.[slot]?.id,index);
  }

  // Places enemies at randomized points on the arena perimeter, clear of the
  // camera's current framing, clamped inside the world bounds.
  spawnWave() {
    const { scene } = this;
    const count = this.enemiesPerWave;
    const centerX = this.worldWidth / 2;
    const centerY = this.worldHeight / 2;
    const radius = Math.min(this.worldWidth, this.worldHeight) / 2 - 40;
    // Static/keyless path prefers the top-down placeholder figure over the
    // side-view theme sprite (which reads as lying down once rotated).
    const useTopdownPlaceholder = !scene.gameConfig.dynamicAssetUrls && scene.textures.exists('topdown_enemy');
    const useDynEnemy = scene.gameConfig.dynamicAssetUrls && scene.textures.exists('dyn_enemy');
    const enemyTexture = useDynEnemy ? 'dyn_enemy'
      : useTopdownPlaceholder ? 'topdown_enemy'
      : (scene.activeTheme?.enemyTexture || 'dude');

    // Arrival points sit just inside the walkable platform and never on a hazard
    // (or in cover); a walled arena keeps the old perimeter ring.
    const points = (this.arena && (this.arena.edge !== 'wall' || this.arena.pools.length))
      ? spawnRimPoints(this.arena, count, { width: this.worldWidth, height: this.worldHeight, clearOf: this.coverRects })
      : null;
    for (let i = 0; i < count; i++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const x = points ? points[i].x : Phaser.Math.Clamp(centerX + Math.cos(angle) * radius, 20, this.worldWidth - 20);
      const y = points ? points[i].y : Phaser.Math.Clamp(centerY + Math.sin(angle) * radius, 20, this.worldHeight - 20);

      const rooftop = usesRooftopArt(scene.gameConfig);
      const hasVariant = (rooftop || scene.gameConfig.shooterEnemyVariant) && scene.gameConfig.assetMeta?.slots?.heavy && scene.textures.exists('dyn_heavy');
      const heavy = hasVariant && (i + (count === 1 ? this.currentWave : 0)) % 3 === 1;
      const key = heavy ? 'dyn_heavy' : enemyTexture;
      const enemy = this.enemies.create(x, y, key);
      enemy.health = 3;
      enemy.body.setAllowGravity(false);
      this.armEnemy(enemy,i);

      if (scene.gameConfig.dynamicAssetUrls) {
        const textureObj = scene.textures.get(key);
        const frame = textureObj?.get(0);
        const h = frame ? frame.height : 128;
        const size = rooftop ? (heavy ? 101 : 87) : 50;
        enemy.setScale(size / h);
        const box = rooftop ? 50 / enemy.scaleX : enemy.width;
        enemy.body.setSize(box,rooftop ? box : enemy.height);
        enemy.body.setOffset((enemy.width-box)/2,rooftop ? (enemy.height-box)/2 : 0);
      } else if (useTopdownPlaceholder) {
        // SVG authored at its in-game size (44px), already red — no tint needed.
        enemy.body.setSize(enemy.width, enemy.height);
        enemy.body.setOffset(0, 0);
      } else {
        enemy.setFrame(5);
        enemy.setTint(0xff0000);
        enemy.body.setSize(20, 42);
        enemy.body.setOffset(6, 6);
      }
      fitGeminiActor(enemy);
      applyEnemyEdit(this.scene,enemy);
      setupArenaFacing(enemy,heavy?'heavy':'enemy');
      setArenaHeading(enemy,-Math.PI / 2);
      setArenaActorDepth(enemy,this.worldHeight);
    }

    this.currentWave += 1;
    this.publishWave();
  }

  publishWave() {
    const { scene } = this;
    const { stage, levels } = scene.progress;
    if (levels) {
      const number = this.currentWave - this.stageStartWave;
      scene.stageWave = {
        number, total:Math.max(number,stageWaveLimit(stage,levels,this.waveCount) - this.stageStartWave)
      };
    }
    scene.publishCampaign();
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
        setArenaHeading(player,Phaser.Math.Angle.Between(player.x, player.y, pointer.worldX, pointer.worldY));
      } else if (this.stickAiming && this.lastAimAngle !== null) {
        setArenaHeading(player,this.lastAimAngle);
      } else if (travelAngle !== null) {
        setArenaHeading(player,travelAngle);
      }
    } else if (autoTarget) {
      const desired = Phaser.Math.Angle.Between(player.x, player.y, autoTarget.x, autoTarget.y);
      setArenaHeading(player,Phaser.Math.Angle.RotateTo(arenaHeading(player),desired,this.turnRate * dt));
    } else if (travelAngle !== null) {
      setArenaHeading(player,Phaser.Math.Angle.RotateTo(arenaHeading(player),travelAngle,this.turnRate * dt));
    }
    setArenaActorDepth(player,this.worldHeight);
    this.drawLockReticle(autoTarget);

    // Enemy AI: chase the player around cover (flow field, arenaNav.js), facing
    // its travel direction (rotate-at-render-time, like the player). Heading is
    // rate-limited so turns read as turns, enemies keep a little distance from
    // each other, and one that has not moved for a moment gets a sideways nudge.
    this.refreshNav(player, time);
    const enemies = this.enemies.getChildren().filter((e) => e && e.active && !e._dying);
    this.enemyCombat?.beginFrame(enemies);
    for (const enemy of enemies) {
      if(enemy===this.boss?.fighter){this.boss.update(time,delta);setArenaActorDepth(enemy,this.worldHeight);continue;}
      setArenaActorDepth(enemy,this.worldHeight);
      const b = enemy.body;
      if (!b) continue;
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
      const armed = enemy.encounter;
      if (armed && this.enemyCombat.update(enemy, delta)) continue;
      const pace = armed ? enemy.encounter.weapon.speedScale : 1;
      const enemySpeed = this.enemySpeed * pace * (enemySurface ? (SURFACE[enemySurface]?.slow || 1) : 1);
      b.setVelocity(Math.cos(heading) * enemySpeed, Math.sin(heading) * enemySpeed);
      setArenaHeading(enemy,heading);
      scene.playActorMotion(enemy,'run');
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
        this.fireInDirection(arenaHeading(player));
      } else {
        // ASSIST: the locked target (already computed this frame, and it is the
        // one the reticle is bracketing) — the projectile flies at its own
        // position while the rate-limited turn above owns the sprite. MANUAL
        // touch: a cone-assist pick around the current facing. Either way an
        // assist that finds nothing falls back to a straight shot along the
        // facing, because a trigger that does nothing reads as a broken button.
        const target = this.manualAim ? this.findTargetInRange(this.aimAssistCone) : autoTarget;
        if (target) this.fireAt(target);
        else this.fireInDirection(arenaHeading(player));
      }
      this.fireCooldown = scene.loot?.state.weapon==='rapid' ? Math.max(90,this.fireRate*.6) : this.fireRate;
    }
    if (scene.keyStates) scene.keyStates._shootTrigger = false;
    this.fireTrigger = false;

    scene.playActorMotion(player,Math.hypot(player.body.velocity.x,player.body.velocity.y)>8?'run':'idle');

    // Wave clear / win condition.
    if (this.enemies.countActive(true) === 0) {
      this.enemyCombat?.clear();
      if(this.boss){scene.winGame();return;}
      const p=scene.progress;
      if(p.levels&&p.stage<p.levels&&this.currentWave>=stageWaveLimit(p.stage,p.levels,this.waveCount)){
        scene.completeStage(()=>{
          this.stageStartWave = this.currentWave;
          this.spawnWave();
        });
      }
      else if(this.currentWave<this.waveCount)this.spawnWave();
      else if(p.bossEnabled)scene.completeStage(() => {
        scene.stageWave = null;
        this.boss = new ArenaBoss(this);
      }, { finalBoss:true });
      else scene.winGame();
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
        if (Math.abs(Phaser.Math.Angle.Wrap(toEnemy - arenaHeading(player))) > cone) return;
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
    const weapon = scene.loot?.state.weapon;
    const volley = weapon==='triple' ? {hitBoss:false} : null;
    const aim = Math.atan2(targetY-player.y,targetX-player.x);
    let fired=false;
    for (const offset of volley ? [0,-.17,.17] : [0]) {
      const projectile = this.projectiles.get();
      if (!projectile) break;
      projectile.setTexture(textureKey).setScale(useDynamic ? 32/projectile.frame.width : 1);
      projectile.clearTint();
      if (weapon) projectile.setTint(combatItems[weapon].color);
      projectile.volley=volley;
      projectile.hitTargets=weapon==='pierce' ? new Set() : null;
      projectile.fireAt(player.x,player.y,player.x+Math.cos(aim+offset)*100,player.y+Math.sin(aim+offset)*100,this.projectileSpeed);
      fitGeminiShot(projectile, 'player');
      // Sync a reused body to its muzzle before its first collision step.
      projectile.body.updateFromGameObject();
      for (const key of ['prev','prevFrame','autoFrame']) projectile.body[key].copy(projectile.body.position);
      fired=true;
    }
    if (!fired) return;
    scene.triggerActorMotion(player,'attack');
    this.scene.audio?.play('arenaShot');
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
    const isBoss=enemy===this.boss?.fighter;if(isBoss)this.boss.publish();
    this.awardScore(10);

    if (enemy.health <= 0) {
      enemy._dying = true;
      const drop=scene.loot && !isBoss ? scene.loot.drop(this.lootLanding(enemy)) : null;
      if (enemy.body) enemy.body.enable = false;

      if (scene.gameConfig.assetMeta?.advancedWorld && !isBoss && this.collectibles.countActive(true)<8) {
        const position=scene.gameConfig.visualProfile==='advanced'?(this.lootLanding(enemy,drop,'coin') || drop):enemy;
        if(position){
          const pickup=this.collectibles.create(position.x,position.y,'dyn_collectible');
          pickup.setScale(26/Math.max(1,pickup.height));
          fitAdvancedPickup(pickup,'coin');
          pickup.body.setAllowGravity(false);
        }
      }
      scene.fx?.enemyKilled(enemy, 100);
      scene.fx?.hitstop(60);
      if(isBoss)this.boss.finish();
      if (enemy.scene) enemy.destroy();

      this.awardScore(100);
      if(isBoss)scene.winGame();
    } else {
      scene.triggerActorMotion(enemy,'hurt');
      scene.fx?.enemyHit(enemy);
      enemy.setTintFill(0xffffff);
      scene.time.delayedCall(70, () => {
        if (enemy.active) {if (scene.gameConfig.assetMeta?.advancedWorld || usesRooftopArt(scene.gameConfig)) enemy.clearTint();else enemy.setTint(0xff0000);}
      });
    }
  }

  lootLanding(enemy, separateFrom=null, kind='drop') {
    const { x, y } = enemy.body.center;
    const advanced=this.scene.gameConfig.visualProfile==='advanced';
    const radius=advanced?pickupSize(this.scene.gameConfig,kind)/2:20;
    const margin=radius+2;
    const spacing=(pickupSize(this.scene.gameConfig,'drop')+pickupSize(this.scene.gameConfig,'coin'))/2+4;
    const safe = (px,py) => px>=margin && py>=margin && px<=this.worldWidth-margin && py<=this.worldHeight-margin &&
      (!separateFrom || Math.hypot(px-separateFrom.x,py-separateFrom.y)>=spacing) &&
      !(this.arena && surfaceAt(this.arena,px,py,-radius)) &&
      segmentClear(px,py,px,py,this.walkRects,radius) &&
      (!this.navDist || Number.isFinite(this.navDist[cellOf(this.navGrid,px,py)]));
    if(separateFrom){
      for(const [dx,dy] of [[spacing,0],[-spacing,0],[0,spacing],[0,-spacing]]){
        const px=separateFrom.x+dx,py=separateFrom.y+dy;
        if(safe(px,py))return {x:px,y:py};
      }
    }
    for (const [dx,dy] of [[0,0],[32,0],[-32,0],[0,32],[0,-32],[60,0],[-60,0],[0,60],[0,-60]]) {
      if (safe(x+dx,y+dy)) return {x:x+dx,y:y+dy};
    }
    // A kill in a pit or beyond the roof edge lands on its nearest reachable tile.
    let best=null, nearest=Infinity;
    const grid=this.navGrid;
    if (grid) for (let i=0;i<grid.blocked.length;i++) {
      if (grid.blocked[i]) continue;
      const px=(i%grid.cols+.5)*grid.cell, py=(Math.floor(i/grid.cols)+.5)*grid.cell;
      const distance=(x-px)**2+(y-py)**2;
      if (distance<nearest && safe(px,py)) {nearest=distance; best={x:px,y:py};}
    }
    return best;
  }

  handlePlayerEnemyCollision(player, enemy) {
    if(enemy===this.boss?.fighter && this.boss.context?.profile.generated){
      const combat=this.boss.context;
      if(combat.phase==='attack' && combat.pattern==='charge'){this.scene.damagePlayer();combat.remaining=0;}
      return;
    }
    if (enemy._dying) return;
    this.scene.hitObstacle(player, enemy, 'hit');
  }

  onConfigUpdate(newConfig) {
    this.configureEnemyCombat();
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
    const { levels, stage } = this.scene.progress;
    if (!this.boss && !this.scene.stageComplete) {
      const requested = arenaWaveCount(this.scene.gameConfig,levels);
      const remainingStages = Math.max(0,levels-stage);
      const total = Math.max(requested,this.currentWave+remainingStages);
      if (total !== this.waveCount) {
        this.waveCount = total;
        this.publishWave();
      }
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
