import Phaser from 'phaser';
import { questLook } from '../questLooks';
import { spawnPickup } from '../pickups';
import { createMistFord } from './mistFord';
import EmberDragon from './EmberDragon';
import BaseMode from './BaseMode';
import Projectile from '../objects/Projectile';
import MeleeAttack from '../objects/MeleeAttack';
import { getCornerMargins } from '../uiZones';
import { ACTION_PLATFORM_TILE_W, ACTION_PLATFORM_TILE_H, ACTION_WALK_SPEED_DEFAULT } from '../../gameConfig';

export default class PlatformerMode extends BaseMode {
  init() {
    const theme = this.scene.activeTheme || {};
    // Prioritize gameConfig (prompt modifiers) -> theme defaults -> hardcoded fallback
    this.moveSpeed = this.scene.gameConfig.actionWalkSpeed || ACTION_WALK_SPEED_DEFAULT;
    this.jumpForce = this.scene.gameConfig.actionJumpHeight || theme.jumpForce || 600;
    this.gravity = this.scene.gameConfig.actionGravity || theme.gravity || 1500;
    
    // Feature hooks for future combat implementation
    this.enemyCount = this.scene.gameConfig.actionEnemyCount || 5;
    this.projectilesEnabled = this.scene.gameConfig.actionProjectileEnabled || false;
    
    // World width. The CONFIG owns it, not the theme: the level is generated
    // from config.worldWidth (geminiService builds the chain out to
    // worldWidth - EDGE_MARGIN) and the camera already follows
    // `config.worldWidth || theme.worldWidth`. Reading the theme here made the
    // physics clamp the last writer, so any theme whose worldWidth was smaller
    // than the generated level locked the player out of most of it — forest
    // (960) against a 4000px level, a level that could not be finished. The
    // theme tier stays as the fallback for a config that never sets one.
    this.worldWidth = this.scene.gameConfig.worldWidth || theme.worldWidth || 4000;
    
    // We will track input state directly
    this.movingLeft = false;
    this.movingRight = false;
    
    // Airborne/grounded edge detection, for landing feedback. `lastVy` is the
    // previous frame's vertical velocity: a grounded edge only counts as a
    // landing when the player was actually FALLING — `touching.down` can
    // flicker on a resting body and must never spawn dust or a squash.
    this.wasGrounded = true;
    this.lastVy = 0;
    this.lastLandingAt = 0;

    this.platforms = null;
    this.enemies = null;
    this.projectiles = null;
    this.meleeAttacks = null;   // Pool of MeleeAttack animated sprites
    this.winZone = null;
    this.collectibles = null;
    this.progressMilestones = new Set();

    // Melee cooldown: prevent spamming (ms)
    this.meleeCooldown = 0;
    this.MELEE_COOLDOWN_MS = 400;
  }

