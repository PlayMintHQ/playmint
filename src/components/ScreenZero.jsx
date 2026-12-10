import {buildLibraryLabGame,isMatchingLabReady,resolveLibraryFirstCreation} from '../game/assetPipeline/visualEngineLab.js';
import {composeLocalCity,LOCAL_CITY_RECIPES} from '../game/assetPipeline/localCityComposer.js';
import {isCatalogWorldPreview as isValidatedLabPack} from '../game/assetPipeline/catalogWorldPreview.js';
import {generateCatalogCreator as labNative} from '../game/assetPipeline/catalogCreator.js';
import {generateOfflinePremium as labPainted} from '../game/assetPipeline/offlinePremiumCreator.js';
import {generateExpandedWorld as labExpanded} from '../game/assetPipeline/expandedWorlds.js';
import { OFFLINE_PREMIUM_EXAMPLES } from '../game/assetPipeline/offlinePremiumCreator.js';
import { completeLibraryVisuals } from '../game/assetPipeline/libraryCompletion.js';
import { EXPANDED_WORLD_EXAMPLES } from '../game/assetPipeline/expandedWorlds.js';
import {withProjectilePowers} from '../game/combat/weaponProfiles.js';
import { generateHybridCreator, getPreparedCandidates } from '../game/assetPipeline/hybridCreator.js';
import {creationProgressStep} from '../game/assetPipeline/creationProgress.js';
import {assertOpenCreationResult,prepareCreationDesign,includeCreationDesignCost} from '../game/assetPipeline/openPromptPolicy.js';
import {designAssetPrompts} from '../game/assetPipeline/promptDesigner.js';
import {resetUsageTally,getUsageTally} from '../game/assetPipeline/providers/geminiImage.js';
import {generateAutomaticWorld,resolveCreationInput} from '../game/assetPipeline/automaticWorld.js';
import { CATALOG_COVERAGE, NATIVE_CREATOR_EXAMPLES } from '../game/assetPipeline/catalogCreator.js';
import ArtFamilySelect from './ArtFamilySelect';
import { resolveFamily } from '../game/visualQuality/families.js';
import { classifyGenerationError, generationFailureCause, mayRetryGeneration } from '../game/assetPipeline/generationErrors.js';
import { isCoherentFamily as isPremiumFamily } from '../game/visualQuality/worldQuality.js';
import { findGameMode, modeLabel, playableModes } from '../game/modes/catalog.js';
import { gameAudio } from '../game/audio';
import { useState, useRef, useEffect } from 'react';
import { GAME_PRESETS } from '../gameConfig';
import { applyNewGameSettings, applyDifficultyPreset } from '../game/gameplaySettings';
import { NORMAL_DIFFICULTY } from '../game/progression';
import { generateGameConfig } from '../game/geminiService';
import { isGeminiConfigured, createCancelToken } from '../game/assetPipeline';
import { generateOrRestoreAssets, makePromptKey, THEME_KEYS, pickRandomTheme, describeFailure, isGuestLimit, buildStaticBoot, buildPromptFallback, listQuickStartEntries, restoreQuickStartWorld, readCacheOnlyFlag } from '../game/assetCache';
import { QUICK_START_WORLDS, viewForMode, makeQuickStartKey, pickQuickStartWorld, recordQuickStartPick, readRecent, quickStartTitle } from '../game/quickStart';
import { withGameAdmission } from '../game/assetPipeline/gameAdmissionClient.js';
import * as metrics from '../game/metrics';
import AccountButton from '../auth/AccountButton';
import { QuotaOffer } from './CommercialPreview';
import AttachmentPreview from './AttachmentPreview';
import { appendReferenceText } from '../game/localAttachment.js';
import { useAuth } from '../auth/authContext';
import { IconCheck, IconGamepad, IconLock, IconRemix } from './Icons';
import { BetaHero, PlayMintLogo } from './BetaShell';
import { HomeSections } from './BetaPages';
import QuickStartPicker from './QuickStartPicker';
import { CreateGameSettings } from './GameplayControls';
import { remixOverParent, remixPromptFallback } from '../game/remix';

const BANNED_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'ass', 'dick', 'pussy', 'cock', 'nigger', 'faggot'];

const COMING_SOON_MODES = [
  { label: 'RPG Lite', art: '/assets/beta/soon-rpg.webp' },
  { label: 'Empire Builder', art: '/assets/beta/soon-empire.webp' },
  { label: 'Fighting Arena', art: '/assets/beta/soon-fighting.webp' },
  { label: 'Racing Rush', art: '/assets/beta/soon-racing.webp' },
  { label: 'Survival Mode', art: '/assets/beta/soon-survival.webp' },
  { label: 'Simulator World', art: '/assets/beta/soon-simulator.webp' },
];

const PROMPT_EXAMPLES = [
  { label: 'Tokyo samurai', prompt: 'A samurai adventure in futuristic Tokyo.' },
  { label: 'African city rooftops', prompt: 'A Runner across the rooftops of an African futuristic city.' },
  { label: 'Space station', prompt: 'A Shooter Arena in an abandoned space station.' },
];

const DEV_TOOLS = import.meta.env.DEV;
const HAS_ENV_GEMINI_KEY = !!import.meta.env.VITE_GEMINI_API_KEY;

const getRandomMode = (selectedMode) => {
  if (selectedMode) return selectedMode;
  return playableModes[Math.floor(Math.random() * playableModes.length)].key;
};

const getRandomDifficulty = () => {
  return Math.floor(Math.random() * 10) + 1;
};

