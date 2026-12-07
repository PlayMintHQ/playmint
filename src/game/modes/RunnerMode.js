import Phaser from 'phaser';
import BaseMode from './BaseMode';
import Projectile from '../objects/Projectile';
import {activeProjectilePower,weaponMuzzle,launchWeaponProjectile,projectileImpactFx} from '../combat/weaponProfiles.js';
import { readTerrain } from './terrainPlan';
import {runnerSpawnPosition} from './genreQuality.js';
import { RunnerTerrain } from './TerrainGeometry';
import { createLevelMarker } from './levelMarker';
import { normalizeRunnerPacing } from '../../game/promptUtils';
import {
  RUNNER_GRAVITY,
  RUNNER_JUMP_FORCE,
  RUNNER_OBSTACLE_DELAY_MS,
  RUNNER_SPEED,
  runnerAirtimeMs,
  runnerMinObstacleInterval,
  runnerMinObstacleLead,
  runnerObstacleWarningS
} from '../../gameConfig';

// Hard backstop for the spawn guard: an obstacle is never born closer than this
// many seconds of travel ahead of the player, whatever the speed, screen size or
// jump physics. The physics-derived warning window is the real constraint; this
// just makes "never spawn on the player" true unconditionally.
const OBSTACLE_CLEARANCE_S = 0.25;

// Runway delay before the FIRST obstacle is born in a new run.
// Gives the player nearly 3 seconds of clear running space to see their character,
// react to the environment, and position their fingers on the Jump button.
const FIRST_OBSTACLE_DELAY_MS = 2800;

// Scroll speed (px/s) at which the run cycle plays at its authored frame rate.
const RUN_CADENCE_REF = 480;

export default class RunnerMode extends BaseMode {
  init() {
    const theme = this.scene.activeTheme || {};
    // Prioritize gameConfig (prompt modifiers) -> theme defaults -> hardcoded fallback
    this.baseSpeed = this.scene.gameConfig.runSpeed || theme.moveSpeed || 350;
    if(this.scene.gameConfig.assetMeta?.previewRecovery==='winter-runner')this.baseSpeed=Math.min(this.baseSpeed,Math.max(180,(this.scene.scale.width-(this.scene.player?.x??80)-30)/1.15));
    this.runSpeed = this.baseSpeed;
    this.obstacles = null;
    this.obstacleTimer = null;
    this.coins = null;
    this.powerShots=null;this.powerReadyAt=0;
    // Airborne/grounded edge detection, for landing feedback. `lastVy` is the
    // previous frame's vertical velocity: a grounded edge only counts as a
    // landing when the player was actually FALLING — `touching.down` can
    // flicker on a resting body and must never spawn dust or a squash.
    this.wasGrounded = true;
    this.lastVy = 0;
    this.lastLandingAt = 0;
    // One console note per run, not per clamp. `init()` runs again on every
    // scene.restart(), so a retry gets to report its own config.
    this.timingWarned = false;
    this._spawnedAny = false;
    this.distance = 0;
    this.nextObstacleDistance=0;this.nextPickupDistance=0;this.lastObstacleWorld=-Infinity;this.lastPickupWorld=-Infinity;this.rewardOrdinal=0;this.obstacleOrdinal=0;
    this.finishDistance = this.scene.progress.levels ? 4200 + (this.scene.progress.stage - 1) * 1200 : null;
  }