  create() {
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    
    // Set explicit bounds to prevent walking into the void
    this.scene.physics.world.setBounds(0, 0, this.worldWidth, this.scene.LOGICAL_FLOOR_Y + 100);
    
    // Note: this.scene.floor is created by GameManagerScene and scaled. 
    // In GameManagerScene, we'll ensure floor width covers the world bounds if in platformer mode.

    // Config Player
    this.scene.player.setGravityY(this.gravity);
    this.scene.player.setCollideWorldBounds(true);
    
    // Spawn at theme-defined position
    const theme = this.scene.activeTheme || {};
    const spawnX = theme.spawnX || 150;
    const spawnY = typeof theme.spawnY === 'number' ? (this.scene.LOGICAL_FLOOR_Y + theme.spawnY) : (this.scene.LOGICAL_FLOOR_Y - 250);
    this.scene.player.setPosition(spawnX, spawnY);

    // Camera follow - handled via Multi-Camera Manager
    if (this.scene.cameraManager) {
      this.scene.cameraManager.setMode('follow-target', this.scene.player);
    } else {
      this.updateCameraBounds(this.scene.scale);
      this.scene.cameras.main.startFollow(this.scene.player, true, 0.08, 0.08);
    }

    // Create fixed platforms for Level 1
    this.platforms = this.scene.physics.add.staticGroup();
    this.enemies = this.scene.physics.add.group();
    this.collectibles = this.scene.physics.add.group();
    this.projectiles = this.scene.physics.add.group({
      classType: Projectile,
      maxSize: 10,
      runChildUpdate: true
    });
    this.meleeAttacks = this.scene.physics.add.group({
      classType: MeleeAttack,
      maxSize: 5,
      runChildUpdate: false
    });

    this.buildLevel1(height);
    this.placeRoutePickups();

    this.spawnEnemiesForPlatforms();
    
    // Enable collision
    this.scene.physics.add.collider(this.scene.player, this.platforms);
    this.scene.physics.add.collider(this.enemies, this.platforms);
    this.scene.physics.add.collider(this.enemies, this.scene.floor);
    this.scene.physics.add.collider(this.projectiles, this.platforms, (proj) => {
      this.scene.fx?.projectileImpact(proj.x, proj.y);
      if (proj.deactivate) proj.deactivate();
    });

    this.scene.physics.add.overlap(this.scene.player, this.collectibles, (player, collectible) => {
      if (!collectible || !collectible.active) return;
      if (collectible.pickupType) { this.pickups.collect(collectible); return; }
      const value = this.scene.gameConfig.coinValue ?? 25;
      this.scene.fx?.pickup(collectible.x, collectible.y, value);
      this.awardScore(value);
      collectible.destroy();
    });
    
    // Enemy contact consumes one heart, with a brief recovery between hits.
    this.scene.physics.add.overlap(this.scene.player, this.enemies, this.handlePlayerEnemyCollision, null, this);

    // Projectile hits enemy -> Kill Enemy
    this.scene.physics.add.overlap(this.projectiles, this.enemies, (proj, enemy) => {
      if (!proj.active || !enemy.active || enemy._dying) return;
      this.scene.fx?.projectileImpact(proj.x, proj.y);
      proj.deactivate();
      this.damageEnemy(enemy, proj.damage);
    });

    // Melee hits enemy -> Kill Enemy (only once per swing via hasHit flag)
    this.scene.physics.add.overlap(this.meleeAttacks, this.enemies, (atk, enemy) => {
      if (!atk.hasHit) {
        atk.hasHit = true;
        this.damageEnemy(enemy, atk.damage);
      }
    });

    const config = this.scene.gameConfig;
    if (this.winZone && config.questEncounter === 'mist-ford' && questLook(config)) createMistFord(this);
    if (this.winZone && config.questEncounter === 'ember-dragon' && questLook(config) &&
        config.bossEnabled !== false && config.progression?.bossEnabled !== false &&
        this.scene.textures.exists('ember_dragon') && this.scene.cache.json.exists('ember_fire')) {
      this.dragonEncounter = new EmberDragon(this);
    }

    // Player reaches Win Zone
    if (this.winZone) {
      this.scene.physics.add.overlap(this.scene.player, this.winZone, () => {
        if (!this.dragonEncounter || this.dragonEncounter.defeated) this.scene.winGame?.();
      });
    }

    this.gameInputListener = (e) => {
      if (!e.detail) return;
      const { action, state } = e.detail;
      const isDown = state === 'down';

      if (action === 'left') {
        this.movingLeft = isDown;
      } else if (action === 'right') {
        this.movingRight = isDown;
      } else if (action === 'jump' && isDown) {
        this.jump();
      } else if (action === 'melee' && isDown) {
        this.melee();
      } else if (action === 'shoot' && isDown) {
        this.shoot();
      }
    };
    window.addEventListener('game-input', this.gameInputListener);

    this.resizeListener = (gameSize) => {
      if (this.resizeTimeout) clearTimeout(this.resizeTimeout);
      this.resizeTimeout = setTimeout(() => {
        this.handleResize(gameSize);
      }, 150);
    };
    this.scene.scale.on('resize', this.resizeListener, this);
  }

