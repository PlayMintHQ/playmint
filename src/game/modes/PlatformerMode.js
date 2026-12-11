import { GEMINI_ART_POLICY } from '../advanced/geminiArt.js';
import { fitQuestLandings, heroHeight } from '../visualQuality/worldScale.js';
import { fitGeminiShot } from '../visualQuality/projectileArt.js';
import { fitGeminiActor } from '../visualQuality/actorReadability.js';
import {fitAdvancedPickup,pickupSize} from '../loot/pickupSize.js';
import QuestEnemyCombat from './QuestEnemyCombat.js';
import {BossMotion,bossMotionTexture} from '../bosses/motion.js';
import {applyEnemyEdit} from '../advanced/actorEdits.js';
import { createLevelMarker } from './levelMarker.js';
import { bossProfile } from '../progression.js';
import { bossNotice,bossTuning } from '../bosses/profile.js';
import ContextBossCombat,{compatibleBossTexture} from '../bosses/Combat.js';
import {findSurfaceLane,placeEnemy,visibleBounds} from './platformerPlacement.js';
import {segmentClear} from './arenaNav';
import {combatItems} from '../loot/combatDrops.js';
import Phaser from 'phaser';
import BaseMode from './BaseMode';
import Projectile from '../objects/Projectile';
import MeleeAttack from '../objects/MeleeAttack';
import { getCornerMargins } from '../uiZones';
import { healthLimit, questAttackStep, planQuestRewards } from '../gameDirector.js';
import { lootSkin, pickupTexture } from '../loot/art.js';
import { ACTION_PLATFORM_TILE_W, ACTION_PLATFORM_TILE_H, ACTION_WALK_SPEED_DEFAULT, questProjectilesEnabled } from '../../gameConfig';

const guardianPhases={approach:'move',windup:'prepare',charge:'attack',recover:'recover'};

