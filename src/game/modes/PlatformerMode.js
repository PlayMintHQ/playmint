import {actorWeapon,activeProjectilePower,releaseDelay,weaponMuzzle,launchWeaponProjectile,powerEffect,applyPowerStatus,advancePowerStatus,chainTargets,projectileImpactFx} from '../combat/weaponProfiles.js';
import { planQuestObstacles } from './questObstacles.js';
import { catalogActorSlot, fitCatalogActor } from '../assetPipeline/catalogWorldPreview.js';
import { approachVelocity, meleeSpacing } from '../combat/contact.js';
import { paintSurfaceLip } from '../visualQuality/terrainArt.js';
import Phaser from 'phaser';
import { attachQuestSkin } from '../questPreview/skins.js';
import BaseMode from './BaseMode';
import Projectile from '../objects/Projectile';
import MeleeAttack from '../objects/MeleeAttack';
import ActionMeleePlayback from './ActionMeleePlayback';
import { getCornerMargins } from '../uiZones';
import { ACTION_PLATFORM_TILE_W, ACTION_PLATFORM_TILE_H, ACTION_WALK_SPEED_DEFAULT } from '../../gameConfig';
import { buildCampaignLayout } from '../gameplaySettings';
import { bossProfile } from '../progression';
import ContextBossCombat, { compatibleBossTexture } from '../bosses/Combat';
import { bossNotice, bossTuning } from '../bosses/profile';
import { placeEnemy } from './platformerPlacement';
import { planQuestRouteLoot } from '../loot/questRoute.js';
import { createLevelMarker } from './levelMarker';
import EnemyCombat from './EnemyCombat';
import QuestPursuit from './QuestPursuit';
import TerrainGeometry, { hazardCause } from './TerrainGeometry';
import { hasQuestRoute, questTerrain, readTerrain } from './terrainPlan';
import { installEncounterArtwork } from './enemyArt';
import { enemyRoles, planEncounter, resolveEncounterRoster } from './enemyRoster';