  handleResize(gameSize) {
    if (!this.scene || !this.scene.cameras || !this.scene.cameras.main) return;
    const safeWidth = Math.max(1, gameSize.width);
    const safeHeight = Math.max(1, gameSize.height);

    if (this.scene.cameraManager) {
      this.scene.cameraManager.handleResize({ width: safeWidth, height: safeHeight });
    } else {
      this.updateCameraBounds({ width: safeWidth, height: safeHeight });
    }
  }

  updateCameraBounds(gameSize) {
    if (!this.scene || !this.scene.cameras || !this.scene.cameras.main) return;

    // Bounds must be at least as tall as the screen or the camera breaks; the
    // extra gutter keeps ground-level gameplay clear of the touch controls.
    // Routed through the camera manager so this third copy of the formula can't
    // drift from the two inside MultiCameraManager.
    const boundsHeight = this.scene.cameraManager
      ? this.scene.cameraManager.followBoundsHeight(gameSize.height)
      : Math.max(this.scene.LOGICAL_FLOOR_Y + 100, gameSize.height);
    
    this.scene.cameras.main.setBounds(0, 0, this.worldWidth, boundsHeight);
    
    // Nudge the follow target to ensure the camera re-centers after a bounds update
    if (this.scene.player) {
      this.scene.cameras.main.startFollow(this.scene.player, true, 0.08, 0.08);
      // Force an immediate snap to prevent the camera from "flying" or being stuck if it lost focus during rotation
      this.scene.cameras.main.centerOn(this.scene.player.x, this.scene.player.y);
    }
  }

