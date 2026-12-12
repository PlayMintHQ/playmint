import { parsePromptKeywords, generateTitle, generateProceduralLayout, generateWaveConfig, normalizeRunnerPacing } from './promptUtils.js';
import { generateAssetDirections } from './assetPipeline/promptDesigner.js';
import { isGeminiConfigured, generateJson } from './assetPipeline/providers/geminiImage.js';
import { compileDirector, directorPrompt, DIRECTOR_SCHEMA, applyDirector, assertDirector, applyCampaignOptions } from './gameDirector.js';
import { ACTION_WALK_SPEED_DEFAULT } from '../gameConfig.js';
import { offlineArtPreview,brokerEnabled } from './advanced/environment.js';
import {surpriseBrief} from './advanced/geminiArt.js';
import {creationOutcome} from './advanced/creationUsage.js';
import { requestGameplayIntent } from './advanced/gameplayIntent.js';

/**
 * PlayMint Local Generation Service
 * Builds game configurations locally, with optional structured Gemini intent
 * extraction. Cache-only and Quick Start never make the interpretation call.
 * Asset prompt design and image generation live in ./assetPipeline.
 */

/**
 * Generate a bounded game configuration, optionally interpreting intent with Gemini.
 * @param {string} promptText - User prompt text
 * @param {Function} onProgress - Progress callback
 * @param {Object} [options] - Optional overrides
 * @param {string} [options.mode] - Explicitly selected mode ('standard' | 'action_quest' | 'shooter_arena').
 *   When provided it ALWAYS wins over any mode the prompt text implies (client
 *   direction: the selected mode bubble is binding; the prompt defines the world).
 * @returns {Object} Game configuration object
 */