const ScreenZero = ({ onPlaySaved, onGenerate, onClose, isOverlay, onStartTransition, onCompleteTransition, currentConfig, onMyGames, page = 'create' }) => {
  const libraryQuery=new URLSearchParams(location.search).get('library');
  const libraryReview=!!import.meta.env.PLAYMINT_FIXTURE_PREVIEW && libraryQuery==='only';
  const visualEngineLab=!!import.meta.env.PLAYMINT_VISUAL_ENGINE_LAB;
  const hybridEnabled=!visualEngineLab&&!!import.meta.env.PLAYMINT_HYBRID_PREVIEW && isGeminiConfigured() && !libraryReview;
  const catalogCreatorPreview=!!import.meta.env.PLAYMINT_FIXTURE_PREVIEW && !!import.meta.env.PLAYMINT_REVIEW_ROUTES && (visualEngineLab||hybridEnabled||libraryQuery!=='legacy');
  const useNativeCatalog=catalogCreatorPreview|| (!!import.meta.env.PLAYMINT_FIXTURE_PREVIEW && !!currentConfig?.catalogWorldPreview);
  const [automaticNewArt,setAutomaticNewArt]=useState(false);
  const [catalogError,setCatalogError]=useState('');
  const [partialReport,setPartialReport]=useState(null);
  const chooseNativeExample=example=>{setPrompt(example.prompt);setModeChoice(example.mode);setNeedsMode(false);setArtFamilyChoice(example.family||'retro');setCatalogError('');setPartialReport(null);};
  const [artFamilyChoice, setArtFamilyChoice] = useState(useNativeCatalog?(currentConfig?.artFamilyChoice||(['retro','illustrated','cinematic'].includes(new URLSearchParams(location.search).get('style'))?new URLSearchParams(location.search).get('style'):'retro')):currentConfig?.artFamilyChoice || 'auto');
  const offlineExamples=[...NATIVE_CREATOR_EXAMPLES.map(e=>({...e,family:'retro'})),...OFFLINE_PREMIUM_EXAMPLES,...EXPANDED_WORLD_EXAMPLES,...(visualEngineLab?LOCAL_CITY_RECIPES:[])].filter(e=>artFamilyChoice==='auto'||e.family===artFamilyChoice);
  const [handoff] = useState(() => {
    if (isOverlay || currentConfig?.remixParentTitle || window.location.hash) return null;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('mode')) return null;
    return { mode: findGameMode(params.get('mode')), prompt: params.get('prompt')?.slice(0, 600) };
  });
  const [prompt, setPrompt] = useState(() => handoff?.prompt ?? currentConfig?.sourcePrompt ?? '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [transitionPhase, setTransitionPhase] = useState('idle');
  const [initialMode] = useState(() => findGameMode(currentConfig?.gameType)?.key ?? null);
  const [modeChoice, setModeChoice] = useState(handoff?.mode?.key ?? (handoff ? null : undefined));
  const [needsMode, setNeedsMode] = useState(Boolean(handoff && !handoff.mode?.playable));
  const selectedMode = modeChoice === undefined ? initialMode : modeChoice;
  const freeCreator = !libraryReview && !currentConfig?.remixParentTitle;
  const modeOptions = freeCreator || modeChoice !== undefined ? { mode: selectedMode } : { suggestedMode: selectedMode };
  const [settingsByMode, setSettingsByMode] = useState({});
  const showCreationSettings = page === 'create' && !isOverlay && !currentConfig?.remixParentTitle;
  // Gameplay overrides are applied at boot, after cached or generated artwork
  // has been resolved. They do not affect cache keys or requested art slots.
  const creationOverrides = showCreationSettings && modeChoice ? settingsByMode[modeChoice] : undefined;
  const [terminalLogs, setTerminalLogs] = useState([]);
  const [progress, setProgress] = useState(0);
  const [toastMessage, setToastMessage] = useState('');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('GEMINI_API_KEY') || '');
  // "Cache only" (persisted): hard no-image-spend mode — the cache ladder reuses
  // matched art or boots built-in theme art, never generating images. The asset
  // cache reads PM_FORCE_CACHE itself at run start; this state only drives the UI.
  const [cacheOnly, setCacheOnly] = useState(() => {
    try { return localStorage.getItem('PM_FORCE_CACHE') === '1'; } catch { return false; }
  });
  // "Force fresh" (persisted): the opposite knob — skip the cache lookup AND the
  // matcher and generate brand-new art. Mutually exclusive with Cache only.
  const [forceFresh, setForceFresh] = useState(() => {
    try { return localStorage.getItem('PM_FORCE_FRESH') === '1'; } catch { return false; }
  });
  const toggleCacheOnly = () => {
    setCacheOnly((prev) => {
      const next = !prev;
      try {
        if (next) { localStorage.setItem('PM_FORCE_CACHE', '1'); localStorage.removeItem('PM_FORCE_FRESH'); localStorage.removeItem('PM_DEMO_MODE'); }
        else localStorage.removeItem('PM_FORCE_CACHE');
      } catch { /* private mode — session-only toggle */ }
      if (next) { setForceFresh(false); setDemoMode(false); }
      return next;
    });
  };
  const toggleForceFresh = () => {
    setForceFresh((prev) => {
      const next = !prev;
      try {
        if (next) { localStorage.setItem('PM_FORCE_FRESH', '1'); localStorage.removeItem('PM_FORCE_CACHE'); }
        else localStorage.removeItem('PM_FORCE_FRESH');
      } catch { /* private mode — session-only toggle */ }
      if (next) setCacheOnly(false);
      return next;
    });
  };
  // "Demo mode" (persisted): developer switch for showcase asset generation —
  // forces the top-tier Gemini model on every slot (pipeline.js's
  // runState.demoMode), targeting ≈$1+/game instead of the ~$0.33 cost default.
  // Implies Force fresh (a demo run must always generate new art, never reuse a
  // cheap-tier cache hit) and clears Cache only (spending and refusing to spend
  // are contradictory). Gated behind a confirm on the ON transition only — it's
  // real, non-trivial money per click.
  const [demoMode, setDemoMode] = useState(() => {
    try { return localStorage.getItem('PM_DEMO_MODE') === '1'; } catch { return false; }
  });
  const toggleDemoMode = () => {
    if (!demoMode) {
      const ok = window.confirm('Demo mode generates every asset on the top-tier Gemini model — expect roughly $1+ per game. Continue?');
      if (!ok) return;
    }
    setDemoMode((prev) => {
      const next = !prev;
      try {
        if (next) localStorage.setItem('PM_DEMO_MODE', '1');
        else localStorage.removeItem('PM_DEMO_MODE');
      } catch { /* private mode — session-only toggle */ }
      if (next) {
        setCacheOnly(false);
        try { localStorage.removeItem('PM_FORCE_CACHE'); } catch { /* private mode */ }
        setForceFresh(true);
        try { localStorage.setItem('PM_FORCE_FRESH', '1'); } catch { /* private mode */ }
      }
      return next;
    });
  };
  const [keyInput, setKeyInput] = useState('');
  const [isEditingKey, setIsEditingKey] = useState(false);
  const [phaserLoaded, setPhaserLoaded] = useState(false);
  // { reason, config, retry, boot, themeKey } while the user chooses what to do after a failed run.
  const [fallbackChoice, setFallbackChoice] = useState(null);
  const { status: authStatus, user: authUser, openSignIn } = useAuth();
  const canSignIn = authStatus === 'guest';
  // Cancellation for the in-flight generation run. Every new run cancels the
  // previous one, and unmounting (✕ Close, successful boot, logo re-open cycle)
  // cancels whatever is still running — this is what makes the Generate button
  // work again after abandoning a run instead of requiring a page refresh.
  const labBootRef=useRef(null);
  const runTokenRef = useRef(null);
  const creationProgressRef = useRef(null);
  const beginRun = () => {
    runTokenRef.current?.cancel();
    labBootRef.current=null;
    runTokenRef.current = createCancelToken();
    creationProgressRef.current = null;
    return runTokenRef.current;
  };
  useEffect(() => () => { runTokenRef.current?.cancel(); }, []);

  useEffect(() => {
    const handleFileComplete = (e) => {
      const key = e.detail?.key;
      setTerminalLogs(prev => [...prev, `[Asset Loader] Loaded asset texture: ${key}...`]);
    };
    const handleLoadComplete = () => {
      if(visualEngineLab)return;
      setTerminalLogs(prev => [...prev, `[ENGINE] WebGL dynamic textures bound successfully.`]);
      setPhaserLoaded(true);
    };
    
    window.addEventListener('phaser-file-complete', handleFileComplete);
    const handleLabReady=e=>{if(visualEngineLab&&isMatchingLabReady(labBootRef.current,e.detail)){setTerminalLogs(prev=>[...prev,'[ENGINE] Requested world textures verified.']);setPhaserLoaded(true);}};
    window.addEventListener('phaser-lab-ready',handleLabReady);
    window.addEventListener('phaser-load-complete', handleLoadComplete);
    
    return () => {
      window.removeEventListener('phaser-file-complete', handleFileComplete);
      window.removeEventListener('phaser-lab-ready',handleLabReady);
      window.removeEventListener('phaser-load-complete', handleLoadComplete);
    };
  }, []);

  // Two separate timers, one per phase step. They must NOT live in a single effect
  // run: with transitionPhase as a dependency, the 'compiling'→'fading' state change
  // re-runs the effect and its cleanup would cancel the pending "done" timer — leaving
  // this full-screen container mounted invisibly over the game, swallowing every click.
  useEffect(() => {
    // Overlay mode drives its own phases in processPrompt/startCompilationSequence:
    // a phaser-load-complete fired by the game running UNDERNEATH (e.g. a restart)
    // must not push the overlay to 'done' mid-generation — 'done' sets
    // pointerEvents:none and would silently swallow the Close button.
    if (isOverlay) return;
    if (phaserLoaded && transitionPhase === 'compiling') {
      setProgress(100);
      setTerminalLogs(prev => [...prev, '[ENGINE] World gate synchronized! Starting game...']);

      const fadeTimer = setTimeout(() => {
        setTransitionPhase('fading');
      }, 1000);
      return () => clearTimeout(fadeTimer);
    }
    if (transitionPhase === 'fading') {
      const doneTimer = setTimeout(() => {
        setTransitionPhase('done');
        if (onCompleteTransition) onCompleteTransition();
      }, 1000);
      return () => clearTimeout(doneTimer);
    }
  }, [phaserLoaded, transitionPhase]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    if (isGenerating) return;
    gameAudio.prepare(e.nativeEvent);
    // processPrompt handles its own failures; this catch is a backstop so an
    // unexpected throw can never strand the button in its disabled state.
    // Read the submitted field, including mobile keyboard/autofill updates.
    const submitted = new FormData(e.currentTarget).get('gamePrompt');
    const text = typeof submitted === 'string' ? submitted : prompt;
    setPrompt(text);
    processPrompt(text).catch(console.error);
  };

  // Terminal pipeline failure never dead-ends the flow: boot the game on built-in
  // theme art instead (dynamicAssetUrls null routes every texture pick to the
  // static theme set). Prompt-generated configs carry the matched themeKey since
  // 2026-09-22 (geminiService stamps it), so a "jungle world" fallback boots the
  // forest theme. Custom worlds have no curated set of their own: pick one of the
  // five complete worlds at random, never default every unknown prompt to ice.
  // Presets always carry a built-in themeKey, so this never has to guess a world.
  const toStaticThemeConfig = (config) => ({
    ...config,
    themeKey: THEME_KEYS.includes(config.themeKey) ? config.themeKey : 'ice',
    dynamicAssetUrls: null,
    preloadedImages: null,
    assetMeta: null
  });

  // A failed run. Built-in world prompt → boot that world WITH a notice saying why.
  // Custom world → offer a retry or a playable level with built-in artwork.
  const failToStatic = (err, config, retry, boot) => {
    const reason = err?.fallbackReason || describeFailure(err);
    const premium = isPremiumFamily(resolveFamily(config?.artFamilyChoice || config?.artFamily,config?.sourcePrompt));
    if (!premium && THEME_KEYS.includes(config?.themeKey)) {
      const { config: fallback } = buildPromptFallback(config, config.themeKey, reason);
      setTerminalLogs(prev => [...prev, `[ASSETS] ${fallback.staticNotice}`]);
      boot(fallback);
      return;
    }
    setTerminalLogs(prev => [...prev, `[ASSETS] ${reason}`]);
    setFallbackChoice({ reason, kind:classifyGenerationError(generationFailureCause(err)), config, retry, boot, themeKey: THEME_KEYS.includes(config?.themeKey) ? config.themeKey : pickRandomTheme(), guestLimit: isGuestLimit(err?.fallbackReason || err) });
  };
  const resetToPrompt = () => {
    labBootRef.current=null;
    setFallbackChoice(null);
    setIsGenerating(false);
    setTransitionPhase('idle');
    setProgress(0);
    setPhaserLoaded(false);
  };

  // Shared asset-phase progress handler: pipeline liveness ticks carry a pct with
  // null text (skip the log), and the bar must never move backwards mid-compile
  // (the pipeline's design-step report of 73 lands after the UI already showed 75).
  const assetProgressHandler = (logText, progressVal) => {
    if (logText) setTerminalLogs(prev => [...prev, logText]);
    if (creationProgressRef.current) {
      const next=creationProgressStep(creationProgressRef.current,logText,progressVal);
      creationProgressRef.current=next;
      setProgress(next.percent);
    } else if (progressVal != null) setProgress(p => logText?.startsWith('[ARTWORK] ') ? progressVal : Math.max(p, progressVal));
  };

  // Preset cache hits reuse ART only: the freshly rolled preset config (new
  // difficulty every run) keeps its values; the cached run contributes the game
  // id and the dyn_* routing flag. Fresh runs boot the wrapper's stamped config.
  const presetBootConfig = (freshConfig, result) => result.fromCache
    ? { ...freshConfig, gameId: result.config.gameId, sourcePrompt: result.config.sourcePrompt, dynamicAssetUrls: true }
    : result.config;

  // Quick Start art (2026-11-07): the picked pool world, then up to two other
  // worlds if one can't be served, then a built-in world. Each attempt rebuilds
  // the config for ITS world (title, physics, layout), so the art and the title
  // always agree.
  const resolveQuickStartArt = (firstConfig, qs, token) => withGameAdmission(undefined, async (admission) => {
    const tried = new Set();
    let pick = qs.pick;
    let config = firstConfig;
    if (isPremiumFamily(config.artFamilyChoice)) {
      if (!pick?.world) throw new Error('Choose a world for premium artwork.');
      const res = await generateOrRestoreAssets({config,userPrompt:pick.world.prompt,promptKey:makePromptKey(pick.world.prompt,config.gameType),onProgress:assetProgressHandler,cancelToken:token,admission});
      if (res.staticBoot) throw new Error('Premium artwork is not ready.');
      recordQuickStartPick(qs.view,pick.world.id);
      return res;
    }
    let fallback = null;
    for (let i = 0; i < 3 && pick; i++) {
      tried.add(pick.world.id);
      if (i > 0) config = await buildQuickStartConfig(qs.mode, pick.world);
      const res = await restoreQuickStartWorld({
        world: pick.world, view: qs.view, config, knownEntries: qs.known,
        generate: pick.generate, onProgress: assetProgressHandler, cancelToken: token, admission
      });
      if (res) {
        if (!res.staticBoot) {
          recordQuickStartPick(qs.view, pick.world.id);
          return res;
        }
        fallback ??= res;
      }
      const unavailableWorld = pick.world.label;
      setTerminalLogs(prev => [...prev, `[CACHE] "${unavailableWorld}" could not be loaded — picking another world.`]);
      pick = pickQuickStartWorld(qs.view, { cachedIds: qs.cachedIds, canSpend: false, recent: [...readRecent(qs.view), ...tried] });
      if (pick && tried.has(pick.world.id)) pick = null;
    }
    if (fallback) return fallback;
    const themeKey = THEME_KEYS.includes(config.themeKey) ? config.themeKey : pickRandomTheme();
    return buildStaticBoot({ ...config, gameName: config.gameName }, themeKey, null);
  });

  // A Quick Start boots its OWN config (rolled for the world) with the result's art routing.
  const bootConfigFor = (newConfig, gen, qs) => (qs ? gen.config : presetBootConfig(newConfig, gen));

  const startCompilationSequence = async (newConfig, promptText, cacheKey = null, qs = null) => {
    if (isOverlay) {
      // Overlay runs show the same compiler terminal as the first-run flow
      // ('compiling' is the phase the progress UI actually renders — the old
      // 'expanding' phase rendered nothing, which read as "Generate does nothing").
      const token = beginRun();
      // The timing clock starts at the click, not inside the cache module: the
      // number the client quotes is what THEY wait, prompt parsing included.
      metrics.beginRun('generate', {
        via: 'overlay',
        gameType: newConfig.gameType,
        promptChars: (promptText || '').length
      });
      setIsGenerating(true);
      setTransitionPhase('compiling');
      setPhaserLoaded(false);
      setTerminalLogs([
        `[PROMPT] Input -> ${promptText ? `"${String(promptText).substring(0, 32)}"` : 'Quick Start Preset'}`,
        `[ASSETS] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : 'built-in theme artwork (no API key)'}...`
      ]);
      setProgress(10);
      try {
        const gen = qs
          ? await resolveQuickStartArt(newConfig, qs, token)
          : await generateOrRestoreAssets({
            config: newConfig,
            promptKey: cacheKey,
            onProgress: assetProgressHandler,
            cancelToken: token
          });
        if (token.cancelled) {
          metrics.cancelRun();
          return; // stale run — the user moved on
        }
        metrics.mark('assets-ready');
        setTransitionPhase('done');
        onGenerate('custom', { ...bootConfigFor(newConfig, gen, qs), preloadedImages: gen.preloadedImages, assetMeta: gen.assetMeta });
      } catch (err) {
        if (token.cancelled || err.cancelled) {
          metrics.cancelRun();
          return; // cancelled ≠ failed — no static boot
        }
        metrics.mark('assets-failed');
        console.error('[Compilation Error] Overlay generation failed, using static theme:', err);
        if (isPremiumFamily(newConfig.artFamilyChoice)) {
          failToStatic(err,newConfig,()=>startCompilationSequence(newConfig,promptText,cacheKey,qs),cfg=>{setTransitionPhase('done');onGenerate('custom',cfg);});
        } else { setTransitionPhase('done'); onGenerate('custom', toStaticThemeConfig(newConfig)); }
      } finally {
        setIsGenerating(false); // the latch can never stick again
      }
      return;
    }

    metrics.beginRun('generate', {
      via: qs ? 'quickstart' : promptText ? 'prompt' : 'preset',
      gameType: newConfig.gameType,
      promptChars: (promptText || '').length
    });
    setIsGenerating(true);
    setTransitionPhase('compiling');
    setPhaserLoaded(false);
    // NOTE: no onStartTransition(newConfig) here — booting Phaser before assets
    // exist would render missing-texture boxes for textures the preloaded boot
    // replaces anyway. The single boot happens below with preloadedImages.

    const displayPrompt = promptText ? `"${promptText.substring(0, 32)}"` : "Quick Start Preset";
    const themeName = (newConfig.themeKey || 'default').toUpperCase();
    const modeName = modeLabel(newConfig.gameType).toUpperCase();
    const difficulty = newConfig.difficulty || 5;

    // Shooter has no gravity/jump concept — report move speed + wave count instead.
    const physicsLine = newConfig.gameType === 'shooter'
      ? `Move: ${newConfig.shooterMoveSpeed || 260}px/s · Waves: ${newConfig.shooterWaveCount || 5} · Diff: ${difficulty}/10`
      : (() => {
          const gravity = newConfig.gameType === 'platformer'
            ? (newConfig.actionGravity || 1400)
            : (newConfig.gravity || 1600);
          const speed = newConfig.gameType === 'platformer'
            ? `Jump: ${newConfig.actionJumpHeight || 550}px`
            : `Speed: ${newConfig.runSpeed || 400}px/s`;
          return `Gravity: ${gravity}m/s² · ${speed} · Diff: ${difficulty}/10`;
        })();

    setTerminalLogs([
      "[SYSTEM] Booting PlayMint Generative Engine v2.0...",
      `[PROMPT] Input -> ${displayPrompt}`,
      `[THEME]  Mapping assets -> [${themeName} THEME, ${modeName}]`,
      `[PHYSIC] ${physicsLine}`,
      "[ENGINE] Synchronizing WebGL canvas & establishing world gate...",
      `[ASSETS] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : 'built-in theme artwork (no API key)'}...`
    ]);
    setProgress(75);

    const runToken = beginRun();
    try {
      const gen = qs
        ? await resolveQuickStartArt(newConfig, qs, runToken)
        : await generateOrRestoreAssets({
          config: newConfig,
          promptKey: cacheKey,
          onProgress: assetProgressHandler,
          cancelToken: runToken
        });

      if (runToken.cancelled) return;
      metrics.mark('assets-ready');
      setTerminalLogs(prev => [...prev, '[ENGINE] Booting game scene and registering WebGL textures...']);
      onStartTransition({
        ...applyNewGameSettings({ ...bootConfigFor(newConfig, gen, qs), assetMeta: gen.assetMeta }, creationOverrides),
        remixParentId: currentConfig?.remixParentId || null,
        remixParentTitle: currentConfig?.remixParentTitle || null,
        preloadedImages: gen.preloadedImages
      });
    } catch (err) {
      if (runToken.cancelled || err?.cancelled) return;
      metrics.mark('assets-failed');
      // Stay in the 'compiling' phase: the static boot fires phaser-load-complete,
      // which drives the normal 100% → fade sequence.
      console.error('[Compilation Error] Preset asset generation failed, using static theme:', err);
      if (isPremiumFamily(newConfig.artFamilyChoice)) {
        failToStatic(err,newConfig,()=>startCompilationSequence(newConfig,promptText,cacheKey,qs),cfg=>onStartTransition(applyNewGameSettings(cfg,creationOverrides)));
        return;
      }
      setTerminalLogs(prev => [...prev, `[ASSETS] ${describeFailure(err)} Launching with the built-in artwork.`]);
      onStartTransition({
        ...applyNewGameSettings(toStaticThemeConfig(newConfig), creationOverrides),
        ...(isGuestLimit(err) ? { staticNotice: `${describeFailure(err)} Playing the built-in artwork instead.` } : {}),
        remixParentId: currentConfig?.remixParentId || null,
        remixParentTitle: currentConfig?.remixParentTitle || null
      });
    }
  };

  // A remix in progress (the "Remixing: X" banner): the typed text is an edit
  // of the parent game, applied over its art — see src/game/remix.js.
  const remixBase = !isOverlay && currentConfig?.remixParentTitle ? currentConfig?.remixBase : null;

  const runRemix = async (text) => {
    metrics.beginRun('generate', { via: 'remix', promptChars: text.length });
    setIsGenerating(true);
    setTransitionPhase('compiling');
    setTerminalLogs([`[REMIX] Remixing "${remixBase.title || 'game'}"${text ? ` — "${text.substring(0, 40)}"` : ''}`]);
    setProgress(10);
    setPhaserLoaded(false);
    const token = beginRun();
    let cacheOnlyOn = false;
    try { cacheOnlyOn = localStorage.getItem('PM_FORCE_CACHE') === '1'; } catch { /* private mode */ }
    try {
      // Cache only / keyless: no redraw is possible — a typed change goes through
      // the normal (no-spend) generation path below with the parent's world.
      const remixed = (cacheOnlyOn || !isGeminiConfigured()) && text
        ? null
        : await remixOverParent({ remixBase, typedText: text, onProgress: assetProgressHandler, cancelToken: token });
      if (token.cancelled) { metrics.cancelRun(); return; }
      if (remixed && !remixed.regenerate) {
        metrics.mark('assets-ready');
        setTerminalLogs(prev => [...prev, `[REMIX] ${remixed.summary || 'Remix ready'}`, '[ENGINE] Booting game scene and registering WebGL textures...']);
        onStartTransition({
          ...remixed.config,
          remixParentId: currentConfig?.remixParentId || null,
          remixParentTitle: currentConfig?.remixParentTitle || null,
          preloadedImages: remixed.preloadedImages,
          assetMeta: remixed.assetMeta
        });
        return;
      }
      metrics.cancelRun();
      const fallbackPrompt = remixed?.regenerate ? remixed.prompt : remixPromptFallback(remixBase, text);
      setTerminalLogs(prev => [...prev, `[REMIX] Generating a new version of the game: "${fallbackPrompt.substring(0, 60)}"`]);
      await generateFromPrompt(fallbackPrompt || text);
    } catch (err) {
      if (token.cancelled || err?.cancelled) { metrics.cancelRun(); return; }
      console.error('[Remix] failed, generating from the description instead:', err);
      metrics.cancelRun();
      setTerminalLogs(prev => [...prev, `[REMIX] ${describeFailure(err)} Generating from the original description instead.`]);
      await generateFromPrompt(remixPromptFallback(remixBase, text) || text);
    }
  };

  // Resolves after the browser has PAINTED the current React state. Generation
  // starts with synchronous work (prompt parsing) or a slow lookup; without this
  // yield the compile screen only appeared after that work finished.
  const nextPaint = () => new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') { setTimeout(resolve, 0); return; }
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });

  const launchAutomaticWorld=async()=>{
    if(isGenerating||!findGameMode(selectedMode)?.playable)return;
    const token=beginRun();
    setCatalogError('');setPartialReport(null);setFallbackChoice(null);
    setIsGenerating(true);setTransitionPhase('compiling');setPhaserLoaded(false);setProgress(5);
    setTerminalLogs(['[LIBRARY] Creating a new game from the selected mode and art style.']);
    try{
      await nextPaint();
      const config=await generateAutomaticWorld({mode:selectedMode,style:artFamilyChoice,buildConfig:async(text,mode)=>(await generateGameConfig(text,()=>{},{mode})).config,overrides:creationOverrides,onProgress:assetProgressHandler,cancelToken:token});
      if(token.cancelled)return;
      const ready=import.meta.env.PLAYMINT_FIXTURE_PREVIEW?withProjectilePowers(config):config;
      showToast('Private library preview — existing artwork, not commercially approved. Saving and publishing are disabled.');
      if(isOverlay){setTransitionPhase('done');onGenerate('custom',ready);}
      else onStartTransition(ready);
    }catch(error){if(!token.cancelled&&!error?.cancelled){resetToPrompt();setCatalogError(error?.message||'Automatic game could not be loaded.');showToast('Automatic game could not be loaded. Please try again.');}}
    finally{if(!token.cancelled)setIsGenerating(false);}
  };

  const processPrompt = async (input) => {
    if(freeCreator && !findGameMode(selectedMode)?.playable){showToast('Select the game mode you want first.');return;}
    const creation=freeCreator?resolveCreationInput(input,{mode:selectedMode,style:artFamilyChoice,useNativeCatalog,aiEnabled:hybridEnabled,cacheOnly:readCacheOnlyFlag(),preferLibrary:!!import.meta.env.PLAYMINT_FIXTURE_PREVIEW&&!automaticNewArt}):{text:input.trim(),automatic:null,route:'prompt'};
    const text=creation.text;
    if(visualEngineLab&&!text){setCatalogError('Choose an explicit library recipe or enter a supported description. No previous game will be launched.');return;}
    if(freeCreator&&creation.route==='library'){await launchAutomaticWorld();return;}
    if(freeCreator&&creation.route==='legacy'){await generateRandom();return;}
    // A pasted link is not a game description.
    if (text && !text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '').trim()) {
      showToast('That looks like a link — describe the game you want instead.');
      return;
    }
    if(useNativeCatalog){
      setCatalogError('');setPartialReport(null);
      if(!text){setCatalogError('Enter your own game description above, then press Generate. No example is required.');return;}
      // A catalog miss is a routing decision, never a request to change the prompt.
      if(BANNED_WORDS.some(word=>new RegExp('\\b'+word+'\\b','i').test(text))){setCatalogError('Describe a playable world without prohibited words.');return;}
      const token=beginRun();
      creationProgressRef.current={phase:'planning',percent:5};
      setIsGenerating(true);setTransitionPhase('compiling');setPhaserLoaded(false);setProgress(5);
      setTerminalLogs([creation.automatic?'[SYSTEM] Inventing a game automatically — checking compatible library resources and AI completion.':'[SYSTEM] Reading your game description before checking reusable artwork.']);
      await nextPaint();
      let previewConfig=null;
      try{
        const result=await generateGameConfig(text,assetProgressHandler,modeOptions);
        previewConfig={...result.config,artFamilyChoice,sourcePrompt:text,autoSaveExempt:true};
        let config=visualEngineLab?await resolveLibraryFirstCreation({config:previewConfig,prompt:text,family:resolveFamily(artFamilyChoice,text),recipes:offlineExamples,cancelToken:token,
          loadRecipe:()=>buildLibraryLabGame({config:previewConfig,prompt:text,family:resolveFamily(artFamilyChoice,text),recipes:offlineExamples,loaders:{native:labNative,painted:labPainted,expanded:labExpanded,compose:composeLocalCity},overrides:creationOverrides,onProgress:assetProgressHandler,cancelToken:token}),
          resolveSlots:async()=>{
            const resolveAssets=options=>generateOrRestoreAssets({...options,admission:null,promptKey:makePromptKey(text,result.config.gameType),libraryOnly:!options.exactOnly,cacheOnlyOverride:true,libraryProbe:!options.exactOnly});
            const generated=await generateHybridCreator({...previewConfig,unifiedSourcePreview:true},text,{aiEnabled:false,qualifiedOnly:['illustrated','cinematic'].includes(resolveFamily(artFamilyChoice,text)),allowSourcePreview:false,openCreation:true,strictActorMotion:true,previewScope:'guest',preparePartial:true,offlinePremium:true,universal:true,restoreExact:resolveAssets,resolveLibraryOnly:resolveAssets,overrides:creationOverrides,onProgress:assetProgressHandler,cancelToken:token});
            return {...generated,autoSaveExempt:true,assetMeta:{...generated.assetMeta,visualEngineLab:{revision:2,route:'individual-slots',reviewOnly:true}}};
          }}):await withGameAdmission(undefined,async admission=>{
          const aiEnabled=hybridEnabled&&!readCacheOnlyFlag();
          const interpretation=freeCreator&&aiEnabled?await prepareCreationDesign({admission,config:result.config,prompt:text,family:resolveFamily(artFamilyChoice,text),design:designAssetPrompts,resetUsage:resetUsageTally,readUsage:getUsageTally,cancelToken:token,onProgress:assetProgressHandler}):null;
          const resolveAssets=options=>generateOrRestoreAssets({...options,admission,promptKey:makePromptKey(text,result.config.gameType)});
          const generated=await generateHybridCreator({...result.config,artFamilyChoice,unifiedSourcePreview:!!(freeCreator&&import.meta.env.PLAYMINT_HYBRID_PREVIEW)},text,{aiEnabled,qualifiedOnly:['illustrated','cinematic'].includes(resolveFamily(artFamilyChoice,text)),allowSourcePreview:!freeCreator,openCreation:freeCreator,strictActorMotion:!!(freeCreator&&aiEnabled&&import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW),previewScope:authStatus==='guest'?'guest':authStatus==='authed'&&authUser?.id?'account:'+authUser.id:null,preparePartial:true,offlinePremium:true,universal:true,restoreExact:resolveAssets,resolveLibraryOnly:resolveAssets,generatePartial:options=>completeLibraryVisuals({...options,admission}),overrides:creationOverrides,onProgress:assetProgressHandler,cancelToken:token,generateHybrid:resolveAssets});
          const final=includeCreationDesignCost(generated,interpretation);
          if(interpretation&&final.assetMeta?.cost)metrics.annotate({estUsd:final.assetMeta.cost.estUsd});
          return final;
        });
        if(token.cancelled)return;
        if(freeCreator)assertOpenCreationResult(config,{gameType:findGameMode(selectedMode).gameType,family:resolveFamily(artFamilyChoice,text),prompt:text});
        creationProgressRef.current={phase:'ready',percent:95};setProgress(95);
        if(creation.automatic)config={...config,layoutSeed:Math.floor(Math.random()*0x100000000).toString(36)+'-'+Date.now().toString(36),assetMeta:{...config.assetMeta,automaticCreation:{source:'hybrid',world:creation.automatic,mode:config.gameType,family:config.artFamily}}};
        if(import.meta.env.PLAYMINT_FIXTURE_PREVIEW)config=withProjectilePowers(config);
        if(visualEngineLab){if((!isValidatedLabPack(config)&&config.assetMeta?.visualQuality?.coherence?.complete!==true)||!config.assetMeta?.visualEngineLab||!config.dynamicAssetUrls)throw Error('Incomplete library assets. No substitute launched.');const bootId=crypto.randomUUID();labBootRef.current=bootId;config={...config,quickStartWorld:null,visualEngineLabBootId:bootId};setPhaserLoaded(false);const stats=config.assetMeta.visualEngineLab;showToast('Library art ready — 0 new AI calls. '+(Number.isFinite(stats.decodedCacheHits)?stats.decodedCacheHits+' cached image/atlas hits. ':'Individual slot matching. ')+'Private review.');}
        if(config.assetMeta?.nativeCastPreview)showToast('Native library preview: Gothic adventurer'+(config.gameType==='platformer'?', hell hounds, ghosts and demon':'')+'. Some motion clips remain unverified. Not saved or published.');
        if(config.assetMeta?.unifiedLibrary?.reviewOnly)showToast('Staging artwork review: compatible source assets reused. This test game is not saved or published automatically.');
        const missing=config.assetMeta?.assetPlan?.pendingSlots||[];
        if(missing.length)showToast('Preview: some requested elements are not available ('+missing.join(', ')+'). Compatible art is retained.');
        if(isOverlay){setTransitionPhase('done');onGenerate('custom',config);}
        else onStartTransition(config);
      }catch(err){
        if(!token.cancelled){
          const kind=classifyGenerationError(generationFailureCause(err));
          const searched=err.librarySearch?.sourceCount;
          const missing=Array.isArray(err.libraryMiss?.missingSlots||err.missingSlots)?[...new Set(err.libraryMiss?.missingSlots||err.missingSlots)].filter(s=>typeof s==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(s)):[];
          const reuse=Array.isArray(err.libraryMiss?.reusedSlots||err.reusedSlots)?new Set(err.libraryMiss?.reusedSlots||err.reusedSlots).size:0;
          const details=(searched?' '+searched+' imported indexes searched; this is not proof that all raw archives were exhausted.':'')+(missing.length?' Qualified library pass: '+reuse+' reusable slots; '+missing.length+' missing ('+missing.join(', ').replaceAll('_',' ')+').':'');
          const prepared=previewConfig&&kind!=='safety'&&kind!=='invalid-request'?getPreparedCandidates(previewConfig,text):null;
          const review=prepared?.ready?.length?prepared:null;
          const failure=generationFailureCause(err);
          const slot=typeof (err.slot||failure?.slot)==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(err.slot||failure?.slot)?(err.slot||failure.slot):null;
          const motionStage=typeof failure?.motionStage==='string'&&/^[a-z-]{1,32}$/.test(failure.motionStage)?failure.motionStage:null;
          if(motionStage)console.warn('[Creation motion gate]',{stage:motionStage,slot,message:String(failure.message||'').slice(0,180)});
          const reason=(kind==='safety'?'An AI provider declined '+(slot?'the '+slot.replaceAll('_',' ').replaceAll('-',' ')+' artwork':'an artwork request')+'. Your game description has been kept. You can revise it and start a new creation; this rejected artwork will not be retried automatically. Accepted responses already stored in this browser may be reused on a later compatible creation.':err.worldPlan?'The requested world has missing compatible artwork. Your prompt was kept.':err.message||describeFailure(err))+details;
          setPartialReport(err.partialReport||null);setCatalogError(reason);
          // Offer the same explicit playable fallback as the release, never
          // claim built-in art matches the requested world or save it as a new asset.
          if(previewConfig&&!visualEngineLab&&kind!=='safety'&&kind!=='invalid-request'){
            setFallbackChoice({reason,kind,config:previewConfig,review,retry:()=>{setFallbackChoice(null);processPrompt(text);},themeKey:THEME_KEYS.includes(previewConfig.themeKey)?previewConfig.themeKey:pickRandomTheme(),guestLimit:isGuestLimit(err),boot:cfg=>{const safe=applyNewGameSettings({...cfg,autoSaveExempt:true},creationOverrides);if(isOverlay){setTransitionPhase('done');onGenerate('custom',safe);}else onStartTransition(safe);}});
          }else resetToPrompt();
        }
      }finally{if(!token.cancelled)setIsGenerating(false);}
      return;
    }
    if (remixBase && (remixBase.artId || remixBase.config)) {
      // Never fall into the random Quick Start for an empty remix box: an empty
      // remix is a copy of the parent.
      const isUnsafeRemix = text && BANNED_WORDS.some(word => new RegExp(`\\b${word}\\b`, 'i').test(text));
      if (!isUnsafeRemix) {
        if (modeChoice && modeChoice !== findGameMode(remixBase.config?.gameType)?.key) {
          await generateFromPrompt(remixPromptFallback(remixBase, text) || text);
        } else {
          await runRemix(text);
        }
        return;
      }
    }
    if (!text) {
      generateRandom();
      return;
    }

    // Whole-word match only: a substring check silently rejected innocent prompts
    // ("brASS automaton", "cASSette", "coCOCKpit") and swapped in a random ice game
    const isUnsafe = BANNED_WORDS.some(word => new RegExp(`\\b${word}\\b`, 'i').test(text));
    if (isUnsafe) {
      generateRandom();
      return;
    }

    if (isOverlay) {
      // Same restructure as the overlay Quick Start branch: visible 'compiling'
      // terminal, config generation INSIDE the try, stale-run guards, and a
      // finally that releases the isGenerating latch no matter what.
      const token = beginRun();
      metrics.beginRun('generate', { via: 'overlay-prompt', promptChars: text.length });
      setIsGenerating(true);
      setTransitionPhase('compiling');
      setPhaserLoaded(false);
      setTerminalLogs([
        `[PROMPT] Input -> "${text.substring(0, 32)}"`,
        `[ASSETS] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : 'built-in theme artwork (no API key)'}...`
      ]);
      setProgress(5);
      await nextPaint();
      let overlayConfig = null;
      try {
        const result = await generateGameConfig(text, (logText, progressVal) => {
          setTerminalLogs(prev => [...prev, logText]);
          setProgress(p => Math.max(p, Math.min(progressVal, 70)));
        }, modeOptions);
        overlayConfig = result.config;
        overlayConfig.artFamilyChoice = artFamilyChoice;
        metrics.mark('config');
        metrics.annotate({ gameType: result.config.gameType });
        setProgress(75);
        const gen = await generateOrRestoreAssets({
          config: result.config,
          userPrompt: text,
          promptKey: makePromptKey(text, result.config.gameType),
          onProgress: assetProgressHandler,
          cancelToken: token
        });
        if (token.cancelled) {
          metrics.cancelRun();
          return; // stale run — the user moved on
        }
        metrics.mark('assets-ready');
        setTransitionPhase('done');
        onGenerate('custom', { ...gen.config, preloadedImages: gen.preloadedImages, assetMeta: gen.assetMeta });
      } catch (err) {
        if (token.cancelled || err.cancelled) {
          metrics.cancelRun();
          return; // cancelled ≠ failed — no static boot
        }
        metrics.mark('assets-failed');
        console.error('[Compilation Error] Overlay generation failed, using static theme:', err);
        if (overlayConfig) {
          failToStatic(
            err, overlayConfig,
            () => processPrompt(text),
            (cfg) => { setTransitionPhase('done'); onGenerate('custom', cfg); }
          );
        } else {
          // Config generation itself failed (local, near-infallible) — plain reset.
          // Nothing boots after this, so the run would otherwise stay open and be
          // adopted by whatever mounts next.
          metrics.cancelRun();
          setTransitionPhase('idle');
          setProgress(0);
        }
      } finally {
        setIsGenerating(false);
      }
      return;
    }

    await generateFromPrompt(text);
  };

  // The first-run (non-overlay) prompt generation: config → assets → boot, with
  // the built-in-world fallback. Also the remix's fallback path.
  const generateFromPrompt = async (text) => {
    console.log('[ScreenZero] Starting processPrompt compilation with prompt:', text);
    const token = beginRun();
    metrics.beginRun('generate', { via: 'prompt', promptChars: text.length });
    setIsGenerating(true);
    setTransitionPhase('compiling');
    setTerminalLogs([]);
    setProgress(0);
    setPhaserLoaded(false);
    setTerminalLogs([`[PROMPT] Input -> "${text.substring(0, 32)}"`, '[SYSTEM] Initializing local game generation...']);
    await nextPaint(); // show the compile screen before config work blocks the thread

    // Hoisted so the catch can downgrade to static art once a config exists
    let generatedConfig = null;
    try {
      if (token.cancelled) return;
      const result = await generateGameConfig(text, (logText, progressVal) => {
        console.log(`[ScreenZero Progress Callback] Log: "${logText}", Progress: ${progressVal}%`);
        setTerminalLogs(prev => [...prev, logText]);
        setProgress(Math.min(progressVal, 70));
      }, modeOptions);
      generatedConfig = result.config;
      generatedConfig.artFamilyChoice = artFamilyChoice;
      // Prompt parsing used to sit entirely OUTSIDE the measurement — the old
      // clock started inside generateOrRestoreAssets, after this line.
      metrics.mark('config');
      metrics.annotate({ gameType: result.config.gameType });

      setTerminalLogs(prev => [...prev, `[ENGINE] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : 'built-in theme artwork (no API key)'}...`]);
      setProgress(75);

      const gen = await generateOrRestoreAssets({
        config: result.config,
        userPrompt: text,
        promptKey: makePromptKey(text, result.config.gameType),
        onProgress: assetProgressHandler,
        cancelToken: token
      });

      if (token.cancelled) return;
      metrics.mark('assets-ready');
      setTerminalLogs(prev => [...prev, '[ENGINE] Booting game scene and registering WebGL textures...']);
      onStartTransition({
        ...applyNewGameSettings({ ...gen.config, assetMeta: gen.assetMeta }, creationOverrides),
        remixParentId: currentConfig?.remixParentId || null,
        remixParentTitle: currentConfig?.remixParentTitle || null,
        preloadedImages: gen.preloadedImages
      });
    } catch (err) {
      if (token.cancelled || err?.cancelled) return;
      metrics.mark('assets-failed');
      console.error('[Compilation Error] Game generation or preloading failed:', err);
      if (generatedConfig) {
        // Asset generation died. Stay in 'compiling': a static boot fires
        // phaser-load-complete → 100% → fade; a custom world asks first.
        failToStatic(
          err, generatedConfig,
          () => generateFromPrompt(text),
          (cfg) => onStartTransition({
            ...applyNewGameSettings(cfg, creationOverrides),
            remixParentId: currentConfig?.remixParentId || null,
            remixParentTitle: currentConfig?.remixParentTitle || null
          })
        );
      } else {
        // Config generation itself failed (local, near-infallible) — plain reset
        metrics.cancelRun();
        setIsGenerating(false);
        setTransitionPhase('idle');
        setProgress(0);
      }
    }
  };

  // A Quick Start world's config: the world prompt through the normal local
  // config generator (title words, physics keywords, arena rules), a random
  // difficulty for Runner or Normal for combat, and a random layout seed stored in the config
  // so a saved or shared game keeps its arena.
  const buildQuickStartConfig = async (mode, world) => {
    const result = await generateGameConfig(world.prompt, () => {}, { mode });
    const config = applyDifficultyPreset(result.config,
      result.config.gameType === 'runner' ? getRandomDifficulty() : NORMAL_DIFFICULTY);
    // Built-in world for any fallback (never the custom-world choice dialog).
    config.themeKey = THEME_KEYS.includes(config.themeKey) ? config.themeKey : world.theme;
    config.gameName = quickStartTitle(world, mode);
    config.sourcePrompt = world.prompt;
    config.layoutSeed = Math.random().toString(36).slice(2, 10);
    config.quickStartWorld = world.id;
    config.artFamilyChoice = artFamilyChoice;
    return config;
  };

  // Quick Start (2026-11-07): a random world from the shared pool — never the
  // last few seen — instead of one ice art set per mode. See src/game/quickStart.js.
  const quickStartBusyRef = useRef(false);
  const generateRandom = async (worldId, event) => {
    // The pool lookup runs before the compile screen appears — ignore repeat clicks.
    if (needsMode || quickStartBusyRef.current) return;
    gameAudio.prepare(event?.nativeEvent);
    quickStartBusyRef.current = true;
    const token = beginRun();
    // Immediate feedback: the pool lookup below (IndexedDB + server) can take
    // seconds, and the compile screen used to wait for it.
    setIsGenerating(true);
    setTransitionPhase('compiling');
    setPhaserLoaded(false);
    setTerminalLogs(['[SYSTEM] Booting PlayMint Generative Engine v2.0...', '[PROMPT] Input -> Quick Start Preset']);
    setProgress(5);
    try {
      await runQuickStart(token, worldId);
    } catch (err) {
      if (token.cancelled) return;
      console.error('[QuickStart] failed before compiling:', err);
      if (isPremiumFamily(artFamilyChoice)) { resetToPrompt(); showToast('Premium world unavailable. Choose a world or enter a prompt.'); return; }
      const mode = getRandomMode(selectedMode);
      const config = applyDifficultyPreset({
        ...GAME_PRESETS[mode], gameName: GAME_PRESETS[mode].name, themeKey: pickRandomTheme(),
      }, getRandomDifficulty());
      startCompilationSequence(config, 'Quick Start', null, { mode, view: viewForMode(mode), pick: null, known: new Map(), cachedIds: new Set() });
    } finally {
      quickStartBusyRef.current = false;
    }
  };
  const runQuickStart = async (token, worldId) => {
    const mode = getRandomMode(selectedMode);
    const view = viewForMode(mode);
    let known = new Map();
    try { known = await listQuickStartEntries(); } catch { /* pool lookup failed: bases still work */ }
    if (token.cancelled) return;
    const cachedIds = new Set((QUICK_START_WORLDS[view] || [])
      .filter((w) => known.has(makeQuickStartKey(view, w.id)))
      .map((w) => w.id));
    const canSpend = isGeminiConfigured() && !readCacheOnlyFlag();
    const choice = worldId && QUICK_START_WORLDS[view]?.find((world) => world.id === worldId && world.baseArtId);
    const pick = choice ? { world: choice, generate: false } : pickQuickStartWorld(view, { cachedIds, canSpend });
    if (!pick) {
      if (isPremiumFamily(artFamilyChoice)) { resetToPrompt(); showToast('No premium world selected. Enter a game prompt.'); return; }
      // No pool art usable at all: the resolver boots a built-in world.
      const config = applyDifficultyPreset({
        ...GAME_PRESETS[mode], gameName: GAME_PRESETS[mode].name, themeKey: pickRandomTheme(),
      }, getRandomDifficulty());
      startCompilationSequence(config, 'Quick Start', null, { mode, view, pick: null, known, cachedIds });
      return;
    }
    const config = await buildQuickStartConfig(mode, pick.world);
    if (token.cancelled) return;
    startCompilationSequence(config, `Quick Start · ${pick.world.label}`, null, { mode, view, pick, known, cachedIds });
  };

  const isHome = page === 'home' && !isOverlay;
  const compiling = transitionPhase !== 'idle';

  return (
    <main className={[
      'pm-beta-composer',
      isHome && 'pm-beta-home',
      isOverlay && 'pm-beta-composer-overlay',
      compiling && 'pm-beta-composer-compiling',
      (transitionPhase === 'fading' || transitionPhase === 'done') && 'pm-beta-composer-fading',
    ].filter(Boolean).join(' ')}>
      {isOverlay && <button className="pm-btn pm-btn-muted pm-beta-close" type="button" onClick={onClose}>Close</button>}
      {isOverlay && <div className="pm-beta-overlay-account"><AccountButton onMyGames={onMyGames} /></div>}
      {toastMessage && <p className="pm-beta-toast" role="status">{toastMessage}</p>}
      {isHome ? (
        <header className="pm-beta-hero pm-beta-hero-home">
          <h1><PlayMintLogo /></h1>
          <p>From Words to Worlds</p>
        </header>
      ) : <BetaHero title="Create" subtitle="Bring your game idea to life." symbols />}

      <div className="pm-beta-width pm-beta-composer-width">
        {compiling ? (
          <section className="pm-beta-progress">
            <h2><IconRemix /> Creating your world…</h2>
            {fallbackChoice ? (
              <div data-testid="fallback-choice">
                <p role="alert">
                  {(isGuestLimit(fallbackChoice.reason) || fallbackChoice.guestLimit) && <strong>Free guest limit reached<br /></strong>}
                  {fallbackChoice.reason}
                </p>
                <QuotaOffer authStatus={authStatus} message={fallbackChoice.reason} />
                {fallbackChoice.review && <section aria-label="Prepared library artwork" style={{margin:'1rem 0'}}>
                  <h3>Library artwork preview</h3>
                  <p>{fallbackChoice.review.ready.length} prepared slots · {fallbackChoice.review.missing.length} unresolved. These are source candidates, not a finished game or commercially approved art.</p>
                  <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12}}>
                    {fallbackChoice.review.ready.filter(slot=>fallbackChoice.review.preloadedImages[slot]?.src).map(slot=><figure key={slot} style={{margin:0,minWidth:0,gridColumn:slot==='background_far'?'1 / -1':undefined}}>
                      <img src={fallbackChoice.review.preloadedImages[slot].src} alt={slot.replaceAll('_',' ')} style={{width:'100%',maxHeight:slot==='background_far'?280:120,objectFit:'contain',imageRendering:'pixelated',background:'#222'}}/>
                      <figcaption>{slot.replaceAll('_',' ')}</figcaption>
                    </figure>)}
                  </div>
                  <p>Still missing: {fallbackChoice.review.missing.join(', ').replaceAll('_',' ')}.</p>
                </section>}
                <div className="pm-route__actions">
                  {fallbackChoice.guestLimit && canSignIn && (
                    <button type="button" className="pm-btn pm-btn-primary" data-testid="guest-limit-signin" onClick={() => openSignIn()}>Sign in to continue</button>
                  )}
                  {!libraryReview && mayRetryGeneration(fallbackChoice.kind) && !fallbackChoice.reason.includes('provider declined this content') && <button type="button" className="pm-btn pm-btn-muted" onClick={() => {
                    setFallbackChoice(null);
                    fallbackChoice.retry();
                  }}>Try again</button>}
                  <button type="button" className="pm-btn pm-btn-muted" onClick={() => {
                    const { reason, themeKey, config, boot } = fallbackChoice;
                    setFallbackChoice(null);
                    boot(buildPromptFallback(config, themeKey, reason).config);
                  }}>Play with built-in artwork (not the requested visuals)</button>
                  <button type="button" className="pm-btn pm-btn-muted" onClick={resetToPrompt}>Back</button>
                </div>
              </div>
            ) : (
              <>
                <p role="status">{progress < 75 ? 'Preparing the game' : progress < 95 ? 'Preparing artwork' : 'Getting ready to play'}</p>
                {progress >= 75 && progress < 95 && (() => {
                  const motion=terminalLogs.at(-1)?.match(/^\[MOTION\] (player|enemy|boss): ((?:run|jump|attack|hurt|walk)(?: \+ (?:run|jump|attack|hurt|walk))?)$/);
                  return motion ? <p>{'Animating '+(motion[1]==='player'?'your hero':motion[1])+' — '+motion[2].replace(' + ',' and ')}</p> : null;
                })()}
                <progress aria-label="Generation progress" value={progress} max="100" />
                {progress >= 75 && progress < 95 && (()=>{const step=[...terminalLogs].reverse().find(line=>line.startsWith('[FAST] ')||line.startsWith('[ARTWORK] '));return step?<p role="status">{step.replace(/^\[(?:FAST|ARTWORK)\] /,'')}</p>:null;})()}
                <small style={{display:'block',marginBottom:12}}>{progress}% — completed stages</small>
                <button type="button" className="pm-btn pm-btn-muted" onClick={()=>{runTokenRef.current?.cancel();resetToPrompt();}}>Cancel creation</button>
              </>
            )}
            {DEV_TOOLS && <details className="pm-beta-dev">
              <summary>Generation log</summary>
              <pre>{terminalLogs.join('\n')}</pre>
            </details>}
          </section>
        ) : (
          <>
            <section className="pm-beta-workbench">
              <section className="pm-beta-modes" aria-labelledby="pm-beta-modes">
                <div className="pm-beta-section-heading">
                  <h2 id="pm-beta-modes"><IconGamepad /> Select game mode</h2>
                  {!freeCreator&&<button type="button" className="pm-beta-auto" aria-pressed={selectedMode === null}
                    onClick={() => { setNeedsMode(false); setModeChoice(null); }}>Use prompt</button>}
                </div>
                {needsMode ? <p role="status">This game mode is unavailable. Select a mode to continue.</p> : freeCreator&&<p>Choose a mode and press Generate for an automatic game, or add your own description.</p>}
                <div className="pm-beta-mode-grid">
                  {playableModes.map(({ key, label, desc, art }) => (
                    <button key={key} type="button" className="pm-beta-mode-card" disabled={isGenerating} aria-pressed={selectedMode === key}
                      onClick={() => { setNeedsMode(false); setModeChoice(key); setAutomaticNewArt(false); setCatalogError('');setPartialReport(null); }}>
                      <img src={art} alt="" width="704" height="440" />
                      {selectedMode === key && <span className="pm-beta-mode-check"><IconCheck /></span>}
                      <span className="pm-beta-mode-copy"><strong>{label}</strong><span>{desc}</span></span>
                    </button>
                  ))}
                </div>
                <details className="pm-beta-mode-guide">
                  <summary>How each mode plays</summary>
                  <ul>
                    <li><strong>Runner.</strong> Keep moving, avoid obstacles, and collect coins.</li>
                    <li><strong>Action Quest.</strong> Explore a side-scrolling world with platforms, melee attacks, and projectile combat.</li>
                    <li><strong>Shooter Arena.</strong> Move in a top-down arena and survive waves of enemies. Aim assist targets the nearest enemy.</li>
                  </ul>
                </details>
              </section>
              <form className="pm-beta-prompt" onSubmit={handleGenerate}>
                {currentConfig?.remixParentTitle && <p className="pm-beta-remix-label"><IconRemix /> Remixing {currentConfig.remixParentTitle}</p>}
                {!remixBase && <ArtFamilySelect value={artFamilyChoice} onChange={value=>{setArtFamilyChoice(value);setAutomaticNewArt(false);setCatalogError('');setPartialReport(null);}} disabled={isGenerating} nativePreview={useNativeCatalog&&!hybridEnabled} hybridPreview={hybridEnabled} />}
                {!visualEngineLab&&freeCreator&&useNativeCatalog&&import.meta.env.PLAYMINT_FIXTURE_PREVIEW&&<section aria-label="Private library test" style={{margin:'12px 0',padding:12,border:'1px solid #786188',borderRadius:12}}><button type="button" className="pm-btn pm-btn-primary" disabled={isGenerating||needsMode||!selectedMode} onClick={e=>{gameAudio.prepare(e.nativeEvent);setAutomaticNewArt(false);launchAutomaticWorld();}}>Play instant library preview — no AI credits</button><small style={{display:'block',marginTop:8}}>Uses the selected mode and style, independently of the description below. Existing candidate artwork only; private test, not publishable.</small></section>}
                {visualEngineLab&&<section aria-label="Visual Engine Lab" style={{margin:'12px 0',padding:12,border:'1px solid #65d8c6',borderRadius:12}}><strong>Visual Engine Lab · 0 AI credits</strong><p>Enter any description. The engine first checks compatible recipes, then searches individual cached and library assets. Missing artwork is reported; no unrelated game is substituted. Private artwork review.</p><div className="pm-route__actions">{offlineExamples.map((example,i)=><button type="button" key={i} className="pm-btn pm-btn-muted" disabled={isGenerating} onClick={()=>chooseNativeExample(example)}>{example.label}</button>)}</div></section>}
                <label className="pm-srOnly" htmlFor="pm-beta-prompt">Describe your game</label>
                <textarea id="pm-beta-prompt" name="gamePrompt" value={prompt} onChange={(e) => {setPrompt(e.target.value);setCatalogError('');setPartialReport(null);}}
                  disabled={isGenerating} placeholder={remixBase ? 'What should change?' : 'Optional: describe your world, or leave blank for an automatic game…'} />
                {!freeCreator && !isHome && !remixBase && (
                  <div className="pm-beta-prompt-examples" role="group" aria-label="Example prompts">
                    {useNativeCatalog ? offlineExamples.map(example=><button key={(example.world||example.family||'base')+'-'+example.mode} type="button" className="pm-beta-auto" title={example.prompt} onClick={()=>chooseNativeExample(example)}>{example.label}</button>) : PROMPT_EXAMPLES.map(({ label, prompt: example }) => (
                      <button key={label} type="button" className="pm-beta-auto" title={example}
                        onClick={() => setPrompt(example)}>{label}</button>
                    ))}
                  </div>
                )}
                {useNativeCatalog && <><p role="status">{hybridEnabled?'Choose a mode and style. Leave the description empty for a fast private library preview, or enter your own description for custom AI creation. Library artwork is not yet commercially approved.':'New AI artwork is unavailable in this environment. Your description, mode and style are kept; compatible existing art may still be reused.'}</p>{catalogError&&<div role="alert" style={{color:'#ffb2b2'}}><p>{catalogError}</p>{freeCreator&&import.meta.env.PLAYMINT_FIXTURE_PREVIEW&&catalogError.startsWith('An AI provider declined ')&&<div className="pm-route__actions"><button type="button" className="pm-btn pm-btn-muted" disabled={isGenerating||needsMode||!selectedMode} onClick={e=>{gameAudio.prepare(e.nativeEvent);setAutomaticNewArt(false);launchAutomaticWorld();}}>Play a separate library game — no AI credits</button><small>Your description is kept. This is a different private game using the selected mode and style, not a completion of the declined artwork. It cannot be published.</small></div>}{partialReport&&<div style={{color:'var(--pm-text, #eee)',padding:'10px',border:'1px solid #786188',borderRadius:'12px'}}><strong>Source preparation report</strong><p>Setting: {partialReport.environment}{partialReport.environmentInferred?' (suggested, not explicitly requested)':''}. {partialReport.action?'Requested action: '+partialReport.action+'. ':''}</p><p>Prepared source candidates ({partialReport.ready.length}): {partialReport.ready.join(', ')}</p><p>Still unresolved ({partialReport.missing.length}): {partialReport.missing.join(', ')}</p>{partialReport.staticActors.map(a=><p key={a.subject}>{a.count} static atlas candidates for {a.subject}. Not verified as the requested character or usable as animated sheets.</p>)}<small>Prepared art is not a finished game or certified commercial art. No unrelated character substituted.</small></div>}{!freeCreator&&<div className="pm-route__actions">{offlineExamples.map(example=><button key={example.mode} type="button" className="pm-btn pm-btn-muted" onClick={()=>chooseNativeExample(example)}>{example.label}</button>)}</div>}</div>}{!freeCreator&&<a href="/catalog-world-review" className="pm-btn pm-btn-muted">Play existing library worlds directly</a>}</>}
                {!remixBase && !import.meta.env.PLAYMINT_FIXTURE_PREVIEW && cacheOnly && <div role="status" className="pm-route__actions"><span>Cache only is on. No new artwork will be generated.</span><button type="button" className="pm-btn pm-btn-muted" onClick={toggleCacheOnly}>Allow new AI artwork</button></div>}
                {!remixBase && !import.meta.env.PLAYMINT_FIXTURE_PREVIEW && demoMode && <div role="status" className="pm-route__actions"><span>Demo mode is on and uses more expensive artwork.</span><button type="button" className="pm-btn pm-btn-muted" onClick={toggleDemoMode}>Turn demo mode off</button></div>}
                {import.meta.env.PLAYMINT_FIXTURE_PREVIEW && <AttachmentPreview disabled={isGenerating} surface={isHome ? 'home' : remixBase ? 'remix' : isOverlay ? 'overlay' : 'creator'} onInsertText={excerpt => setPrompt(previous => appendReferenceText(previous, excerpt))} />}
                {freeCreator&&hybridEnabled&&import.meta.env.PLAYMINT_FIXTURE_PREVIEW&&!prompt.trim()&&<label className="pm-route__actions"><input type="checkbox" checked={automaticNewArt} disabled={isGenerating} onChange={e=>setAutomaticNewArt(e.target.checked)}/> Invent new artwork with AI (experimental, uses credits)</label>}
                <button type="submit" className="pm-btn pm-btn-primary" disabled={isGenerating || needsMode || (freeCreator&&!selectedMode)}><IconRemix /> {visualEngineLab?'Search cache and libraries — 0 AI credits':freeCreator&&useNativeCatalog&&import.meta.env.PLAYMINT_FIXTURE_PREVIEW?(prompt.trim()||automaticNewArt?'Generate new artwork with AI (experimental)':'Generate'):'Generate'}</button>
              </form>
              {isHome ? (
                <>
                  <section className="pm-beta-coming" aria-labelledby="pm-beta-coming">
                    <div className="pm-beta-section-heading">
                      <h2 id="pm-beta-coming"><IconLock /> Coming soon</h2>
                    </div>
                    <ul className="pm-beta-coming-grid">
                      {COMING_SOON_MODES.map(({ label, art }) => (
                        <li key={label} className="pm-beta-coming-card">
                          <div><img src={art} alt="" loading="lazy" width="496" height="336" /><IconLock /></div>
                          <span>{label}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <div className="pm-beta-guest">
                    <p>{hybridEnabled?'No account needed to generate and play in this test environment.':'No account needed to generate and play.'}</p>
                    {!freeCreator && !useNativeCatalog && <button type="button" className="pm-btn pm-btn-muted" disabled={needsMode} onClick={(event) => generateRandom(undefined, event)} >{isPremiumFamily(artFamilyChoice) ? 'Generate premium world (AI)' : 'Quick Start'}</button>}
                  </div>
                </>
              ) : (
                <>
                  {!freeCreator && !needsMode && !useNativeCatalog && <QuickStartPicker key={selectedMode} mode={selectedMode} onPlay={generateRandom} premium={isPremiumFamily(artFamilyChoice)} />}
                  {showCreationSettings && (
                    <CreateGameSettings gameType={GAME_PRESETS[modeChoice]?.gameType} overrides={creationOverrides || {}}
                      onSetValue={(name, value) => setSettingsByMode(previous => ({
                        ...previous,
                        [modeChoice]: { ...previous[modeChoice], [name]: value },
                      }))}
                      onReset={() => setSettingsByMode(previous => ({ ...previous, [modeChoice]: {} }))} />
                  )}
                </>
              )}
            </section>
            {DEV_TOOLS && (
              <details className="pm-beta-dev">
                <summary>Developer tools</summary>
                <div className="pm-route__actions">
                  <button type="button" className="pm-btn pm-btn-muted" aria-pressed={cacheOnly} onClick={toggleCacheOnly}>Cache only</button>
                  <button type="button" className="pm-btn pm-btn-muted" aria-pressed={forceFresh} onClick={toggleForceFresh}>Force fresh</button>
                  <button type="button" className="pm-btn pm-btn-muted" aria-pressed={demoMode} onClick={toggleDemoMode}>Demo mode</button>
                </div>
                {HAS_ENV_GEMINI_KEY ? <p>Gemini key loaded from the environment.</p> : apiKey && !isEditingKey ? (
                  <button type="button" className="pm-btn pm-btn-muted" onClick={() => {
                    setKeyInput(apiKey);
                    setIsEditingKey(true);
                  }}>Change Gemini key</button>
                ) : (
                  <form className="pm-route__actions" onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = keyInput.trim();
                    localStorage.setItem('GEMINI_API_KEY', trimmed);
                    setApiKey(trimmed);
                    setIsEditingKey(false);
                    showToast(trimmed ? 'Gemini key saved.' : 'Gemini key cleared.');
                  }}>
                    <input className="pm-input" aria-label="Gemini API key" type="password" value={keyInput}
                      autoComplete="off" onChange={(e) => setKeyInput(e.target.value)} />
                    <button type="submit" className="pm-btn pm-btn-muted">Save key</button>
                  </form>
                )}
              </details>
            )}
          </>
        )}
      </div>
      {isHome && !compiling && <HomeSections onPlay={onPlaySaved} />}
    </main>
  );
};

export default ScreenZero;