  buildLevel1(sceneHeight) {
    const floorY = this.scene.LOGICAL_FLOOR_Y;
    
    // Very simple hand-placed static map
    const isSmallWorld = this.worldWidth < 2000;
    // These hand-placed chains are the fallback for a config with NO
    // layoutArray (presets / quick start). They are authored on the platformer
    // grid (ACTION_PLATFORM_TILE_W) with every edge-to-edge gap inside the
    // default jump reach (336px at walk 420 / jump 600 / gravity 1500) and every
    // step well under the 120px apex, so the preset is finishable too.
    const layout = this.scene.gameConfig.layoutArray || (isSmallWorld ? [
      { x: 180, y: floorY - 20, scaleX: 2.5, hasEnemy: false },
      { x: 480, y: floorY - 40, scaleX: 2.5, hasEnemy: true },
      { x: 780, y: floorY - 20, scaleX: 2.5, hasEnemy: false },
      { x: 1080, y: floorY - 40, scaleX: 2.5, hasEnemy: true },
      { x: 1400, y: floorY - 25, scaleX: 4.0, hasEnemy: false }, // Big finish block
    ] : [
      { x: 400, y: floorY - 90, scaleX: 1.5, hasEnemy: false },
      { x: 740, y: floorY - 70, scaleX: 1.5, hasEnemy: true },
      { x: 1080, y: floorY - 95, scaleX: 1.5, hasEnemy: false },
      { x: 1420, y: floorY - 75, scaleX: 1.5, hasEnemy: true },
      { x: 1760, y: floorY - 100, scaleX: 1.5, hasEnemy: false },
      { x: 2100, y: floorY - 80, scaleX: 1.5, hasEnemy: true },
      { x: 2440, y: floorY - 105, scaleX: 1.5, hasEnemy: false },
      { x: 2780, y: floorY - 85, scaleX: 1.5, hasEnemy: true },
      { x: 3120, y: floorY - 110, scaleX: 1.5, hasEnemy: false },
      { x: 3400, y: floorY - 150, scaleX: 3.0, hasEnemy: false }, // Big finish block
    ]);

    const maxEnemies = this.enemyCount;

    // The platformer grid, NOT the runner theme's tile size — forest's 16px
    // ground tile made every platform 17-30px wide, unlandable next to the
    // level's gaps. See ACTION_PLATFORM_TILE_W in gameConfig.js.
    const TILE_W = ACTION_PLATFORM_TILE_W;
    const PLATFORM_H = ACTION_PLATFORM_TILE_H;
    const useDynPlatform = this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_platform');
    const themePlatformTexture = useDynPlatform ? 'dyn_platform' : (this.scene.activeTheme?.platformTexture || 'stone_tile');
    // Generated coin art when the optional collectible slot delivered (projectile
    // pattern: existence-guarded — a dropped slot keeps the static coin).
    const useDynCollectible = this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_collectible');
    const hasStar = this.scene.activeTheme?.collectibleAnim === 'star_spin';
    const collectibleTexture = useDynCollectible
      ? 'dyn_collectible'
      : (hasStar ? 'star' : this.scene.activeTheme?.collectibleTexture || 'coin');

    // Retrieve dimensions of the platform texture frame for correct dynamic repeating tile scale
    const textureObj = this.scene.textures.get(themePlatformTexture);
    const frame = textureObj?.get(0);
    const frameWidth = frame ? frame.width : TILE_W;
    const frameHeight = frame ? frame.height : PLATFORM_H;

    layout.forEach((p, index) => {
      const platWidth = p.scaleX * TILE_W;

      // Visual: tileSprite (repeats the texture instead of stretching)
      const block = this.scene.add.tileSprite(p.x, p.y, platWidth, PLATFORM_H, themePlatformTexture);
      
      // Dynamic tile scaling:
      block.tileScaleX = TILE_W / frameWidth;
      block.tileScaleY = PLATFORM_H / frameHeight;

      // Physics: add static body matching the tileSprite dimensions
      this.scene.physics.add.existing(block, true);
      this.platforms.add(block);

      // Store edges for patrol logic
      block.leftEdge = p.x - (platWidth / 2);
      block.rightEdge = p.x + (platWidth / 2);
      
      if (p.hasEnemy && maxEnemies > 0) {
        block.hasEnemySpot = true;
      }

      if (!p.hasEnemy && index % 2 === 0) {
        const collectible = this.collectibles.create(p.x, p.y - 80, collectibleTexture);
        if (collectibleTexture === 'star') collectible.play('star_spin');
        const cFrame = collectible.frame;
        collectible.setScale(28 / Math.max(cFrame.realWidth, cFrame.realHeight));
        collectible.body.setAllowGravity(false);
      }

      // Add win zone on the last block
      if (index === layout.length - 1) {
        this.winZone = this.scene.physics.add.sprite(p.x, p.y - 100, 'crate').setVisible(false);
        this.winZone.body.setAllowGravity(false);
        this.winZone.body.setSize(100, 200);
      }
    });
  }

  placeGroundExit() {
    const goal = this.platforms.getChildren().at(-1);
    const x = Math.min(this.worldWidth - 80, goal.x + 96);
    this.winZone.body.setSize(60, 125);
    this.winZone.body.reset(x, this.scene.LOGICAL_FLOOR_Y - 62.5);
    return x;
  }

  placeRoutePickups() {
    // Use the walkable floor even when a prompt authors very high platforms.
    const start = (this.scene.activeTheme?.spawnX || 150) + 115;
    const end = this.worldWidth - 80;
    if (end < start) return;
    const span = end - start;
    const count = Math.min(16, 1 + Math.floor(span / 125), Math.max(3, 1 + Math.floor(span / 285)));
    const step = (end - start) / Math.max(1, count - 1);
    const y = this.scene.LOGICAL_FLOOR_Y - 29;
    const cycle = ['ember', 'heart', 'blade', 'heart'];
    const blocks = this.platforms.getChildren();
    let placed = 0;
    let lastX = -Infinity;
    for (let i = 0; i < count; i++) {
      const target = start + i * step;
      const x = [0, -40, 40, -85, 85, -125, 125].map(dx => target + dx).find(px =>
        px >= start - 35 && px <= end + 20 && px - lastX >= 65 && !blocks.some(b =>
          px + 18 > b.leftEdge && px - 18 < b.rightEdge && b.body.bottom > y - 25 && b.body.top < y + 18));
      if (x != null) {
        spawnPickup(this.collectibles, cycle[placed % cycle.length], x, y);
        lastX = x;
        placed++;
      }
    }
  }

