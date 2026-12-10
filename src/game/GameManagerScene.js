import { nativePixelFrame } from './assetPipeline/nativePixelFacing.js';
import { isCatalogWorldPreview, catalogActorSlot, fitCatalogActor } from './assetPipeline/catalogWorldPreview.js';
import { actionFrames, actionPose, verifiedLocomotionFrame } from './visualQuality/worldQuality.js';
import {nativeBackdropLayout,nativeBackdropEnabled,nativeBackdropX} from './visualQuality/nativeBackdropLayout.js';
import { questActorPose } from './visualQuality/questPremium.js';
import { isPremiumFamily } from './visualQuality/coherence.js';
import Loot from './loot/Loot';
import { preloadCatalogPickups } from './assetPipeline/catalogPickups.js';
import { preloadStyleTerrain, catalogTerrainTheme } from './assetPipeline/catalogStyleTerrain.js';
import { lootRules } from './loot/rules';
import Phaser from 'phaser';

let sceneBootCount = 0;
import { DEFAULT_CONFIG } from '../gameConfig';
import { getTheme } from './themes';
import GameModeManager from './GameModeManager';
import { MELEE_CLIP_SLOT } from './meleeClip';
import MultiCameraManager from './MultiCameraManager';
import {atmospherePaint,panoramaDrift} from './visualQuality/worldAtmosphere.js';
import ParallaxGroundSystem from './ParallaxGroundSystem';
import SpriteAlignmentManager from './SpriteAlignmentManager';
import HitFx from './fx/HitFx';
import { buildArenaGround } from './modes/arenaGround';
import { gameAudio } from './audio/index';
import { selectMusic } from './audio/selection';
import { effectProfile } from './audio/effectProfile.js';
import { audioContextFor } from './audio/sourceAudioLibrary.js';
import { preloadVisualFixture, validatedFixtureTexture, visualFixture } from './visualQuality/fixtures.js';
import { readArtDirection } from './visualQuality/direction.js';
import { EnemyContacts } from './combat/contact.js';
import { resolveBoss } from './bosses/profile';
import { createRunProgress } from './progression';