  create() {
    const theme = this.scene.activeTheme || {};
    this.scene.player.setGravityY(this.scene.gameConfig.gravity || (theme.gravity || 1800));
    this.scene.playPlayerAnim('run');

    this.obstacles = this.scene.physics.add.group();
    if(this.scene.gameConfig.projectilePowersEnabled===true){
      this.powerShots=this.scene.physics.add.group({classType:Projectile,maxSize:6,runChildUpdate:true});
      this.scene.physics.add.overlap(this.powerShots,this.obstacles,(shot,obstacle)=>{
        if(!shot.active||!obstacle.active||!this._collisionsEnabled||this.scene.isGameOver||this.scene.isGamePaused||shot._powerHits?.has(obstacle))return;
        shot._powerHits?.add(obstacle);projectileImpactFx(this.scene,shot);
        // Runner powers clear individual obstacles, never terrain gaps.
        obstacle.destroy();if(--shot._powerRemaining<=0)shot.deactivate();
      });
    }
    // Ensure the minimum visible gap fits the real jump budget, even for a wide sprite.
    const cfg=this.scene.gameConfig,p=this.scene.player;
    const box=cfg.assetMeta?.slots?.player?.frames?.idleBox;
    this.runnerVisualWidth=box?Math.max(p.body.width,(box.right-box.left)*Math.abs(p.scaleX)):Math.max(p.body.width,p.displayWidth||0);
    const minGap=Math.max(70,this.runnerVisualWidth*1.25,p.body.width*1.6);
    const gravity=cfg.gravity||RUNNER_GRAVITY;
    const needed=Math.ceil((minGap+p.body.width+18)*gravity/(2*.82*Math.max(1,this.baseSpeed)));
    cfg.jumpForce=Math.max(cfg.jumpForce||RUNNER_JUMP_FORCE,needed);
    const terrain = readTerrain(cfg);
    if (terrain) {
      this.scene.useSegmentedGround();
      this.terrain = new RunnerTerrain(this, terrain.kind, this.scene.groundArt);
      this.terrain.update();
      this.scene.physics.add.collider(this.scene.player, this.terrain.field.group);
    }

    // Paced by a timer. Obstacles are NOT spawned while the screen transition
    // is running (fading from ScreenZero) to ensure the player isn't hit while
    // the game is still obscured or fading in.
    const isTransitioning = typeof window !== 'undefined' && window.__GAME_IS_TRANSITIONING;
    this._collisionsEnabled = !isTransitioning;

    if (isTransitioning) {
      this._transitionListener = () => {
        // Clear any stray obstacles that might have drifted during transition
        if (this.obstacles && this.obstacles.children) {
          try {
            this.obstacles.getChildren().slice().forEach(obs => {
              if (obs && obs.x < (this.scene.player?.x || 150) + 300) {
                obs.destroy();
              }
            });
          } catch { /* a destroyed child mid-iteration is harmless */ }
        }
        this._collisionsEnabled = true;
        // Start obstacle pacing with a generous runway once game becomes visible
        this.nextObstacleDistance=this.distance+this.runSpeed*.75;
        this.nextPickupDistance=this.distance;
      };
      window.addEventListener('transition-complete', this._transitionListener);
    } else {
      // Normal start (retry, direct URL, or preset)
      this.nextObstacleDistance=this.distance+this.runSpeed*.75;
      this.nextPickupDistance=this.distance;
    }

    this.scene.physics.add.collider(this.obstacles, this.terrain?.field.group || this.scene.floor);
    // Grace lives in the PROCESS callback: returning false there skips both the
    // callback and the separation. A grace check inside the collide callback still
    // let Arcade shove the player and leave a drifting velocity behind.
    this.scene.physics.add.collider(this.scene.player, this.obstacles, (player, obstacle) => {
      this.scene.hitObstacle(player, obstacle);
    }, (_player, obstacle) => {
      if (!this._collisionsEnabled || this.scene.time.now - (this.scene._createTime || 0) < 1500) return false;
      // Consume the shield before Arcade separation can push the runner off
      // the ground or into the next obstacle during an absorbed collision.
      if (this.scene.loot?.absorb()) {
        obstacle.destroy();
        return false;
      }
      return true;
    }, this);

    // Coin pickups: spawned in an arc over obstacles (see spawnCoinArc), collected
    // on overlap for score. Same pattern as PlatformerMode's collectibles.
    this.coins = this.scene.physics.add.group();
    this.scene.physics.add.overlap(this.scene.player, this.coins, (player, coin) => {
      if (!coin || !coin.active) return;
      const base = this.scene.gameConfig.coinValue ?? 25;
      const value = this.scene.loot?.score(base) ?? base;
      // Read the position before destroying — the burst needs to spawn where the
      // coin was, not where the (fixed-position) player is.
      this.scene.fx?.pickup(coin.x, coin.y, value);
      coin.destroy();
      this.scene.score += value;
      window.dispatchEvent(new CustomEvent('update-score', { detail: this.scene.score }));
    }, null, this);

    this.gameInputListener = (e) => {
      if (!e.detail) return;
      const { action, state } = e.detail;
      const isDown = state === 'down';

      if (action === 'jump' && isDown) {
        this.jump();
      }else if(action==='shoot'&&isDown)this.firePower();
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

  /**
   * Milliseconds until the next obstacle.
   *
   * `config.obstacleDelay` is a real interval in milliseconds — it is the value
   * the tuning table (`promptUtils.js`, whose runner rows are all at or above
   * their own airtime floor), the Creator Panel slider (400-2500) and the AI
   * editor's whitelist all mean by it.
   *
   * An earlier revision divided it by the run speed to "re-derive" a distance
   * budget. That was wrong twice over: it returned SECONDS into a millisecond
   * timer, and the 320ms floor then swallowed the result, so EVERY config
   * spawned an obstacle every 320ms — a 112px gap at 350px/s against a 833ms
   * jump, i.e. unsurvivable, with the config's difficulty knobs all dead.
   *
   * The interval is then floored at the run's own minimum jumpable interval
   * (`runnerMinObstacleInterval`): the player has no double jump, so anything
   * shorter than one airtime plus a landing window means the next obstacle
   * arrives mid-air and the level is physically unwinnable rather than hard.
   * The floor is applied AFTER the speed curve, which shortens the interval as
   * the run accelerates and would otherwise walk back under it late in a run.
   */
  nextObstacleDelay() {
    const gapMs = this.scene.gameConfig.obstacleDelay || RUNNER_OBSTACLE_DELAY_MS;
    const speed = Math.max(this.runSpeed || 1, 1);
    const speedFactor = Phaser.Math.Clamp(speed / (this.baseSpeed || speed), 0.5, 2.5);
    const stageFactor = 1 - (this.scene.progress.stage - 1) * 0.08;
    const curveMs = Phaser.Math.Clamp(gapMs * stageFactor * (1 - (speedFactor - 1) * 0.12), 320, 2600);
    const minMs = runnerMinObstacleInterval(this.runnerPhysics());
    if (minMs > curveMs) {
      this.logTimingClamp(
        `obstacle interval ${Math.round(curveMs)}ms -> ${Math.round(minMs)}ms`,
        `an interval under one jump's airtime (${Math.round(runnerAirtimeMs(this.runnerPhysics()))}ms) leaves no room to land and re-jump`
      );
    }
    return Math.max(curveMs, minMs);
  }

  /** The jump physics the pacing budget is measured against. */
  runnerPhysics(extra = {}) {
    const cfg = this.scene.gameConfig;
    return {
      jumpForce: cfg.jumpForce,
      gravity: cfg.gravity,
      runSpeed: this.runSpeed || this.baseSpeed,
      ...extra
    };
  }

  /** One-time console note when a clamp overrides a config value, so an impossible config is visible instead of silently rewritten. */
  logTimingClamp(detail, why) {
    if (this.timingWarned) return;
    this.timingWarned = true;
    console.info(`[RUNNER] Obstacle pacing clamped to a playable level — ${detail} (${why}).`);
  }

  /**
   * Where the next obstacle is born.
   *
   * The right edge of the viewport is the natural spawn point — it keeps
   * obstacles from popping into existence in view — and in runner mode that is
   * also a FIXED world x, because the camera's `scrollX` is pinned at 0 (the
   * world scrolls past a stationary player; `virtualScrollX` is parallax-only).
   *
   * A fixed spawn x therefore hands the player a warning of
   * `(spawnX - viewportWidth) / runSpeed` seconds, and that shrinks as the
   * screen narrows — a phone got ~0.7s to react to the first obstacle of the
   * run, wide desktop screens got 3-4s. So the spawn is additionally pushed
   * off-screen by the distance needed to give a full warning window at the
   * current speed (`runnerMinObstacleLead`), plus a small backstop so an
   * obstacle can never be born on top of the player at all.
   *
   * Applied to EVERY spawn, not just the first: the stream is born at a fixed x
   * while the run speed ramps, so a first-spawn-only guard would let a later
   * obstacle inherit the old margin. The floors are lower bounds only, so they
   * can never bring two obstacles closer than the spawn interval already
   * spaces them.
   */
  nextSpawnX() {
    const camera = this.scene.cameras.main;
    const speed = Math.max(this.runSpeed || 1, 1);
    const edge = camera.scrollX + camera.width + 16;
    const player = this.scene.player;
    const playerX = player ? player.x : edge;

    // Born just off the right edge, but only once it is far enough out that
    // crossing into view leaves a full warning window. This is the normal path
    // at every speed, so it is deliberately NOT logged as a clamp.
    const withWarning = edge + runnerMinObstacleLead(this.runnerPhysics());
    // Backstop: never inside the player, whatever the speed or screen size.
    // Only reachable when the viewport is so narrow that the warning lead would
    // land the obstacle on top of the player — that IS a clamp worth reporting.
    const clearOfPlayer = playerX + speed * OBSTACLE_CLEARANCE_S;

    if (clearOfPlayer > withWarning) {
      this.logTimingClamp(
        `spawn pushed ${Math.round(clearOfPlayer - edge)}px past the screen edge`,
        `a ${Math.round(camera.width)}px viewport at ${Math.round(speed)}px/s only leaves ${((edge - playerX) / speed).toFixed(2)}s of warning, under the ${runnerObstacleWarningS(this.runnerPhysics()).toFixed(2)}s a jump needs`
      );
    }
    return Math.max(withWarning, clearOfPlayer);
  }

  /** (Re)arms the single pending obstacle-spawn timer. */
  armObstacleTimer(customDelay = null) {
    if (this.finishMarker) return;
    // Re-arming (a live slider tweak) must not un-pause a timer the pause path froze.
    const wasPaused = !!this.obstacleTimer?.paused;
    if (this.obstacleTimer) this.obstacleTimer.remove();
    this.obstacleTimer = this.scene.time.addEvent({
      delay: customDelay ?? this.nextObstacleDelay(),
      paused: wasPaused,
      callback: () => {
        this.spawnObstacle();
        // One-shot re-arm, never `loop: true`: the delay has to be recomputed
        // from the speed at the moment of the spawn.
        if (!this.scene.isGameOver) this.armObstacleTimer();
      },
      callbackScope: this
    });
  }

  // Schedule against world distance, independently of timers and treasure.
  updateRouteContent(){
    if(!this._collisionsEnabled||this.finishMarker||this.scene.stageComplete)return;
    if(this.distance>=this.nextObstacleDistance){
      const spawned=this.spawnObstacle();
      this.nextObstacleDistance=this.distance+(spawned?this.runSpeed*this.nextObstacleDelay()/1000:Math.max(30,this.runSpeed*.16));
    }
    if(this.distance>=this.nextPickupDistance){
      const x=this.safeRouteX(this.nextSpawnX(),false);
      if(x!==null){
        this.lastPickupWorld=x-this.scene.player.x+this.distance;
        this.spawnCoinArc(x,true,true);
        this.rewardOrdinal++;
        if(this.rewardOrdinal%3===0&&this.scene.loot){
          const type=this.scene.gameConfig.projectilePowersEnabled?['power_fire','power_ice','power_lightning','shield'][Math.floor(this.rewardOrdinal/3-1)%4]:'shield';
          this.scene.loot.rewardRunner(x+36,this.scene.LOGICAL_FLOOR_Y-Math.max(22,this.scene.player.body.halfHeight),Math.max(this.scene.loot.policy.lifetime,(x-this.scene.player.x)/this.runSpeed*1000+2000),type);
        }
      }
      this.nextPickupDistance=this.distance+this.runSpeed*(x===null?.22:1.55);
    }
  }
  safeRouteX(start,obstacle){
    const p=this.scene.player,offset=this.distance-p.x;
    const last=(obstacle?this.lastObstacleWorld:this.lastPickupWorld)-offset;
    const spacing=obstacle?this.runSpeed*this.nextObstacleDelay()/1000:112;
    const limit=Math.min(start+Math.max(650,this.runSpeed*3),this.finishDistance?this.finishDistance-offset-180:Infinity);
    return runnerSpawnPosition({start,limit,last,spacing,allows:x=>{
      if(!obstacle&&this.obstacles.getChildren().some(o=>o.active&&Math.abs(o.x-x)<112))return false;
      if(obstacle&&this.coins.getChildren().some(o=>o.active&&Math.abs(o.x-x)<96&&o.y>this.scene.LOGICAL_FLOOR_Y-60))return false;
      return !this.terrain||(obstacle?this.terrain.allowsObstacle(x):this.terrain.allowsPickup(x));
    }});
  }
  spawnObstacle() {
    if (this.scene.isGameOver||!this._collisionsEnabled) return false;

    const scale = Phaser.Math.FloatBetween(this.scene.gameConfig.obstacleScaleMin || 0.8, this.scene.gameConfig.obstacleScaleMax || 1.2);
    const spawnX = this.safeRouteX(this.nextSpawnX(),true);
    if(spawnX===null)return false;
    this.lastObstacleWorld=spawnX-this.scene.player.x+this.distance;
    this._spawnedAny = true;

    const useDynObstacle = this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_obstacle');
    const cfg=this.scene.gameConfig;
    const variants=useDynObstacle?Object.entries(cfg.assetMeta?.slots||{}).filter(([k,m])=>k.startsWith('runner_obstacle_')&&m.family===cfg.artFamily&&m.view==='side'&&m.collisionBox&&this.scene.textures.exists(k)).map(([k])=>k):[];
    const textures=useDynObstacle?['dyn_obstacle',...variants] : [this.scene.activeTheme?.obstacleTexture || 'crate'];
    const obstacleTexture=textures[this.obstacleOrdinal++%textures.length];

    // Obtain frame dimensions for proper obstacle scaling normalization
    const textureObj = this.scene.textures.get(obstacleTexture);
    const frame = textureObj?.get(0);
    const frameWidth = frame ? frame.width : 64;
    const frameHeight = frame ? frame.height : 64;

    const targetSize = Math.max(54,Math.min(76,this.runnerVisualWidth*.85||64));
    const normalizedScaleX = targetSize / Math.max(frameWidth,frameHeight) * scale;
    const normalizedScaleY = normalizedScaleX;

    // Center origin and adjust position based on scaled height so it sits on the ground
    const obstacle = this.scene.add.sprite(spawnX, this.scene.LOGICAL_FLOOR_Y - frameHeight*normalizedScaleY/2, obstacleTexture);
    obstacle.setScale(normalizedScaleX, normalizedScaleY);
    this.scene.physics.add.existing(obstacle);
    this.obstacles.add(obstacle);

    if (this.scene.gameConfig.dynamicAssetUrls) {
      const b=cfg.assetMeta?.slots?.[obstacleTexture==='dyn_obstacle'?'obstacle':obstacleTexture]?.collisionBox;
      if(b&&[b.x,b.y,b.w,b.h].every(Number.isFinite)&&b.x>=0&&b.y>=0&&b.w>0&&b.h>0&&b.x+b.w<=frameWidth&&b.y+b.h<=frameHeight){obstacle.body.setSize(b.w,b.h,false).setOffset(b.x,b.y);}
      else{obstacle.body.setSize(obstacle.width, obstacle.height);obstacle.body.setOffset(0, 0);}
    }

    const theme = this.scene.activeTheme || {};
    obstacle.body.setGravityY(this.scene.gameConfig.gravity || (theme.gravity || 1800));
    obstacle.body.setVelocityX(-this.runSpeed);

    this.spawnCoinArc(spawnX,true);
    if (this.scene.loot) this.spawnLootArc(spawnX, targetSize * scale);
    return true;
  }

  // A 3-coin arc traced over the obstacle so collecting rewards the jump the
  // obstacle forces anyway. Piggybacks on the obstacle spawn — no second timer,
  // so pause handling (which reaches into obstacleTimer by name) needs no changes
  // and physics.pause() freezes coins like everything else.
  spawnCoinArc(obstacleX,guaranteed=false,ground=false) {
    if (!this.coins || (!guaranteed&&Math.random() > 0.7)) return; // ~70% of obstacles carry coins
    const useDyn = this.scene.gameConfig.dynamicAssetUrls && this.scene.textures.exists('dyn_collectible');
    const textureKey = useDyn ? 'dyn_collectible' : 'coin';
    const frame = this.scene.textures.get(textureKey)?.get(0);
    // Max-dimension normalization: generated art is cropped to content and can be
    // any aspect; the static coin.svg is square. Target ~28px either way.
    const coinScale = 28 / Math.max(frame?.width || 28, frame?.height || 28);
    const floorY = this.scene.LOGICAL_FLOOR_Y;
    const {jumpForce=RUNNER_JUMP_FORCE,gravity=RUNNER_GRAVITY}=this.scene.gameConfig;
    const apex=jumpForce*jumpForce/(2*gravity),half=this.scene.player.body.halfHeight;
    const lift=Math.min(half+apex*.64,115),peak=Math.min(half+apex*.80,155);
    const positions=ground?[[-34,-half],[0,-half],[34,-half]]:[[-52,-lift],[0,-peak],[52,-lift]];
    positions.forEach(([dx, dy]) => {
      const coin = this.coins.create(obstacleX + dx, floorY + dy, textureKey);
      coin.setScale(coinScale);
      coin.body.setAllowGravity(false);
      coin.body.setVelocityX(-this.runSpeed);
    });
  }

  spawnLootArc(x, obstacleHeight) {
    const { scene } = this;
    const { jumpForce, gravity } = this.runnerPhysics();
    const apex = jumpForce ** 2 / (2 * gravity);
    const lift = Math.max(80, obstacleHeight + 20);
    if (lift > scene.player.body.halfHeight + apex * 0.78) return;
    const y = (this.terrain?.field.bodies()[0]?.top ?? scene.LOGICAL_FLOOR_Y) - lift;
    // The obstacle scheduler already excludes the entire approach and landing
    // window around a terrain gap. Keep this optional arc in that same lane.
    const extra = scene.loot.rewardRunner(x, y, Math.max(scene.loot.policy.lifetime,
      (x - scene.player.x) / this.runSpeed * 1000 + 1000));
    extra?.body.setVelocityX(-this.runSpeed);
  }

  firePower(){
    const scene=this.scene,player=scene.player;
    if(!this.powerShots||!this._collisionsEnabled||scene.isGameOver||scene.isGamePaused||scene.stageComplete||!player?.body?.enable||scene.time.now<this.powerReadyAt)return;
    const p=activeProjectilePower(scene.gameConfig,scene.loot?.state);if(!p)return;
    const aim={x:player.body.center.x+700,y:player.body.center.y};
    const shot=this.powerShots.get();if(launchWeaponProjectile(scene,shot,p,weaponMuzzle(player.body,aim,p),aim))this.powerReadyAt=scene.time.now+400;
  }

  update(time, delta) {
    if (this.scene.isGameOver || this.scene.isGamePaused) return;
    if(this.scene.keyStates?._shootTrigger){this.scene.keyStates._shootTrigger=false;this.firePower();}

    const player = this.scene.player;
    const grounded = player.body.touching.down || player.body.blocked.down;
    if (grounded) {
      if (!this.wasGrounded && this.lastVy > 140 && time - this.lastLandingAt > 120) {
        // Touchdown after a real fall: a squash and a puff of dust, so landings
        // have weight. Velocity-gated + rate-limited (see init).
        this.lastLandingAt = time;
        this.scene.fx?.landing(player.x, player.body.bottom);
        this.scene.fx?.pulse(player, 1.16, 0.84, 90);
      }
      this.scene.playPlayerAnim('run');
      // Cadence follows the ABSOLUTE scroll speed. The cycle is authored at one
      // frame rate for RUN_CADENCE_REF px/s; scaling against the configured
      // speed made a 780 run look like a 480 one (world faster, legs not).
      if (player.anims && player.anims.isPlaying) {
        player.anims.timeScale = Phaser.Math.Clamp(this.runSpeed / RUN_CADENCE_REF, 0.4, 2.6);
      }
    }
    this.wasGrounded = grounded;
    this.lastVy = player.body.velocity.y;

    // Scroll every active terrain body and its actual artwork together.
    if (this._collisionsEnabled) this.distance += this.runSpeed * delta / 1000;
    if (this.terrain) {
      const cause = this.terrain.update();
      if (cause && this._collisionsEnabled) {
        this.scene.hitObstacle(player, null, cause);
        return;
      }
    } else if (this.scene.floorSegments) {
      this.scene.floorSegments.forEach((tile) => {
        tile.x -= (this.runSpeed * (delta / 1000));
      });
      const tileWidth = this.scene.floorSegments[0]?.displayWidth || 16;
      this.scene.floorSegments.forEach((tile) => {
        if (tile.x + tileWidth < this.scene.cameras.main.scrollX) {
          const maxX = Math.max(...this.scene.floorSegments.map(seg => seg.x));
          tile.x = maxX + tileWidth;
        }
      });
    } else {
      this.scene.floor.tilePositionX += (this.runSpeed * (delta / 1000)) / this.scene.floor.tileScaleX;
    }

    this.updateRouteContent();
    // Cleanup off-screen obstacles
    if (this.obstacles && this.obstacles.children) {
      this.obstacles.children.iterate((obstacle) => {
        if (obstacle && obstacle.x < -50) {
          obstacle.destroy();
        }
      });
    }

    // Cleanup off-screen (missed) coins
    if (this.coins && this.coins.children) {
      this.coins.children.iterate((coin) => {
        if (coin && coin.x < -50) {
          coin.destroy();
        }
      });
    }

    // Progressive speed
    this.runSpeed += (this.scene.gameConfig.speedIncrement || 0.05)*Math.min(delta,67)/(1000/60);
    if(this.scene.gameConfig.assetMeta?.previewRecovery==='winter-runner')this.runSpeed=Math.min(this.runSpeed,Math.max(180,(this.scene.scale.width-player.x-30)/1.0));
    if(this.scene.gameConfig.assetMeta?.modeReview==='winter-runner')this.runSpeed=Math.min(this.runSpeed,320);
    for (const obstacle of this.obstacles.getChildren()) if (obstacle.active) obstacle.body?.setVelocityX(-this.runSpeed);
    if (this.scene.loot) {
      for (const coin of this.coins.getChildren()) if (coin.active) this.scene.loot.attract(coin, this.runSpeed);
    } else {
      for (const coin of this.coins.getChildren()) if (coin.active) coin.body?.setVelocityX(-this.runSpeed);
    }
    if (this.finishDistance && this._collisionsEnabled) this.updateFinish(0);
  }

  updateFinish(delta) {
    const { scene } = this;
    this.distance += this.runSpeed * delta / 1000;
    const remaining = this.finishDistance - this.distance;
    const x = scene.player.x + Math.max(0, remaining);
    if (!this.finishMarker && x <= this.nextSpawnX()) {
      this.obstacleTimer?.remove();
      this.obstacleTimer = null;
      this.finishMarker = createLevelMarker(scene, x, scene.floor.body.top, 'finish');
    }
    if (this.finishMarker) this.finishMarker.x = x;
    if (remaining <= 0) scene.completeStage();
  }

  jump() {
    if (this.scene.isGameOver || this.scene.isGamePaused || this.scene.stageComplete) return;
    
    if (this.scene.player.body.touching.down || this.scene.player.body.blocked.down) {
      this.scene.player.body.setVelocityY(-(this.scene.gameConfig.jumpForce || RUNNER_JUMP_FORCE));
      this.scene.audio?.play('jump');
      this.scene.playPlayerAnim('jump');
      this.scene.fx?.pulse(this.scene.player, 0.86, 1.18, 80); // stretch on takeoff
      this.wasGrounded = false;
    }
  }

  handleResize(gameSize) {
    if (!this.scene || !this.scene.cameras || !this.scene.cameras.main) return;
    const safeWidth = Math.max(1, gameSize.width);
    const safeHeight = Math.max(1, gameSize.height);
    
    if (this.scene.cameraManager) {
      this.scene.cameraManager.handleResize({ width: safeWidth, height: safeHeight });
    }
  }

  onConfigUpdate(newConfig, oldConfig) {
    // Every live tweak — the Creator Panel sliders, the difficulty dial, the AI
    // editor's clamped patch — lands here, so this is where the run's physics
    // get one last plausibility check. Without it a slider combination exists
    // that no amount of pacing can rescue (the AI editor's `jumpForce` floor of
    // 400 under heavy gravity leaves an apex below the tallest obstacle, i.e. a
    // level that cannot be completed at all).
    normalizeRunnerPacing(newConfig);
    // The scene already merged the UNNORMALIZED values into `gameConfig` before
    // calling us, so re-merge: `jump()` reads `gameConfig.jumpForce` at the
    // moment of the jump and must see the raised value, not the one we just
    // replaced. (`this.scene.gameConfig` is a plain merged copy, never frozen.)
    this.scene.gameConfig = { ...this.scene.gameConfig, ...newConfig };

    this.baseSpeed = newConfig.runSpeed || RUNNER_SPEED;
    this.runSpeed = this.baseSpeed;
    this.terrain?.refresh();

    if (this.scene.player && this.scene.player.body) {
      this.scene.player.body.setGravityY(newConfig.gravity || RUNNER_GRAVITY);
    }

    if (this.obstacles && this.obstacles.children) {
      this.obstacles.children.iterate((obstacle) => {
        if (obstacle && obstacle.body) {
          obstacle.body.setGravityY(newConfig.gravity || RUNNER_GRAVITY);
          obstacle.body.setVelocityX(-this.runSpeed);
        }
      });
    }

    if (this.coins && this.coins.children) {
      this.coins.children.iterate((coin) => {
        if (coin && coin.body) coin.body.setVelocityX(-this.runSpeed);
      });
    }

    // runSpeed, the interval budget and the JUMP PHYSICS all feed the pending
    // spawn's delay (the minimum is derived from jumpForce/gravity, so a live
    // gravity or jump tweak can raise the floor the timer has to respect), so
    // any of them re-arms it rather than waiting out an interval computed for
    // the old numbers.
    const pacingInputs = ['obstacleDelay', 'runSpeed', 'jumpForce', 'gravity'];
    // Before the first obstacle the opening runway is still counting down — a
    // tweak must not replace it with a normal-length interval.
    if (this._spawnedAny && pacingInputs.some((key) => oldConfig[key] !== newConfig[key])) {
      // The new config may be playable where the old one was not — let it
      // report its own clamps.
      this.timingWarned = false;
      this.nextObstacleDistance=Math.max(this.distance,this.nextObstacleDistance);
    }
  }

  cleanup() {
    if(this.powerShots?.scene)this.powerShots.clear(true,true);
    this.powerShots=null;
    this.terrain?.field.destroy();
    this.terrain = null;
    if (this._transitionListener) {
      window.removeEventListener('transition-complete', this._transitionListener);
      this._transitionListener = null;
    }
    if (this.obstacleTimer) {
      this.obstacleTimer.remove();
      this.obstacleTimer = null;
    }
    if (this.resizeTimeout) {
      clearTimeout(this.resizeTimeout);
    }
    if (this.resizeListener) {
      this.scene.scale.off('resize', this.resizeListener, this);
    }
    if (this.obstacles && this.obstacles.scene) {
      try { this.obstacles.clear(true, true); } catch { /* scene already torn down */ }
    }
    if (this.coins && this.coins.scene) {
      try { this.coins.clear(true, true); } catch { /* scene already torn down */ }
    }
    if (this.gameInputListener) {
      window.removeEventListener('game-input', this.gameInputListener);
      this.gameInputListener = null;
    }
  }
}