  jump() {
    if (this.scene.isGameOver) return;

    const touchingDown = this.scene.player.body.touching.down || this.scene.player.body.blocked.down;
    if (touchingDown) {
      this.scene.audio?.play('jump');
      this.scene.player.setVelocityY(-this.jumpForce);
      this.scene.fx?.pulse(this.scene.player, 0.86, 1.18, 80); // stretch on takeoff
      this.wasGrounded = false;
    }
  }

  update(time, delta) {
    if (this.scene.isGameOver || this.scene.isGamePaused) return;

    const { player } = this.scene;
    this.dragonEncounter?.update(delta);
    let isMoving = false;

    // Movement Logic with organic acceleration and friction deceleration
    const accel = 1200;      // px/s^2 acceleration rate
    const drag = 1600;       // px/s^2 friction/drag rate
    const dt = delta / 1000; // delta time in seconds

    if (this.scene.keyStates.ArrowLeft || this.scene.keyStates.KeyA || this.movingLeft) {
      let vx = player.body.velocity.x;
      vx = Math.max(-this.moveSpeed, vx - accel * dt);
      player.setVelocityX(vx);
      player.setFlipX(true);
      isMoving = true;
    } else if (this.scene.keyStates.ArrowRight || this.scene.keyStates.KeyD || this.movingRight) {
      let vx = player.body.velocity.x;
      vx = Math.min(this.moveSpeed, vx + accel * dt);
      player.setVelocityX(vx);
      player.setFlipX(false);
      isMoving = true;
    } else {
      let vx = player.body.velocity.x;
      if (vx > 0) {
        vx = Math.max(0, vx - drag * dt);
      } else if (vx < 0) {
        vx = Math.min(0, vx + drag * dt);
      }
      player.setVelocityX(vx);
      if (vx !== 0) {
        isMoving = true;
      }
    }

    // Combat Input — via keyStates from domKeyDown
    if (this.scene.keyStates._meleeTrigger) {
      this.scene.keyStates._meleeTrigger = false;
      this.melee();
    }
    if (this.scene.keyStates._shootTrigger) {
      this.scene.keyStates._shootTrigger = false;
      this.shoot();
    }

    // Tick down melee cooldown
    if (this.meleeCooldown > 0) this.meleeCooldown -= delta;

    // Enemy Patrol Logic
    this.enemies.children.iterate((enemy) => {
      if (!enemy || !enemy.active) return;
      
      // Face direction of movement
      if (enemy.body.velocity.x) {
        const facesLeft = enemy.texture.key === 'slug';
        enemy.setFlipX(facesLeft ? enemy.body.velocity.x > 0 : enemy.body.velocity.x < 0);
      }
      
      // Edge detection
      if (enemy.patrolPlatform) {
        const p = enemy.patrolPlatform;
        const eX = enemy.x;
        if (enemy.body.velocity.x > 0 && eX > p.rightEdge - 10) {
          enemy.setVelocityX(-50);
        } else if (enemy.body.velocity.x < 0 && eX < p.leftEdge + 10) {
          enemy.setVelocityX(50);
        }
      }
    });

    const progressIndex = Math.floor(player.x / 400);
    if (!this.progressMilestones.has(progressIndex)) {
      this.progressMilestones.add(progressIndex);
      if (progressIndex > 0) this.awardScore(10);
    }

    // Animation Logic
    const touchingDown = player.body.touching.down || player.body.blocked.down;

    if (touchingDown && !this.wasGrounded && this.lastVy > 140 && time - this.lastLandingAt > 120) {
      // Touchdown after a real fall: squash + dust, so a landing has weight
      // instead of just stopping. Velocity-gated + rate-limited (see init).
      this.lastLandingAt = time;
      this.scene.fx?.landing(player.x, player.body.bottom);
      this.scene.fx?.pulse(player, 1.16, 0.84, 90);
    }
    this.wasGrounded = touchingDown;
    this.lastVy = player.body.velocity.y;

    // Playback rate follows real speed: the run cycle is authored at a single
    // frame rate, so at walking-out-of-drag speeds the feet visibly skate.
    if (player.anims) {
      player.anims.timeScale = touchingDown && isMoving
        ? Phaser.Math.Clamp(Math.abs(player.body.velocity.x) / (this.moveSpeed || 1), 0.6, 1.5)
        : 1;
    }

    if (touchingDown) {
      if (isMoving) {
        this.scene.playPlayerAnim('run');
      } else {
        this.scene.playPlayerAnim('idle');
      }
    } else {
      this.scene.playPlayerAnim('jump');
    }
  }