export default class PlatformerMode extends BaseMode {
  init() {
    const theme = this.scene.activeTheme || {};
    // Prioritize gameConfig (prompt modifiers) -> theme defaults -> hardcoded fallback
    this.moveSpeed = this.scene.gameConfig.actionWalkSpeed || ACTION_WALK_SPEED_DEFAULT;
    this.jumpForce = this.scene.gameConfig.actionJumpHeight || theme.jumpForce || 600;
    this.gravity = this.scene.gameConfig.actionGravity || theme.gravity || 1500;
    
    // Feature hooks for future combat implementation
    this.enemyCount = this.scene.gameConfig.actionEnemyCount ?? 5;
    this.weapon=actorWeapon(this.scene.gameConfig);
    this.projectilesEnabled = this.scene.gameConfig.projectilePowersEnabled===true || (this.weapon?this.weapon.kind==='ranged':this.scene.gameConfig.actionProjectileEnabled || false);
    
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
    this.meleePlayback = ActionMeleePlayback.create(this.scene);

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

    this.buildLevel1();
    this.floorTarget = this.terrain?.group || this.scene.floor;
    this.floorBodies = this.terrain?.bodies() || [this.scene.floor.body];
    this.installContextualObstacles(spawnX);
    if (this.terrain) this.scene.physics.add.collider(this.scene.player, this.floorTarget);
    this.solidBodies = [...this.floorBodies, ...this.platforms.getChildren().map((block) => block.body)];

    this.encounterRoster = resolveEncounterRoster(this.scene.gameConfig, this.scene.textures, this.scene.catalogWorldPreview);
    if (this.encounterRoster) installEncounterArtwork(this.scene.textures, this.encounterRoster);
    this.requireDefeats = this.scene.gameConfig.questEncounters?.version === 1 && this.scene.progress.levels > 0;
    if (this.encounterRoster || this.requireDefeats) {
      this.enemyCombat = new EnemyCombat(this.scene, {
        roster: this.encounterRoster || { artworkId: 'quest-base', perspective: 'side-view' },
        solids: () => this.solidBodies,
        collisionTargets: [this.platforms, this.floorTarget],
        playerSpeed: () => this.moveSpeed,
      });
    }
    if (this.requireDefeats) {
      this.requiredEnemies = new Set();
      this.setupQuestPursuit(spawnX);
      this.spawnQuestEnemies();
      this.checkRequiredEnemies();
    } else {
      this.scene.progress.enemiesRemaining = null;
      this.spawnEnemiesForPlatforms();
    }
    
    if (this.scene.loot) {
      const ground = this.questPursuit ? this.questPursuit.reachableLanes.filter(l=>this.floorBodies.includes(l.support)) : this.floorBodies.map(b=>({left:b.left,right:b.right,y:b.top}));
      const rewards=planQuestRouteLoot({lanes:ground,solids:this.solidBodies,startX:spawnX,endX:this.winZone?.x ?? this.worldWidth-120,stage:this.scene.progress.stage,chests:this.scene.loot.chestsEnabled,powers:this.scene.gameConfig.projectilePowersEnabled===true});
      for(const reward of rewards) this.scene.loot.spawn(reward.type,reward.x,reward.y,Infinity);
    }
    // Enable collision
    this.scene.physics.add.collider(this.scene.player, this.platforms);
    this.scene.physics.add.collider(this.enemies, this.platforms);
    this.scene.physics.add.collider(this.enemies, this.floorTarget);
    this.scene.physics.add.collider(this.projectiles, this.platforms, (proj) => {
      projectileImpactFx(this.scene,proj);
      if (proj.deactivate) proj.deactivate();
    });

    if (this.terrain) {
      this.scene.physics.add.overlap(this.floorTarget, this.projectiles, (_ground, projectile) => {
        if (!projectile.active) return;
        projectileImpactFx(this.scene,projectile);
        projectile.deactivate();
      });
    }
    this.scene.physics.add.overlap(this.scene.player, this.collectibles, (player, collectible) => {
      if (!collectible || !collectible.active) return;
      const value = this.scene.gameConfig.coinValue ?? 25;
      this.scene.fx?.pickup(collectible.x, collectible.y, value);
      this.awardScore(value);
      collectible.destroy();
    });
    
    this.scene.physics.add.overlap(this.scene.player, this.enemies, this.handlePlayerEnemyCollision, null, this);

    // Projectile hits enemy -> Kill Enemy
    this.scene.physics.add.overlap(this.projectiles, this.enemies, (proj, enemy) => {
      if(!proj.active||!enemy.active||enemy._dying)return;
      const id=proj._weaponPower;
      if(!id){this.scene.fx?.projectileImpact(proj.x,proj.y);proj.deactivate();this.damageEnemy(enemy);return;}
      if(proj._powerHits?.has(enemy))return;
      proj._powerHits?.add(enemy);
      const origin={x:enemy.body.center.x,y:enemy.body.center.y};
      const direction=Math.sign(proj.body.velocity.x)||1,now=this.scene.time.now;
      projectileImpactFx(this.scene,proj);
      applyPowerStatus(enemy,id,now,direction);
      if(id==='lightning'){
        const targets=chainTargets(origin,this.enemies.getChildren(),enemy,(a,b)=>this.enemyCombat?.clearLine(a,b,3)??true);
        for(const target of targets){
          this.scene.fx?.burst(target.body.center.x,target.body.center.y,{color:powerEffect(id).color,count:7,speed:100,lifespan:220,gravityY:0});
          this.damageEnemy(target,1);
        }
      }
      this.damageEnemy(enemy);
      if(--proj._powerRemaining<=0)proj.deactivate();
    });

    // Melee hits enemy -> Kill Enemy (only once per swing via hasHit flag)
    this.scene.physics.add.overlap(this.meleeAttacks, this.enemies, (atk, enemy) => {
      if (!atk.hasHit) {
        atk.hasHit = true;
        this.damageEnemy(enemy, atk.damage);
      }
    });

    if (this.winZone) {
      this.scene.physics.add.overlap(this.scene.player, this.winZone, this.reachExit, null, this);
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

  installContextualObstacles(spawnX) {
    const {scene}=this, meta=scene.gameConfig.assetMeta?.slots?.obstacle;
    if(!scene.catalogWorldPreview||!meta||!(meta.variantId||Number.isInteger(meta.atlasRow))||!scene.gameConfig.preloadedImages?.obstacle||!scene.textures.exists('dyn_obstacle'))return;
    const floorY=scene.LOGICAL_FLOOR_Y,exitX=this.winZone?.x??this.worldWidth-120;
    const ground=this.terrainPlan?.ground||[{left:0,right:this.worldWidth,top:scene.floor.body.top,bottom:scene.floor.body.bottom}];
    const platforms=this.platforms.getChildren().map(b=>({left:b.body.left,right:b.body.right,top:b.body.top,bottom:b.body.bottom}));
    scene.player.body.updateFromGameObject();
    const half=scene.player.body.halfWidth+6,shape={left:-half,right:half,top:-scene.player.body.height-4};
    const motion={speed:this.moveSpeed,jump:this.jumpForce,gravity:this.gravity};
    const spots=planQuestObstacles({ground,platforms,shape,motion,spawnX,exitX,canRoute:extras=>hasQuestRoute(ground,[...ground,...platforms,...extras],shape,motion,spawnX,floorY)});
    for(const p of spots){
      const o=scene.add.image(p.x,p.y,'dyn_obstacle').setDisplaySize(p.width,p.height).setDepth(1);
      scene.physics.add.existing(o,true);
      this.platforms.add(o);
      o.body.updateFromGameObject();
      o.contextualObstacle=true;
    }
  }

  buildLevel1() {
    const floorY = this.scene.LOGICAL_FLOOR_Y;
    
    // Very simple hand-placed static map
    const isSmallWorld = this.worldWidth < 2000;
    // These hand-placed chains are the fallback for a config with NO
    // layoutArray (presets / quick start). They are authored on the platformer
    // grid (ACTION_PLATFORM_TILE_W) with every edge-to-edge gap inside the
    // default jump reach (336px at walk 420 / jump 600 / gravity 1500) and every
    // step well under the 120px apex, so the preset is finishable too.
    const { progress, gameConfig } = this.scene;
    const levelLayout = progress.levels ? buildCampaignLayout(gameConfig, progress.stage) : gameConfig.layoutArray;
    let layout = levelLayout || (isSmallWorld ? [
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

    const terrain = readTerrain(gameConfig);
    if (terrain && layout.length > 0) {
      const { player } = this.scene;
      player.body.updateFromGameObject();
      const half = player.body.halfWidth + 6;
      const motion = { speed: this.moveSpeed, jump: this.jumpForce, gravity: this.gravity };
      const shape = { left: -half, right: half, top: -player.body.height - 4 };
      const spawnX = this.scene.activeTheme?.spawnX || 150;
      this.terrainPlan = questTerrain({
        config: gameConfig, stage: progress.stage, floorY, worldWidth: this.worldWidth,
        motion, shape, spawnX, exitX: layout.at(-1).x, kind: terrain.kind,
      });
      if (this.terrainPlan) {
        this.scene.useSegmentedGround();
        this.terrain = new TerrainGeometry(this.scene, this.scene.groundArt, this.terrainPlan);
        // Keep the main physics-validated jumping corridor clear. Other
        // reachable elevated routes remain available to the player and enemies.
        layout = layout.filter((platform, index) => index === layout.length - 1 ||
          this.terrainPlan.ground.some((tile) =>
            platform.x - platform.scaleX * ACTION_PLATFORM_TILE_W / 2 >= tile.left + 102 &&
            platform.x + platform.scaleX * ACTION_PLATFORM_TILE_W / 2 <= tile.right - 102 &&
            tile.top - (platform.y + ACTION_PLATFORM_TILE_H / 2) >= player.body.height + 13));
        const exit = layout.pop();
        const rise = Math.min(115, this.jumpForce ** 2 / (2 * this.gravity) * 0.75);
        if (rise >= player.body.height + ACTION_PLATFORM_TILE_H + 12) {
          for (const tile of this.terrainPlan.ground.slice(0, -1)) {
            const x = (tile.left + tile.right) / 2;
            if (tile.right - tile.left < 390 || layout.some((spot) => Math.abs(spot.x - x) < 170)) continue;
            layout.push({ x, y: tile.top - rise + ACTION_PLATFORM_TILE_H / 2,
              scaleX: Math.min(2.6, (tile.right - tile.left - 268) / ACTION_PLATFORM_TILE_W), hasEnemy: true });
          }
        }
        if (progress.stage > 1 && terrain.kind !== 'void') {
          const gap = this.terrainPlan.gaps.find(({ left, right }) => right - left > 105);
          if (gap) {
            layout.push({ x: (gap.left + gap.right) / 2, y: gap.top - 21,
              scaleX: Math.max(50, player.body.width + 14) / ACTION_PLATFORM_TILE_W, hasEnemy: false });
          }
        }
        const { ground } = this.terrainPlan;
        const solids = [...ground, ...layout.map((p) => ({
          left: p.x - p.scaleX * ACTION_PLATFORM_TILE_W / 2,
          right: p.x + p.scaleX * ACTION_PLATFORM_TILE_W / 2,
          top: p.y - ACTION_PLATFORM_TILE_H / 2, bottom: p.y + ACTION_PLATFORM_TILE_H / 2,
        }))];
        if (!hasQuestRoute(ground, solids, shape, motion, spawnX, floorY)) layout = [];
        layout.push({ ...exit, y: floorY + ACTION_PLATFORM_TILE_H / 2, hasEnemy: false });
      } else {
        layout = [{ ...layout.at(-1), y: floorY + ACTION_PLATFORM_TILE_H / 2, hasEnemy: false }];
      }
    }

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
    const collectibleTexture = useDynCollectible
      ? 'dyn_collectible'
      : (this.scene.activeTheme?.collectibleTexture || 'coin');

    // Retrieve dimensions of the platform texture frame for correct dynamic repeating tile scale
    const textureObj = this.scene.textures.get(themePlatformTexture);
    const frame = textureObj?.get(0);
    const frameWidth = frame ? frame.width : TILE_W;
    const frameHeight = frame ? frame.height : PLATFORM_H;

    this.platformLips?.destroy();
    this.platformLips = this.scene.visualDirection && !this.scene.coherentWorld && !this.scene.activeTheme?.catalogTerrainOwnLip ? this.scene.add.graphics().setDepth(0.1) : null;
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
      if (this.platformLips) paintSurfaceLip(this.platformLips, block.body.left, block.body.top,
        platWidth, this.scene.groundArt.shade, { inset: 2, seams: 4 });

      if (p.hasEnemy && maxEnemies > 0) {
        block.hasEnemySpot = true;
      }

      if (!p.hasEnemy && index % 2 === 0) {
        const collectible = this.collectibles.create(p.x, p.y - 80, collectibleTexture);
        if (collectibleTexture === 'fox') {
          if (this.scene.anims.exists('star_spin')) {
            collectible.play('star_spin', true);
          } else {
            collectible.setFrame('idle-1');
          }
          collectible.setScale(1.5); // stars are 16x16, scale to 24px
        } else {
          // Max-dimension normalization to ~28px: generated coin art is cropped to
          // content (arbitrary size/aspect); the static coin.svg is 32px square.
          const cFrame = this.scene.textures.get(collectibleTexture)?.get(0);
          collectible.setScale(28 / Math.max(cFrame?.width || 28, cFrame?.height || 28));
        }
        collectible.body.setAllowGravity(false);
      }

      // Add the exit trigger and label on the last block.
      if (index === layout.length - 1) {
        block.campaignExit = progress.levels > 0;
        this.winZone = this.scene.physics.add.sprite(p.x, p.y - 100, 'crate').setVisible(false);
        this.winZone.body.setAllowGravity(false);
        this.winZone.body.setSize(100, 200);
        const kind = progress.bossEnabled && progress.stage === progress.levels ? 'boss' : 'exit';
        this.exitMarker = createLevelMarker(this.scene, p.x, Math.min(block.body.top, this.scene.floor.body.top), kind);
      }
    });
  }

  jump() {
    if (this.scene.isGameOver || this.scene.isGamePaused || this.scene.stageComplete) return;

    const touchingDown = this.scene.player.body.touching.down || this.scene.player.body.blocked.down;
    if (touchingDown) {
      this.scene.player.setVelocityY(-this.jumpForce);
      this.scene.audio?.play('jump');
      this.scene.fx?.pulse(this.scene.player, 0.86, 1.18, 80); // stretch on takeoff
      this.wasGrounded = false;
    }
  }

  update(time, delta) {
    if (this.scene.isGameOver || this.scene.isGamePaused) return;

    const { player } = this.scene;
    if (this.terrainPlan) {
      const cause = hazardCause(player.body, this.terrainPlan.gaps, player.body.center.x, this.scene.LOGICAL_FLOOR_Y);
      if (cause) {
        this.scene.hitObstacle(player, null, cause);
        return;
      }
      for (const enemy of this.enemies.getChildren().slice()) {
        if (enemy.active && hazardCause(enemy.body, this.terrainPlan.gaps, enemy.body.center.x, this.scene.LOGICAL_FLOOR_Y)) {
          if (enemy !== this.boss) enemy.destroy();
        }
      }
    }
    this.updateBoss(time, delta);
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
    if (this.projectilesEnabled && this.scene.keyStates._shootTrigger) {
      this.scene.keyStates._shootTrigger = false;
      this.shoot();
    }

    // Tick down melee cooldown
    if (this.meleeCooldown > 0) this.meleeCooldown -= delta;

    if (this.requiredEnemies && time >= (this.nextEnemyCheck ?? 0)) {
      this.nextEnemyCheck = time + 230;
      this.checkRequiredEnemies();
    }
    // Enemy Patrol Logic
    this.enemyCombat?.beginFrame(this.enemies.getChildren());
    this.enemies.children.iterate((enemy) => {
      if (!enemy || !enemy.active) return;
      this.scene.playQuestActor?.(enemy,enemy===this.boss?(this.contextBoss?.phase||this.bossPhase):enemy.encounter?.swing?'attack':'idle');
      
      if (enemy.pursuit) {
        this.questPursuit.update(enemy, delta);
        return;
      }
      if (enemy.encounter) {
        this.updateEncounterEnemy(enemy, delta, dt);
        return;
      }
      // Face direction of movement
      if (enemy.body.velocity.x > 0) enemy.setFlipX(false);
      else if (enemy.body.velocity.x < 0) enemy.setFlipX(true);
      
      // Edge detection
      if (enemy.patrolLane) {
        const { left, right } = enemy.patrolLane;
        const vx = enemy.body.velocity.x;
        const nextX = enemy.x + vx * dt;
        if (vx >= 0 && nextX >= right) {
          enemy.setVelocityX(-enemy.patrolSpeed);
        } else if (vx <= 0 && nextX <= left) {
          enemy.setVelocityX(enemy.patrolSpeed);
        }
      }
    });

    // Apply after AI movement so ice and wind are not overwritten by pursuit.
    for(const enemy of this.enemies.getChildren().slice()){
      if(!enemy.active||enemy._dying||!enemy._powerStatus||!enemy.body?.enable)continue;
      const effect=advancePowerStatus(enemy,time);
      if(effect.damage){this.damageEnemy(enemy,effect.damage);if(!enemy.active||enemy._dying)continue;}
      if(effect.slow<1)enemy.setVelocityX(enemy.body.velocity.x*effect.slow);
      if(effect.push&&enemy!==this.boss){
        const lane=enemy.patrolLane||enemy.pursuit?.home;
        if(!lane||((effect.push>0&&enemy.x<lane.right-20)||(effect.push<0&&enemy.x>lane.left+20)))enemy.setVelocityX(effect.push);
      }
    }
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

  updateEncounterEnemy(enemy, delta, dt) {
    const { player } = this.scene;
    const { left, right } = enemy.patrolLane;
    const { role } = enemy.encounter;
    if (this.enemyCombat.update(enemy, delta)) {
      enemy.setFlipX(player.body.center.x < enemy.body.center.x).setVelocityX(0);
      return;
    }
    const spacing = meleeSpacing(enemy.body, player.body, enemyRoles[role].reach);
    const samePlane = Math.abs(player.body.bottom - enemy.body.bottom) < 30;
    const pursue = role !== 'ranged' && samePlane && Math.abs(spacing.horizontal) < 230;
    const speed = enemy.patrolSpeed * this.enemyCombat.speed(role);
    if (pursue) {
      const side = Math.sign(spacing.horizontal) || (enemy.flipX ? -1 : 1);
      const target = enemy.x + spacing.horizontal - side * (spacing.halfSpan + spacing.preferred);
      enemy.setFlipX(side < 0).setVelocityX(approachVelocity(Math.max(left, Math.min(right, target)) - enemy.x, speed, delta, 3));
      return;
    }
    const direction = enemy.patrolDirection;
    const nextX = enemy.x + direction * speed * dt;
    if (nextX >= right || nextX <= left) {
      enemy.patrolDirection = nextX >= right ? -1 : 1;
      enemy.setVelocityX(enemy.patrolDirection * speed);
      return;
    }
    enemy.setVelocityX(direction * speed);
    if (direction) enemy.setFlipX(direction < 0);
  }

  melee() {
    if(this.weapon?.kind==='ranged')return this.fireWeapon();
    if (this.scene.isGameOver || this.scene.isGamePaused || this.scene.stageComplete) return;
    if (this.meleeCooldown > 0) return;   // Respect cooldown

    this.meleeCooldown = this.MELEE_COOLDOWN_MS;

    // Retrieve an inactive MeleeAttack from the pool
    const atk = this.meleeAttacks.get();
    if (atk) {
      const isFacingLeft = this.scene.player.flipX;
      atk.damage = this.scene.loot?.has('melee') ? 2 : 1;
      this.scene.player._artAttackAt=this.scene.time.now;
      // Dynamic players are anchored at the feet. Use the body center for the hitbox.
      const reach=this.weapon?.reach||72;
      const offsetX = isFacingLeft ? -reach : reach;
      atk.swing(
        this.scene.player.x + offsetX,
        this.scene.player.body.center.y,
        isFacingLeft
      );
      if(this.weapon){
        atk.setVisible(false);atk.setScale(1);atk.body.setSize(60,48,true);atk.body.updateFromGameObject();
        this.scene.audio?.play(this.weapon.sound);return;
      }
      if (this.meleePlayback?.start(isFacingLeft)) {
        // Its animation still runs to release the original hitbox back to the pool.
        atk.setVisible(false);
        this.scene.audio?.play(this.weapon?.sound||'punch');
        return;
      }
      this.scene.audio?.play(this.weapon?.sound||'melee');
    }

    // Legacy characters keep the feedback flash and visible slash.
    this.scene.player.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => this.scene.player.clearTint());
  }

  fireWeapon(p=this.weapon){
    const scene=this.scene,player=scene.player;
    if(p?.kind!=='ranged'||scene.isGameOver||scene.isGamePaused||scene.stageComplete||this.meleeCooldown>0||!player?.active)return;
    this.meleeCooldown=this.MELEE_COOLDOWN_MS;
    const isPrimary=p.id===this.weapon?.id||p.id==='bladeWave';
    if(isPrimary)player._artAttackAt=scene.time.now;
    else{player._powerCastAt=scene.time.now;player._powerCastId=p.id;player._artAttackAt=null;scene.fx?.burst(player.body.center.x,player.body.center.y,{color:powerEffect(p.id).color,count:8,speed:60,lifespan:250,gravityY:0,scale:.65});}
    const sign=player.flipX?-1:1;
    this.weaponTimer=scene.time.delayedCall(releaseDelay(p),()=>{
      this.weaponTimer=null;
      if(scene.isGameOver||scene.isGamePaused||scene.stageComplete||!player.active||!player.body?.enable)return;
      const aim={x:player.body.center.x+sign*500,y:player.body.center.y};
      const muzzle=weaponMuzzle(player.body,aim,p);
      const bolt=this.projectiles.get();if(bolt)launchWeaponProjectile(scene,bolt,p,muzzle,aim);
    });
  }

  shoot() {
    const power=activeProjectilePower(this.scene.gameConfig,this.scene.loot?.state);
    if(power)return this.fireWeapon(power);
    if(this.weapon)return this.weapon.kind==='ranged'?this.fireWeapon():undefined;
    if (this.scene.isGameOver || this.scene.isGamePaused || this.scene.stageComplete || !this.projectilesEnabled) return;
    
    // Retrieve an inactive projectile from the pool
    const projectile = this.projectiles.get();
    
    if (projectile) {
      const isFacingLeft = this.scene.player.flipX;
      const offsetX = isFacingLeft ? -20 : 20;

      // Prefer the AI-generated projectile; themed SVG bolt otherwise
      const useDynamic = this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_projectile');
      const textureKey = useDynamic
        ? 'dyn_projectile'
        : (this.scene.gameConfig.actionProjectileType || 'projectile');
      projectile.setTexture(textureKey);
      // Generated textures come content-cropped at arbitrary sizes — normalize to the
      // SVG bolt's on-screen width (~44px); arcade bodies follow the sprite scale
      projectile.setScale(useDynamic ? 44 / projectile.frame.width : 1);

      // Fire from the body center — player.y is the feet on the dynamic path (origin 0.5,1)
      projectile.fire(this.scene.player.x + offsetX, this.scene.player.body.center.y, isFacingLeft);
      this.scene.audio?.play('questShot');
    }
  }

  damageEnemy(enemy, damage = 1) {
    if (!enemy || !enemy.active || enemy._dying) return;
    
    enemy.health = Math.max(0, enemy.health - damage);
    const boss = enemy === this.boss;
    if (boss) this.publishBossHealth();
    this.awardScore(10);
    
    if (enemy.health <= 0) {
      if (!boss && this.scene.loot) this.scene.loot.dropEnemy(enemy, this.lootLanding(enemy));
      // Mark dying immediately to prevent double-processing from rapid overlaps
      enemy._dying = true;
      if (enemy.body) {
        enemy.body.enable = false;
      }

      // Death burst + score pop. Was eight add.rectangle() objects each given
      // their own arcade body — a real emitter is cheaper and reads better.
      this.scene.fx?.enemyKilled(enemy, 100);
      this.scene.fx?.hitstop(60);
      if (boss) this.contextBoss?.finish();
      if (enemy.scene) enemy.destroy();
      this.checkRequiredEnemies();

      this.awardScore(100);
      if (boss) this.scene.winGame();
    } else {
      // Damage flash. The tween this replaces listed no tweened property at all
      // (targets/duration/yoyo only), so it animated nothing and merely served
      // as a 60ms timer — the hit had no visible response whatsoever.
      if (boss) this.contextBoss?.hurt();
      enemy._premiumHurtUntil=this.scene.time.now+160;
      this.scene.fx?.enemyHit(enemy);
      enemy.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => {
        // Red is the persistent "damaged" marker, not part of the flash.
        if (!enemy.active) return;
        if (boss && this.contextBoss) this.contextBoss.restoreTint();
        else if (enemy.encounter) enemy.clearTint();
        else if(this.scene.coherentWorld) enemy.clearTint();
        else enemy.setTint(boss ? 0xe38cff : 0xff0000);
      });
    }
  }

  lootLanding(enemy) {
    const { center, bottom } = enemy.body;
    const supports = this.questPursuit?.reachableLanes || this.floorBodies.map((body) => ({
      left: body.left, right: body.right, y: body.top,
    }));
    let best = null, nearest = Infinity;
    for (const lane of supports) {
      if (lane.right - lane.left < 29 || lane.y < bottom - 4 || lane.y > bottom + 76) continue;
      const x = Math.max(lane.left + 14, Math.min(center.x, lane.right - 14));
      if (Math.abs(x - center.x) > 66) continue;
      const y = lane.y - 17;
      if (this.solidBodies.some((body) =>
        x + 12 > body.left && x - 12 < body.right && y + 12 > body.top && y - 12 < body.bottom)) continue;
      const cost = Math.abs(x - center.x) + Math.abs(lane.y - bottom);
      if (cost < nearest) {
        nearest = cost;
        best = { x, y };
      }
    }
    return best;
  }

  handlePlayerEnemyCollision(player, enemy) {
    if (!enemy.active || enemy._dying || this.scene.isGameOver) return;
    const isBoss = enemy === this.boss;
    this.scene.enemyContacts.touch(enemy, isBoss ? 2 : 1);
    if(this.scene.coherentWorld&&!isBoss&&this.scene.time.now>=(enemy._nextContactArt||0)){enemy._artAttackAt=this.scene.time.now;enemy._nextContactArt=this.scene.time.now+600;}
    const direction = player.body.center.x - enemy.body.center.x;
    if (enemy.body.velocity.x * direction > 0) enemy.setVelocityX(0);
    if (isBoss && this.contextBoss?.pattern === 'charge' && this.contextBoss.phase === 'attack') {
      this.contextBoss.remaining = 0;
    } else if (isBoss && this.bossPhase === 'charge') {
      this.bossAt = this.scene.time.now;
    }
  }

  reachExit() {
    this.checkRequiredEnemies();
    if (this.requiredEnemies?.size) return;
    const { progress } = this.scene;
    if (!this.boss) this.enemyCombat?.clear();
    if (!progress.bossEnabled || progress.stage < progress.levels) {
      this.scene.completeStage();
      return;
    }
    if (this.boss) return;
    const { scene } = this;
    const profile = scene.contextualBoss;
    const support = this.floorBodies.find((body) => this.winZone.x >= body.left && this.winZone.x <= body.right);
    const x = Math.min(this.winZone.x + 195, (support?.right ?? this.worldWidth) - 72);
    if (compatibleBossTexture(scene, profile) && support) {
      this.bossTuning = bossTuning(profile, scene.gameConfig.difficulty);
      const fighter = this.makeEnemy(true, null, profile);
      const lane = placeEnemy(fighter, support, this.solidBodies, x);
      // The entrance and boss must share the reserved ground lane. Do not
      // place a wider fixture beyond a ceiling or on the far side of a pit.
      if (lane && this.winZone.x >= lane.left && this.winZone.x <= lane.right && lane.x - this.winZone.x >= 90) {
        this.boss = fighter;
        this.bossLane = lane;
        this.contextBoss = new ContextBossCombat(scene, fighter, profile, this.bossTuning, {
          lane, solids: () => this.solidBodies, collisionTargets: [this.platforms, this.floorTarget],
        });
      } else fighter.destroy();
    }
    if (!this.boss) {
      this.bossTuning = bossProfile('platformer', scene.gameConfig.difficulty);
      const fighter = this.makeEnemy(true);
      const classicX = Math.min(this.winZone.x + 195, this.worldWidth - 72);
      const classicSupport = this.floorBodies.find((body) => classicX >= body.left && classicX <= body.right);
      this.bossLane = classicSupport && placeEnemy(fighter, classicSupport, this.solidBodies, classicX);
      if (!this.bossLane) {
        fighter.destroy();
        return;
      }
      this.boss = fighter;
    }
    this.exitMarker.destroy();
    this.bossPhase = 'approach';
    this.bossAt = scene.time.now + 750;
    this.publishBossHealth();
    scene.audio?.play('waveComplete');
    scene.fx?.burst(this.boss.x, this.boss.y, { color: this.bossTuning.color || 0xe38cff, count: 12, speed: 150 });
  }

  publishBossHealth() {
    if (this.contextBoss) this.contextBoss.publish();
    else this.scene.setBossHealth((this.scene.coherentWorld && this.scene.gameConfig.assetMeta?.bossDesign?.name)||'Guardian', this.boss.health, this.bossTuning.health, bossNotice(this.scene.contextualBoss));
  }

  moveContextBoss(distance) {
    const { boss, bossLane, contextBoss, scene } = this;
    const ranged = contextBoss.profile.movement !== 'ground-charge';
    const direction = Math.sign(scene.player.x - boss.x) || 1;
    const toward = distance > (ranged ? 238 : 140);
    const retreat = distance < 115 && ranged && contextBoss.profile.movement === 'ground-retreat';
    const move = toward ? direction : retreat ? -direction : 0;
    const space = move > 0 ? bossLane.right - boss.x : boss.x - bossLane.left;
    boss.setVelocityX(move * Phaser.Math.Clamp((space - 4) * 8, 0, retreat ? 75 : 125));
  }

  updateBoss(time, delta) {
    const boss = this.boss;
    if (!boss?.active) return;
    if (this.contextBoss) {
      this.contextBoss.update(delta, (distance) => this.moveContextBoss(distance));
      return;
    }
    const { scene } = this;
    const bossWeapon=actorWeapon(scene.gameConfig,'boss');
    if(bossWeapon?.kind==='ranged'&&this.enemyCombat){
      const from=boss.body.center,to=scene.player.body.center,dx=to.x-from.x,dy=to.y-from.y;
      if(this.bossPhase==='attack'){
        boss.setVelocityX(0);
        if(!this.bossReleased&&time>=this.bossReleaseAt){
          this.bossReleased=true;
          if(boss.active&&!boss._dying)this.enemyCombat.fire(boss,this.bossAim,bossWeapon);
        }
        if(time>=this.bossAt){this.bossPhase='recover';this.bossAt=time+this.bossTuning.cooldown;}
        return;
      }
      if(this.bossPhase==='recover'){boss.setVelocityX(0);if(time>=this.bossAt)this.bossPhase='approach';return;}
      boss.setFlipX(dx<0);
      if(Math.hypot(dx,dy)<390&&Math.hypot(dx,dy)>90&&this.enemyCombat.clearLine(from,to,5)){
        boss.setVelocityX(0);
        if(time>=this.bossAt){this.bossPhase='attack';this.bossAim={x:to.x,y:to.y};this.bossReleased=false;boss._artAttackAt=scene.time.now;this.bossReleaseAt=time+releaseDelay(bossWeapon);this.bossAt=time+300;}
      }else{
        const direction=Math.sign(dx)||1;
        const safe=direction<0?boss.x>this.bossLane.left:boss.x<this.bossLane.right;
        boss.setVelocityX(safe&&Math.abs(dx)>200?direction*80:0);
      }
      return;
    }
    const difference = scene.player.x - boss.x;
    const facing = Math.sign(difference) || 1;
    const { left, right } = this.bossLane;
    if ((boss.x <= left && boss.body.velocity.x < 0) || (boss.x >= right && boss.body.velocity.x > 0)) {
      boss.setVelocityX(0);
    }
    if (this.bossPhase === 'approach') {
      boss.setFlipX(facing < 0);
      const canApproach = facing < 0 ? boss.x > left : boss.x < right;
      boss.setVelocityX(canApproach && Math.abs(difference) > 148 ? facing * Math.min(135, this.moveSpeed * 0.55) : 0);
      if (time < this.bossAt || Math.abs(difference) > 164) return;
      this.bossDirection = facing;
      this.bossPhase = 'windup';
      this.bossAt = time + this.bossTuning.windup;
      boss.setVelocityX(0).setTintFill(0xffce69);
      scene.fx?.popText(boss.x, boss.y - 48, 'Charge!', '#ffdd99');
    } else if (time >= this.bossAt) {
      if (this.bossPhase === 'windup') {
        this.bossPhase = 'charge';
        this.bossAt = time + 400;
        if(scene.coherentWorld)boss.clearTint();else boss.setTint(0xe38cff);
        boss.setVelocityX(this.bossDirection * Phaser.Math.Clamp(this.moveSpeed * 1.3, 320, 380));
        scene.audio?.play('melee');
      } else if (this.bossPhase === 'charge') {
        this.bossPhase = 'recover';
        this.bossAt = time + this.bossTuning.cooldown;
        boss.setVelocityX(0);
      } else {
        this.bossPhase = 'approach';
      }
    }
  }

  onConfigUpdate(newConfig, oldConfig) {
    if (this.terrain && ['worldWidth', 'actionWalkSpeed', 'actionGravity', 'actionJumpHeight']
      .some((key) => oldConfig[key] !== newConfig[key])) {
      const { scene } = this;
      scene.pendingStage = { config: scene.gameConfig, progress: scene.progress, score: scene.score, lootState: scene.loot?.state };
      scene.scene.restart();
      return;
    }
    this.jumpForce = newConfig.actionJumpHeight || 600;
    this.enemyCount = newConfig.actionEnemyCount ?? 5;
    this.weapon=actorWeapon(newConfig);
    this.projectilesEnabled = newConfig.projectilePowersEnabled===true || (this.weapon?this.weapon.kind==='ranged':!!newConfig.actionProjectileEnabled);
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
    this.enemyCombat?.clear();
    for (const enemy of this.enemies.getChildren().slice()) {
      if (enemy !== this.boss) enemy.destroy();
    }
    if (this.requireDefeats) {
      this.requiredEnemies.clear();
      if (!this.boss) this.spawnQuestEnemies();
      this.checkRequiredEnemies();
    } else {
      this.spawnEnemiesForPlatforms();
    }
  }

  setupQuestPursuit(spawnX) {
    const surfaces = [...this.floorBodies, ...this.platforms.getChildren()
      .filter((block) => !block.campaignExit).map((block) => block.body)];
    this.questPursuit = new QuestPursuit(this, surfaces, this.solidBodies, spawnX);
  }

  spawnQuestEnemies() {
    const count = Math.max(0, Math.min(20, Math.trunc(this.enemyCount || 0)));
    const stage = this.scene.progress.stage;
    const roster = planEncounter(count, stage, this.encounterRoster);
    const start = this.scene.activeTheme?.spawnX || 150;
    const end = this.winZone.x - (stage === this.scene.progress.levels ? 270 : 110);
    const used = [];
    const lanes = this.questPursuit.reachableLanes;
    for (let i = 0; i < count; i++) {
      const role = roster[i] || 'chaser';
      const floorFirst = role === 'heavy' || (role === 'chaser' && i % 2 === 0);
      const target = start + (end - start) * (i + 1) / (count + 1);
      const candidates = lanes.flatMap((lane) => {
        const left = Math.max(lane.left, start + 210);
        const right = Math.min(lane.right, end);
        if (right < left) return [];
        const x = Math.max(left, Math.min(right, target));
        const ground = this.floorBodies.includes(lane.support);
        return [{ lane, x, score: Math.abs(x - target) + (ground === floorFirst ? 0 : 320) }];
      }).sort((a, b) => a.score - b.score);
      if (!candidates.length) continue;
      const enemy = this.makeEnemy(false, roster[i]);
      const location = candidates.find(({ lane, x }) =>
        (!used.some((p) => Math.abs(p.x - x) < 70 && Math.abs(p.y - lane.y) < 54)) &&
        (enemy.patrolLane = placeEnemy(enemy, lane.support, this.solidBodies, x)) &&
        enemy.x >= Math.max(start + 175, lane.left - 2) && enemy.x <= Math.min(end, lane.right + 2) &&
        !used.some((p) => Math.abs(p.x - enemy.x) < 66 && Math.abs(p.y - lane.y) < 54));
      if (!location) { enemy.destroy(); continue; }
      used.push({ x: enemy.x, y: location.lane.y });
      enemy.patrolSpeed = 46 + stage * 8;
      this.enemyCombat.arm(enemy, role, i);
      this.questPursuit.arm(enemy, i);
      this.requiredEnemies.add(enemy);
    }
  }

  checkRequiredEnemies() {
    if (!this.requiredEnemies) return;
    const { scene } = this;
    for (const enemy of this.requiredEnemies) {
      if (!enemy.active || !enemy.body?.enable || enemy._dying) this.requiredEnemies.delete(enemy);
    }
    const previous = scene.progress.enemiesRemaining;
    const remaining = this.requiredEnemies.size;
    if (previous === remaining && this.gateOpen !== undefined) return;
    this.gateOpen = remaining === 0;
    this.exitMarker?.setAlpha(this.gateOpen ? 1 : 0.30);
    scene.progress.enemiesRemaining = remaining;
    if (previous > 0 && this.gateOpen) {
      scene.fx?.burst(this.exitMarker.x, this.exitMarker.y - 42, { color: 0x7dffd0, count: 14, speed: 110 });
    }
    scene.publishProgress();
  }

  enemyTexture() {
    return this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_enemy')
      ? 'dyn_enemy' : (this.scene.activeTheme?.enemyTexture || 'dude');
  }

  makeEnemy(boss = false, role = null, profile = null) {
    const texture = profile ? profile.asset.key : boss && this.scene.coherentWorld && this.scene.gameConfig.assetMeta?.bossDesign && this.scene.textures.exists('dyn_boss') ? 'dyn_boss' : role ? this.encounterRoster.actors[role].texture : this.enemyTexture();
    const enemy = this.enemies.create(0, 0, texture);
    enemy.health = boss ? this.bossTuning.health : 3;
    enemy.setGravityY(this.gravity).setCollideWorldBounds(true);
    if (profile) {
      const { width, height } = profile.collision;
      enemy.setDepth(3);
      enemy.body.setSize(width, height, true).setOffset((enemy.width - width) / 2, enemy.height - height);
      return enemy;
    }
    if (this.scene.catalogWorldPreview && role) {
      const slot=catalogActorSlot(texture,true),meta=this.scene.gameConfig.assetMeta.slots[slot];
      // The Gothic sprites have real detail at a different native height.
      // Keep the hound shorter than the hero, and use the visible body,
      // not the padded animation-sheet rectangle, for collision.
      const nativeCast=this.scene.gameConfig.assetMeta.nativeCastPreview?.sameArchiveCast;
      const target=nativeCast?(meta.nativeCastId==='gothic-hound'?(role==='heavy'?44:38):56):(role==='heavy'?60:50);
      fitCatalogActor(enemy,meta.frames,target,false);
    } else if (role) {
      attachQuestSkin(enemy, role);
      enemy.body.setSize(enemy.width * 0.68, enemy.height * 0.92, true);
    } else if (texture === 'fox') {
      const animation = this.scene.activeTheme?.enemyAnim || 'slug_walk';
      enemy.play(animation, true);
      if (boss) enemy.anims.stop();
      enemy.setScale(1.5);
      if (animation === 'yeti_walk') {
        enemy.body.setSize(26, 28).setOffset(4, 5);
      } else {
        enemy.body.setSize(24, 25).setOffset(14, 18);
      }
    } else if (texture === 'dyn_enemy' || texture === 'dyn_boss') {
      enemy.setScale(Math.min(50 / enemy.height, 76 / enemy.width));
      enemy.body.setSize(enemy.width, enemy.height).setOffset(0, 0);
    } else {
      enemy.setFrame(5).setTint(0xff0000);
      enemy.body.setSize(20, 42).setOffset(6, 6);
    }
    if (boss && texture==='dyn_boss' && this.scene.catalogWorldPreview && this.scene.gameConfig.assetMeta.nativeCastPreview?.sameArchiveCast) {
      fitCatalogActor(enemy,this.scene.gameConfig.assetMeta.slots.boss.frames,100,false);
      enemy.setDepth(3);
      return enemy;
    }
    if (boss) {
      enemy.setScale(Math.min((this.scene.coherentWorld?86:73) / enemy.height, (this.scene.coherentWorld?110:100) / enemy.width)).setDepth(3);
      if(!this.scene.coherentWorld)enemy.setTint(0xe38cff);
      enemy.body.setSize(enemy.width, enemy.height).setOffset(0, 0);
    }
    return enemy;
  }

  spawnEnemiesForPlatforms() {
    if (!this.platforms || this.enemyCount === 0) return;
    let enemiesCreated = 0;
    const maxEnemies = this.enemyCount;
    const stage = this.scene.progress.stage;
    const encounter = planEncounter(maxEnemies, stage, this.encounterRoster);
    const theme = this.scene.activeTheme;

    const enemySpots = [];
    const fallbackSpots = [];

    this.platforms.children.iterate((block) => {
      if (!block?.body || block.campaignExit) return;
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
      if (block.x < spawnX + (this.encounterRoster ? 190 : 120)) return;
      // Under the left cluster on the level's first screen…
      if (corner.left && block.body.right < corner.left) return;
      // …or under the right cluster on its last.
      if (corner.right && block.body.left > this.worldWidth - corner.right) return;

      const role = encounter[enemiesCreated];
      const enemy = this.makeEnemy(false, role);
      const { top, left, right } = block.body;
      const support = { top: Math.min(top, this.scene.floor.body.top), left, right };
      enemy.patrolLane = placeEnemy(enemy, support, this.solidBodies, block.x);
      if (!enemy.patrolLane) {
        enemy.destroy();
        return;
      }
      enemy.patrolSpeed = 50 + (stage - 1) * 10;
      if (role) {
        this.enemyCombat.arm(enemy, role, enemiesCreated);
        enemy.patrolDirection = 1;
      }
      enemy.setVelocityX(enemy.patrolSpeed);
      enemy.setBounceX(1);
      enemiesCreated++;
    };

    enemySpots.forEach(spawnOnBlock);
    fallbackSpots.forEach(spawnOnBlock);
  }

  cleanup() {
    this.weaponTimer?.remove(false);this.weaponTimer=null;
    this.platformLips?.destroy();
    this.platformLips = null;
    this.terrain?.destroy();
    this.terrain = null;
    this.enemyCombat?.destroy();
    this.enemyCombat = null;
    this.meleePlayback?.destroy();
    this.meleePlayback = null;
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