export default class GameManagerScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameManagerScene' });
  }

  preload() {
    if (this.continuingStage) return; // the Texture Manager survives a scene restart
    // Absolute asset root. Every load below is written as 'assets/…' (relative),
    // which resolved against the PAGE path — fine while the app only lived at
    // '/', broken under nested routes like /g/:id (→ /g/assets/…, which the SPA
    // rewrite answers with index.html + 200: a silent decode failure). Phaser
    // skips the path for data:, blob: and http(s) URLs, so dyn_*/cache art is
    // unaffected. Do NOT use <base href> instead: it would retarget App's
    // relative '#config=' replaceState.
    this.load.setPath('/');
    preloadVisualFixture(this);
    preloadCatalogPickups(this);
    if (import.meta.env.PLAYMINT_REVIEW_ROUTES) preloadStyleTerrain(this);
    const bossAsset = this.contextualBoss?.asset;
    if (bossAsset && !this.textures.exists(bossAsset.key)) this.load.image(bossAsset.key, bossAsset.url.slice(1));

    // Configure Phaser loader to handle cross-origin image requests
    this.load.crossOrigin = 'anonymous';

    // Hook loader listeners for rich console debugging and UI synchronization
    this.load.on('loaderror', (fileObj) => {
      const errorMsg = `Phaser Preloader failed to load asset key "${fileObj.key}" from URL: ${fileObj.url}`;
      console.error('[Phaser Preloader Error]', errorMsg);
      // dyn_* failures are recoverable — create() detects the missing textures and
      // downgrades to built-in theme art, so don't raise the fatal error dialog.
      if (fileObj.key !== bossAsset?.key && !String(fileObj.key).startsWith('vq-') && !String(fileObj.key).startsWith('dyn_') && !String(fileObj.key).startsWith('catalog-pickup-') && !String(fileObj.key).startsWith('catalog-style-')) {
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
    this.load.svg('slash_f0', 'assets/slash_f0.svg', { width: 128, height: 128 });
    this.load.svg('slash_f1', 'assets/slash_f1.svg', { width: 128, height: 128 });
    this.load.svg('slash_f2', 'assets/slash_f2.svg', { width: 128, height: 128 });
    this.load.svg('slash_f3', 'assets/slash_f3.svg', { width: 128, height: 128 });
    this.load.svg('slash_f4', 'assets/slash_f4.svg', { width: 128, height: 128 });
    this.load.svg('slash_f5', 'assets/slash_f5.svg', { width: 128, height: 128 });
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
    const pendingStage = this.pendingStage;
    this.pendingStage = null;
    this.continuingStage = !!pendingStage;
    this.carriedLoot = pendingStage?.lootState;
    const liveConfig = pendingStage?.config ?? { ...window.__GAME_LIVE_CONFIG, ...data };
    this.gameConfig = {
      ...DEFAULT_CONFIG,
      ...liveConfig
    };
    this.artThemeKey = liveConfig.themeKey;
    this.visualDirection = readArtDirection(this.gameConfig);
    this.contextualBoss = resolveBoss(this.gameConfig);
    this.premiumWorld=!!this.gameConfig.dynamicAssetUrls && isPremiumFamily(this.visualDirection?.family);
    this.catalogWorldPreview=!!(import.meta.env.DEV||import.meta.env.PLAYMINT_REVIEW_ROUTES)&&isCatalogWorldPreview(this.gameConfig);
    this.coherentWorld=this.catalogWorldPreview || this.premiumWorld || (!!this.gameConfig.dynamicAssetUrls && this.visualDirection?.family==='retro' && this.gameConfig.assetMeta?.visualQuality?.coherence?.complete===true && this.gameConfig.assetMeta.visualQuality.coherence.revision>=4);
    // Premium games never load the old pixel-art boss into a painted world.
    if(this.coherentWorld){
      const profile=this.contextualBoss, generated=this.gameConfig.assetMeta?.bossDesign;
      if(profile?.verified && generated?.label===profile.requested?.label && this.gameConfig.preloadedImages?.boss){
        this.contextualBoss={...profile,asset:{...profile.asset,key:'dyn_boss_context'}};
      } else this.contextualBoss=null;
    }
    this.progress = pendingStage?.progress ?? createRunProgress(this.gameConfig);
    this.score = pendingStage?.score ?? 0;

    // Register preloaded HTML images into Phaser's Texture Manager
    const preloaded = this.gameConfig?.preloadedImages;
    if (preloaded && !this.continuingStage) {
      console.log('[Phaser GameManagerScene] Registering preloaded HTML images into Texture Manager:', Object.keys(preloaded));
      
      const textureMap = {
        background_far: 'dyn_bg_far',
        background_mid: 'dyn_bg_mid',
        background_near: 'dyn_bg_near',
        floor: 'dyn_floor',
        platform: 'dyn_platform',
        player: 'dyn_player',
        enemy: 'dyn_enemy',
        boss: 'dyn_boss',
        obstacle: 'dyn_obstacle',
        projectile: 'dyn_projectile',
        collectible: 'dyn_collectible',
        hazard: 'dyn_hazard',
        // Arena Kit (shooter): the drop under a void edge and the edge band.
        surround: 'dyn_surround',
        cover: 'dyn_cover',
        rim: 'dyn_rim'
      };

      Object.entries(preloaded).forEach(([key, img]) => {
        // Action Quest validates its optional hero-matched clip before installing it.
        if (key === MELEE_CLIP_SLOT) return;
        const textureKey = textureMap[key] || key;
        if (this.textures.exists(textureKey)) {
          this.textures.remove(textureKey);
        }
        const frames = this.gameConfig.assetMeta?.slots?.[key]?.frames;
        if (frames) {
          this.textures.addSpriteSheet(textureKey, img, {
            frameWidth: frames.frameWidth,
            frameHeight: frames.frameHeight
          });
          console.log(`[Phaser GameManagerScene] Registered preloaded SPRITESHEET: "${textureKey}" (${frames.cols}x${frames.rows} @ ${frames.frameWidth}x${frames.frameHeight})`);
        } else if (key === 'collectible' && (img.naturalWidth || img.width) > 48) {
          // The pickup renders ~28px from 128px art. Under the game's NEAREST
          // filter that 4-5x minification drops whole outline rows and shimmers
          // as the coin moves — pre-shrink it once with high-quality smoothing.
          const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          const k = 40 / Math.max(w, h);
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k));
          c.height = Math.max(1, Math.round(h * k));
          const cctx = c.getContext('2d');
          cctx.imageSmoothingEnabled = this.visualDirection?.family!=='retro';
          cctx.imageSmoothingQuality = 'high';
          cctx.drawImage(img, 0, 0, c.width, c.height);
          this.textures.addCanvas(textureKey, c);
        } else {
          this.textures.addImage(textureKey, img);
          console.log(`[Phaser GameManagerScene] Successfully registered preloaded texture: "${textureKey}"`);
        }
        if(this.coherentWorld) this.textures.get(textureKey).setFilter(this.visualDirection?.family==='retro'?Phaser.Textures.FilterMode.NEAREST:Phaser.Textures.FilterMode.LINEAR);
        if(key==='boss' && this.contextualBoss?.asset?.key==='dyn_boss_context'){
          const {width,height}=this.contextualBoss.asset;
          const canvas=document.createElement('canvas');
          const cols=frames?.cols||1,rows=frames?.rows||1;
          canvas.width=width*cols;canvas.height=height*rows;
          const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=this.premiumWorld;
          const w=frames?.frameWidth||img.naturalWidth||img.width,h=frames?.frameHeight||img.naturalHeight||img.height,k=Math.min(width/w,height/h);
          for(let row=0;row<rows;row++)for(let col=0;col<cols;col++)ctx.drawImage(img,col*w,row*h,w,h,col*width+(width-w*k)/2,row*height+height-h*k,w*k,h*k);
          if(this.textures.exists('dyn_boss_context'))this.textures.remove('dyn_boss_context');
          if(frames)this.textures.addSpriteSheet('dyn_boss_context',canvas,{frameWidth:width,frameHeight:height});
          else this.textures.addCanvas('dyn_boss_context',canvas);
          this.textures.get('dyn_boss_context').setFilter(this.premiumWorld?Phaser.Textures.FilterMode.LINEAR:Phaser.Textures.FilterMode.NEAREST);
        }
      });
    }

    this.gameModeManager = new GameModeManager(this);
  }

  create() {
    if (this._creating) return;
    this._creating = true;
    // AnimationManager is game-wide: a pause left on by a previous run (Game Over →
    // panel → restart) would keep every theme animation frozen.
    this.anims.resumeAll();
    this._createTime = this.time.now;
    console.log(`[BOOT#${this._bootId}] GameManagerScene.create() — START`);
    if(import.meta.env.PLAYMINT_VISUAL_ENGINE_LAB&&this.gameConfig.visualEngineLabBootId){
      const mode=this.gameConfig.gameType;
      const required=['dyn_bg_far','dyn_player','dyn_floor',...(mode==='shooter'?['dyn_enemy','dyn_boss','dyn_cover','dyn_rim','dyn_surround']:['dyn_platform','dyn_obstacle',...(mode==='platformer'?['dyn_enemy','dyn_boss']:[])])];
      if(this.gameConfig.assetMeta?.localComposition)required.push('dyn_bg_mid','dyn_bg_near');
      const missing=required.filter(key=>!this.textures.exists(key));
      if(!this.catalogWorldPreview||!this.gameConfig.dynamicAssetUrls||missing.length){
        this._creating=false;window.dispatchEvent(new CustomEvent('playmint-error',{detail:{message:'Requested library world failed its actual texture checks. No substitute world was launched. '+missing.join(', ')}}));return;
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
    this.deathCause = null;
    this.damageImmune = false;
    this.stageComplete = false;
    this.bossVitals = null;
    this.enemyContacts = new EnemyContacts();
    if (this.gameConfig.gameType !== 'runner') {
      const world = this.physics.world;
      const applyContact = () => {
        const damage = this.enemyContacts.step();
        if (damage) this.damagePlayer('hit', damage);
      };
      world.on('worldstep', applyContact);
      this.events.once('shutdown', () => world.off('worldstep', applyContact));
    }
    window.dispatchEvent(new CustomEvent('game-reset'));
    window.dispatchEvent(new CustomEvent('update-score', { detail: this.score }));
    this.publishProgress();
    this.activeTheme = getTheme(this.gameConfig.themeKey);
    if (import.meta.env.PLAYMINT_REVIEW_ROUTES) this.activeTheme = catalogTerrainTheme(this,this.activeTheme);
    this.secondaryTheme = this.gameConfig.secondaryThemeKey ? getTheme(this.gameConfig.secondaryThemeKey) : null;
    const usesGeneratedArt = !!this.gameConfig.dynamicAssetUrls && this.textures.exists('dyn_bg_far');
    // A missing theme on an older art set is different from the built-in ice preset.
    const audioConfig = usesGeneratedArt ? { ...this.gameConfig, themeKey: this.artThemeKey } : this.gameConfig;
    const musicTrack=selectMusic(audioConfig,usesGeneratedArt);
    this.audio = gameAudio.begin(musicTrack,
      !!(window.__PM_SHOULD_PAUSE || window.__GAME_IS_TRANSITIONING),
      this.continuingStage ? this.audio : null,effectProfile(this.gameConfig.gameType,musicTrack),(()=>{const ctx=audioContextFor(this.gameConfig);return ctx?{...ctx,stage:this.progress.stage}:null;})());
    this.nextSourceFootstep=0;
    const onAudioTransitionEnd = () => this.audio?.setPaused(this.isGamePaused);
    if (window.__GAME_IS_TRANSITIONING) {
      window.addEventListener('transition-complete', onAudioTransitionEnd, { once: true });
    }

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
    this.drawWorldAtmosphere();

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
      const groundScale = this.gameConfig.dynamicAssetUrls ? (this.coherentWorld && frame?.height ? floorHeight/frame.height : 1) :
        (this.gameConfig.floorTileScale || this.secondaryTheme?.floorTileScale || this.activeTheme.floorTileScale || 0.15);
      this.groundArt = {
        texture: floorTexture, frame: floorFrameIndex, height: floorHeight,
        scaleX: groundScale, scaleY: groundScale,
      };

      if (frame && frame.width && frame.height) {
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
        this.floor.tileScaleY = this.gameConfig.dynamicAssetUrls ? 1.0 : (this.gameConfig.floorTileScale || themeTileScale);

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

    for(const [texture,slot] of [['dyn_player','player'],['dyn_enemy','enemy'],['dyn_boss','boss'],['dyn_boss_context','boss'],...(this.catalogWorldPreview?[['enemy_chaser','enemy_chaser'],['enemy_ranged','enemy_ranged']]:[])]){
      const key=texture+'-motion';if(this.anims.exists(key))this.anims.remove(key);
      const frames=this.gameConfig.assetMeta?.slots?.[slot]?.frames;
      if(this.coherentWorld&&['platformer','shooter'].includes(this.gameConfig.gameType)&&frames?.runFrameCount>=3&&this.textures.exists(texture)&& (texture!=='dyn_boss_context'||this.contextualBoss?.asset?.key===texture))this.anims.create({key,frames:this.anims.generateFrameNumbers(texture,{start:0,end:frames.runFrameCount-1}),frameRate:8,repeat:-1});
    }
    for(const [texture,slot] of [['dyn_player','player'],['dyn_enemy','enemy'],['dyn_boss','boss'],['dyn_boss_context','boss'],...(this.catalogWorldPreview?[['enemy_chaser','enemy_chaser'],['enemy_ranged','enemy_ranged']]:[])]){
      const key=texture+'-walk';if(this.anims.exists(key))this.anims.remove(key);
      const frames=this.gameConfig.assetMeta?.slots?.[slot]?.frames,walk=actionFrames(frames,'walk');
      if(this.coherentWorld&&walk&&this.textures.exists(texture))this.anims.create({key,frames:walk.map(frame=>({key:texture,frame})),frameRate:6,repeat:-1});
    }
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

    // Player Base Logic
    const playerYOffset = 150;
    const playerX = this.gameConfig.gameType==='runner'&&this.gameConfig.assetMeta?.modeReview==='winter-runner'?Math.max(58,Math.min(150,Math.round(this.scale.width*.23))):150;
    const playerType = this.activeTheme.playerType || 'dude';
    
    // Playerless cached sets (bulk population generates themes WITHOUT players)
    // fall back to the THEME player while everything else stays dynamic — the
    // texture existence check is what routes them. All player-specific behavior
    // below gates on this flag, not on dynamicAssetUrls alone.
    this.useDynPlayer = !!this.gameConfig.dynamicAssetUrls && this.textures.exists('dyn_player');

    const fixture = visualFixture(this.gameConfig);
    this.visualHero = validatedFixtureTexture(this.textures, fixture, 'hero');
    let playerTexture = playerType;
    let playerFrame = undefined;
    if (this.useDynPlayer) {
      playerTexture = 'dyn_player';
      playerFrame = undefined;
    } else if (this.visualHero) {
      playerTexture = this.visualHero;
      if (fixture.mode === 'platformer' && !this.anims.exists('vq-quest-walk')) {
        this.anims.create({ key: 'vq-quest-walk',
          frames: this.anims.generateFrameNumbers(playerTexture, { start: 0, end: 3 }), frameRate: 10, repeat: -1 });
      }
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
      scale = 64 / h;
    } else if (playerTexture === 'topdown_player' || playerTexture === 'vq-arena-hero') {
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
      const r = Math.max(6, Math.min(this.player.width, this.player.height) * 0.42);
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
        knownFacing: this.gameConfig.assetMeta?.slots?.player?.orientationVerified || this.gameConfig.assetMeta?.slots?.player?.facingVerified ? 'right' : null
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

    if(this.catalogWorldPreview){const cyber=this.gameConfig.assetMeta?.modeReview==='cyber-arena';fitCatalogActor(this.player,this.gameConfig.assetMeta.slots.player.frames,isShooter?(cyber?64:48):64,isShooter,true,cyber?3.2:1.35);}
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

    // Core game mode handling
    this.gameModeManager.setMode(this.gameConfig.gameType);
    const policy = lootRules(this.gameConfig);
    this.loot = policy ? new Loot(this, policy, this.carriedLoot) : null;
    this.carriedLoot = null;
    this.gameModeManager.create();
    this.loot?.startReview(this.gameModeManager.activeMode);
    if (this.loot) this.publishProgress();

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

      if (this.isGameOver || this.isGamePaused || this.stageComplete) return;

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
      if(newConfig.worldAtmosphere!==oldConfig.worldAtmosphere)this.drawWorldAtmosphere();
      if (this.time.now < this._bootGraceUntil) return;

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
      // Phaser reuses this Scene and its Scale and Input managers on restart.
      // Dispose the paired end hooks as well as the pending layout work for this boot.
      this.events.off('shutdown', cleanupScene);
      this.events.off('destroy', cleanupScene);
      this.scale.off('resize', this.handleResize, this);
      clearTimeout(this.resizeTimeout);
      clearTimeout(this._orientationTimeout);
      window.removeEventListener('transition-complete', onAudioTransitionEnd);
      if (this.pendingStage) this.audio?.handoff();
      else {
        this.audio?.dispose();
        this.audio = null;
      }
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
    this.events.once('shutdown', cleanupScene);
    this.events.once('destroy', cleanupScene);
    this._creating = false;
    if(import.meta.env.PLAYMINT_VISUAL_ENGINE_LAB&&this.gameConfig.visualEngineLabBootId&&this.catalogWorldPreview&&this.gameConfig.dynamicAssetUrls){window.dispatchEvent(new CustomEvent('phaser-lab-ready',{detail:{bootId:this.gameConfig.visualEngineLabBootId,verified:true}}));}
  }

  drawWorldAtmosphere(){
    const paint=atmospherePaint(this.gameConfig?.worldAtmosphere);
    if(!paint.alpha){this.worldAtmosphereLayer?.destroy();this.worldAtmosphereLayer=null;return;}
    if(!this.worldAtmosphereLayer?.scene)this.worldAtmosphereLayer=this.add.graphics().setScrollFactor(0).setDepth(20);
    const w=this.scale.width/Math.min(1,this.cameras.main.zoom||1),h=this.scale.height/Math.min(1,this.cameras.main.zoom||1);
    this.worldAtmosphereLayer.clear().fillStyle(paint.color,paint.alpha).fillRect(-w,-h,3*w,3*h);
  }

  drawBackground(width, height) {
    this.bgGraphics.clear();
    const nativeSky=nativeBackdropEnabled(this.gameConfig,this.catalogWorldPreview)?this.gameConfig.assetMeta.nativeScenery.skyColor:null;
    this.bgGraphics.fillStyle(Number.isInteger(nativeSky)&&nativeSky>=0&&nativeSky<=0xffffff?nativeSky:0x0a0f16, 1);
    this.bgGraphics.fillRect(-width, -height, width * 3, height * 3);
    this.drawNativeGroundBackdrop();
  }

  drawNativeGroundBackdrop(){
    if(!nativeBackdropEnabled(this.gameConfig,this.catalogWorldPreview))return;
    const color=this.gameConfig.assetMeta.nativeScenery.groundColor;
    if(!Number.isInteger(color))return;
    if(!this.nativeGroundBackdrop?.scene)this.nativeGroundBackdrop=this.add.graphics().setScrollFactor(0).setDepth(-11);
    const camera=this.cameras.main,y=this.LOGICAL_FLOOR_Y-(camera?.scrollY||0),w=this.scale.width/(camera?.zoom||1),h=this.scale.height/(camera?.zoom||1);
    this.nativeGroundBackdrop.clear().fillStyle(color,1).fillRect(-w,y,w*3,Math.max(h*3,1000));
  }

  useSegmentedGround() {
    this.floor.setVisible(false);
    this.floor.body.enable = false;
    for (const tile of this.floorSegments || []) tile.destroy();
    this.floorSegments = null;
    this.floorFill?.destroy();
    this.floorFillShadow?.destroy();
    this.floorFill = null;
    this.floorFillShadow = null;
    this.groundArt.shade = this.sampleFloorShade(this.groundArt.texture, this.groundArt.frame);
    this.physics.world.setBounds(0, 0, this.physics.world.bounds.width, this.LOGICAL_FLOOR_Y + 325);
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
    
    if(nativeBackdropEnabled(this.gameConfig,this.catalogWorldPreview)&&['dyn_bg_far','dyn_bg_mid','dyn_bg_near'].every(k=>this.textures.exists(k))){
      const groundY=this.LOGICAL_FLOOR_Y-(this.cameras?.main?.scrollY||0);
      for(const [i,role] of ['far','mid','near'].entries()){
        const key='dyn_bg_'+role,source=this.textures.get(key).getSourceImage();
        const layout=nativeBackdropLayout(width,height,groundY,source.width,source.height,role,this.gameConfig.assetMeta?.modeReview==='winter-runner');
        for(let ordinal=0;ordinal<layout.copies;ordinal++){
          const sprite=this.add.image(nativeBackdropX(layout,0,ordinal),layout.y,key).setOrigin(0,1).setScrollFactor(0).setDepth(-10+i);
          sprite.setScale(layout.scale);
          sprite.__nativeBackdropRole=role;sprite.__nativeBackdropOrdinal=ordinal;sprite.__nativeBackdropLayout=layout;
          this.bgLayers.push(sprite);
        }
      }
      return;
    }
    let layers = theme.backgroundLayers || [];
    if (this.gameConfig.dynamicAssetUrls) {
      // Far layer: classic cover-scaled sprite (a panorama can't wrap without visible
      // seams). mid/near: bottom-anchored keyed strips that wrap as tileSprites —
      // heightFrac controls how much of the screen they occupy. Optional layers may
      // have been dropped by the pipeline.
      layers = [
        { key: 'dyn_bg_far', speed: 0.02, scale: 1 },
        { key: 'dyn_bg_mid', speed: 0.08, tile: true, heightFrac: 0.55 },
        { key: 'dyn_bg_near', speed: 0.18, tile: true, heightFrac: 0.35 }
      ].filter((layer) => this.textures.exists(layer.key))
        // The shooter has no parallax: its `dyn_bg_far` is the GROUND picture, drawn (or not) by
        // buildArenaGround. A pinned copy here would show a legacy scene plate behind the arena.
        .filter(() => this.gameConfig.gameType !== 'shooter')
        .filter(layer=>!this.coherentWorld||layer.key==='dyn_bg_far');
    }

    layers.forEach((layer) => {
      const texture = this.textures.get(layer.key);
      const source = texture.getSourceImage();
      const textureWidth = source?.width || width;
      const textureHeight = source?.height || height;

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
      sprite.setScale(finalScale);
      if (layer.alpha != null) {
        sprite.setAlpha(layer.alpha);
      }
      if (layer.tint) {
        sprite.setTint(layer.tint);
      }

      sprite.__scrollSpeed = layer.speed || 0.1;
      sprite.__unifiedWorld = this.coherentWorld && layer.key==='dyn_bg_far';
      this.bgLayers.push(sprite);
    });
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
      this.drawWorldAtmosphere();
      if(this.bgLayers?.some(layer=>layer.__nativeBackdropRole))this.createBackgroundLayers();
      if (this.bgLayers && this.bgLayers.length) {
        this.bgLayers.forEach((layer) => {
          const texture = this.textures.get(layer.texture.key);
          const source = texture.getSourceImage();
          const textureWidth = source?.width || width;
          const textureHeight = source?.height || height;
          const logicalWidth = width / zoomFactor;
          const logicalHeight = height / zoomFactor;
          if(layer.__nativeBackdropRole)return; // Recreated as ordinary images above.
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

    }, 150);
  }

  // Play real source frames on review worlds, not simulated wobble or a
  // per-frame repaint. A jump is a single sequence, idle is a repeating clip.
  catalogAuthoredFrame(actor,frames,action,loop){
    if(!this.catalogWorldPreview||!actor||frames?.directions)return null;
    const clip=actionFrames(frames,action);
    if(!clip)return null;
    const now=this.time.now;
    if(actor._catalogClipAction!==action){actor._catalogClipAction=action;actor._catalogClipStart=now;}
    const elapsed=Math.max(0,now-(actor._catalogClipStart??now));
    const i=Math.floor(elapsed/(action==='jump'?85:170));
    return clip[loop?i%clip.length:Math.min(i,clip.length-1)];
  }

  playQuestActor(actor,phase='idle'){
    if(!this.coherentWorld||!['platformer','shooter'].includes(this.gameConfig.gameType)||!actor?.active||!actor.body)return;
    const texture=actor.texture?.key;
    const slot=catalogActorSlot(texture,this.catalogWorldPreview);
    if(!slot)return;
    const frames=this.gameConfig.assetMeta?.slots?.[slot]?.frames;
    const key=texture+'-motion';if(!frames)return;
    const now=this.time.now,attacking=['attack','charge','prepare','windup'].includes(phase);
    if(attacking&&!actor._artWasAttacking)actor._artAttackAt=now;
    actor._artWasAttacking=attacking;
    if(this.catalogWorldPreview&&frames.directions){
      actor._nativeDirectional=true;
      if(!Number.isFinite(actor._nativeAim))actor._nativeAim=actor.rotation;
      actor.setRotation(0);
      const speed=Math.hypot(actor.body.velocity.x,actor.body.velocity.y);
      const elapsed=actor._artAttackAt==null?Infinity:now-actor._artAttackAt;
      const hurt=(actor._premiumHurtUntil||0)>now;
      const firing=elapsed>=0&&elapsed<300;
      const desired=hurt?'hurt':firing?(actor===this.player?'fire':'attack'):speed>8?'walk':'idle';
      const action=desired==='fire'&&!frames.directions.down?.fire?'attack':desired;
      const animTime=hurt?Math.max(0,160-(actor._premiumHurtUntil-now)):firing?elapsed:now;
      const pose=nativePixelFrame(frames,action,actor._nativeAim,animTime)||nativePixelFrame(frames,speed>8?'walk':'idle',actor._nativeAim,now);
      if(pose){actor.anims.stop();actor.setFrame(pose.frame);}
      return;
    }
    if(!this.anims.exists(key))return;
    const speed=this.gameConfig.gameType==='shooter'?Math.hypot(actor.body.velocity.x,actor.body.velocity.y):Math.abs(actor.body.velocity.x),hurt=(actor._premiumHurtUntil||0)>now;
    if(!frames.clips){const pose=questActorPose(frames,phase,speed>8,hurt);if(pose.run)actor.play(key,true);else{actor.anims.stop();actor.setFrame(pose.frame);}return;}
    const pose=actionPose(frames,{attackElapsed:actor._artAttackAt==null?null:now-actor._artAttackAt,hurt,hurtElapsed:Math.max(0,160-((actor._premiumHurtUntil||0)-now)),moving:speed>8,walking:speed<110});
    if(pose.action==='walk'&&this.anims.exists(texture+'-walk')){actor._catalogClipAction=null;actor.play(texture+'-walk',true);}else if(pose.action){actor._catalogClipAction=null;actor.play(key,true);}else{
      const idle=!hurt&&!attacking&&speed<=8&&(actor._artAttackAt==null||now-actor._artAttackAt>=300);
      const frame=idle?this.catalogAuthoredFrame(actor,frames,'idle',true):null;
      if(!idle)actor._catalogClipAction=null;
      actor.anims.stop();actor.setFrame(frame??pose.frame);
    }
  }

  playPlayerAnim(animName) {
    if (!this.useDynPlayer && this.visualHero === 'vq-quest-hero') {
      if (animName === 'run') this.player.play('vq-quest-walk', true);
      else {
        this.player.anims.stop();
        this.player.setFrame(animName === 'jump' ? 4 : 0);
      }
      return;
    }
    if (this.useDynPlayer) {
      if (!this.player || !this.player.anims) return;
      const verified=this.gameConfig.assetMeta?.slots?.player;
      const authored=verified?.frames;
      if(!this.catalogWorldPreview&&verified?.motionVerified&&authored&&!authored.directions&&this.gameConfig.gameType==='platformer'){
        const actor=this.player,now=this.time.now,elapsed=actor._artAttackAt==null?null:now-actor._artAttackAt;
        const hurt=(actor._premiumHurtUntil||0)>now;
        const castElapsed=now-(actor._powerCastAt??-1000);
        if(!(this.gameConfig.projectilePowersEnabled&&castElapsed>=0&&castElapsed<300&&!hurt)){
          const attacking=verified.actionMotionVerified&&elapsed!==null&&elapsed>=0&&elapsed<420;
          if(attacking||hurt){
            actor._generatedGaitStart=null;
            const pose=actionPose(authored,{attackElapsed:attacking?elapsed:null,hurt,hurtElapsed:Math.max(0,160-((actor._premiumHurtUntil||0)-now)),attackDuration:420});
            actor.anims.stop();actor.setFrame(pose.frame);return;
          }
          if(animName==='run'){
            actor._generatedGaitStart??=now;
            const speed=Math.abs(actor.body?.velocity.x||0),max=this.gameModeManager?.activeMode?.moveSpeed||220;
            const frame=verifiedLocomotionFrame(authored,now-actor._generatedGaitStart,{walking:speed<max*.65,speedRatio:speed/max});
            if(frame!==null){actor.anims.stop();actor.setFrame(frame);return;}
          }else actor._generatedGaitStart=null;
        }
      }
      // Generated run cycle when the pipeline delivered a sprite sheet; dedicated jump
      // pose when the sheet carries one (jumpFrameIndex), else a mid-stride frame
      if (this.anims.exists('dyn_player_run')) {
        const frames = this.gameConfig.assetMeta?.slots?.player?.frames;
        const castElapsed=this.time.now-(this.player._powerCastAt??-1000);
        if(this.gameConfig.projectilePowersEnabled&&castElapsed>=0&&castElapsed<300&&!(this.player._premiumHurtUntil>this.time.now)){
          const clip=frames?.clips?.cast||frames?.clips?.fire;
          this.player.anims.stop();this.player.setFrame(clip?.length?clip[Math.min(clip.length-1,Math.floor(castElapsed*clip.length/300))]:frames?.idleFrameIndex??0);return;
        }
        const elapsed=this.player._artAttackAt==null?null:this.time.now-this.player._artAttackAt;
        if(this.coherentWorld&&frames?.clips&&((elapsed!==null&&elapsed>=0&&elapsed<300)||(this.player._premiumHurtUntil||0)>this.time.now)){
          const pose=actionPose(frames,{attackElapsed:elapsed,hurt:(this.player._premiumHurtUntil||0)>this.time.now,hurtElapsed:Math.max(0,160-((this.player._premiumHurtUntil||0)-this.time.now))});this.player._catalogClipAction=null;this.player.anims.stop();this.player.setFrame(pose.frame);return;
        }
        if (animName === 'run') {
          this.player._catalogClipAction=null;
          const walk=this.gameConfig.gameType==='platformer'&&Math.abs(this.player.body.velocity.x)<(this.gameModeManager?.activeMode?.moveSpeed||220)*.65&&this.anims.exists('dyn_player-walk');
          this.player.play(walk?'dyn_player-walk':'dyn_player_run', true);
        } else if (animName === 'idle') {
          this.player.anims.stop();
          // Dedicated idle stance when the sheet carries one (idleFrameIndex,
          // added 2026-08-16); else the first run frame.
          this.player.setFrame(this.catalogAuthoredFrame(this.player,frames,'idle',true)??frames?.idleFrameIndex??0);
        } else if (animName === 'jump') {
          this.player.anims.stop();
          this.player.setFrame(this.catalogAuthoredFrame(this.player,frames,'jump',false)??frames?.jumpFrameIndex??1);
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

  publishProgress() {
    window.dispatchEvent(new CustomEvent('update-progress', {
      detail: { ...this.progress, gameType: this.gameConfig.gameType, completed: this.stageComplete, boss: this.bossVitals, loot: this.isGameOver ? [] : this.loot?.hud },
    }));
  }

  setBossHealth(name, hearts, max, notice = null) {
    this.bossVitals = { name, hearts, max }; // Technical artwork provenance is not player HUD content.
    this.publishProgress();
  }

  completeStage(continueInScene) {
    if (this.isGameOver || this.stageComplete) return;
    const { stage, levels } = this.progress;
    if (stage >= levels) {
      this.winGame();
      return;
    }

    this.stageComplete = true;
    this.physics.pause();
    if (this.scoreTimer) this.scoreTimer.paused = true;
    this.audio?.play('waveComplete');
    this.publishProgress();
    this.time.delayedCall(1250, () => {
      this.progress.stage++;
      if (!continueInScene) {
        this.pendingStage = { progress: this.progress, score: this.score, config: this.gameConfig, lootState: this.loot?.state };
        this.scene.restart();
        return;
      }
      this.stageComplete = false;
      this.keyStates = {};
      this.physics.resume();
      continueInScene();
      this.publishProgress();
    });
  }

  damagePlayer(cause = 'hit', amount = 1) {
    if (this.isGameOver || this.isGamePaused || this.stageComplete || this.damageImmune) return;
    if (this.loot?.absorb()) {
      this.damageImmune = true;
      this.time.delayedCall(900, () => { this.damageImmune = false; });
      return;
    }
    this.progress.hearts = Math.max(0, this.progress.hearts - amount);
    this.publishProgress();
    if (this.progress.hearts === 0) {
      this.hitObstacle(this.player, null, cause);
      return;
    }
    this.damageImmune = true;
    this.time.delayedCall(900, () => { this.damageImmune = false; });
    if(this.player)this.player._premiumHurtUntil=this.time.now+160;
    this.audio?.play('playerDamage');
    this.fx?.playerHit(this.player);
  }

  // Environmental deaths preserve a cause and bypass ordinary hit immunity.
  hitObstacle(_player, _other, cause = null) {
    if (this.isGameOver) return;

    this.isGameOver = true;
    this.deathCause = cause;
    const mode = this.gameModeManager?.activeMode;
    (mode?.contextBoss || mode?.boss?.context)?.clearAttacks();
    this.loot?.ward.setVisible(false);
    if (this.loot) this.publishProgress();
    if (this.progress.hearts > 0) {
      this.progress.hearts = 0;
      this.publishProgress();
    }
    this.audio?.finish(this.gameConfig.gameType === 'runner' ? 'collision' : 'playerDamage');

    this.physics.pause();
    this.player.anims.stop();

    // Play the impact BEFORE handing the screen to the React overlay. physics
    // is paused but tweens and the scene clock keep running, so the flash,
    // shake and debris all read. A scene.restart() (the retry path) clears this
    // timer, and the guard covers anything else that resets the run.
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
    this.loot?.ward.setVisible(false);
    if (this.loot) this.publishProgress();
    this.audio?.finish();

    this.physics.pause();
    this.player.anims.stop();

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
      this.drawNativeGroundBackdrop();
      const screenWidth = this.scale.width;
      const groundY = this.LOGICAL_FLOOR_Y - (this.cameras?.main?.scrollY || 0);
      this.bgLayers.forEach((layer) => {
        if(layer.__nativeBackdropRole){
          layer.x=nativeBackdropX(layer.__nativeBackdropLayout,scrollX,layer.__nativeBackdropOrdinal);
          layer.y=groundY;
        } else if (layer.__isParallaxTile) {
          // Wrapping scroll for generated layers — works in BOTH modes (runner uses
          // virtualScrollX, so its background finally moves). tilePosition is in
          // pre-scale texture pixels, hence the tileScale division. Bottom stays pinned
          // to the ground line so the strips are visible ABOVE the floor.
          layer.tilePositionX = (scrollX * (layer.__scrollSpeed || 0.1)) / (layer.tileScaleX || 1);
          layer.y = groundY;
        } else if (layer.__unifiedWorld || this.gameConfig.gameType === 'runner') {
          const viewWidth=screenWidth/(this.cameras.main.zoom||1);
          layer.x = screenWidth / 2 + (layer.__unifiedWorld?panoramaDrift(scrollX,layer.displayWidth,viewWidth):0);
        } else {
          layer.x = (screenWidth / 2) - (scrollX * (layer.__scrollSpeed || 0.1));
        }
      });
    }

    this.gameModeManager.update(time, delta);
    if((this.catalogWorldPreview||this.gameConfig.assetMeta?.assetPlan)&&!this.isGameOver&&!this.stageComplete&&this.player?.body&&time>=this.nextSourceFootstep){
      const b=this.player.body,m=this.gameConfig.gameType,grounded=b.blocked?.down||b.touching?.down;
      const moving=m==='runner'?grounded:m==='shooter'?Math.hypot(b.velocity.x,b.velocity.y)>40:grounded&&Math.abs(b.velocity.x)>40;
      if(moving){this.audio?.play('footstep');this.nextSourceFootstep=time+(m==='runner'?260:360);}
    }
    if (this.loot && !this.isGameOver && !this.stageComplete) {
      this.loot.tick(delta, this.gameConfig.gameType === 'runner' ? this.gameModeManager.activeMode : null);
    }
  }
}