  melee() {
    if (this.scene.isGameOver || this.scene.isGamePaused) return;
    if (this.meleeCooldown > 0) return;   // Respect cooldown

    this.meleeCooldown = this.MELEE_COOLDOWN_MS;

    if (this.scene.player.texture.key === 'ember_samurai') {
      this.scene.player.play('ember_swing');
    } else if (this.scene.player.texture.key === 'quest_boreal_hero') {
      this.scene.player.play('quest_boreal_swing');
    } else {
      this.scene.player.setTintFill(0xffffff);
      this.scene.time.delayedCall(80, () => this.scene.player.clearTint());
    }

    // Retrieve an inactive MeleeAttack from the pool
    const atk = this.meleeAttacks.get();
    if (!atk) return;   // Pool exhausted – silently skip

    const isFacingLeft = this.scene.player.flipX;
    // Place the slash in front of the player. Use the body center — dynamic-asset
    // players have origin (0.5, 1), so player.y is the FEET, not the torso.
    const offsetX = isFacingLeft ? -72 : 72;
    atk.swing(
      this.scene.player.x + offsetX,
      this.scene.player.body.center.y,
      isFacingLeft
    );
    const empowered = this.pickups.power === 'blade';
    this.scene.audio?.play(empowered ? 'blade' : 'melee');
    atk.damage = empowered ? 2 : 1;
    if (empowered) atk.setScale(1.8).setTint(0x9feaff);
    else atk.clearTint();
  }

  shoot() {
    const ember = this.pickups.power === 'ember';
    if (this.scene.isGameOver || this.scene.isGamePaused || (!ember && !this.projectilesEnabled)) return;
    
    // Retrieve an inactive projectile from the pool
    const projectile = this.projectiles.get();
    
    if (projectile) {
      const isFacingLeft = this.scene.player.flipX;
      const offsetX = isFacingLeft ? -20 : 20;

      // Prefer the AI-generated projectile; themed SVG bolt otherwise
      const useDynamic = this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_projectile');
      const baseTexture = useDynamic ? 'dyn_projectile' : (this.scene.gameConfig.actionProjectileType || 'projectile');
      const textureKey = ember ? 'fireball' : baseTexture;
      projectile.damage = ember ? 2 : 1;
      projectile.setTexture(textureKey);
      // Generated textures come content-cropped at arbitrary sizes — normalize to the
      // SVG bolt's on-screen width (~44px); arcade bodies follow the sprite scale
      projectile.setScale((useDynamic || ember) ? 44 / projectile.frame.width : 1);

      // Fire from the body center — player.y is the feet on the dynamic path (origin 0.5,1)
      this.scene.audio?.play(ember ? 'ember' : 'questShot');
      projectile.fire(this.scene.player.x + offsetX, this.scene.player.body.center.y, isFacingLeft);
    }
  }