export async function generateGameConfig(promptText, onProgress = () => {}, options = {}) {
  let creationAttempt;
  try {
    onProgress('[SYSTEM] Initializing local game generation...', 10);

    // Parse the prompt to extract keywords and modifiers
    const parsed = parsePromptKeywords(promptText);
    onProgress('[SYSTEM] Analyzing prompt keywords and modifiers...', 20);

    // The user's explicit mode is authoritative, even when the prompt names a
    // different genre. Prompt inference is only a fallback when no mode was set.
    const resolvedMode = options.mode || parsed.mode;
    const gameType = resolvedMode === 'action_quest' ? 'platformer'
      : resolvedMode === 'shooter_arena' ? 'shooter'
      : 'runner';

    // Reject known contradictions/unsupported settings before spending an AI call.
    const localPlan = applyCampaignOptions(compileDirector(options.director === false ? '' : promptText,gameType),options);
    if(localPlan.unsupported.length)assertDirector(applyDirector({gameType},localPlan),localPlan);

    // One structured text call, omitted for explicit, previously qualified replays.
    creationAttempt=offlineArtPreview && brokerEnabled && options.director!==false ? (options.analysisRun || crypto.randomUUID()) : undefined;
    let interpretation = null;
    let interpretationUnavailable = false;
    let directorCalls = [];
    let cacheOnly = false; try { cacheOnly = localStorage.getItem('PM_FORCE_CACHE') === '1'; } catch { /* Storage can be unavailable in private sessions. */ }
    const interpretGameplay=promptText!==surpriseBrief(gameType) && options.director!==false && (brokerEnabled || !cacheOnly) && promptText?.trim();
    if (interpretGameplay && offlineArtPreview && brokerEnabled) {
      onProgress('[DIRECTOR] Understanding requested gameplay...',25);
      const result=await requestGameplayIntent(promptText,gameType,{run:creationAttempt,artFamily:options.artFamily,signal:options.signal,cancelToken:options.cancelToken});
      interpretation=result.interpretation;directorCalls=result.calls;
    } else if (interpretGameplay && isGeminiConfigured()) {
      onProgress('[DIRECTOR] Understanding requested gameplay...', 25);
      try { interpretation = await generateJson({prompt:directorPrompt(promptText,gameType),responseSchema:DIRECTOR_SCHEMA,label:'gameplay-director'}); } catch (e) { interpretationUnavailable=true; console.warn('[Director] Local rules used:',e?.kind || 'provider unavailable'); }
    }
    const plan = applyCampaignOptions(compileDirector(options.director === false ? '' : promptText,gameType,interpretation),options);
    plan.coverage = interpretation ? 'model-assisted' : 'local-rules';
    plan.warnings = interpretationUnavailable ? [{code:'gameplay_interpretation_fallback',message:'AI gameplay interpretation was unavailable. Only recognized local gameplay instructions were checked.'}] : [];
    plan.calls = directorCalls;
    if(plan.unsupported.length)assertDirector(applyDirector({gameType},plan),plan);
    // Theme may be null: prompts matching none of the predefined themes get their
    // art direction and title derived from the prompt text itself (no more
    // everything-defaults-to-ice).
    const theme = parsed.themeKey;
    const secondaryTheme = parsed.secondaryThemeKey || theme;

    // Generate game name
    const gameName = generateTitle(promptText, resolvedMode || 'standard', theme);
    onProgress(`[SYSTEM] Generated game: "${gameName}"...`, 30);

    // Set difficulty based on modifiers
    let difficulty = 5;
    if (parsed.modifiers.isHard || parsed.modifiers.hardcore) {
      difficulty = 8;
    } else if (parsed.modifiers.isSlow || parsed.modifiers.lessSpeed) {
      difficulty = 3;
    }

    // Set physics parameters with defaults
    let runSpeed = 400;
    let jumpForce = 700;
    let gravity = 1600;
    let obstacleDelay = 1200;
    let actionWalkSpeed = ACTION_WALK_SPEED_DEFAULT;
    let actionJumpHeight = 600;
    let actionGravity = 1400;
    let actionEnemyCount = 5;
    // Projectiles default ON for action quest (matches GAME_PRESETS) — prompt-generated
    // platformer games were shipping without their ranged attack unless the prompt
    // happened to contain a combat keyword. Runner mode ignores this flag.
    let actionProjectileEnabled = true;
    let worldWidth = 4000;

    // Shooter Arena defaults — no gravity/jump concept, so no tuning-table
    // overrides exist for these yet; difficulty scales wave/enemy count
    // (shooterWaves, from generateWaveConfig below).
    let shooterMoveSpeed = 260;
    let shooterFireRate = 500;
    let shooterProjectileSpeed = 500;
    let shooterFireRange = 400;
    let shooterEnemySpeed = 100;
    let shooterWorldWidth = 2000;
    let shooterWorldHeight = 1500;

    // Apply tuning parameters from table
    if (parsed.tuningParams.runSpeed) runSpeed = parsed.tuningParams.runSpeed;
    if (parsed.tuningParams.jumpForce) jumpForce = parsed.tuningParams.jumpForce;
    if (parsed.tuningParams.gravity) gravity = parsed.tuningParams.gravity;
    if (parsed.tuningParams.obstacleDelay) obstacleDelay = parsed.tuningParams.obstacleDelay;
    if (parsed.tuningParams.actionWalkSpeed) actionWalkSpeed = parsed.tuningParams.actionWalkSpeed;
    if (parsed.tuningParams.actionJumpHeight) actionJumpHeight = parsed.tuningParams.actionJumpHeight;
    if (parsed.tuningParams.actionGravity) actionGravity = parsed.tuningParams.actionGravity;
    if (parsed.tuningParams.actionEnemyCount != null) actionEnemyCount = parsed.tuningParams.actionEnemyCount;
    if (parsed.tuningParams.actionProjectileEnabled) actionProjectileEnabled = parsed.tuningParams.actionProjectileEnabled;
    if (parsed.tuningParams.worldWidth) worldWidth = parsed.tuningParams.worldWidth;

    // Apply individual modifiers
    if (parsed.modifiers.isFast || parsed.modifiers.moreSpeed) {
      runSpeed = Math.min(runSpeed * 1.3, 800);
    }
    if (parsed.modifiers.isSlow || parsed.modifiers.lessSpeed) {
      runSpeed = Math.max(runSpeed * 0.7, 200);
    }
    if (parsed.modifiers.highJump) {
      jumpForce = Math.min(jumpForce * 1.3, 1000);
      actionJumpHeight = Math.min(actionJumpHeight * 1.3, 900);
    }
    if (parsed.modifiers.isLowGravity) {
      gravity = Math.max(gravity * 0.6, 800);
      actionGravity = Math.max(actionGravity * 0.6, 600);
      jumpForce = Math.min(jumpForce * 1.1, 900);
    }
    if (parsed.modifiers.hardcore) {
      difficulty = 10;
      runSpeed = Math.min(runSpeed * 1.5, 800);
      obstacleDelay = Math.max(obstacleDelay * 0.6, 600);
      actionEnemyCount = Math.min(actionEnemyCount * 2, 15);
    }

    // Exact requested quantities win over broad words such as "fast" or "space".
    // Apply them before creating geometry so the level uses its final physics.
    ({runSpeed,jumpForce,gravity,obstacleDelay,actionWalkSpeed,actionJumpHeight,actionGravity,
      actionEnemyCount,actionProjectileEnabled,worldWidth,difficulty,shooterMoveSpeed,
      shooterFireRate,shooterProjectileSpeed,shooterFireRange,shooterEnemySpeed}={
      runSpeed,jumpForce,gravity,obstacleDelay,actionWalkSpeed,actionJumpHeight,actionGravity,
      actionEnemyCount,actionProjectileEnabled,worldWidth,difficulty,shooterMoveSpeed,
      shooterFireRate,shooterProjectileSpeed,shooterFireRange,shooterEnemySpeed,...plan.changes
    });

    // The runner obstacle interval is an interval in milliseconds and has to
    // stay above one jump's airtime or the level is unwinnable (no double
    // jump, and two obstacles never fit under one arc). Both the tuning table
    // and the modifier multipliers above can push a runSpeed as high as 800,
    // so this is re-checked against the FINAL physics — a difficulty keyword
    // shortens the interval, it never buys an impossible one.
    const pacing=normalizeRunnerPacing({ obstacleDelay, jumpForce, gravity });
    if(gameType==='runner')for(const field of ['obstacleDelay','jumpForce']){
      if(plan.changes[field]!==undefined && plan.changes[field]!==pacing[field])
        plan.unsupported.push(field+' is incompatible with playable runner jump timing');
    }
    if(plan.unsupported.length)assertDirector(applyDirector({gameType},plan),plan);
    ({obstacleDelay,jumpForce}=pacing);

    if (plan.changes.actionEnemyCount != null) actionEnemyCount = plan.changes.actionEnemyCount;
    // Wave/enemy-count scaling for Shooter Arena — analogous to the procedural
    // layout generators below, but shooter waves are computed at runtime by
    // ShooterMode, so this just seeds the starting counts.
    const shooterWaves = generateWaveConfig(difficulty);

    onProgress('[SYSTEM] Configured physics and gameplay parameters...', 40);

    // Generate procedural layout for platformer mode. The generator measures
    // its gaps against the physics the level will actually run with, so a
    // speed/gravity keyword can't leave an uncrossable chain behind.
    let layoutArray = [];
    if (gameType === 'platformer') {
      layoutArray = generateProceduralLayout(promptText, 'action_quest', worldWidth, difficulty, {
        walkSpeed: actionWalkSpeed,
        jumpHeight: actionJumpHeight,
        gravity: actionGravity
      });
      onProgress('[SYSTEM] Generated procedural level layout...', 50);
    } else if (gameType === 'shooter') {
      // Waves are generated at runtime in ShooterMode — no precomputed layout.
      layoutArray = null;
    } else {
      // For runner mode, create a simple layout
      layoutArray = [
        { x: 400, y: 900, scaleX: 1.5, hasEnemy: false },
        { x: 800, y: 850, scaleX: 1.2, hasEnemy: false },
        { x: 1200, y: 900, scaleX: 1.8, hasEnemy: difficulty > 3 },
        { x: 1600, y: 820, scaleX: 1.3, hasEnemy: false },
        { x: 2000, y: 880, scaleX: 1.5, hasEnemy: difficulty > 5 },
        { x: 2400, y: 850, scaleX: 1.4, hasEnemy: false },
        { x: 2800, y: 900, scaleX: 1.6, hasEnemy: difficulty > 7 },
        { x: 3200, y: 840, scaleX: 1.5, hasEnemy: false },
        { x: 3600, y: 850, scaleX: 3.0, hasEnemy: false }
      ];
    }

    onProgress('[SYSTEM] Creating asset design templates...', 60);

    // Create asset design directions based on theme
    const assetDesignDirections = generateAssetDirections(theme, secondaryTheme, promptText, gameType);

    onProgress('[SYSTEM] Compiling asset generation prompts...', 70);

    // Compile the final configuration
    let config = {
      gameType,
      gameName,
      difficulty,
      // The matched theme rides the config so every downstream consumer (static
      // theme fallback, localDesign accents, cache matcher candidateTheme) sees
      // the prompt's world instead of defaulting to 'ice'. May be null for
      // prompts matching no predefined theme — those stay prompt-derived.
      themeKey: theme,
      secondaryThemeKey: secondaryTheme,
      runSpeed,
      jumpForce,
      gravity,
      obstacleDelay,
      actionWalkSpeed,
      actionJumpHeight,
      actionGravity,
      actionEnemyCount,
      actionProjectileEnabled,
      shooterMoveSpeed,
      shooterFireRate,
      shooterProjectileSpeed,
      shooterFireRange,
      shooterEnemySpeed,
      shooterWaveCount: shooterWaves.waveCount,
      shooterEnemiesPerWave: shooterWaves.enemiesPerWave,
      // Aim assist targets the nearest enemy; firing remains a separate player
      // input. `true` restores manual twin-stick/mouse aiming.
      shooterManualAim: false,
      // Arena rules (edge / hazard pools) are NOT stamped here (2026-11-20). They
      // resolve at runtime from: explicit edits > the art director's verdict for
      // this prompt (assetMeta.arena, free: same design call) > prompt keywords
      // (resolveArenaRules). Stamping the keyword result here made it an
      // "explicit" value that the designer's verdict could never override.
      worldWidth: gameType === 'shooter' ? shooterWorldWidth : worldWidth,
      worldHeight: gameType === 'shooter' ? shooterWorldHeight : 1500,
      layoutArray,
      assetDesignDirections,
      // The originating prompt rides the config from here on: the asset cache
      // keys on it, and share links carry it (it was previously transient).
      creationAttempt,sourcePrompt: promptText || ''
    };
    // Plain boolean flag: truthy routes every Phaser consumer to dyn_* textures
    // (raw Pollinations fallback URLs are gone — Gemini is the only generator).
    // Keyless runs get null so the game boots straight onto static theme art;
    // failure paths also null it via toStaticThemeConfig.
    config.dynamicAssetUrls = isGeminiConfigured() ? true : null;

    config = assertDirector(applyDirector({...config,animationRequired:options.director!==false},plan),plan);
    onProgress('[DIRECTOR] Recognized gameplay settings validated.', 90);

    console.log('[Local Generation] Final config:', config);

    return {
      success: true,
      config,
      directorPlan: plan,
      directorCalls,
      logs: [`Generated locally: ${gameName} (${theme || 'custom'} theme, difficulty ${difficulty})`]
    };

  } catch (error) {
    if(creationAttempt && typeof window!=='undefined' && !error.directorBlocked)void creationOutcome(creationAttempt,'failed');
    console.error('[Local Generation Error]:', error);
    throw error;
  }
}
