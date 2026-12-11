import {GEMINI_ART_POLICY,approvedGeminiArt,requiredGeminiRoles} from './advanced/geminiArt.js';
import {addComposedScenery} from './assetPipeline/modularPromptWorld.js';
import {preloadBossMotion} from './bosses/motion.js';
import {preloadActorEdits,applyPlayerEdit,applyEnemyEdit,alignEditedFacing} from './advanced/actorEdits.js';
import { usesRooftopArt } from './advanced/rooftop.js';
import { offlineArtPreview } from './advanced/environment.js';
import CombatLoot from './loot/CombatLoot.js';
import {addSceneryStrip,addWorldAtmosphere,setWorldLighting} from './advanced/presentation.js';
import { createRunProgress, stageRandom } from './progression.js';
import { generateProceduralLayout } from './promptUtils.js';
import { planBoss } from './bosses/profile.js';
import { bossLoaderPath } from './bosses/loaderPath.js';
import { applyActorMotion, triggerActorMotion } from './actorMotion.js';
import Phaser from 'phaser';
import { lightActorSheet, fitGeminiActor } from './visualQuality/actorReadability.js';

let sceneBootCount = 0;
import { DEFAULT_CONFIG, questProjectilesEnabled } from '../gameConfig';
import { getTheme } from './themes';
import GameModeManager from './GameModeManager';
import MultiCameraManager from './MultiCameraManager';
import ParallaxGroundSystem from './ParallaxGroundSystem';
import SpriteAlignmentManager from './SpriteAlignmentManager';
import HitFx from './fx/HitFx';
import { buildArenaGround } from './modes/arenaGround';
import { gameAudio } from './audio/index';
import { initialHealth, receiveDamage, adjustHealth, rewardHealth } from './gameDirector.js';
import { selectMusic } from './audio/selection';
import { effectProfile } from './audio/effectProfile.js';