export default class PlatformerMode extends BaseMode {
  init() {
    const theme = this.scene.activeTheme || {};
    // Prioritize gameConfig (prompt modifiers) -> theme defaults -> hardcoded fallback
    this.moveSpeed = this.scene.gameConfig.actionWalkSpeed || ACTION_WALK_SPEED_DEFAULT;
    this.jumpForce = this.scene.gameConfig.actionJumpHeight || theme.jumpForce || 600;
    this.gravity = this.scene.gameConfig.actionGravity || theme.gravity || 1500;
    
    // Feature hooks for future combat implementation
    this.enemyCount = this.scene.gameConfig.actionEnemyCount ?? 5;
    this.projectilesEnabled = questProjectilesEnabled(this.scene.gameConfig);
    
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
    this.boss=null;this.contextBoss=null;this.exitMarker=null;
    this.collectibles = null;
    this.progressMilestones = new Set();
    this.powerSwordUntil=0;
    this.burning=new Map();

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
      allowGravity: false,
      maxSize: 10,
      runChildUpdate: true
    });
    this.meleeAttacks = this.scene.physics.add.group({
      classType: MeleeAttack,
      allowGravity: false,
      maxSize: 5,
      runChildUpdate: false
    });

    this.buildLevel1(height);
    const cfg=this.scene.gameConfig;
    this.questCombat=cfg.visualProfile==='advanced' && cfg.assetMeta?.advancedWorld ? new QuestEnemyCombat(this) : null;

    this.spawnEnemiesForPlatforms();
    
    // Enable collision
    this.scene.physics.add.collider(this.scene.player, this.platforms);
    this.scene.physics.add.collider(this.enemies, this.platforms,undefined,(enemy,platform)=>{
      if(enemy!==this.boss || !this.bossJumpTarget)return true;
      return Math.abs(platform.body.top-this.bossJumpTarget.y)<4 && enemy.body.velocity.y>=0 && enemy.body.prev.y+enemy.body.height<=platform.body.top+5;
    });
    this.scene.physics.add.collider(this.enemies, this.scene.floor);
    this.scene.physics.add.collider(this.projectiles, this.platforms, (proj) => {
      this.scene.fx?.projectileImpact(proj.x, proj.y);
      if (proj.deactivate) proj.deactivate();
    });

    this.scene.physics.add.overlap(this.scene.player, this.collectibles, (player, collectible) => {
      if (!collectible || !collectible.active) return;
      if(this.scene.isGameOver || this.scene.isGamePaused)return;
      const type=collectible.rewardType;
      if(type==='heart' && this.scene.combatHealth?.hearts>=this.scene.combatHealth?.max)return;
      if(type==='heart')this.scene.healPlayer();
      if(type==='shield')this.scene.shieldPlayer();
      if(type==='melee') {
        // A pre-placed strength bonus can share a platform with a dropped
        // elemental blade. Preserve the blade the player just collected.
        const equipped=this.scene.loot?.state.weapon;
        if (this.scene.loot && (!equipped || equipped==='melee')) this.scene.loot.equip('melee');
        else this.powerSwordUntil=this.scene.time.now+15000;
      }
      const value = type==='gem'?100:type?0:(this.scene.gameConfig.coinValue ?? 25);
      this.scene.fx?.pickup(collectible.x, collectible.y, value);
      if(type)this.scene.fx?.popText(collectible.x,collectible.y-25,({heart:'+1 heart',shield:'Shield',melee:'Melee boost · 15s',gem:'+100 bonus'})[type],'#adffda');
      this.awardScore(value);
      collectible.destroy();
    });
    
    // Player hits enemy -> Game Over (if not attacking)
    this.scene.physics.add.overlap(this.scene.player, this.enemies, this.handlePlayerEnemyCollision, null, this);

    // Projectile hits enemy -> Kill Enemy
    this.scene.physics.add.overlap(this.projectiles, this.enemies, (proj, enemy) => {
      this.scene.fx?.projectileImpact(proj.x, proj.y);
      if (proj.deactivate) proj.deactivate();
      this.damageEnemy(enemy);
    });

    // Melee hits enemy -> Kill Enemy (only once per swing via hasHit flag)
    this.scene.physics.add.overlap(this.meleeAttacks, this.enemies, (atk, enemy) => {
      if (!atk.hasHit) {
        atk.hasHit = true;
        this.hitWithBlade(enemy,atk);
      }
    });

    // Player reaches Win Zone
    if (this.winZone) {
      this.scene.physics.add.overlap(this.scene.player, this.winZone, () => {
        this.reachExit();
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
    const sourceLayout = this.scene.gameConfig.layoutArray || (isSmallWorld ? [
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
    const collectibleTexture = useDynCollectible
      ? 'dyn_collectible'
      : (this.scene.activeTheme?.collectibleTexture || 'coin');

    // Retrieve dimensions of the platform texture frame for correct dynamic repeating tile scale
    const textureObj = this.scene.textures.get(themePlatformTexture);
    const frame = textureObj?.get(0);
    const frameWidth = frame ? frame.width : TILE_W;
    const frameHeight = frame ? frame.height : PLATFORM_H;

    const cfg=this.scene.gameConfig;
    const geminiSurface = useDynPlatform && cfg.artPolicy === GEMINI_ART_POLICY;
    if (geminiSurface && !textureObj.has('landing')) {
      const b = visibleBounds(frame);
      textureObj.add('landing', frame.sourceIndex, frame.cutX + b.left, frame.cutY + b.top,
        b.right - b.left, b.bottom - b.top);
    }
    const layout = cfg.artPolicy === GEMINI_ART_POLICY ? fitQuestLandings(sourceLayout, this.worldWidth) : sourceLayout;
    const rewardPlan=planQuestRewards(layout,cfg,TILE_W);
    layout.forEach((p, index) => {
      const platWidth = p.scaleX * TILE_W;

      // The generated frame contains one whole slab, including its two ends.
      // Both renderers use the same world dimensions for the slab and collider.
      let block;
      if (geminiSurface) {
        block = this.scene.add.image(p.x, p.y, themePlatformTexture, 'landing').setDisplaySize(platWidth, PLATFORM_H);
      } else {
        block = this.scene.add.tileSprite(p.x, p.y, platWidth, PLATFORM_H, themePlatformTexture);
        block.tileScaleX = TILE_W / frameWidth;
        block.tileScaleY = PLATFORM_H / frameHeight;
      }

      // Physics: add static body matching the tileSprite dimensions
      this.scene.physics.add.existing(block, true);
      this.platforms.add(block);

      // Store edges for patrol logic
      block.leftEdge = p.x - (platWidth / 2);
      block.rightEdge = p.x + (platWidth / 2);
      
      if (p.hasEnemy && maxEnemies > 0) {
        block.hasEnemySpot = true;
      }

      if (!(cfg.visualProfile==='advanced' && index===layout.length-1) && !p.hasEnemy && index % 2 === 0 && !rewardPlan.some(r=>r.index===index)) {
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
        fitAdvancedPickup(collectible,'coin');
        collectible.body.setAllowGravity(false);
      }

      for(const r of rewardPlan.filter(r=>r.index===index)) {
        const texture=pickupTexture(this.scene,lootSkin(cfg),r.type);
        const pickup=this.collectibles.create(p.x+r.offset,p.y-80,texture);
        pickup.rewardType=r.type;
        const frame=this.scene.textures.get(texture)?.get(0);
        pickup.setScale(32/Math.max(frame?.width||32,frame?.height||32));
        fitAdvancedPickup(pickup,'bonus');
        pickup.body.setAllowGravity(false);
        this.scene.tweens.add({targets:pickup,alpha:cfg.visualProfile==='advanced' ? .92 : .72,duration:650,yoyo:true,repeat:-1});
        pickup.once('destroy',()=>this.scene.tweens.killTweensOf(pickup));
      }
      // Add win zone on the last block
      if (index === layout.length - 1) {
        this.winZone = this.scene.physics.add.sprite(p.x, p.y - 100, '__WHITE').setVisible(false);
        this.winZone.body.setAllowGravity(false);
        this.winZone.body.setSize(100, 200);
        this.exitPlatform=block;
        const pgr=this.scene.progress;
        this.exitMarker=createLevelMarker(this.scene,p.x,block.body.top,pgr.bossEnabled&&pgr.stage===pgr.levels?'boss':'exit');
      }
    });
  }

  reachExit(){
    const scene=this.scene,p=scene.progress;if(scene.stageComplete||scene.isGameOver||this.boss)return;
    if(p.levels&&this.enemies.getChildren().some(e=>e.active&&!e._dying)){
      if(scene.time.now>(this.exitHintAt||0)){this.exitHintAt=scene.time.now+1600;scene.fx?.popText(this.winZone.x,this.winZone.y-35,'Defeat remaining enemies','#ffdfac');}return;
    }
    if(!p.bossEnabled||p.stage<p.levels){scene.completeStage();return;}
    const profile=scene.contextualBoss;
    const animated=bossMotionTexture(scene);
    const contextual=compatibleBossTexture(scene,profile) || (profile?.verified && animated);
    const enemyKey=scene.gameConfig.dynamicAssetUrls && scene.textures.exists('dyn_enemy')
      ? 'dyn_enemy' : scene.activeTheme?.enemyTexture || 'dude';
    const key=animated || (contextual ? profile.asset.key : enemyKey);
    const fighter=this.enemies.create(this.winZone.x,scene.floor.body.top-100,key,animated || profile?.simplified?0:undefined);
    if (contextual) {
      if(profile.generated)fighter.setScale(116/fighter.height);
      fighter.body.setSize(profile.collision.width,profile.collision.height,true);
      this.bossTuning=bossTuning(profile,scene.gameConfig.difficulty);
    } else {
      fighter.setScale(86/Math.max(1,fighter.height));
      const original=animated && scene.textures.getFrame(enemyKey);
      const width=original ? 86*original.realWidth/original.realHeight : fighter.width;
      fighter.body.setSize(width,fighter.height,true);
      if (!animated) fighter.setTint(0xe38cff);
      this.bossTuning=bossProfile('platformer',scene.gameConfig.difficulty);
    }
    fitGeminiActor(fighter);
    fighter.health=this.bossTuning.health;fighter.setGravityY(this.gravity).setCollideWorldBounds(true);
    const solids=this.platforms.getChildren().map(b=>b.body);const support=scene.floor.body;
    let lane;
    if(profile?.generated && this.exitPlatform){
      const top=this.exitPlatform.body;
      const playerX=scene.player.body.center.x;
      // Enter the fight on the player's exit ledge when it has room for a chase.
      const candidate=placeEnemy(fighter,top,solids,playerX+(playerX<(top.left+top.right)/2?1:-1)*168);
      if(candidate && Math.abs(candidate.x-playerX)>75 && Math.abs(scene.player.body.bottom-top.top)<90)lane=candidate;
    }
    if(!lane)lane=placeEnemy(fighter,support,solids,Math.max(100,this.winZone.x-220));
    if(!lane)lane=placeEnemy(fighter,this.exitPlatform.body,solids,this.winZone.x+45);
    if(!lane){fighter.destroy();scene.fx?.popText(this.winZone.x,this.winZone.y-35,'Boss arena unavailable','#ffad8b');return;}
    this.boss=fighter;this.bossLane=lane;this.bossPhase='approach';this.bossAt=scene.time.now+1000;
    this.bossMotion=animated ? new BossMotion(fighter) : null;
    if(contextual){this.contextBoss=new ContextBossCombat(scene,fighter,profile,this.bossTuning,{lane,solids:()=>solids,collisionTargets:[this.platforms,scene.floor]});this.contextBoss.motion=this.bossMotion;this.contextBoss.publish();}
    else scene.setBossHealth('Guardian',fighter.health,this.bossTuning.health,bossNotice(profile));
    this.exitMarker?.destroy();scene.audio?.play('waveComplete');
  }
  updateCampaignBoss(time,delta){
    const b=this.boss,s=this.scene;if(!b?.active)return;
    const dir=Math.sign(s.player.x-b.x)||1,dist=Math.abs(s.player.x-b.x),lane=this.bossLane;
    const move=(speed,direction=dir)=>b.setVelocityX(direction*Phaser.Math.Clamp(((direction>0?lane.right-b.x:b.x-lane.left)-3)*8,0,speed));
    if(this.contextBoss?.profile.generated && this.pursueBossElevation(time,delta))return;
    if(this.contextBoss){this.contextBoss.update(delta,(d,range)=>{if(d>range)move(120);else if(d<115&&this.contextBoss.profile.movement==='ground-retreat')move(75,-dir);else b.setVelocityX(0);});
      this.bossMotion?.updateCombat(this.contextBoss,delta);
      return;}
    b.setFlipX((this.bossMotion && ['windup','charge'].includes(this.bossPhase) ? this.bossDirection : dir)<0);
    if(this.bossPhase==='approach'){if(dist>145)move(125);else{b.setVelocityX(0);if(time>=this.bossAt){this.bossPhase='windup';this.bossAt=time+this.bossTuning.windup;this.bossDirection=dir;if(!this.bossMotion)b.setTintFill(0xffce69);s.fx?.popText(b.x,b.y-50,'Charge!','#ffdd99');}}}
    else if(this.bossPhase==='windup'&&time>=this.bossAt){this.bossPhase='charge';this.bossAt=time+400;b.clearTint();b.setVelocityX(this.bossDirection*280);s.audio?.play('melee');}
    else if(this.bossPhase==='charge'&&(time>=this.bossAt||b.x<=lane.left||b.x>=lane.right)){this.bossPhase='recover';this.bossAt=time+this.bossTuning.cooldown;b.setVelocityX(0);}
    else if(this.bossPhase==='recover'&&time>=this.bossAt)this.bossPhase='approach';
    if (this.bossMotion) {
      const phase=guardianPhases[this.bossPhase];
      const duration=phase==='prepare'?this.bossTuning.windup:phase==='attack'?400:this.bossTuning.cooldown;
      this.bossMotion.update(delta,phase,duration-(this.bossAt-time),duration);
    }
  }
  // Jump to the player's support when an exit or an escape route puts them
  // on another level. The boss uses Arcade gravity and lands on the platform.
  pursueBossElevation(time,delta){
    const boss=this.boss,scene=this.scene,player=scene.player,b=boss.body;
    if(this.bossJumpTarget){
      const target=this.bossJumpTarget;
      const dx=target.x-b.center.x;
      boss.setVelocityX(Phaser.Math.Clamp(dx*6,-235,235)).setFlipX(dx<0);
      if(b.velocity.y>=0 && b.blocked.down){
        this.bossLane=target;
        this.contextBoss.lane=target;
        this.bossJumpTarget=null;
      }else if(time>target.deadline){
        this.bossJumpTarget=null;
      }
      this.bossMotion?.update(delta,'move');
      return true;
    }
    if(!b.blocked.down || ['prepare','attack'].includes(this.contextBoss.phase))return false;
    const rise=b.bottom-player.body.bottom;
    if(Math.abs(rise)<65 || rise>350 || Math.abs(b.center.x-player.body.center.x)>260)return false;
    const solids=this.platforms.getChildren().map(p=>p.body);
    const support=[...solids,scene.floor.body].find(p=>Math.abs(p.top-player.body.bottom)<12 &&
      player.body.center.x>=p.left && player.body.center.x<=p.right);
    if(!support)return false;
    const footprint={left:-b.halfWidth,right:b.halfWidth,top:-b.height};
    const lane=findSurfaceLane(support,solids,footprint,player.body.center.x);
    if(!lane)return false;
    const gravity=b.gravity.y+scene.physics.world.gravity.y;
    if(rise<0){
      const edge=player.x>boss.x?this.bossLane.right:this.bossLane.left;
      // Leave the upper platform before trying to land on the floor.
      if(Math.abs(boss.x-edge)>9){boss.setVelocityX(Math.sign(edge-boss.x)*145);this.bossMotion?.update(delta,'move');return true;}
    }
    this.bossJumpTarget={...lane,deadline:time+2400};
    boss.setVelocityY(-Math.sqrt(2*Math.max(300,gravity)*(Math.max(0,rise)+65)));
    return true;
  }
  jump() {
    if (this.scene.isGameOver||this.scene.stageComplete) return;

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
    for (const [enemy,burn] of this.burning) {
      if (!enemy.active) {this.burning.delete(enemy);continue;}
      burn.untilTick -= delta;
      if (burn.untilTick<=0) {
        burn.untilTick+=600;
        if (--burn.ticks===0) this.burning.delete(enemy);
        this.scene.fx?.burst(enemy.x,enemy.body.center.y,{color:combatItems.ember.color,count:5,lifespan:170,speed:70});
        this.damageEnemy(enemy);
        if (this.scene.isGameOver) return;
      }
    }

    const { player } = this.scene;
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

    // Enemy Patrol Logic
    this.updateCampaignBoss(time,delta);
    this.questCombat?.beginFrame();
    this.enemies.children.iterate((enemy) => {
      if (!enemy || !enemy.active || enemy===this.boss) return;
      
      if(this.questCombat){this.questCombat.update(enemy);return;}
      const cfg=this.scene.gameConfig;
      const center=player.body.center, ec=enemy.body.center;
      const close=Math.abs(center.x-ec.x)<=74 && Math.abs(center.y-ec.y)<=58;
      const prior=enemy.attackState||{phase:'patrol',until:0};
      const next=questAttackStep(prior,this.scene.time.now,close,cfg.enemyAttacks!==false);
      enemy.attackState=next;
      if(next.phase==='windup') {
        this.scene.playActorMotion(enemy,'idle');
        enemy.setVelocityX(0);enemy.setFlipX(center.x<ec.x);
        if(prior.phase!=='windup'){enemy.setTint(0xffcb78);this.scene.fx?.pulse(enemy,1.08,.88,170);}
        return;
      }
      if(next.phase==='recover') {
        enemy.setVelocityX(0);
        if(prior.phase==='windup'){
          this.scene.triggerActorMotion(enemy,'attack');
          enemy.clearTint();this.scene.fx?.pulse(enemy,1.22,.92,100);
          this.scene.audio?.play('melee');
          const x=ec.x+(enemy.flipX?-28:28);
          if(!this.scene.gameConfig.artPolicy && this.scene.anims.exists('slash_anim')){
            const swing=this.scene.add.sprite(x,ec.y,'slash_f0').setFlipX(enemy.flipX).setScale(.65).setTint(0xffa66b).setDepth(enemy.depth+1);
            swing.once('animationcomplete',()=>swing.destroy());swing.play('slash_anim');
          }
          this.scene.fx?.burst(x,ec.y,{color:0xffae66,count:5,speed:90,lifespan:150});
          if(next.strike)this.scene.hitObstacle(player,enemy,'hit');
        }
        this.scene.playActorMotion(enemy,'idle');
        return;
      }
      if(prior.phase!=='patrol'){enemy.clearTint();enemy.setVelocityX(enemy.flipX?-50:50);}
      // Face direction of movement
      if (enemy.body.velocity.x > 0) enemy.setFlipX(false);
      else if (enemy.body.velocity.x < 0) enemy.setFlipX(true);
      
      const authored=this.scene.playActorMotion(enemy,Math.abs(enemy.body.velocity.x)>5?'walk':'idle')||this.scene.playActorMotion(enemy,Math.abs(enemy.body.velocity.x)>5?'run':'idle');
      if(!authored && !enemy.anims?.isPlaying && Math.abs(enemy.body.velocity.x)>5 && time>=(enemy.nextStepAt||0)){enemy.nextStepAt=time+360;this.scene.fx?.pulse(enemy,1.04,.96,100);}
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

    if (this.activeSwing?.active) {
      // Moving through a swing is allowed. The pose and its collision face the
      // direction chosen on press and share a clock that stops in the edit menu.
      player.setFlipX(this.activeSwing.left);
      if (player._pmMotionEvent?.action==='attack') player._pmMotionEvent.at=this.scene.time.now-this.activeSwing.elapsed;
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
    const scene=this.scene;
    if (scene.isGameOver || scene.isGamePaused || scene.stageComplete || this.meleeCooldown>0) return;
    const attack=this.meleeAttacks.get();
    if (!attack) return;
    this.meleeCooldown=this.MELEE_COOLDOWN_MS;
    scene.triggerActorMotion(scene.player,'attack');
    scene.audio?.play('melee');
    attack.weapon=scene.loot?.state.weapon;
    attack.damage=attack.weapon==='melee' || scene.time.now<this.powerSwordUntil ? 2 : 1;
    this.activeSwing=attack;
    attack.swingFrom(scene.player);
  }

  hitWithBlade(enemy,attack) {
    if (!enemy.active || enemy._dying) return;
    const origin={x:enemy.body.center.x,y:enemy.body.center.y};
    this.damageEnemy(enemy,attack.damage || 1);
    if (this.scene.isGameOver) return;
    if (attack.weapon==='ember' && enemy.active) {
      const burn=this.burning.get(enemy) || {untilTick:600};
      burn.ticks=2;
      this.burning.set(enemy,burn);
    }
    if (attack.weapon!=='arc') return;
    // The historical lightning power jumps to at most two nearby targets.
    const solids=this.platforms.getChildren().map(block=>block.body);
    const nearby=this.enemies.getChildren().filter(other=>other!==enemy && other.active && !other._dying)
      .map(other=>({other,point:other.body.center,distance:Math.hypot(other.body.center.x-origin.x,other.body.center.y-origin.y)}))
      .filter(({point,distance})=>distance<=150 && segmentClear(origin.x,origin.y,point.x,point.y,solids))
      .sort((a,b)=>a.distance-b.distance).slice(0,2);
    for (const {other,point} of nearby) {
      if (this.scene.isGameOver) break;
      const beam=this.scene.add.graphics().setDepth(6);
      beam.lineStyle(3,combatItems.arc.color,1).beginPath().moveTo(origin.x,origin.y)
        .lineTo((origin.x+point.x)/2,(origin.y+point.y)/2-8).lineTo(point.x,point.y).strokePath();
      this.scene.tweens.add({targets:beam,alpha:0,duration:150,onComplete:()=>beam.destroy()});
      this.damageEnemy(other);
    }
  }

  lootLanding(enemy) {
    const bodies=[this.scene.floor.body,...this.platforms.getChildren().map(block=>block.body)];
    const {center,bottom}=enemy.body;
    const advanced=this.scene.gameConfig.visualProfile==='advanced';
    const radius=advanced?pickupSize(this.scene.gameConfig,'drop')/2:24;
    const foot=advanced?{left:-radius,right:radius,top:-2*radius}:{left:-18,right:18,top:-36};
    const occupied=[...this.collectibles.getChildren(),...this.scene.loot.group.getChildren()].filter(p=>p.active);
    let best=null, nearest=Infinity;
    for (const support of bodies) {
      if (support.top<bottom-12) continue;
      const lane=findSurfaceLane(support,bodies,foot,center.x);
      if (!lane) continue;
      const y=lane.y-radius;
      for (const offset of [0,2*radius+8,-2*radius-8]) {
        const x=Math.max(lane.left,Math.min(lane.right,lane.x+offset));
        const crowded=occupied.some(p=>Math.abs(p.x-x)<2*radius && Math.abs(p.y-y)<65);
        const distance=Math.hypot(x-center.x,lane.y-bottom)+(crowded?96:0);
        if (distance<nearest) {nearest=distance;best={x,y};}
      }
    }
    return best;
  }

  shoot() {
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
      projectile.setTexture(this.scene.textures.exists(textureKey) ? textureKey : 'projectile').setDepth(this.scene.player.depth + 1);
      // Generated textures come content-cropped at arbitrary sizes — normalize to the
      // SVG bolt's on-screen width (~44px); arcade bodies follow the sprite scale
      projectile.setScale(useDynamic ? 44 / projectile.frame.width : 1);

      // Fire from the body center — player.y is the feet on the dynamic path (origin 0.5,1)
      const body = this.scene.player.body;
      const gemini = this.scene.gameConfig.artPolicy === GEMINI_ART_POLICY;
      const muzzleY = gemini ? body.bottom - heroHeight('platformer') * 0.5 : body.center.y;
      projectile.fire(this.scene.player.x + offsetX, muzzleY, isFacingLeft);
      fitGeminiShot(projectile, 'player');
      this.scene.audio?.play('questShot');
    }
  }

  damageEnemy(enemy, damage=1) {
    if (!enemy || !enemy.active || enemy._dying) return;
    enemy.health -= damage;
    if(enemy===this.boss){if(this.contextBoss)this.contextBoss.publish();else this.scene.setBossHealth('Guardian',Math.max(0,enemy.health),this.bossTuning.health,bossNotice(this.scene.contextualBoss));}
    this.awardScore(10);
    
    if (enemy.health <= 0) {
      // Mark dying immediately to prevent double-processing from rapid overlaps
      enemy._dying = true;
      if (this.scene.loot && enemy!==this.boss) this.scene.loot.drop(this.lootLanding(enemy));
      this.burning.delete(enemy);
      if (enemy.body) {
        enemy.body.enable = false;
      }

      // Death burst + score pop. Was eight add.rectangle() objects each given
      // their own arcade body — a real emitter is cheaper and reads better.
      this.scene.fx?.enemyKilled(enemy, 100);
      this.scene.fx?.hitstop(60);
      const wasBoss=enemy===this.boss;if(wasBoss)this.contextBoss?.finish();
      if (enemy.scene) enemy.destroy();

      this.awardScore(100);
      this.updateQuestObjective();
      if(wasBoss)this.scene.winGame();
    } else {
      // Damage flash. The tween this replaces listed no tweened property at all
      // (targets/duration/yoyo only), so it animated nothing and merely served
      // as a 60ms timer — the hit had no visible response whatsoever.
      this.scene.triggerActorMotion(enemy,'hurt');
      this.scene.fx?.enemyHit(enemy);
      enemy.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => {
        // Red is the persistent "damaged" marker, not part of the flash.
        if (enemy.active) {if (this.scene.gameConfig.assetMeta?.advancedWorld) enemy.clearTint();else enemy.setTint(0xff0000);}
      });
    }
  }

  handlePlayerEnemyCollision(player, enemy) {
    if(enemy===this.boss){
      if(this.contextBoss?.profile.generated && !(this.contextBoss.phase==='attack' && this.contextBoss.pattern==='charge'))return;
      this.scene.damagePlayer();if(this.contextBoss?.pattern==='charge'&&this.contextBoss.phase==='attack')this.contextBoss.remaining=0;else if(this.bossPhase==='charge')this.bossAt=this.scene.time.now;}
    // Regular enemy damage happens at the end of the visible attack windup.
  }

  onConfigUpdate(newConfig, oldConfig) {
    if(newConfig.quickExit!==oldConfig.quickExit && this.exitMarker?.active){
      const p=this.scene.progress;
      this.exitMarker.destroy();
      this.exitMarker=createLevelMarker(this.scene,this.exitPlatform.x,this.exitPlatform.body.top,p.bossEnabled && p.stage===p.levels?'boss':'exit');
    }
    this.jumpForce = newConfig.actionJumpHeight || 600;
    this.enemyCount = newConfig.actionEnemyCount ?? 5;
    this.projectilesEnabled = questProjectilesEnabled(newConfig);
    this.moveSpeed = newConfig.actionWalkSpeed || ACTION_WALK_SPEED_DEFAULT;
    
    if (newConfig.actionGravity !== oldConfig.actionGravity) {
      this.gravity = newConfig.actionGravity || 1500;
      if (this.scene.player && this.scene.player.body) {
        this.scene.player.body.setGravityY(this.gravity);
      }
    }
    if (newConfig.actionEnemyCount !== oldConfig.actionEnemyCount || newConfig.enemyHearts !== oldConfig.enemyHearts) {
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
    if (!this.enemies||this.boss) return;
    this.questCombat?.clearShots();
    this.enemies.clear(true, true);
    this.spawnEnemiesForPlatforms();
  }

  updateQuestObjective() {
    this.remainingQuestEnemies=this.enemies.countActive(true);
    this.scene.publishCampaign();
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
      enemy.health = healthLimit(this.scene.gameConfig.enemyHearts,3);
      enemy.attackState={phase:'patrol',until:0};
      enemy.setGravityY(this.gravity);
      
      if (this.scene.gameConfig.dynamicAssetUrls) {
        const textureObj = this.scene.textures.get(enemyTexture);
        const frame = textureObj?.get(0);
        const h = frame ? frame.height : 128;
        // Target a standardized height of 50px
        enemy.setScale(50 / h);
        enemy.body.setSize(enemy.width, enemy.height);
        enemy.body.setOffset(0, 0);
        if(this.questCombat){
          enemy.setFrame(0);
          const bounds=visibleBounds(enemy.frame);
          const w=Math.min(bounds.right-bounds.left,enemy.width*.52);
          // A spider's dorsal crystals and raised front legs do not collide with ceilings.
          const spider=this.scene.gameConfig.assetMeta?.advancedWorld?.brief.enemy==='spider';
          const h=spider?Math.min(enemy.height*.52,bounds.bottom-bounds.top):bounds.bottom-bounds.top;
          enemy.body.setSize(w,h,false);
          enemy.body.setOffset((bounds.left+bounds.right-w)/2,bounds.bottom-h);
        }
      } else if (enemyTexture === 'fox') {
        enemy.setScale(1.5);
        const enemyAnim = theme?.enemyAnim || 'slug_walk';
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
      
      fitGeminiActor(enemy);
      enemy.setVelocityX(50);
      applyEnemyEdit(this.scene,enemy);
      enemy.setBounceX(1);
      enemy.setCollideWorldBounds(true);
      enemy.patrolPlatform = block;
      enemiesCreated++;
    };

    enemySpots.forEach(spawnOnBlock);
    fallbackSpots.forEach(spawnOnBlock);
    this.updateQuestObjective();
  }

  cleanup() {
    this.questCombat?.destroy();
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