  damageEnemy(enemy, damage = 1) {
    if (!enemy || !enemy.active || enemy._dying) return;
    
    enemy.health -= damage;
    this.awardScore(10);
    
    if (enemy.health <= 0) {
      // Mark dying immediately to prevent double-processing from rapid overlaps
      enemy._dying = true;
      if (enemy.body) {
        enemy.body.enable = false;
      }

      // Death burst + score pop. Was eight add.rectangle() objects each given
      // their own arcade body — a real emitter is cheaper and reads better.
      this.scene.fx?.enemyKilled(enemy, 100);
      this.scene.fx?.hitstop(60);
      if (enemy.scene) enemy.destroy();

      this.awardScore(100);
    } else {
      // Damage flash. The tween this replaces listed no tweened property at all
      // (targets/duration/yoyo only), so it animated nothing and merely served
      // as a 60ms timer — the hit had no visible response whatsoever.
      this.scene.fx?.enemyHit(enemy);
      enemy.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => {
        // Red is the persistent "damaged" marker, not part of the flash.
        if (enemy.active) enemy.setTint(0xff0000);
      });
    }
  }

  handlePlayerEnemyCollision(player, enemy) {
    if (enemy._dying) return;
    this.pickups.contactDamage(player, enemy);
  }

  onConfigUpdate(newConfig, oldConfig) {
    this.jumpForce = newConfig.actionJumpHeight || 600;
    this.enemyCount = newConfig.actionEnemyCount || 5;
    this.projectilesEnabled = !!newConfig.actionProjectileEnabled;
    this.moveSpeed = newConfig.actionWalkSpeed || ACTION_WALK_SPEED_DEFAULT;
    
    if (newConfig.actionGravity !== oldConfig.actionGravity) {
      this.gravity = newConfig.actionGravity || 1500;
      if (this.scene.player && this.scene.player.body) {
        this.scene.player.body.setGravityY(this.gravity);
      }
    }
    if (newConfig.actionEnemyCount !== oldConfig.actionEnemyCount) {
      this.refreshEnemies();
    }
    // Level length is a live-editable field (AI editor / share link), and it is
    // the field the physics clamp and the floor are both sized from — so a
    // change has to re-apply all three here, or the tweak would only look like
    // it did nothing until the next remount. The chain itself is NOT rebuilt:
    // a longer world simply extends the runnable floor, a shorter one clamps
    // at the new edge (the same relationship the generator builds to).
    if (newConfig.worldWidth && newConfig.worldWidth !== oldConfig.worldWidth) {
      this.worldWidth = newConfig.worldWidth;
      this.scene.physics.world.setBounds(0, 0, this.worldWidth, this.scene.LOGICAL_FLOOR_Y + 100);
      const camera = this.scene.cameras?.main;
      if (camera) {
        const boundsHeight = this.scene.cameraManager
          ? this.scene.cameraManager.followBoundsHeight(this.scene.scale.height)
          : Math.max(this.scene.LOGICAL_FLOOR_Y + 100, this.scene.scale.height);
        camera.setBounds(0, 0, this.worldWidth, boundsHeight);
        if (this.scene.player) camera.centerOn(this.scene.player.x, this.scene.player.y);
      }
      this.scene.handleResize?.(this.scene.scale.gameSize);
    }
  }

  awardScore(points) {
    if (!points) return;
    this.scene.score += points;
    window.dispatchEvent(new CustomEvent('update-score', { detail: this.scene.score }));
  }

  refreshEnemies() {
    if (!this.enemies) return;
    this.enemies.clear(true, true);
    this.spawnEnemiesForPlatforms();
  }

  spawnEnemiesForPlatforms() {
    if (!this.platforms) return;
    let enemiesCreated = 0;
    const maxEnemies = this.enemyCount;
    const theme = this.scene.activeTheme;
    const useDynEnemy = this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_enemy');
    const enemyTexture = useDynEnemy ? 'dyn_enemy' : (theme?.enemyTexture || 'dude');

    const enemySpots = [];
    const fallbackSpots = [];

    this.platforms.children.iterate((block) => {
      if (!block || !block.leftEdge || !block.rightEdge) return;
      if (block.hasEnemySpot) enemySpots.push(block);
      else fallbackSpots.push(block);
    });

    // The camera clamps at world x=0 and at worldWidth-viewportWidth, so the
    // level's first and last screens put their bottom corners at fixed pixels —
    // right under the touch controls. Those two are the only places a static
    // world position maps to a predictable screen position, so they are the only
    // places a spawn rule can help; everywhere else the camera moves and the
    // ground-line gutter is what does the work.
    const corner = getCornerMargins(this.scene.scale?.width || 0);

    const spawnOnBlock = (block) => {
      if (!block || enemiesCreated >= maxEnemies) return;
      
      // Safety guard: do not spawn enemies on top of or too close to the player starting spawn point
      const spawnX = theme?.spawnX || 150;
      if (block.x < spawnX + 120) return;
      // Under the left cluster on the level's first screen…
      if (corner.left && block.rightEdge < corner.left) return;
      // …or under the right cluster on its last.
      if (corner.right && block.leftEdge > this.worldWidth - corner.right) return;

      const enemy = this.enemies.create(block.x, block.y - 40, enemyTexture);
      enemy.health = 3;
      enemy.setGravityY(this.gravity);
      
      if (useDynEnemy) {
        const textureObj = this.scene.textures.get(enemyTexture);
        const frame = textureObj?.get(0);
        const h = frame ? frame.height : 128;
        // Target a standardized height of 50px
        enemy.setScale(50 / h);
        enemy.body.setSize(enemy.width, enemy.height);
        enemy.body.setOffset(0, 0);
      } else if (enemyTexture === 'slug') {
        enemy.setScale(1.5);
        enemy.play('slug_walk');
        enemy.body.setSize(26, 17);
        enemy.body.setOffset(3, 4);
      } else if (enemyTexture === 'fox') {
        enemy.setScale(1.5);
        const enemyAnim = theme?.enemyAnim || 'fox_run';
        if (enemyAnim === 'yeti_walk') {
          enemy.body.setSize(26, 28);
          enemy.body.setOffset(4, 5);
        } else {
          enemy.body.setSize(24, 25);
          enemy.body.setOffset(14, 18);
        }
        enemy.play(enemyAnim, true);
      } else {
        enemy.setFrame(5);
        enemy.setTint(0xff0000);
        enemy.body.setSize(20, 42);
        enemy.body.setOffset(6, 6);
      }
      
      enemy.setVelocityX(50);
      enemy.setBounceX(1);
      enemy.setCollideWorldBounds(true);
      enemy.patrolPlatform = block;
      enemiesCreated++;
    };

    enemySpots.forEach(spawnOnBlock);
    fallbackSpots.forEach(spawnOnBlock);
  }

  cleanup() {
    this.dragonEncounter?.destroy();
    this.dragonEncounter = null;
    if (this.resizeTimeout) {
      clearTimeout(this.resizeTimeout);
    }
    if (this.resizeListener) {
      this.scene.scale.off('resize', this.resizeListener, this);
    }
    // Reset camera follow securely
    if (this.scene && this.scene.cameras && this.scene.cameras.main) {
      this.scene.cameras.main.stopFollow();
      if (this.scene.cameras.main.removeBounds) {
        this.scene.cameras.main.removeBounds();
      }
    }
    
    if (this.platforms && this.platforms.scene) {
      try { this.platforms.clear(true, true); } catch (e) {}
    }
    
    if (this.enemies && this.enemies.scene) {
      try { this.enemies.clear(true, true); } catch (e) {}
    }

    if (this.collectibles && this.collectibles.scene) {
      try { this.collectibles.clear(true, true); } catch (e) {}
    }

    if (this.meleeAttacks && this.meleeAttacks.scene) {
      try { this.meleeAttacks.clear(true, true); } catch (e) {}
    }
    
    if (this.gameInputListener) {
      window.removeEventListener('game-input', this.gameInputListener);
      this.gameInputListener = null;
    }
  }
}