export default class GameManagerScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameManagerScene' });
  }

  createLegacyAnimations(){
    if (!this.anims.exists('run')) {
      this.anims.create({
        key: 'run',
        frames: this.anims.generateFrameNumbers('dude', { start: 5, end: 8 }),
        frameRate: 10,
        repeat: -1
      });
    }

    // Fox animations
    if (!this.anims.exists('fox_run')) {
      this.anims.create({
        key: 'fox_run',
        frames: this.anims.generateFrameNames('fox', { prefix: 'run-', start: 1, end: 8 }),
        frameRate: 12,
        repeat: -1
      });
    }
    if (!this.anims.exists('fox_idle')) {
      this.anims.create({
        key: 'fox_idle',
        frames: this.anims.generateFrameNames('fox', { prefix: 'idle-', start: 1, end: 4 }),
        frameRate: 6,
        repeat: -1
      });
    }
    if (!this.anims.exists('fox_jump')) {
      this.anims.create({
        key: 'fox_jump',
        frames: this.anims.generateFrameNames('fox', { prefix: 'jump-', start: 1, end: 5 }),
        frameRate: 10,
        repeat: 0
      });
    }
    if (!this.anims.exists('star_spin')) {
      try {
        const frames = this.anims.generateFrameNames('fox', { prefix: 'star/star-', start: 1, end: 4 });
        if (frames && frames.length > 0) {
          this.anims.create({
            key: 'star_spin',
            frames: frames,
            frameRate: 8,
            repeat: -1
          });
        }
      } catch (e) {
        console.warn('Could not load star atlas frames, skipping anim creation');
      }
    }
    if (!this.anims.exists('slug_walk')) {
      try {
        let frames = this.anims.generateFrameNames('fox', { prefix: 'slug/slug-', start: 1, end: 2 });
        if (!frames || frames.length === 0) {
          // Fallback to walk frames which are present in the atlas
          frames = this.anims.generateFrameNames('fox', { prefix: 'walk-', start: 1, end: 4 });
        }
        if (frames && frames.length > 0) {
          this.anims.create({
            key: 'slug_walk',
            frames: frames,
            frameRate: 6,
            repeat: -1
          });
        }
      } catch (e) {
        console.warn('Could not load slug atlas frames');
      }
    }
    if (!this.anims.exists('yeti_walk')) {
      try {
        const frames = this.anims.generateFrameNames('fox', { prefix: 'yeti-', start: 1, end: 8 });
        if (frames && frames.length > 0) {
          this.anims.create({
            key: 'yeti_walk',
            frames: frames,
            frameRate: 8,
            repeat: -1
          });
        }
      } catch (e) {
        console.warn('Could not load yeti atlas frames');
      }
    }

    // Melee slash animation — 6 SVG textures cycled as individual frames
    if (!this.anims.exists('slash_anim')) {
      this.anims.create({
        key: 'slash_anim',
        frames: [
          { key: 'slash_f0' },
          { key: 'slash_f1' },
          { key: 'slash_f2' },
          { key: 'slash_f3' },
          { key: 'slash_f4' },
          { key: 'slash_f5' },
        ],
        frameRate: 18,  // ~333 ms total — snappy but readable
        repeat: 0        // play once then fire ANIMATION_COMPLETE
      });
    }

  }

  preload() {
    // Absolute asset root. Every load below is written as 'assets/…' (relative),
    // which resolved against the PAGE path — fine while the app only lived at
    // '/', broken under nested routes like /g/:id (→ /g/assets/…, which the SPA
    // rewrite answers with index.html + 200: a silent decode failure). Phaser
    // skips the path for data:, blob: and http(s) URLs, so dyn_*/cache art is
    // unaffected. Do NOT use <base href> instead: it would retarget App's
    // relative '#config=' replaceState.
    this.load.setPath('/');
    if(this.gameConfig.artPolicy===GEMINI_ART_POLICY)return;
    preloadActorEdits(this);
    preloadBossMotion(this);
    const bossAsset=this.contextualBoss?.asset;
    if(bossAsset&&!this.textures.exists(bossAsset.key))this.load.image(bossAsset.key,bossLoaderPath(bossAsset.url));

    // Configure Phaser loader to handle cross-origin image requests
    this.load.crossOrigin = 'anonymous';

    // Hook loader listeners for rich console debugging and UI synchronization
    this.load.on('loaderror', (fileObj) => {
      const errorMsg = `Phaser Preloader failed to load asset key "${fileObj.key}" from URL: ${fileObj.url}`;
      console.error('[Phaser Preloader Error]', errorMsg);
      // dyn_* failures are recoverable — create() detects the missing textures and
      // downgrades to built-in theme art, so don't raise the fatal error dialog.
      if (!String(fileObj.key).startsWith('dyn_') && !String(fileObj.key).startsWith('context-boss-') && !String(fileObj.url).includes('assets/bosses/')) {
        window.dispatchEvent(new CustomEvent('playmint-error', { detail: { message: errorMsg } }));
      }
    });

    this.load.on('filecomplete', (key, type, data) => {
      console.log(`[Phaser Preloader Success] Successfully loaded asset: "${key}" (${type})`);
      window.dispatchEvent(new CustomEvent('phaser-file-complete', { detail: { key } }));
    });

    this.load.on('complete', () => {
      console.log('[Phaser Preloader Complete] All queued assets loaded.');
      window.dispatchEvent(new CustomEvent('phaser-load-complete'));
    });

    // dynamicAssetUrls is a plain boolean flag now (raw fallback URLs were removed
    // with the Pollinations provider). Configs without preloadedImages — share
    // links, presets — boot on built-in theme art: create() detects the missing
    // dyn_* textures below and nulls the flag.
    if (this.gameConfig?.preloadedImages) {
      console.log('[Phaser Preloader] Dynamic assets already registered via browser preloader. Bypassing loader requests.');
    }

    this.load.spritesheet('dude', 'assets/dude.png', { frameWidth: 32, frameHeight: 48 });
    this.load.atlas('fox', 'assets/atlas/atlas.png', 'assets/atlas/atlas.json');
    this.load.image('crate', 'assets/crate.png');
    this.load.svg('coin', 'assets/coin.svg', { width: 32, height: 32 }); // static collectible fallback
    this.load.image('ground', 'assets/ground.png');
    this.load.svg('projectile', 'assets/shuriken.svg', { width: 48, height: 16 }); // Laser bolt
    // Top-down placeholder figures for Shooter Arena's static/keyless path —
    // authored facing right so rotate-toward-travel (rotation 0 = +x) reads correctly.
    this.load.svg('topdown_player', 'assets/topdown_player.svg', { width: 48, height: 48 });
    this.load.svg('topdown_enemy', 'assets/topdown_enemy.svg', { width: 44, height: 44 });
    this.load.svg('shuriken', 'assets/shuriken.svg', { width: 32, height: 32 });
    this.load.svg('fireball', 'assets/fireball.svg', { width: 32, height: 32 });
    this.load.svg('laser', 'assets/laser.svg', { width: 48, height: 16 });
    // Melee slash animation frames
    if (this.gameConfig.gameType==='platformer' && !this.textures.exists('quest-blades'))
      this.load.spritesheet('quest-blades','assets/advanced/quest-blades.png',{frameWidth:176,frameHeight:142});
    this.load.svg('slash_f0', 'assets/slash_f0.svg', { width: 128, height: 128 });
    this.load.svg('slash_f1', 'assets/slash_f1.svg', { width: 128, height: 128 });
    this.load.svg('slash_f2', 'assets/slash_f2.svg', { width: 128, height: 128 });
    this.load.svg('slash_f3', 'assets/slash_f3.svg', { width: 128, height: 128 });
    this.load.svg('slash_f4', 'assets/slash_f4.svg', { width: 128, height: 128 });
    this.load.svg('slash_f5', 'assets/slash_f5.svg', { width: 128, height: 128 });
    // This complete rooftop already registered its ground, cover, cast and
    // surroundings. The remaining queue is for other built-in scenery.
    if (usesRooftopArt(this.gameConfig)) return;
    this.load.image('stone_tile', 'assets/stone_tile.png');
    this.load.image('lava_ground', 'assets/themes/lava/lava_ground.png');
    this.load.image('lava_tile', 'assets/themes/lava/lava_tile.png');
    this.load.image('ice_tile', 'assets/themes/ice/ice_tile.png');
    this.load.image('bg_default_base', 'assets/themes/forest/bg_far.png');
    this.load.image('bg_lava_base', 'assets/themes/lava/bg.png');
    this.load.image('bg_lava_sky', 'assets/themes/lava/sky.png');
    this.load.image('bg_lava_mountains', 'assets/themes/lava/mountains.png');
    this.load.image('bg_lava_clouds', 'assets/themes/lava/clouds.png');
    this.load.image('bg_ice_sky', 'assets/themes/ice/sky.png');
    this.load.image('bg_ice_mountains', 'assets/themes/ice/mountains.png');
    this.load.image('bg_ice_clouds', 'assets/themes/ice/clouds.png');
    this.load.image('forest_bg_far', 'assets/themes/forest/bg_far.png');
    this.load.image('forest_bg_mid', 'assets/themes/forest/bg_mid.png');
    this.load.image('forest_ground', 'assets/themes/forest/ground_tile.png');
    this.load.image('forest_platform', 'assets/themes/forest/ground_tile.png');
    this.load.image('winter_bg_1', 'assets/themes/winter/bg-1.png');
    this.load.image('winter_bg_2', 'assets/themes/winter/bg-2.png');
    this.load.image('winter_bg_3', 'assets/themes/winter/bg-3.png');
    this.load.image('winter_ground_1', 'assets/themes/winter/winter_ground_1.png');
    this.load.image('pine_snow', 'assets/themes/winter/pine-snow.gif');
    // City theme
    this.load.image('city_ground', 'assets/themes/city/city_tile.png');
    this.load.image('city_tile', 'assets/themes/city/city_tile.png');
    this.load.image('city_bg_far', 'assets/themes/city/bg_far.png');
    this.load.image('city_bg_mid', 'assets/themes/city/bg_mid.png');
    this.load.image('city_bg_near', 'assets/themes/city/bg_near.png');
    // Space theme
    this.load.image('space_ground', 'assets/themes/space/space_floor.png');
    this.load.image('space_tile', 'assets/themes/space/space_tile.png');
    this.load.image('space_bg_stars', 'assets/themes/space/bg_stars.png');
    this.load.image('space_bg_nebula', 'assets/themes/space/bg_nebula.png');
    this.load.image('space_bg_planet', 'assets/themes/space/bg_planet.png');
  }

  init(data) {
    this._bootId = ++sceneBootCount;
    console.log(`[BOOT#${this._bootId}] GameManagerScene.init() — data=${JSON.stringify(data)}`);
    this.gameConfig = {
      ...DEFAULT_CONFIG,
      ...(window.__GAME_LIVE_CONFIG || {}),
      ...data
    };

    if (this.gameConfig.gameType === 'platformer') {
      this.gameConfig.actionProjectileEnabled = questProjectilesEnabled({...window.__GAME_LIVE_CONFIG, ...data, gameType:'platformer'});
    }
    const continuation=this.pendingCampaign;this.pendingCampaign=null;
    this.progress=continuation?.progress||createRunProgress(this.gameConfig);
    this.campaignContinuation=continuation;
    this.stageComplete=false;this.bossVitals=null;this.stageWave=null;
    this.contextualBoss=planBoss(this.gameConfig);
    if(this.gameConfig.gameType==='platformer'&&this.progress.stage>1){const cfg=this.gameConfig;this.gameConfig={...cfg,layoutArray:generateProceduralLayout(cfg.sourcePrompt||'', 'action_quest',cfg.worldWidth||4000,cfg.difficulty||5,{walkSpeed:cfg.actionWalkSpeed,jumpHeight:cfg.actionJumpHeight,gravity:cfg.actionGravity},stageRandom(cfg.layoutSeed||cfg.sourcePrompt||'quest',this.progress.stage))};}
    // Register preloaded HTML images into Phaser's Texture Manager
    const preloaded = this.gameConfig?.preloadedImages;
    if (preloaded) {
      console.log('[Phaser GameManagerScene] Registering preloaded HTML images into Texture Manager:', Object.keys(preloaded));
      
      const textureMap = {
        background_far: 'dyn_bg_far',
        background_mid: 'dyn_bg_mid',
        background_near: 'dyn_bg_near',
        floor: 'dyn_floor',
        platform: 'dyn_platform',
        heavy: 'dyn_heavy', boss: 'dyn_boss',
        player: 'dyn_player',
        enemy: 'dyn_enemy',
        obstacle: 'dyn_obstacle',
        projectile: 'dyn_projectile',
        collectible: 'dyn_collectible',
        hazard: 'dyn_hazard',
        // Arena Kit (shooter): the drop under a void edge and the edge band.
        surround: 'dyn_surround',
        cover: 'dyn_cover',
        rim: 'dyn_rim'
      };

      // Remove missing optional generated textures left over from a previous game.
      if (this.gameConfig.visualProfile === 'advanced') for (const [slot,key] of Object.entries(textureMap)) {
        if (!preloaded[slot] && this.textures.exists(key)) this.textures.remove(key);
      }
      Object.entries(preloaded).forEach(([key, source]) => {
        const img = lightActorSheet(this.gameConfig, key, source);
        const textureKey = textureMap[key] || key;
        if (this.textures.exists(textureKey)) {
          this.textures.remove(textureKey);
        }
        const frames = this.gameConfig.assetMeta?.slots?.[key]?.frames;
        if(frames?.rects && frames.rects.length===frames.cols*frames.rows){
          const texture=this.textures.addImage(textureKey,img);
          frames.rects.forEach(({left,top,width,height,offsetX,offsetY},i)=>{
            texture.add(i,0,left,top,width,height).setTrim(frames.frameWidth,frames.frameHeight,offsetX,offsetY,width,height);
          });
        } else if (frames) {
          this.textures.addSpriteSheet(textureKey, img, {
            frameWidth: frames.frameWidth,
            frameHeight: frames.frameHeight
          });
          console.log(`[Phaser GameManagerScene] Registered preloaded SPRITESHEET: "${textureKey}" (${frames.cols}x${frames.rows} @ ${frames.frameWidth}x${frames.frameHeight})`);
        } else if (key === 'collectible' && (img.naturalWidth || img.width) > (this.gameConfig.visualProfile==='advanced'?80:48)) {
          // The pickup renders ~28px from 128px art. Under the game's NEAREST
          // filter that 4-5x minification drops whole outline rows and shimmers
          // as the coin moves — pre-shrink it once with high-quality smoothing.
          const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          const k = (this.gameConfig.visualProfile==='advanced'?80:40) / Math.max(w, h);
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k));
          c.height = Math.max(1, Math.round(h * k));
          const cctx = c.getContext('2d');
          cctx.imageSmoothingEnabled = true;
          cctx.imageSmoothingQuality = 'high';
          cctx.drawImage(img, 0, 0, c.width, c.height);
          this.textures.addCanvas(textureKey, c);
        } else {
          this.textures.addImage(textureKey, img);
          console.log(`[Phaser GameManagerScene] Successfully registered preloaded texture: "${textureKey}"`);
        }
        const smoothScenery = this.gameConfig.assetMeta?.slots?.[key]?.visualRevision === 'adv3'
          && ['background_far','background_mid','background_near','floor','platform'].includes(key);
        if ((smoothScenery || ['illustrated','cinematic'].includes(this.gameConfig.assetMeta?.artFamily) || usesRooftopArt(this.gameConfig)) && this.textures.exists(textureKey)) {
          this.textures.get(textureKey).setFilter(Phaser.Textures.FilterMode.LINEAR);
        }
      });
    }

    this.gameModeManager = new GameModeManager(this);
  }

  get usesGeneratedArt() {
    return !!this.gameConfig.dynamicAssetUrls && this.textures.exists('dyn_bg_far');
  }

  create() {
    if (this._creating) return;
    this._creating = true;
    // The cleanup guard is per-create: it was never reset, so from the 2nd retry on
    // cleanup was skipped and window listeners piled up (double restarts).
    this._cleanedUp = false;
    // AnimationManager is game-wide: a pause left on by a previous run (Game Over →
    // panel → restart) would keep every theme animation frozen.
    this.anims.resumeAll();
    this._createTime = this.time.now;
    console.log(`[BOOT#${this._bootId}] GameManagerScene.create() — START`);

    if(this.gameConfig.artPolicy===GEMINI_ART_POLICY){
      const {gameType,artFamily,assetMeta,preloadedImages}=this.gameConfig;
      const ready=requiredGeminiRoles(gameType,this.gameConfig.bossEnabled===false || this.gameConfig.progression?.bossEnabled===false?false:undefined)?.every(slot=>{
        const meta=assetMeta?.slots?.[slot],image=preloadedImages?.[slot];
        return approvedGeminiArt(meta,slot,gameType,artFamily) && image?.naturalWidth===meta.width && image?.naturalHeight===meta.height;
      });
      if(!ready){
        this.scene.pause();
        window.dispatchEvent(new CustomEvent('playmint-error',{detail:{message:'This game is missing verified Gemini artwork. Open the creator to resume.'}}));
        return;
      }
    }

    // Boots without preloadedImages (share links / presets) have no dyn_* textures
    // at all, and dynamicAssetUrls truthiness routes EVERY texture pick to dyn_*
    // keys — missing textures render as green boxes. Downgrade to built-in theme
    // art instead (mirrors ScreenZero's toStaticThemeConfig).
    if (this.gameConfig.dynamicAssetUrls && !this.gameConfig.preloadedImages) {
      const required = ['dyn_bg_far', 'dyn_player', 'dyn_enemy',
        // The shooter's ground is dyn_bg_far; its `floor` slot is no longer generated
        // (Arena Kit: that call became the `surround`), and its cover prop is optional
        // for older sets — requiring either would falsely downgrade a good run.
        ...(this.gameConfig.gameType === 'shooter' ? [] : ['dyn_floor', 'dyn_obstacle']),
        ...(this.gameConfig.gameType === 'platformer' ? ['dyn_platform'] : [])];
      const missing = required.filter(key => !this.textures.exists(key));
      if (missing.length > 0) {
        console.warn(`[Phaser GameManagerScene] Dynamic textures failed to load (${missing.join(', ')}) — falling back to built-in theme artwork.`);
        this.gameConfig.dynamicAssetUrls = null;
      }
    }

    this.isGameOver = false;
    this.hasWon = false;
    this.combatHealth = ['platformer','shooter'].includes(this.gameConfig.gameType) ? (this.campaignContinuation?.health ? {...this.campaignContinuation.health,invulnerableUntil:0} : initialHealth({...this.gameConfig,playerHearts:this.progress.maxHearts})) : null;
    this.publishHealth();
    this.deathCause = null;
    window.dispatchEvent(new CustomEvent('game-reset'));
    this.score = this.campaignContinuation?.score??0;
    const carriedLoot = this.campaignContinuation?.loot;
    this.campaignContinuation=null;
    this.publishCampaign();
    window.dispatchEvent(new CustomEvent('update-score', { detail: this.score }));
    this.activeTheme = getTheme(this.gameConfig.themeKey);
    this.secondaryTheme = this.gameConfig.secondaryThemeKey ? getTheme(this.gameConfig.secondaryThemeKey) : null;
    const track = selectMusic(this.gameConfig, this.usesGeneratedArt);
    this.audio = gameAudio.begin(track, !!(window.__PM_SHOULD_PAUSE || window.__GAME_IS_TRANSITIONING), null, effectProfile(this.gameConfig.gameType,track),
      this.gameConfig.assetMeta?.advancedWorld ? {theme:this.gameConfig.themeKey,mode:this.gameConfig.gameType,family:'retro',seed:this.gameConfig.sourcePrompt} : null);
    const onAudioTransitionEnd = () => this.audio?.setPaused(this.isGamePaused);
    if (window.__GAME_IS_TRANSITIONING) window.addEventListener('transition-complete', onAudioTransitionEnd, {once:true});

    // Enable multitouch for mobile controls (movement + jumping)
    this.input.addPointer(2);

    const width = this.scale.width;
    const height = this.scale.height;

    this.LOGICAL_FLOOR_Y = 1000;
    const floorHeight = this.secondaryTheme?.floorHeight || this.activeTheme.floorHeight || this.gameConfig.floorHeight || 100;

    // Initialize improvement systems
    this.parallaxSystem = new ParallaxGroundSystem(this);
    this.alignmentManager = new SpriteAlignmentManager(this);
    this.fx = new HitFx(this);

    // Create a smooth background gradient
    this.bgGraphics = this.add.graphics();
    this.bgGraphics.setScrollFactor(0); // Pinned to camera
    this.bgGraphics.setDepth(-20);
    this.bgLayers = [];
    this.createBackgroundLayers();
    this.drawBackground(width, height); // Draw background immediately (fixes black screen)

    // Score state is managed in React. Update via DOM event.
    if (this.gameConfig.gameType === 'runner') {
      this.scoreTimer = this.time.addEvent({
        delay: this.gameConfig.scoreTimerDelay || 100,
        callback: () => {
          if (!this.isGameOver) {
            this.score += 1;
            window.dispatchEvent(new CustomEvent('update-score', { detail: this.score }));
          }
        },
        loop: true
      });
    }

    // Floor - Make it wide enough to cover the world width if we are in platformer mode.
    // Shooter is a fixed top-down arena with no ground plane — it skips floor
    // creation entirely and sets world bounds to the arena size instead (the
    // same worldWidth/worldHeight MultiCameraManager.configureFixedArena reads).
    if (this.gameConfig.gameType === 'shooter') {
      const arenaWidth = this.gameConfig.worldWidth || 2000;
      const arenaHeight = this.gameConfig.worldHeight || 1500;
      this.physics.world.setBounds(0, 0, arenaWidth, arenaHeight);

      // Visual-only ground covering the whole arena (no physics body: the world bounds above
      // are the only collision surface), depth -1. The ground is a MATERIAL, never a scene
      // (arenaGround.js): a picture is drawn only when the pipeline's ground gate approved it
      // (role 'ground'); every older set and every failed gate gets a baked floor tile or a
      // procedural ground, so the art can never contradict the walkable region.
      buildArenaGround(this, arenaWidth, arenaHeight);
    } else {
      // The platformer's floor spans the LEVEL, not a fixed 4000: a
      // "mega level" prompt (worldWidth 8000) otherwise ran out of floor
      // halfway across, and a "mini level" (1600) got 2400px of it. Kept in
      // sync with PlatformerMode's worldWidth, which sets the physics bounds.
      const floorWidth = this.gameConfig.gameType === 'platformer'
        ? (this.gameConfig.worldWidth || 4000)
        : Math.max(width * 2, 4000);
      const floorTexture = this.gameConfig.dynamicAssetUrls ? 'dyn_floor' : (this.secondaryTheme?.floorTexture || this.activeTheme.floorTexture || 'ground');
      const floorFrameIndex = this.gameConfig.dynamicAssetUrls ? 0 : (this.secondaryTheme?.floorFrame !== undefined ? this.secondaryTheme.floorFrame : (this.activeTheme.floorFrame !== undefined ? this.activeTheme.floorFrame : 0));
      const textureObj = this.textures.get(floorTexture);
      const frame = textureObj?.get(floorFrameIndex);

      this.floorSegments = null;
      if (frame && frame.width && frame.height && !(this.gameConfig.assetMeta?.advancedWorld && this.gameConfig.gameType === 'runner')) {
        const tileWidth = frame.width;
        const tileHeight = frame.height;
        const scaleY = floorHeight / tileHeight;
        const scaledWidth = tileWidth * scaleY;
        const repeatCount = Math.ceil(floorWidth / scaledWidth);

        this.floorSegments = [];
        for (let i = 0; i < repeatCount; i++) {
          const tile = this.add.sprite(i * scaledWidth, this.LOGICAL_FLOOR_Y, floorTexture, floorFrameIndex).setOrigin(0, 0);
          tile.setScale(scaleY);
          this.floorSegments.push(tile);
        }

        this.floor = this.add.rectangle(0, this.LOGICAL_FLOOR_Y, floorWidth, floorHeight, 0x000000, 0);
        this.floor.setOrigin(0, 0);

        this.createFloorFill(floorWidth, floorHeight, floorTexture, floorFrameIndex);
      } else {
        this.floor = this.add.tileSprite(0, this.LOGICAL_FLOOR_Y, floorWidth, floorHeight, floorTexture, floorFrameIndex).setOrigin(0, 0);
        const themeTileScale = this.secondaryTheme?.floorTileScale || this.activeTheme.floorTileScale || 0.15;
        this.floor.tileScaleX = this.gameConfig.dynamicAssetUrls ? 1.0 : (this.gameConfig.floorTileScale || themeTileScale);
        this.floor.tileScaleY = this.gameConfig.assetMeta?.advancedWorld && frame ? floorHeight/frame.height : this.gameConfig.dynamicAssetUrls ? 1.0 : (this.gameConfig.floorTileScale || themeTileScale);

        this.createFloorFill(floorWidth, floorHeight, floorTexture, floorFrameIndex);
      }
      this.physics.add.existing(this.floor, true); // Static

      // Bounds must accommodate the static depth
      this.physics.world.setBounds(0, 0, floorWidth, this.LOGICAL_FLOOR_Y + floorHeight);
    }

    // Animations
    // Generated player run cycle — recreated per scene start since the texture changes
    // with every generation
    if (this.anims.exists('dyn_player_run')) {
      this.anims.remove('dyn_player_run');
    }
    const playerFrames = this.gameConfig.assetMeta?.slots?.player?.frames;
    if (playerFrames && this.textures.exists('dyn_player')) {
      const runFrameCount = playerFrames.runFrameCount || (playerFrames.cols * playerFrames.rows);
      this.anims.create({
        key: 'dyn_player_run',
        frames: this.anims.generateFrameNumbers('dyn_player', { start: 0, end: runFrameCount - 1 }),
        // 8-frame cycles read naturally at 12fps; short legacy 4-frame sheets at 9fps
        // Scale playback speed to the cycle length: full 8-frame cycles at 12fps,
        // culled 6-7 frame strips at 10, free-path 4-frame strides at 8 — keeps the
        // stride tempo roughly constant regardless of how many frames survived.
        frameRate: runFrameCount >= 8 ? 12 : (runFrameCount >= 6 ? 10 : 8),
        repeat: -1
      });
    }

    if(this.gameConfig.artPolicy!==GEMINI_ART_POLICY)this.createLegacyAnimations();

    // Player Base Logic
    const playerYOffset = 150;
    const playerX = 150;
    const playerType = this.activeTheme.playerType || 'dude';
    
    // Playerless cached sets (bulk population generates themes WITHOUT players)
    // fall back to the THEME player while everything else stays dynamic — the
    // texture existence check is what routes them. All player-specific behavior
    // below gates on this flag, not on dynamicAssetUrls alone.
    this.useDynPlayer = !!this.gameConfig.dynamicAssetUrls && this.textures.exists('dyn_player');

    let playerTexture = playerType;
    let playerFrame = undefined;
    if (this.useDynPlayer) {
      playerTexture = 'dyn_player';
      playerFrame = undefined;
    } else if (this.gameConfig.gameType === 'shooter' && this.textures.exists('topdown_player')) {
      // Static/keyless shooter uses the top-down placeholder — the side-view
      // theme characters read as lying down when rotated toward travel.
      playerTexture = 'topdown_player';
    } else if (playerType === 'yeti') {
      playerTexture = 'fox';
      playerFrame = 'yeti-1';
    } else if (playerType === 'fox') {
      playerTexture = 'fox';
      playerFrame = 'idle-1';
    }
    
    this.player = this.physics.add.sprite(playerX, this.LOGICAL_FLOOR_Y - playerYOffset, playerTexture, playerFrame);
    this._playerCreateCount = (this._playerCreateCount || 0) + 1;
    console.log(`[BOOT#${this._bootId}] Player #${this._playerCreateCount} created at (${playerX}, ${this.LOGICAL_FLOOR_Y - playerYOffset}) texture=${playerTexture}`);
    let scale = this.gameConfig.playerScale || (playerType === 'fox' || playerType === 'yeti' ? 1.8 : 1.5);
    if (this.useDynPlayer) {
      const textureObj = this.textures.get('dyn_player');
      const frame = textureObj?.get(0);
      const h = frame ? frame.height : 128;
      // Target a standardized height of 64px
      scale = (usesRooftopArt(this.gameConfig) ? 102 : 64) / h;
    } else if (playerTexture === 'topdown_player') {
      scale = 1; // the SVG is authored at its in-game size (48px)
    }
    this.player.setScale(scale);

    const isShooter = this.gameConfig.gameType === 'shooter';

    if (isShooter) {
      // Top-down: no ground plane, and the sprite rotates at render time toward
      // movement/fire direction — always a centered origin and a full-texture
      // hitbox, whether the art is generated or the static theme fallback.
      this.player.setOrigin(0.5, 0.5);
      // A centred CIRCLE: Arcade bodies never rotate, so a box sized to the
      // unrotated art stopped matching the sprite the moment it turned (and now
      // the arena has cover to collide with). Unscaled frame px, like setSize.
      const r = usesRooftopArt(this.gameConfig) ? 27 / scale : Math.max(6, Math.min(this.player.width, this.player.height) * 0.42);
      this.player.body.setCircle(r, this.player.width / 2 - r, this.player.height / 2 - r);
    } else if (this.alignmentManager && this.useDynPlayer) {
      // Use SpriteAlignmentManager for better ground contact
      // Apply intelligent alignment for dynamic assets
      this.alignmentManager.initializeSprite(this.player, {
        type: 'character',
        groundY: this.LOGICAL_FLOOR_Y,
        facing: 'right',
        anchor: 'bottom-center',
        autoScale: false, // We already scaled it above
        // Vision-QA-verified sprites are guaranteed right-facing; without the override
        // the pixel-density heuristic can wrongly re-flip them
        knownFacing: this.gameConfig.assetMeta?.slots?.player?.facingVerified ? 'right' : null
      });
    } else {
      // Set precise hitbox size and offsets for static assets
      if (this.useDynPlayer) {
        // Cropped textures fit the character content tightly, so use full texture bounds with zero offset
        this.player.body.setSize(this.player.width, this.player.height);
        this.player.body.setOffset(0, 0);
        // Ensure the player faces right (prompts request right-facing sprites)
        this.player.setFlipX(false);
      } else if (playerType === 'fox') {
        this.player.body.setSize(24, 25);
        this.player.body.setOffset(14, 18);
      } else if (playerType === 'yeti') {
        this.player.body.setSize(26, 28);
        this.player.body.setOffset(4, 5);
      } else {
        // dude
        this.player.body.setSize(20, 42);
        this.player.body.setOffset(6, 6);
      }
    }

    applyPlayerEdit(this);
    // Shooter has no floor body to collide against.
    if (!isShooter) {
      this.physics.add.collider(this.player, this.floor);
    }

    // Initialize Multi-Camera Manager
    this.cameraManager = new MultiCameraManager(this);
    const cameraMode = this.gameConfig.gameType === 'runner'
      ? 'side-scrolling'
      : this.gameConfig.gameType === 'platformer'
        ? 'follow-target'
        : 'fixed-arena'; // covers 'shooter' explicitly and any future unset default
    this.cameraManager.setMode(cameraMode, this.player);
    fitGeminiActor(this.player);

    // Core game mode handling
    this.gameModeManager.setMode(this.gameConfig.gameType);
    if (this.combatHealth && (offlineArtPreview || this.gameConfig.loot?.version===1)) {
      this.loot = new CombatLoot(this,carriedLoot);
    }
    this.gameModeManager.create();
    if (carriedLoot) this.publishCampaign();
    const worldBrief = this.gameConfig.assetMeta?.advancedWorld?.brief;
    setWorldLighting(this,this.gameConfig.quickLighting || worldBrief?.atmosphere);
    if (worldBrief || usesRooftopArt(this.gameConfig)) {
      addWorldAtmosphere(this, worldBrief || {mode:'shooter',environment:'rooftop'});
    }

    // DOM-level keyboard handling — bypasses Phaser KeyboardPlugin entirely
    this.keyStates = {};
    this.domKeyDown = (e) => {
      const el = document.activeElement;
      const isTextInput = el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el.type === 'text' || el.type === 'number')));
      if (isTextInput) return;
      if (e.repeat) return;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      if (this.isGameOver || this.isGamePaused) return;

      this.keyStates[e.code] = true;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.gameModeManager.jump();
      }
      if (e.code === 'KeyE') {
        this.keyStates._meleeTrigger = true;
      }
      if (e.code === 'KeyF') {
        this.keyStates._shootTrigger = true;
      }
    };
    window.addEventListener('keydown', this.domKeyDown);

    this.domKeyUp = (e) => {
      this.keyStates[e.code] = false;
    };
    window.addEventListener('keyup', this.domKeyUp);

    // Click/tap: restarts on game-over or jumps in Runner mode.
    this.input.on('pointerdown', () => {
      if (this.isGameOver) {
        this.scene.restart();
      } else if (this.gameConfig.gameType === 'runner') {
        this.gameModeManager.jump();
      } else if (this.gameConfig.gameType === 'shooter') {
        this.keyStates._shootTrigger = true;
      }
    }, this);

    // Dynamic resize handler - ONLY updates camera and UI
    this.scale.on('resize', this.handleResize, this);
    this.handleResize(this.scale); // Force initial camera alignment

    // Mobile orientation change handler — longer delay lets the browser settle
    this.orientationHandler = () => {
      if (this._orientationTimeout) clearTimeout(this._orientationTimeout);
      this._orientationTimeout = setTimeout(() => {
        if (this.scale && this.scale.refresh) {
          this.scale.refresh();
        }
        this.handleResize(this.scale);
      }, 400);
    };
    window.addEventListener('orientationchange', this.orientationHandler);
    if (screen.orientation) {
      screen.orientation.addEventListener('change', this.orientationHandler);
    }

    // Live tuning integration
    this._bootGraceUntil = this.time.now + 1000;
    this.updateConfigListener = (e) => {
      const newConfig = e.detail;
      const oldConfig = { ...this.gameConfig };
      
      console.log(`[BOOT#${this._bootId}] update-game-config received`,
        `gameType: ${oldConfig.gameType} -> ${newConfig.gameType}`,
        `isGameOver: ${this.isGameOver}`,
        `hasPlayer: ${!!this.player}`);

      this.gameConfig = { ...this.gameConfig, ...newConfig };
      if (!this.isGameOver && this.combatHealth && newConfig.playerHearts !== oldConfig.playerHearts) { this.combatHealth = adjustHealth(this.combatHealth,newConfig.playerHearts); this.publishHealth(); }
      if (newConfig.quickLighting !== oldConfig.quickLighting)
        setWorldLighting(this,newConfig.quickLighting || newConfig.assetMeta?.advancedWorld?.brief?.atmosphere);
      if(newConfig.quickPlayer && newConfig.quickPlayer!==oldConfig.quickPlayer)applyPlayerEdit(this);
      if (newConfig.quickEnemy && newConfig.quickEnemy !== oldConfig.quickEnemy) {
        const mode=this.gameModeManager.activeMode;
        for (const actor of (mode.enemies || mode.obstacles)?.getChildren() || [])
          if (actor!==mode.boss && actor!==mode.boss?.fighter) applyEnemyEdit(this,actor);
      }
      // Ignore the identical mount sync, but accept an actual early edit.
      if (this.time.now < this._bootGraceUntil && Object.keys(newConfig).every(k=>newConfig[k]===oldConfig[k])) return;

      if (newConfig.gameType !== oldConfig.gameType) {
        // Instant Restart for UX Gap
        this.scene.restart();
      } else {
        if (newConfig.themeKey && newConfig.themeKey !== oldConfig.themeKey) {
          this.scene.restart();
          return;
        }
        this.gameModeManager.onConfigUpdate(newConfig, oldConfig);
      }
    };
    window.addEventListener('update-game-config', this.updateConfigListener);

    this.restartGameListener = () => {
      if (this.isGameOver) {
        this.scene.restart();
      }
    };
    window.addEventListener('restart-game', this.restartGameListener);

    this.isGamePaused = false;
    this.togglePauseListener = (e) => {
      const isPaused = e.detail.isPaused;
      this.audio?.setPaused(isPaused || !!window.__GAME_IS_TRANSITIONING);
      if (isPaused) {
        this.physics.pause();
        if (this.scoreTimer) this.scoreTimer.paused = true;
        this.anims.pauseAll();
        this.tweens.pauseAll();
        if (this.gameModeManager?.activeMode?.obstacleTimer) {
          this.gameModeManager.activeMode.obstacleTimer.paused = true;
        }
        // Scene clock too: stray delayedCalls (tint resets, spawn delays) must
        // not fire while a Quick Edit redraw holds the game.
        this.time.paused = true;
        this.isGamePaused = true;
        // A key held while a panel/dialog opens never delivers its keyup to us
        // (App's capture guard swallows key events inside inputs and
        // [data-pm-modal]), which left the key stuck "down" and the player
        // walking on resume. Pausing drops all held keys.
        this.keyStates = {};
      } else {
        if (!this.isGameOver && !this.stageComplete) {
          this.physics.resume();
          if (this.scoreTimer) this.scoreTimer.paused = false;
          this.anims.resumeAll();
          this.tweens.resumeAll();
          if (this.gameModeManager?.activeMode?.obstacleTimer) {
            this.gameModeManager.activeMode.obstacleTimer.paused = false;
          }
        }
        this.time.paused = false;
        this.isGamePaused = false;
      }
    };
    window.addEventListener('toggle-pause-game', this.togglePauseListener);

    // Touch controls measured or re-measured themselves: re-apply the camera so
    // the ground line clears them. Camera-only — the floor and parallax are
    // world-space / re-pinned every frame, so they follow without a rebuild.
    this.controlZonesListener = () => {
      if (!this.cameraManager || !this.scale) return;
      this.cameraManager.handleResize({
        width: Math.max(1, this.scale.width),
        height: Math.max(1, this.scale.height)
      });
    };
    window.addEventListener('pm-control-zones', this.controlZonesListener);

    // Let the frame capturer know that the scene is fully created and ready for a snapshot
    window.dispatchEvent(new CustomEvent('scene-ready-for-capture'));

    const cleanupScene = () => {
      if (this._cleanedUp) return;
      this._cleanedUp = true;
      this.events.off('shutdown', cleanupScene);
      this.events.off('destroy', cleanupScene);
      window.removeEventListener('transition-complete', onAudioTransitionEnd);
      this.audio?.dispose();
      this.audio = null;
      this.loot?.destroy();
      this.loot = null;
      if (this.player) { this.player.destroy(); this.player = null; }
      if (this.floor) { this.floor.destroy(); this.floor = null; }
      window.removeEventListener('keydown', this.domKeyDown);
      window.removeEventListener('keyup', this.domKeyUp);
      window.removeEventListener('toggle-pause-game', this.togglePauseListener);
      window.removeEventListener('update-game-config', this.updateConfigListener);
      window.removeEventListener('orientationchange', this.orientationHandler);
      window.removeEventListener('restart-game', this.restartGameListener);
      window.removeEventListener('pm-control-zones', this.controlZonesListener);
      if (screen.orientation) {
        screen.orientation.removeEventListener('change', this.orientationHandler);
      }
      if (this.bgLayers) {
        this.bgLayers.forEach((layer) => layer.destroy());
        this.bgLayers = [];
      }
      if (this.floorSegments) {
        this.floorSegments.forEach((segment) => segment.destroy());
        this.floorSegments = [];
      }
      if (this.gameModeManager) {
        this.gameModeManager.cleanup();
      }
    };
    this.events.on('shutdown', cleanupScene);
    this.events.on('destroy', cleanupScene);
    this._creating = false;
  }

  drawBackground(width, height) {
    this.bgGraphics.clear();
    this.bgGraphics.fillStyle(0x0a0f16, 1);
    this.bgGraphics.fillRect(-width, -height, width * 3, height * 3);
  }

  // Visual-only underground fill from the floor's bottom edge downward, so the floor
  // never ends in empty space above the viewport border. Collision is untouched
  // (this.floor). It is a FLAT dark band, not a tiled repeat of the floor: the
  // tiled version (darkened floor texture, rows and rows of it) was never visible
  // until the 2026-08-20 ground lift exposed it, and it read as "multiple lines of
  // the same floor". Tone is sampled from the floor texture so it stays on-theme,
  // with a soft shadow under the floor's edge so the ground reads as solid.
  createFloorFill(floorWidth, floorHeight, floorTexture, floorFrameIndex) {
    if (this.floorFill) {
      this.floorFill.destroy();
      this.floorFill = null;
    }
    if (this.floorFillShadow) {
      this.floorFillShadow.destroy();
      this.floorFillShadow = null;
    }
    const top = this.LOGICAL_FLOOR_Y + floorHeight;
    const color = this.sampleFloorShade(floorTexture, floorFrameIndex);
    this.floorFill = this.add.rectangle(0, top, floorWidth, 1000, color).setOrigin(0, 0);
    // A 24px shadow from the floor's underside, fading out downward.
    const shadow = this.add.graphics();
    shadow.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.45, 0.45, 0, 0);
    shadow.fillRect(0, 0, floorWidth, 24);
    shadow.setPosition(0, top);
    this.floorFillShadow = shadow;
    // Behind everything the modes create, above the parallax layers (depth -5..-3).
    this.floorFill.setDepth(-2);
    this.floorFillShadow.setDepth(-1);
  }

  // Average of a few pixels from the floor texture's lower rows, darkened, so the
  // underground band matches whatever theme or generated art the floor uses.
  // Falls back to a neutral near-black when the texture can't be read.
  sampleFloorShade(textureKey, frameIndex) {
    const FALLBACK = 0x15131c;
    try {
      const texture = this.textures.get(textureKey);
      const frame = texture?.get(frameIndex ?? 0) || texture?.get(0);
      if (!frame || !frame.width || !frame.height) return FALLBACK;
      let r = 0, g = 0, b = 0, n = 0;
      const y = Math.floor(frame.height * 0.85);
      for (let i = 0; i < 8; i++) {
        const x = Math.floor((i + 0.5) * frame.width / 8);
        const px = this.textures.getPixel(x, y, textureKey, frame.name);
        if (!px || px.alpha < 128) continue;
        r += px.red; g += px.green; b += px.blue; n += 1;
      }
      if (!n) return FALLBACK;
      const shade = (c) => Math.max(0, Math.min(255, Math.round((c / n) * 0.35)));
      return (shade(r) << 16) | (shade(g) << 8) | shade(b);
    } catch {
      return FALLBACK;
    }
  }

  // Plain (undarkened) average color sampled across a 4×4 grid of the texture —
  // used for the shooter arena's flat static-floor fill (see the shooter block
  // in create()). Unlike sampleFloorShade this isn't meant to sit in a shadowed
  // underground gap, so it keeps the texture's real brightness.
  sampleFloorAverage(textureKey, frameIndex) {
    const FALLBACK = 0x3a3a46;
    try {
      const texture = this.textures.get(textureKey);
      const frame = texture?.get(frameIndex ?? 0) || texture?.get(0);
      if (!frame || !frame.width || !frame.height) return FALLBACK;
      let r = 0, g = 0, b = 0, n = 0;
      for (let gy = 0; gy < 4; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const x = Math.floor((gx + 0.5) * frame.width / 4);
          const y = Math.floor((gy + 0.5) * frame.height / 4);
          const px = this.textures.getPixel(x, y, textureKey, frame.name);
          if (!px || px.alpha < 128) continue;
          r += px.red; g += px.green; b += px.blue; n += 1;
        }
      }
      if (!n) return FALLBACK;
      return (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n);
    } catch {
      return FALLBACK;
    }
  }

  createBackgroundLayers() {
    if (this.bgLayers && this.bgLayers.length) {
      this.bgLayers.forEach((layer) => layer.destroy());
    }
    this.bgLayers = [];

    const theme = this.activeTheme || getTheme(this.gameConfig.themeKey);
    const width = this.scale.width;
    const height = this.scale.height;
    
    let layers = theme.backgroundLayers || [];
    if (this.gameConfig.dynamicAssetUrls) {
      // Far layer: classic cover-scaled sprite (a panorama can't wrap without visible
      // seams). mid/near: bottom-anchored keyed strips that wrap as tileSprites —
      // heightFrac controls how much of the screen they occupy. Optional layers may
      // have been dropped by the pipeline.
      layers = [
        { key: 'dyn_bg_far', speed: 0.02, scale: 1 },
        { key: 'dyn_bg_mid', speed: this.gameConfig.visualProfile === 'advanced' ? 0.13 : 0.08, tile: true, heightFrac: this.gameConfig.visualProfile === 'advanced' ? 0.72 : 0.55 },
        { key: 'dyn_bg_near', speed: this.gameConfig.visualProfile === 'advanced' ? 0.27 : 0.18, tile: true, heightFrac: this.gameConfig.visualProfile === 'advanced' ? 0.45 : 0.35 }
      ].filter((layer) => this.textures.exists(layer.key))
        // The shooter has no parallax: its `dyn_bg_far` is the GROUND picture, drawn (or not) by
        // buildArenaGround. A pinned copy here would show a legacy scene plate behind the arena.
        .filter(() => this.gameConfig.gameType !== 'shooter');
    }

    layers.forEach((layer) => {
      const texture = this.textures.get(layer.key);
      const source = texture.getSourceImage();
      const textureWidth = source?.width || width;
      const textureHeight = source?.height || height;

      if (layer.tile && this.gameConfig.assetMeta?.advancedWorld) {
        this.bgLayers.push(addSceneryStrip(this,layer.key,layer.heightFrac,layer.speed,-5+this.bgLayers.length));
        return;
      }
      if (layer.tile) {
        // Strip footprint = exactly one texture-height (no vertical wrap), with its
        // BOTTOM anchored at the ground line so shapes stand on the horizon (for
        // scrollFactor-0 objects the screen-equivalent of a world Y is worldY - scrollY;
        // the update loop keeps this pinned every frame). Horizontal wrap = infinite scroll.
        const tileScale = (height * (layer.heightFrac || 0.5)) / textureHeight;
        const displayHeight = textureHeight * tileScale;
        const groundY = this.LOGICAL_FLOOR_Y - (this.cameras?.main?.scrollY || 0);
        const sprite = this.add.tileSprite(width / 2, groundY, width, displayHeight, layer.key)
          .setOrigin(0.5, 1)
          .setScrollFactor(0)
          .setDepth(-5 + this.bgLayers.length);
        sprite.tileScaleX = tileScale;
        sprite.tileScaleY = tileScale;
        sprite.__isParallaxTile = true;
        sprite.__heightFrac = layer.heightFrac || 0.5;
        sprite.__scrollSpeed = layer.speed || 0.1;
        this.bgLayers.push(sprite);
        return;
      }

      const baseScaleX = width / textureWidth;
      const baseScaleY = height / textureHeight;
      const baseScale = Math.max(baseScaleX, baseScaleY);

      const sprite = this.add.sprite(width / 2, height / 2, layer.key)
        .setOrigin(0.5, 0.5)
        .setScrollFactor(0)
        .setDepth(-5 + this.bgLayers.length);

      const finalScale = (layer.scale || 1) * baseScale;
      sprite.__layerScale = layer.scale || 1;
      if(layer.key==='dyn_bg_far')sprite.cropAnchorX=this.gameConfig.assetMeta?.slots?.background_far?.cropAnchorX;
      sprite.setScale(finalScale);
      if (layer.alpha != null) {
        sprite.setAlpha(layer.alpha);
      }
      if (layer.tint) {
        sprite.setTint(layer.tint);
      }

      sprite.__scrollSpeed = layer.speed || 0.1;
      this.bgLayers.push(sprite);
    });
    const scenery=this.gameConfig.assetMeta?.advancedWorld?.brief?.scenery;
    if(scenery?.length)this.bgLayers.push(addComposedScenery(this,scenery));

  }

  handleResize(gameSize) {
    // Delay slightly to allow the DOM/browser to settle after a mobile rotation
    if (this.resizeTimeout) clearTimeout(this.resizeTimeout);
    this.resizeTimeout = setTimeout(() => {
      if (!this.cameras || !this.cameras.main) return;

      // Sanitize dimensions to prevent NaN/Matrix errors during mobile rotation
      const width = Math.max(1, this.scale.width);
      const height = Math.max(1, this.scale.height);

      // Delegate resizing to Multi-Camera Manager
      if (this.cameraManager) {
        this.cameraManager.handleResize({ width, height });
      } else {
        this.cameras.main.setViewport(0, 0, width, height);
      }

      const zoomFactor = this.cameras.main.zoom;

      this.drawBackground(width, height);
      if (this.bgLayers && this.bgLayers.length) {
        this.bgLayers.forEach((layer) => {
          if (layer.fit) {layer.fit(width/zoomFactor,height/zoomFactor);return;}
          const texture = this.textures.get(layer.texture.key);
          const source = texture.getSourceImage();
          const textureWidth = source?.width || width;
          const textureHeight = source?.height || height;
          const logicalWidth = width / zoomFactor;
          const logicalHeight = height / zoomFactor;
          if (layer.__isParallaxTile) {
            // setScale on a TileSprite scales its footprint, not its tiles — resize the
            // footprint and recompute the tile scale instead. Strips stay bottom-anchored
            // at exactly one texture-height (no vertical wrap); y is re-pinned to the
            // ground line by the update loop every frame.
            const tileScale = (logicalHeight * (layer.__heightFrac || 0.5)) / textureHeight;
            layer.setPosition(width / 2, layer.y);
            layer.setSize(logicalWidth, textureHeight * tileScale);
            layer.tileScaleX = tileScale;
            layer.tileScaleY = tileScale;
            return;
          }
          const baseScaleX = logicalWidth / textureWidth;
          const baseScaleY = logicalHeight / textureHeight;
          const baseScale = Math.max(baseScaleX, baseScaleY);
          const desiredScale = (layer.__layerScale || 1) * baseScale;
          layer.setScale(desiredScale);
          layer.setPosition(width / 2, height / 2);
        });
      }

      if (this.floorSegments && this.floorSegments.length) {
        const floorWidth = this.gameConfig.gameType === 'platformer'
          ? (this.gameConfig.worldWidth || 4000)
          : Math.max(width * 4, 1600);
        const floorHeight = this.activeTheme?.floorHeight || this.gameConfig.floorHeight || 100;
        const floorTexture = this.gameConfig.dynamicAssetUrls ? 'dyn_floor' : (this.activeTheme.floorTexture || 'ground');
        const floorFrameIndex = this.gameConfig.dynamicAssetUrls ? 0 : (this.activeTheme.floorFrame !== undefined ? this.activeTheme.floorFrame : 0);
        const textureObj = this.textures.get(floorTexture);
        const frame = textureObj?.get(floorFrameIndex);

        if (frame && frame.width && frame.height) {
          const tileWidth = frame.width;
          const tileHeight = frame.height;
          const scaleY = floorHeight / tileHeight;
          const scaledWidth = tileWidth * scaleY;
          const repeatCount = Math.ceil(floorWidth / scaledWidth);

          while (this.floorSegments.length < repeatCount) {
            const tile = this.add.sprite(0, this.LOGICAL_FLOOR_Y, floorTexture, floorFrameIndex).setOrigin(0, 0);
            tile.setScale(scaleY);
            this.floorSegments.push(tile);
          }
          while (this.floorSegments.length > repeatCount) {
            const tile = this.floorSegments.pop();
            tile.destroy();
          }

          this.floorSegments.forEach((tile, index) => {
            tile.setScale(scaleY);
            tile.setPosition(index * scaledWidth, this.LOGICAL_FLOOR_Y);
          });

          if (this.floorFill) {
            this.floorFill.setPosition(0, this.LOGICAL_FLOOR_Y + floorHeight);
            this.floorFill.setSize(floorWidth, 1000);
          }
          if (this.floorFillShadow) {
            this.floorFillShadow.setPosition(0, this.LOGICAL_FLOOR_Y + floorHeight);
          }
        }
      }

      if (this.gameModeManager && this.gameModeManager.handleResize) {
        this.gameModeManager.handleResize({ width, height });
      }
      fitGeminiActor(this.player);
      this.gameModeManager?.activeMode?.enemies?.getChildren().forEach(fitGeminiActor);

    }, 150);
  }

  playActorMotion(actor,requested) {
    if(actor?._editAnchor)alignEditedFacing(actor);
    const slot={dyn_player:'player',dyn_enemy:'enemy',dyn_heavy:'heavy',dyn_boss:'boss'}[actor?.texture?.key];
    const frames=actor?._editFrames || (slot && this.gameConfig.assetMeta?.slots?.[slot]?.frames);
    return applyActorMotion(actor,frames,requested,this.time.now);
  }
  triggerActorMotion(actor,action) { triggerActorMotion(actor,action,this.time.now); }

  playPlayerAnim(animName) {
    const requested=animName==='run'&&this.gameConfig.gameType==='platformer'&&Math.abs(this.player?.body?.velocity?.x||0)<(this.gameModeManager?.activeMode?.moveSpeed||420)*.65?'walk':animName;
    if(this.playActorMotion(this.player,requested))return;
    if(requested==='walk'&&this.playActorMotion(this.player,'run'))return;
    if (this.useDynPlayer) {
      if (!this.player || !this.player.anims) return;
      // Generated run cycle when the pipeline delivered a sprite sheet; dedicated jump
      // pose when the sheet carries one (jumpFrameIndex), else a mid-stride frame
      if (this.anims.exists('dyn_player_run')) {
        const frames = this.gameConfig.assetMeta?.slots?.player?.frames;
        if (animName === 'run') {
          this.player.play('dyn_player_run', true);
        } else if (animName === 'idle') {
          this.player.anims.stop();
          // Dedicated idle stance when the sheet carries one (idleFrameIndex,
          // added 2026-08-16); else the first run frame.
          this.player.setFrame(frames?.idleFrameIndex ?? 0);
        } else if (animName === 'jump') {
          this.player.anims.stop();
          this.player.setFrame(frames?.jumpFrameIndex ?? 1);
        }
      } else {
        // Static generated sprite: no sheet passed the gates AND every rescue
        // rung failed (or Gemini was down). Deliberately NO procedural motion —
        // the old tilt-bob ("a subtle rocking tween so the runner doesn't look
        // frozen") was removed 2026-08-23 at the client's direction: it read as
        // a wobbling statue and hid the failure instead of fixing it. The fix
        // lives in the pipeline's rescue ladder; this branch should be rare and
        // is logged loudly there (meta.player.animationFailed).
        this.player.anims.stop();
      }
      return;
    }
    const playerType = this.activeTheme.playerType || 'dude';
    if (playerType === 'fox') {
      if (animName === 'run') {
        this.player.play('fox_run', true);
      } else if (animName === 'idle') {
        this.player.play('fox_idle', true);
      } else if (animName === 'jump') {
        this.player.play('fox_jump', true);
      }
    } else if (playerType === 'yeti') {
      if (animName === 'run') {
        this.player.play('yeti_walk', true);
      } else if (animName === 'idle') {
        this.player.anims.stop();
        this.player.setFrame('yeti-1');
      } else if (animName === 'jump') {
        this.player.anims.stop();
        this.player.setFrame('yeti-6');
      }
    } else {
      // dude
      if (animName === 'run') {
        this.player.play('run', true);
      } else if (animName === 'idle') {
        this.player.anims.stop();
        this.player.setFrame(5);
      } else if (animName === 'jump') {
        this.player.anims.stop();
        this.player.setFrame(6);
      }
    }
  }

  getThemeAccent() {
    const tints = {
      lava: '#FF6B3D',
      ice: '#66AAFF',
      forest: '#66CC66',
      city: '#4488CC',
      space: '#AA66FF'
    };
    return tints[this.activeTheme?.key] || '#00E599';
  }

  createGameOverUI(isWin, playerTint, scoreBonus) {
    this.audio?.result(isWin ? 'victory' : 'gameOver');
    if (scoreBonus) {
      this.score += scoreBonus;
      window.dispatchEvent(new CustomEvent('update-score', { detail: this.score }));
    }

    // Apply player tint
    this.player.setTint(playerTint);

    // Dispatch the custom event to trigger React UI
    window.dispatchEvent(new CustomEvent('game-over', {
      detail: {
        isWin,
        score: this.score,
        themeKey: this.gameConfig.themeKey || 'default',
        gameType: this.gameConfig.gameType || 'runner',
        // Why the run ended (shooter hazards: 'fall' | 'burn' | 'drown'; 'hit' for
        // an enemy). null for modes that don't say — the overlay then shows nothing.
        cause: isWin ? null : (this.deathCause || null)
      }
    }));
  }

  publishCampaign(){const detail={...this.progress,completed:!!this.stageComplete,boss:this.bossVitals,wave:this.stageWave,questEnemies:this.gameModeManager?.activeMode?.remainingQuestEnemies,weapon:this.loot?.hud};window.__PM_CAMPAIGN=detail;window.dispatchEvent(new CustomEvent('pm-campaign',{detail}));}
  setBossHealth(name,hearts,max,notice=null){
    if (usesRooftopArt(this.gameConfig) && this.contextualBoss?.requested?.origin==='inferred')
      name=this.gameConfig.assetMeta.bossDesign?.name || name;
    this.bossVitals={name,hearts,max,notice};this.publishCampaign();
  }
  damagePlayer(cause='hit'){this.hitObstacle(this.player,null,cause);}
  completeStage(continueInScene=null, {finalBoss=false}={}){
    if(this.isGameOver||this.stageComplete)return;
    if(!this.progress.levels||(!finalBoss&&this.progress.stage>=this.progress.levels)){this.winGame();return;}
    this.stageComplete=true;this.physics.pause();if(this.scoreTimer)this.scoreTimer.paused=true;this.audio?.play('waveComplete');this.publishCampaign();
    this.time.delayedCall(finalBoss ? 1500 : 1000,()=>{
      if (!finalBoss) this.progress.stage++;
      this.bossVitals=null;
      if(continueInScene){
        this.stageComplete=false;this.keyStates={};
        if(!this.isGamePaused)this.physics.resume();
        continueInScene();this.publishCampaign();
      }else{
        this.pendingCampaign={progress:{...this.progress},score:this.score,health:this.combatHealth,loot:this.loot?.state};
        this.scene.restart();
      }
    });
  }
  publishHealth() {
    const detail=this.combatHealth?{hearts:this.combatHealth.hearts,max:this.combatHealth.max,shield:this.combatHealth.shield}:null;
    window.__PM_COMBAT_HEALTH=detail;
    window.dispatchEvent(new CustomEvent('pm-combat-health',{detail}));
  }
  healPlayer() { if(this.combatHealth){this.combatHealth=rewardHealth(this.combatHealth);this.publishHealth();} }
  shieldPlayer() { if(this.combatHealth){this.combatHealth={...this.combatHealth,shield:true};this.publishHealth();} }
  // `cause` is optional: only the shooter's environment deaths pass one.
  hitObstacle(_player, _other, cause = null) {
    if (this.isGameOver||this.stageComplete) return;
    if (this.combatHealth && !['fall','burn','drown'].includes(cause)) {
      if(this.isGamePaused)return;
      const result=receiveDamage(this.combatHealth,this.time.now);
      this.combatHealth=result.state; this.publishHealth();
      if(!result.hit)return;
      if(!result.dead){
        if(!result.absorbed)this.triggerActorMotion(this.player,'hurt');
        this.audio?.play(result.absorbed?'projectileImpact':'playerDamage');
        this.fx?.playerHit(this.player);
        if(result.absorbed)this.fx?.popText(this.player.x,this.player.y-40,'Shield absorbed hit','#7ceeff');
        return;
      }
    } else if(this.combatHealth) {this.combatHealth={...this.combatHealth,hearts:0};this.publishHealth();}
    this.isGameOver = true;
    this.deathCause = cause;

    this.physics.pause();
    this.player.anims.stop();

    // Play the impact BEFORE handing the screen to the React overlay. physics
    // is paused but tweens and the scene clock keep running, so the flash,
    // shake and debris all read. A scene.restart() (the retry path) clears this
    // timer, and the guard covers anything else that resets the run.
    this.audio?.finish(this.gameConfig.gameType === 'runner' ? 'collision' : 'playerDamage');
    this.fx?.playerHit(this.player);
    this.time.delayedCall(240, () => {
      if (!this.isGameOver) return;
      this.createGameOverUI(false, 0x888888, 0);
    });
  }

  winGame() {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.hasWon = true;

    this.physics.pause();
    this.player.anims.stop();

    this.audio?.finish();
    this.fx?.flash(90, 230, 140, 220);
    this.fx?.burst(this.player.x, this.player.body?.center?.y ?? this.player.y, {
      color: 0x7CFFB2, count: 18, speed: 260, gravityY: 120, scale: 1.2
    });
    this.time.delayedCall(240, () => {
      if (!this.isGameOver) return;
      this.createGameOverUI(true, 0x00FF00, 500);
    });
  }

  update(time, delta) {
    // App owns the pause truth (window.__PM_SHOULD_PAUSE). A scene that booted or
    // restarted while App wanted it paused (a remount mid-edit, a restart with a
    // panel open) adopts the pause on its first frame instead of running under it.
    if (window.__PM_SHOULD_PAUSE && !this.isGamePaused && !this.isGameOver) {
      this.togglePauseListener({ detail: { isPaused: true } });
    }
    if (this.isGameOver || this.isGamePaused || this.stageComplete) return;

    // Update parallax backgrounds if enabled
    if (this.parallaxSystem) {
      this.parallaxSystem.update(time, delta);
    }

    // Update sprite alignment if needed. Shooter rotates its sprite toward
    // movement/fire direction instead of flipping — this horizontal-only
    // facing heuristic doesn't apply.
    if (this.alignmentManager && this.player && this.player.body && this.gameConfig.gameType !== 'shooter') {
      this.alignmentManager.updateFacing(this.player, this.player.body.velocity.x);
    }

    if (this.gameConfig.gameType === 'runner') {
       this.virtualScrollX = (this.virtualScrollX || 0) + (this.gameModeManager?.activeMode?.runSpeed || this.gameConfig.runSpeed) * (delta / 1000);
    }
    const scrollX = this.gameConfig.gameType === 'runner' ? this.virtualScrollX : (this.cameras?.main?.scrollX || 0);

    if (this.bgLayers && this.bgLayers.length) {
      const screenWidth = this.scale.width;
      const groundY = this.LOGICAL_FLOOR_Y - (this.cameras?.main?.scrollY || 0);
      this.bgLayers.forEach((layer) => {
        if (layer.fit) {
          layer.setPosition(-((scrollX*layer.speed % layer.period + layer.period) % layer.period),groundY);
        } else if (layer.__isParallaxTile) {
          // Wrapping scroll for generated layers — works in BOTH modes (runner uses
          // virtualScrollX, so its background finally moves). tilePosition is in
          // pre-scale texture pixels, hence the tileScale division. Bottom stays pinned
          // to the ground line so the strips are visible ABOVE the floor.
          layer.tilePositionX = (scrollX * (layer.__scrollSpeed || 0.1)) / (layer.tileScaleX || 1);
          layer.y = groundY;
        } else if (this.gameConfig.gameType === 'runner' || this.gameConfig.assetMeta?.advancedWorld) {
          const overflow=layer.cropAnchorX==null?0:Math.max(0,layer.displayWidth-screenWidth/this.cameras.main.zoom);
          layer.x = screenWidth / 2 + overflow*(0.5-(layer.cropAnchorX ?? 0.5));
        } else {
          layer.x = (screenWidth / 2) - (scrollX * (layer.__scrollSpeed || 0.1));
        }
      });
    }

    this.loot?.tick(delta);
    this.gameModeManager.update(time, delta);
  }
}
