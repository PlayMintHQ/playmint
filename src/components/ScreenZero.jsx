import {qualifiedWorlds} from '../game/advanced/qualifiedWorlds.js';
import {artFamilies,paintedFamily} from '../game/advanced/artFamilyStyles.js';
import {surpriseBrief} from '../game/advanced/geminiArt.js';
import {describedMode,gameModeKeys} from '../game/advanced/creatorIntent.js';
import { offlineArtPreview } from '../game/advanced/environment.js';
import {qualifiedSelection} from '../game/advanced/qualifiedReplay.js';
import React, { useState, useRef, useEffect, useId } from 'react';
import { GAME_PRESETS } from '../gameConfig';
import { normalizeRunnerPacing, generateProceduralLayout } from '../game/promptUtils';
import { generateGameConfig } from '../game/geminiService';
import { assertDirector } from '../game/gameDirector.js';
import { isGeminiConfigured, createCancelToken } from '../game/assetPipeline';
import { generateOrRestoreAssets, makePromptKey, THEME_KEYS, THEME_LABELS, pickRandomTheme, describeFailure, isGuestLimit, buildStaticBoot, listQuickStartEntries, restoreQuickStartWorld, readCacheOnlyFlag } from '../game/assetCache';
import { QUICK_START_WORLDS, viewForMode, makeQuickStartKey, pickQuickStartWorld, recordQuickStartPick, readRecent, quickStartTitle } from '../game/quickStart';
import * as metrics from '../game/metrics';
import AccountButton from '../auth/AccountButton';
import { useAuth } from '../auth/authContext';
import { IconRemix } from './Icons';
import { VISUAL_PROFILES } from '../game/visualProfiles.js';
import { gameAudio } from '../game/audio/index';
import { remixOverParent, remixPromptFallback } from '../game/remix';
import PromptReferences from './PromptReferences.jsx';
import { usePromptReferences } from '../game/usePromptReferences.js';

import runnerThumb from '../assets/mode-thumbnails/runner.webp?inline';
import questThumb from '../assets/mode-thumbnails/action-quest.webp?inline';
import arenaThumb from '../assets/mode-thumbnails/shooter-arena.webp?inline';
const UX_MODE_ART = {
  standard: [runnerThumb, 'Dodge obstacles and keep moving.'],
  action_quest: [questThumb, 'Explore platforms and fight enemies.'],
  shooter_arena: [arenaThumb, 'Survive waves in a top-down arena.'],
};
const UX_SOON_ART = {rpg:'soon-rpg.webp',empire:'soon-empire.webp',fighting:'soon-fighting.webp',racing:'soon-racing.webp',survival:'soon-survival.webp',simulator:'soon-simulator.webp'};

const BANNED_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'ass', 'dick', 'pussy', 'cock', 'nigger', 'faggot'];

const AVAILABLE_MODES = [
  { key: 'standard', label: 'Runner', desc: 'Fast-paced infinite progression runner. Avoid obstacles, collect coins.' },
  { key: 'action_quest', label: 'Action Quest', desc: 'Classic 2D platformer with melee slashing, projectile combat, and patrolling enemies.' },
  { key: 'shooter_arena', label: 'Shooter Arena', desc: 'Top-down arena survival. Move with the stick, tap FIRE (aim assist locks the nearest enemy), clear the waves.' },
];

const COMING_SOON_MODES = [
  { key: 'rpg', label: 'RPG Adventure', desc: 'Grid pathfinding, loot chests, turn-based dialogue, and epic fantasy upgrades.' },
  { key: 'empire', label: 'Empire Builder', desc: 'Construct towers, gather crystals, and build your pixel galactic civilization.' },
  { key: 'fighting', label: 'Fighting Arena', desc: 'Snappy retro dueling. Deliver perfect parries, sword sweeps, and final hits.' },
  { key: 'racing', label: 'Racing Rush', desc: 'Speed through scrolling highways, drift around turns, and top the leaderboards.' },
  { key: 'survival', label: 'Survival Mode', desc: 'Scavenge supplies in dark woods, build campfires, and outlast the night waves.' },
  { key: 'simulator', label: 'Simulator World', desc: 'Design, manage, and optimize complex simulated environments and ecosystems.' }
];

const HAS_ENV_GEMINI_KEY = !!import.meta.env.VITE_GEMINI_API_KEY;

const API_KEY_TICK_STYLE = {
  background: 'rgba(0, 229, 153, 0.15)',
  border: '1px solid var(--pm-accent-teal)',
  color: 'var(--pm-accent-teal)',
  fontSize: '14px',
  fontWeight: 700,
  width: '32px',
  height: '32px',
  borderRadius: '8px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backdropFilter: 'blur(8px)',
  padding: 0
};

const getRandomMode = (selectedMode) => {
  if (selectedMode) return selectedMode;
  const modes = ['action_quest', 'standard', 'shooter_arena'];
  return modes[Math.floor(Math.random() * modes.length)];
};

const getRandomDifficulty = () => {
  return Math.floor(Math.random() * 10) + 1;
};

const WORLDS = [
  {
    name: 'Ice World',
    filter: 'none',
    layers: [
      '/assets/themes/winter/bg-1.png',
      '/assets/themes/winter/bg-2.png',
      '/assets/themes/winter/bg-3.png'
    ]
  },
  {
    name: 'Lava World',
    filter: 'none',
    layers: [
      '/assets/themes/lava/sky.png',
      '/assets/themes/lava/bg.png',
      '/assets/themes/lava/mountains.png',
      '/assets/themes/lava/clouds.png'
    ]
  },
  {
    name: 'Forest World',
    filter: 'none',
    layers: [
      '/assets/themes/forest/bg_far.png',
      '/assets/themes/forest/bg_mid.png'
    ]
  },
  {
    name: 'Space World',
    filter: 'none',
    layers: [
      '/assets/themes/space/bg_stars.png',
      '/assets/themes/space/bg_nebula.png',
      '/assets/themes/space/bg_planet.png'
    ]
  },
  {
    name: 'City World',
    filter: 'none',
    layers: [
      '/assets/themes/city/bg_far.png',
      '/assets/themes/city/bg_mid.png',
      '/assets/themes/city/bg_near.png'
    ]
  },
  {
    name: 'Future RPG World',
    filter: 'hue-rotate(70deg) saturate(1.4) brightness(0.9)',
    layers: [
      '/assets/themes/forest/bg_far.png',
      '/assets/themes/forest/bg_mid.png'
    ]
  },
  {
    name: 'Future Shooter World',
    filter: 'hue-rotate(285deg) saturate(1.5) brightness(0.9)',
    layers: [
      '/assets/themes/space/bg_stars.png',
      '/assets/themes/space/bg_nebula.png',
      '/assets/themes/space/bg_planet.png'
    ]
  },
  {
    name: 'Future Racing World',
    filter: 'hue-rotate(190deg) saturate(1.4) contrast(1.1) brightness(0.85)',
    layers: [
      '/assets/themes/city/bg_far.png',
      '/assets/themes/city/bg_mid.png',
      '/assets/themes/city/bg_near.png'
    ]
  }
];

const ScreenZero = ({ onGenerate, onClose, isOverlay, isTransitioning, bootError, onCancelBoot, onStartTransition, onCompleteTransition, currentConfig, onMyGames }) => {
  const [replay]=useState(()=>!isOverlay && qualifiedSelection());
  const [prompt, setPrompt] = useState(() => replay?.prompt || currentConfig?.sourcePrompt || '');
  const [isGenerating, setIsGenerating] = useState(false);
  const familySelector=Boolean(import.meta.env.PLAYMINT_UNIFIED_CREATOR);
  const [family,setFamily]=useState(()=>replay?.artFamily || (isOverlay && paintedFamily(currentConfig?.artFamily)?currentConfig.artFamily:'pixel'));
  const [visualProfile, setVisualProfile] = useState(() => (familySelector || (isOverlay ? currentConfig?.visualProfile === "advanced" : offlineArtPreview && new URLSearchParams(window.location.search).get("profile") === "advanced")) ? "advanced" : "standard");
  const [campaignLevels,setCampaignLevels]=useState("");
  const [runnerFormat,setRunnerFormat]=useState("");
  const [bossChoice,setBossChoice]=useState(()=>replay?.bossEnabled===false?"no":"");
  const campaignOptions={levelCount:campaignLevels?Number(campaignLevels):undefined,runnerFormat:runnerFormat||undefined,bossEnabled:bossChoice?bossChoice==="yes":undefined};
  const [transitionPhase, setTransitionPhase] = useState('idle'); // idle | compiling | fading | done
  const inheritMode=!offlineArtPreview || isOverlay || !!currentConfig?.remixBase;
  const [selectedMode, setSelectedMode] = useState(() => {
    if(replay)return gameModeKeys[replay.mode];
    if (inheritMode && currentConfig?.gameType && gameModeKeys[currentConfig.gameType]) {
      return gameModeKeys[currentConfig.gameType];
    }
    return null;
  });

  useEffect(() => {
    if (isGenerating) return; // A pending Quick Start must not replace the input with its random prompt.
    if (currentConfig?.sourcePrompt && !prompt) {
      setPrompt(currentConfig.sourcePrompt);
    }
    if (inheritMode && currentConfig?.gameType && !selectedMode && gameModeKeys[currentConfig.gameType]) {
      setSelectedMode(gameModeKeys[currentConfig.gameType]);
    }
  }, [currentConfig]);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [terminalLogs, setTerminalLogs] = useState([]);
  const [progress, setProgress] = useState(0);
  const [toastMessage, setToastMessage] = useState('');
  const [artIssue,setArtIssue]=useState(null);
  const issueRef=useRef(null);
  const issueId=useId();
  const visibleArtIssue=artIssue?.prompt===prompt && artIssue?.mode===selectedMode && artIssue?.family===family && visualProfile==='advanced' ? artIssue.message : '';
  useEffect(()=>{
    if(visibleArtIssue && transitionPhase==='idle')issueRef.current?.scrollIntoView({block:'nearest'});
  },[visibleArtIssue,transitionPhase]);
  const [currentWorldIndex, setCurrentWorldIndex] = useState(0);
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
  const formRef = useRef(null);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  // { reason, config, retry, boot, themeKey } while the user chooses what to do after a failed run.
  const [fallbackChoice, setFallbackChoice] = useState(null);
  const { status: authStatus, openSignIn } = useAuth();
  const promptReferences = usePromptReferences();
  const canSignIn = authStatus === 'guest';
  // Cancellation for the in-flight generation run. Every new run cancels the
  // previous one, and unmounting (✕ Close, successful boot, logo re-open cycle)
  // cancels whatever is still running — this is what makes the Generate button
  // work again after abandoning a run instead of requiring a page refresh.
  const runTokenRef = useRef(null);
  const beginRun = () => {
    setArtIssue(null);
    runTokenRef.current?.cancel();
    runTokenRef.current = createCancelToken();
    return runTokenRef.current;
  };
  useEffect(() => () => { runTokenRef.current?.cancel(); }, []);

  useEffect(() => {
    const handleFileComplete = (e) => {
      const key = e.detail?.key;
      setTerminalLogs(prev => [...prev, `[Asset Loader] Loaded asset texture: ${key}...`]);
    };
    const handleFirstFrame = (event) => {
      if (!isTransitioning || event.detail?.runId !== currentConfig?.saveRunId) return;
      setTerminalLogs(prev => [...prev, '[ENGINE] First game frame rendered.']);
      setFirstFrameReady(true);
    };
    
    window.addEventListener('phaser-file-complete', handleFileComplete);
    window.addEventListener('playmint-first-frame', handleFirstFrame);
    
    return () => {
      window.removeEventListener('phaser-file-complete', handleFileComplete);
      window.removeEventListener('playmint-first-frame', handleFirstFrame);
    };
  }, [isTransitioning, currentConfig?.saveRunId]);

  // Two separate timers, one per phase step. They must NOT live in a single effect
  // run: with transitionPhase as a dependency, the 'compiling'→'fading' state change
  // re-runs the effect and its cleanup would cancel the pending "done" timer — leaving
  // this full-screen container mounted invisibly over the game, swallowing every click.
  useEffect(() => {
    // Overlay mode drives its own phases in processPrompt/startCompilationSequence:
    // a first frame rendered by the game running UNDERNEATH (e.g. a restart)
    // must not push the overlay to 'done' mid-generation — 'done' sets
    // pointerEvents:none and would silently swallow the Close button.
    if (isOverlay) return;
    if (firstFrameReady && transitionPhase === 'compiling') {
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
  }, [firstFrameReady, transitionPhase]);

  useEffect(() => {
    if (transitionPhase !== 'idle') return;
    const timer = setInterval(() => {
      setCurrentWorldIndex(prev => (prev + 1) % WORLDS.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [transitionPhase]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const example=visibleArtIssue && qualifiedWorlds.find(w=>gameModeKeys[w.mode]===selectedMode && w.artFamily===family);
  const showCreationError = error => {
    if(error.artMissing && offlineArtPreview && visualProfile==='advanced'){
      setToastMessage('');
      setArtIssue({prompt,mode:selectedMode,family,message:error.message});
    }else showToast(error.message);
  };

  const getBackgroundStyle = (baseOpacity, depthScale, assetUrl) => {
    let scale = 1.0;
    let filter = 'none';
    let opacity = baseOpacity;
    let animation = 'none';

    if (transitionPhase === 'idle') {
      if (depthScale === 1) animation = 'parallaxFar 24s ease-in-out infinite alternate';
      else if (depthScale === 2) animation = 'parallaxMid 16s ease-in-out infinite alternate';
      else animation = 'parallaxNear 10s ease-in-out infinite alternate';
    } else if (transitionPhase === 'compiling') {
      scale = 1.15 + (depthScale * 0.05); // dynamic subtle depth scale zoom
      filter = 'blur(4px) saturate(1.2)';
    } else if (transitionPhase === 'fading') {
      scale = 1.45;
      filter = 'blur(12px) saturate(1.5)';
      opacity = 0;
    }

    return {
      position: 'fixed', inset: 0, zIndex: 0,
      backgroundImage: `url(${assetUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center 30%',
      imageRendering: 'pixelated',
      opacity,
      transform: transitionPhase === 'idle' ? 'none' : `scale(${scale})`,
      filter,
      animation,
      transition: 'all 2.0s cubic-bezier(0.25, 1, 0.5, 1)',
      pointerEvents: 'none'
    };
  };

  const replayMatches=!!replay && prompt.trim()===replay.prompt && selectedMode===gameModeKeys[replay.mode] && family===replay.artFamily && (bossChoice==='no')===(replay.bossEnabled===false) && !promptReferences.items.length;
  const handleGenerate = (e) => {
    e?.preventDefault();
    if (isGenerating || promptReferences.busy) return;
    gameAudio.prepare(e?.nativeEvent);
    // processPrompt handles its own failures; this catch is a backstop so an
    // unexpected throw can never strand the button in its disabled state.
    if (!offlineArtPreview && visualProfile === 'advanced' && !prompt.trim()) { showToast('Enter a description to test Advanced.'); return; }
    processPrompt(prompt,{quickStart:replayMatches}).catch(console.error);
  };

  const handleQuickStart = (event) => {
    gameAudio.prepare(event?.nativeEvent);
    if (offlineArtPreview && visualProfile==='advanced') processPrompt(prompt,{quickStart:replayMatches}).catch(console.error);
    else generateRandom();
  };

  const handleExampleClick = (exampleText) => {
    setPrompt(exampleText);
    processPrompt(exampleText);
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
  // Custom world → ask: Retry / Play a built-in world / Back. A random world under
  // the player's own title ("Japan" shown as space) was the reported bug.
  const failToStatic = (err, config, retry, boot) => {
    const reason = err?.fallbackReason || describeFailure(err);
    if (THEME_KEYS.includes(config?.themeKey) && !/billing issue/i.test(reason)) {
      const notice = `${reason} Playing the built-in ${THEME_LABELS[config.themeKey]} world instead.`;
      setTerminalLogs(prev => [...prev, `[ASSETS] ${notice}`]);
      boot(buildStaticBoot(config, config.themeKey, notice).config);
      return;
    }
    setTerminalLogs(prev => [...prev, `[ASSETS] ${reason}`]);
    setFallbackChoice({ reason, config, retry, boot, themeKey: THEME_KEYS.includes(config?.themeKey)?config.themeKey:pickRandomTheme(), guestLimit: isGuestLimit(err?.fallbackReason || err) });
  };
  const resetToPrompt = () => {
    setFallbackChoice(null);
    setIsGenerating(false);
    setTransitionPhase('idle');
    setProgress(0);
    setFirstFrameReady(false);
  };

  useEffect(() => {
    if (bootError) resetToPrompt();
  }, [bootError]);

  // Shared asset-phase progress handler: pipeline liveness ticks carry a pct with
  // null text (skip the log), and the bar must never move backwards mid-compile
  // (the pipeline's design-step report of 73 lands after the UI already showed 75).
  const assetProgressHandler = (logText, progressVal) => {
    if (logText) setTerminalLogs(prev => [...prev, logText]);
    if (progressVal != null) setProgress(p => Math.max(p, progressVal));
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
  const resolveQuickStartArt = async (firstConfig, qs, token) => {
    const tried = new Set();
    let pick = qs.pick;
    let config = firstConfig;
    for (let i = 0; i < 3 && pick; i++) {
      tried.add(pick.world.id);
      if (i > 0) config = await buildQuickStartConfig(qs.mode, pick.world);
      const res = await restoreQuickStartWorld({
        world: pick.world, view: qs.view, config, knownEntries: qs.known,
        generate: pick.generate, onProgress: assetProgressHandler, cancelToken: token
      });
      if (res) {
        if (!res.staticBoot) recordQuickStartPick(qs.view, pick.world.id);
        return res;
      }
      // Capture the label now. React can apply the log update after the last pick is exhausted.
      assetProgressHandler(`[CACHE] "${pick.world.label}" could not be loaded.`);
      pick = pickQuickStartWorld(qs.view, { cachedIds: qs.cachedIds, canSpend: false, recent: [...readRecent(qs.view), ...tried] });
      if (pick && tried.has(pick.world.id)) pick = null;
    }
    const themeKey = THEME_KEYS.includes(config.themeKey) ? config.themeKey : pickRandomTheme();
    return buildStaticBoot({ ...config, gameName: config.gameName }, themeKey, null);
  };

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
      setFirstFrameReady(false);
      setTerminalLogs([
        `[PROMPT] Input -> ${promptText ? `"${String(promptText).substring(0, 32)}"` : 'Quick Start Preset'}`,
        `[ASSETS] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : familySelector?'verified Gemini cache and artwork service':'built-in theme artwork (no API key)'}...`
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
        if (newConfig?.visualProfile === 'advanced') {metrics.cancelRun();resetToPrompt();showCreationError(err.artMissing ? err : new Error('Advanced artwork could not be loaded.'));return;}
        console.error('[Compilation Error] Overlay generation failed, using static theme:', err);
        setTransitionPhase('done');
        onGenerate('custom', toStaticThemeConfig(newConfig));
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
    setFirstFrameReady(false);
    // NOTE: no onStartTransition(newConfig) here — booting Phaser before assets
    // exist would render missing-texture boxes for textures the preloaded boot
    // replaces anyway. The single boot happens below with preloadedImages.

    const displayPrompt = promptText ? `"${promptText.substring(0, 32)}"` : "Quick Start Preset";
    const themeName = (newConfig.themeKey || 'default').toUpperCase();
    const modeName = newConfig.gameType === 'platformer' ? 'ACTION QUEST'
      : newConfig.gameType === 'shooter' ? 'SHOOTER ARENA'
      : 'RUNNER';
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
      `[ASSETS] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : familySelector?'verified Gemini cache and artwork service':'built-in theme artwork (no API key)'}...`
    ]);
    setProgress(75);

    try {
      const runToken = beginRun(); // defensive symmetry with the overlay paths
      const gen = qs
        ? await resolveQuickStartArt(newConfig, qs, runToken)
        : await generateOrRestoreAssets({
          config: newConfig,
          promptKey: cacheKey,
          onProgress: assetProgressHandler,
          cancelToken: runToken
        });

      metrics.mark('assets-ready');
      setTerminalLogs(prev => [...prev, '[ENGINE] Booting game scene and registering WebGL textures...']);
      onStartTransition({
        ...bootConfigFor(newConfig, gen, qs),
        remixParentId: currentConfig?.remixParentId || null,
        remixParentTitle: currentConfig?.remixParentTitle || null,
        preloadedImages: gen.preloadedImages,
        assetMeta: gen.assetMeta
      });
    } catch (err) {
      metrics.mark('assets-failed');
      // Stay in the 'compiling' phase: the static boot signals its first frame,
      // which drives the normal 100% → fade sequence.
      console.error('[Compilation Error] Preset asset generation failed, using static theme:', err);
      setTerminalLogs(prev => [...prev, `[ASSETS] ${describeFailure(err)} Launching with the built-in artwork.`]);
      onStartTransition({
        ...toStaticThemeConfig(newConfig),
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
    setFirstFrameReady(false);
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

  const processPrompt = async (input,{quickStart=false}={}) => {
    let text = input.trim();
    const advanced=offlineArtPreview && visualProfile==='advanced';
    let mode=selectedMode;
    if(advanced && !mode){
      mode=gameModeKeys[describedMode(text)];
    }
    // A pasted link is not a game description.
    if (text && !text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '').trim()) {
      showToast('That looks like a link — describe the game you want instead.');
      return;
    }
    if (!advanced && !promptReferences.items.length && remixBase && (remixBase.artId || remixBase.config)) {
      // Never fall into the random Quick Start for an empty remix box: an empty
      // remix is a copy of the parent.
      const isUnsafeRemix = text && BANNED_WORDS.some(word => new RegExp(`\\b${word}\\b`, 'i').test(text));
      if (!isUnsafeRemix) {
        await runRemix(text);
        return;
      }
    }
    if (advanced && !selectedMode){
      if((runnerFormat && bossChoice==='yes') || (mode && runnerFormat && mode!=='standard') || (mode==='standard' && bossChoice==='yes')){
        showToast('Runner format and final boss settings must match the game mode.');
        return;
      }
      mode ||= runnerFormat?'standard':bossChoice==='yes'?'action_quest':null;
    }
    if (!text) {
      if (promptReferences.items.length) {
        text = 'Create a playable game inspired by the attached references.';
      } else {
        if (!advanced) return generateRandom();
        mode=getRandomMode(mode);
        const gameType=Object.keys(gameModeKeys).find(key=>gameModeKeys[key]===mode);
        text=surpriseBrief(gameType);
      }
    }

    // Whole-word match only: a substring check silently rejected innocent prompts
    // ("brASS automaton", "cASSette", "coCOCKpit") and swapped in a random ice game
    const isUnsafe = BANNED_WORDS.some(word => new RegExp(`\\b${word}\\b`, 'i').test(text));
    if (isUnsafe) {
      if (visualProfile === 'advanced' || promptReferences.items.length) { showToast('Try a different game description.'); return; }
      generateRandom();
      return;
    }

    let referenceOptions = {};
    if (promptReferences.items.length) {
      if (quickStart) { showToast('Utilisez Generate pour créer un jeu avec vos références.'); return; }
      try {
        mode ||= getRandomMode(mode);
        const prepared = await promptReferences.prepare({
          mode: { standard: 'runner', action_quest: 'platformer', shooter_arena: 'shooter' }[mode],
          prompt: text,
        });
        text = prepared.prompt;
        referenceOptions = { analysisRun:prepared.analysisRun, referenceToken: prepared.referenceToken, referenceIdentity: prepared.referenceIdentity,
          referenceHasImages: prepared.referenceHasImages, referenceOriginalPrompt: input.trim(), referenceCalls: prepared.referenceCalls };
      } catch (error) {
        if (error.name !== 'AbortError') showToast(error.message);
        return;
      }
    }

    if (isOverlay) {
      // Same restructure as the overlay Quick Start branch: visible 'compiling'
      // terminal, config generation INSIDE the try, stale-run guards, and a
      // finally that releases the isGenerating latch no matter what.
      const token = beginRun();
      metrics.beginRun('generate', { via: 'overlay-prompt', promptChars: text.length });
      setIsGenerating(true);
      setTransitionPhase('compiling');
      setFirstFrameReady(false);
      setTerminalLogs([
        `[PROMPT] Input -> "${text.substring(0, 32)}"`,
        `[ASSETS] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : familySelector?'verified Gemini cache and artwork service':'built-in theme artwork (no API key)'}...`
      ]);
      setProgress(5);
      await nextPaint();
      let overlayConfig = null;
      try {
        const result = await generateGameConfig(text, (logText, progressVal) => {
          setTerminalLogs(prev => [...prev, logText]);
          setProgress(p => Math.max(p, Math.min(progressVal, 70)));
        }, { mode, artFamily:family, ...campaignOptions,...(quickStart?{director:false}:{}), ...referenceOptions });
        overlayConfig = { ...(offlineArtPreview && visualProfile === 'advanced' ? {...result.config,visualProfile,artFamily:family} : result.config), ...referenceOptions, directorCalls:result.directorCalls || [] };
        metrics.mark('config');
        metrics.annotate({ gameType: result.config.gameType });
        setProgress(75);
        const gen = await generateOrRestoreAssets({
          config: overlayConfig,quickStart,
          userPrompt: text,
          promptKey: makePromptKey(text, result.config.gameType),
          onProgress: assetProgressHandler,
          cancelToken: token
        });
        if (token.cancelled) {
          metrics.cancelRun();
          return; // stale run — the user moved on
        }
        assertDirector(gen.config,result.directorPlan);
        metrics.mark('assets-ready');
        setTransitionPhase('done');
        onGenerate('custom', { ...gen.config, preloadedImages: gen.preloadedImages, assetMeta: gen.assetMeta });
      } catch (err) {
        if (token.cancelled || err.cancelled) {
          metrics.cancelRun();
          return; // cancelled ≠ failed — no static boot
        }
        metrics.mark('assets-failed');
        if (err.artMissing || err.directorBlocked || err.animationBlocked) { metrics.cancelRun(); resetToPrompt(); showCreationError(err); return; }
        if (overlayConfig?.visualProfile === 'advanced') {metrics.cancelRun();resetToPrompt();showCreationError(err.artMissing ? err : new Error('Advanced artwork could not be loaded.'));return;}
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

    await generateFromPrompt(text,mode,quickStart,referenceOptions);
  };

  // The first-run (non-overlay) prompt generation: config → assets → boot, with
  // the built-in-world fallback. Also the remix's fallback path.
  const generateFromPrompt = async (text,mode=selectedMode,quickStart=false,referenceOptions={}) => {
    console.log('[ScreenZero] Starting processPrompt compilation with prompt:', text);
    metrics.beginRun('generate', { via: 'prompt', promptChars: text.length });
    setIsGenerating(true);
    setTransitionPhase('compiling');
    setTerminalLogs([]);
    setProgress(0);
    setFirstFrameReady(false);
    setTerminalLogs([`[PROMPT] Input -> "${text.substring(0, 32)}"`, '[SYSTEM] Initializing local game generation...']);
    await nextPaint(); // show the compile screen NOW, before config work blocks the thread

    // Hoisted so the catch can downgrade to static art once a config exists
    let generatedConfig = null;
    try {
      const result = await generateGameConfig(text, (logText, progressVal) => {
        console.log(`[ScreenZero Progress Callback] Log: "${logText}", Progress: ${progressVal}%`);
        setTerminalLogs(prev => [...prev, logText]);
        setProgress(Math.min(progressVal, 70));
      }, { mode, artFamily:family, ...campaignOptions,...(quickStart?{director:false}:{}), ...referenceOptions });
      const requestedProfile = remixBase && !familySelector ? null : visualProfile;
      generatedConfig = requestedProfile ? { ...result.config, visualProfile: requestedProfile,...(familySelector?{artFamily:family}:{}) } : result.config;
      generatedConfig = { ...generatedConfig, ...referenceOptions, directorCalls:result.directorCalls || [] };
      // Prompt parsing used to sit entirely OUTSIDE the measurement — the old
      // clock started inside generateOrRestoreAssets, after this line.
      metrics.mark('config');
      metrics.annotate({ gameType: result.config.gameType });

      setTerminalLogs(prev => [...prev, `[ENGINE] Starting asset generation via ${isGeminiConfigured() ? 'Gemini AI' : familySelector?'verified Gemini cache and artwork service':'built-in theme artwork (no API key)'}...`]);
      setProgress(75);

      const gen = await generateOrRestoreAssets({
        config: generatedConfig,quickStart,
        userPrompt: text,
        promptKey: makePromptKey(text, generatedConfig.gameType, requestedProfile),
        onProgress: assetProgressHandler,
        cancelToken: beginRun() // defensive symmetry with the overlay paths
      });

      assertDirector(gen.config,result.directorPlan);
      metrics.mark('assets-ready');
      setTerminalLogs(prev => [...prev, '[ENGINE] Booting game scene and registering WebGL textures...']);
      onStartTransition({
        ...gen.config,
        remixParentId: currentConfig?.remixParentId || null,
        remixParentTitle: currentConfig?.remixParentTitle || null,
        preloadedImages: gen.preloadedImages,
        assetMeta: gen.assetMeta
      });
    } catch (err) {
      metrics.mark('assets-failed');
      if (err.artMissing || err.directorBlocked || err.animationBlocked) { metrics.cancelRun(); resetToPrompt(); showCreationError(err); return; }
      console.error('[Compilation Error] Game generation or preloading failed:', err);
      if (generatedConfig?.visualProfile === 'advanced') {
        metrics.cancelRun();
        resetToPrompt();
        const reason = String(err?.message || '');
        const budgetBlocked = /budget|billing|quota/i.test(reason);
        showToast(budgetBlocked ? 'AI generation is temporarily limited. Your existing games are still playable.' : 'Advanced artwork could not be completed. Please try again. No Standard artwork was substituted.');
        return;
      }
      if (generatedConfig) {
        // Asset generation died. Stay in 'compiling': a static boot fires
        // first frame → 100% → fade; a custom world asks first.
        failToStatic(
          err, generatedConfig,
          () => generateFromPrompt(text,mode,quickStart,referenceOptions),
          (cfg) => onStartTransition({
            ...cfg,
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
  // difficulty on the existing dial, an Action Quest level laid out for the FINAL
  // physics, and a random layout seed (shooter cover/hazards) stored in the config
  // so a saved or shared game keeps its arena.
  const buildQuickStartConfig = async (mode, world) => {
    const { config } = await generateGameConfig(world.prompt, () => {}, { mode, director:false, ...campaignOptions });
    config.difficulty = getRandomDifficulty();
    applyDifficulty(config, mode);
    if (config.gameType === 'platformer') {
      config.layoutArray = generateProceduralLayout(world.prompt, 'action_quest', config.worldWidth || 4000, config.difficulty, {
        walkSpeed: config.actionWalkSpeed,
        jumpHeight: config.actionJumpHeight,
        gravity: config.actionGravity
      });
    }
    // Built-in world for any fallback (never the custom-world choice dialog).
    config.themeKey = THEME_KEYS.includes(config.themeKey) ? config.themeKey : world.theme;
    config.gameName = quickStartTitle(world, mode);
    config.sourcePrompt = world.prompt;
    config.layoutSeed = Math.random().toString(36).slice(2, 10);
    config.quickStartWorld = world.id;
    return config;
  };

  // Quick Start (2026-11-07): a random world from the shared pool — never the
  // last few seen — instead of one ice art set per mode. See src/game/quickStart.js.
  const quickStartBusyRef = useRef(false);
  const generateRandom = async () => {
    // The pool lookup runs before the compile screen appears — ignore repeat clicks.
    if (quickStartBusyRef.current) return;
    quickStartBusyRef.current = true;
    // Immediate feedback: the pool lookup below (IndexedDB + server) can take
    // seconds, and the compile screen used to wait for it.
    setIsGenerating(true);
    setTransitionPhase('compiling');
    setFirstFrameReady(false);
    setTerminalLogs(['[SYSTEM] Booting PlayMint Generative Engine v2.0...', '[PROMPT] Input -> Quick Start Preset']);
    setProgress(5);
    try {
      await runQuickStart();
    } catch (err) {
      console.error('[QuickStart] failed before compiling:', err);
      const mode = getRandomMode(selectedMode);
      const config = { ...GAME_PRESETS[mode], gameName: GAME_PRESETS[mode].name, difficulty: getRandomDifficulty(), themeKey: pickRandomTheme() };
      applyDifficulty(config, mode);
      startCompilationSequence(config, 'Quick Start', null, { mode, view: viewForMode(mode), pick: null, known: new Map(), cachedIds: new Set() });
    } finally {
      quickStartBusyRef.current = false;
    }
  };
  const runQuickStart = async () => {
    const mode = getRandomMode(selectedMode);
    const view = viewForMode(mode);
    let known = new Map();
    try { known = await listQuickStartEntries(); } catch { /* pool lookup failed: bases still work */ }
    const cachedIds = new Set((QUICK_START_WORLDS[view] || [])
      .filter((w) => known.has(makeQuickStartKey(view, w.id)))
      .map((w) => w.id));
    const canSpend = isGeminiConfigured() && !readCacheOnlyFlag();
    const pick = pickQuickStartWorld(view, { cachedIds, canSpend });
    if (!pick) {
      // No pool art usable at all: the resolver boots a built-in world.
      const config = { ...GAME_PRESETS[mode], gameName: GAME_PRESETS[mode].name, difficulty: getRandomDifficulty(), themeKey: pickRandomTheme() };
      applyDifficulty(config, mode);
      startCompilationSequence(config, 'Quick Start', null, { mode, view, pick: null, known, cachedIds });
      return;
    }
    const config = await buildQuickStartConfig(mode, pick.world);
    startCompilationSequence(config, `Quick Start · ${pick.world.label}`, null, { mode, view, pick, known, cachedIds });
  };

  const applyDifficulty = (config, mode) => {
    const diff = config.difficulty; // 1 to 10
    if (mode === 'standard') {
      config.runSpeed = 200 + (diff * 40); // 240 to 600
      // The dial's floor is the shortest interval this jump can clear, not a
      // fixed 800ms: below one airtime the next obstacle lands while the player
      // is still airborne, which is unwinnable rather than hard. Difficulty past
      // that point is expressed by runSpeed, which the same dial already raises.
      const playableFloor = normalizeRunnerPacing({
        obstacleDelay: 2000 - (diff * 120),
        jumpForce: config.jumpForce,
        gravity: config.gravity
      }).obstacleDelay;
      config.obstacleDelay = playableFloor;
    } else if (mode === 'action_quest') {
      config.actionEnemyCount = Math.floor(diff * 1.5); // 1 to 15
      config.actionJumpHeight = 400 + (diff * 30);
    } else if (mode === 'shooter_arena') {
      config.shooterEnemiesPerWave = 2 + Math.round(diff * 0.6); // 3 to 8
      config.shooterEnemySpeed = 70 + diff * 12; // 82 to 190
      config.shooterFireRate = Math.max(200, 700 - diff * 40); // 660 to 300
    }
  };

  return (
    <div className={`pm-screenzero-container ${isOverlay ? "pm-baseline-overlay" : "pm-baseline-home"}`} style={{
      position: 'absolute', inset: 0,
      zIndex: 9999,
      opacity: transitionPhase === 'fading' ? 0 : 1,
      // Once faded out this overlay must never block the game UI underneath
      pointerEvents: (transitionPhase === 'fading' || transitionPhase === 'done') ? 'none' : 'auto',
      transition: 'opacity 1.0s ease-in-out'
    }}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="pm-toast">
          {toastMessage}
        </div>
      )}
      {/* Neon sweep scanline during compilation */}
      {(transitionPhase === 'compiling' || transitionPhase === 'fading') && (
        <div style={{
          position: 'absolute',
          left: 0,
          width: '100%',
          height: '6px',
          background: 'linear-gradient(to bottom, transparent, var(--pm-accent-teal), transparent)',
          boxShadow: '0 0 20px 4px var(--pm-accent-teal)',
          zIndex: 1000,
          pointerEvents: 'none',
          animation: 'scanlineSweep 2.5s infinite linear'
        }} />
      )}

      {/* World Background Cycles */}
      {WORLDS.map((world, worldIdx) => {
        const isActive = worldIdx === currentWorldIndex;
        return (
          <div
            key={world.name}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 0,
              opacity: isActive ? 1 : 0,
              transition: 'opacity 1.5s ease-in-out',
              pointerEvents: 'none',
              filter: world.filter || 'none'
            }}
          >
            {world.layers.map((layerUrl, layerIdx) => {
              const depthScale = layerIdx + 1;
              return (
                <div
                  key={layerUrl}
                  style={getBackgroundStyle(
                    layerIdx === 0 ? 0.85 : 1.0,
                    depthScale,
                    layerUrl
                  )}
                  className="parallax-layer"
                />
              );
            })}
          </div>
        );
      })}

      
      {/* Dark gradient overlay */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 1,
        background: `
          linear-gradient(180deg, rgba(7,10,16,0.65) 0%, rgba(7,10,16,0.3) 40%, rgba(7,10,16,0.5) 75%, rgba(7,10,16,0.92) 100%)
        `
      }} />

      {/* Grid lines */}
      <svg style={{ position: 'fixed', inset: 0, zIndex: 2, width: '100%', height: '100%', opacity: 0.06 }}>
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(0,229,153,0.5)" strokeWidth="0.5"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
      </svg>

      {/* Floating glow orbs */}
      <div style={{
        position: 'fixed', width: '400px', height: '400px',
        background: 'radial-gradient(circle, rgba(13,180,185,0.12) 0%, transparent 70%)',
        top: '-5%', left: '-5%', borderRadius: '50%', filter: 'blur(50px)',
        animation: 'float 14s infinite alternate', zIndex: 2
      }} />
      <div style={{
        position: 'fixed', width: '350px', height: '350px',
        background: 'radial-gradient(circle, rgba(162,89,255,0.08) 0%, transparent 70%)',
        bottom: '10%', right: '-5%', borderRadius: '50%', filter: 'blur(50px)',
        animation: 'float 18s infinite alternate-reverse', zIndex: 2
      }} />

      {/* Top right: cache-only toggle + API key control */}
      <div className="pm-legacy-generation-tools" style={{ position: 'absolute', top: 'max(16px, env(safe-area-inset-top))', right: 'max(16px, env(safe-area-inset-right))', zIndex: 100, display: 'flex', gap: '12px', alignItems: 'center' }}>
        <button
          onClick={toggleCacheOnly}
          disabled={isGenerating || promptReferences.busy}
          title={'Cache only: reuse cached art (free) instead of generating. No cached match = a built-in world — the one your prompt names, or a random one. Never spends on image generation.'}
          style={{
            height: '32px', padding: '0 10px', borderRadius: '8px',
            fontSize: '12px', fontWeight: 700, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '5px',
            backdropFilter: 'blur(8px)',
            ...(cacheOnly
              ? { background: 'rgba(0, 229, 153, 0.15)', border: '1px solid var(--pm-accent-teal)', color: 'var(--pm-accent-teal)' }
              : { background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' })
          }}
        >
          💾 Cache only{cacheOnly ? ' ✓' : ''}
        </button>
        <button
          onClick={toggleForceFresh}
          disabled={isGenerating || promptReferences.busy}
          title={'Force fresh: skip the cache and the matcher and generate brand-new art for this prompt (full cost). The result is still cached afterwards.'}
          style={{
            height: '32px', padding: '0 10px', borderRadius: '8px',
            fontSize: '12px', fontWeight: 700, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '5px',
            backdropFilter: 'blur(8px)',
            ...(forceFresh
              ? { background: 'rgba(255, 170, 60, 0.15)', border: '1px solid var(--pm-accent-orange, #ffaa3c)', color: 'var(--pm-accent-orange, #ffaa3c)' }
              : { background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' })
          }}
        >
          ✨ Force fresh{forceFresh ? ' ✓' : ''}
        </button>
        <button
          onClick={toggleDemoMode}
          disabled={isGenerating || promptReferences.busy}
          title={'Demo mode: generate every asset on the top-tier Gemini model for showcase-quality art. Expect ≈$1+ per game. Forces fresh generation.'}
          style={{
            height: '32px', padding: '0 10px', borderRadius: '8px',
            fontSize: '12px', fontWeight: 700, cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '5px',
            backdropFilter: 'blur(8px)',
            ...(demoMode
              ? { background: 'rgba(255, 60, 180, 0.15)', border: '1px solid var(--pm-accent-pink, #ff3cb4)', color: 'var(--pm-accent-pink, #ff3cb4)' }
              : { background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' })
          }}
        >
          🎬 Demo mode{demoMode ? ' ✓' : ''}
        </button>
        {!import.meta.env.PROD && (
          HAS_ENV_GEMINI_KEY ? (
            <button
              onClick={() => showToast('Using Gemini key from environment (.env)')}
              title="Gemini key active (from .env)"
              style={API_KEY_TICK_STYLE}
            >
              ✓
            </button>
          ) : (apiKey && !isEditingKey) ? (
            <button
              onClick={() => { setKeyInput(apiKey); setIsEditingKey(true); }}
              title="Gemini key saved — click to change"
              style={API_KEY_TICK_STYLE}
            >
              ✓
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = keyInput.trim();
                localStorage.setItem('GEMINI_API_KEY', trimmed);
                setApiKey(trimmed);
                setIsEditingKey(false);
                showToast(trimmed ? 'Gemini key saved — assets will use Gemini AI.' : 'No key — games will use built-in theme artwork.');
              }}
              style={{
                display: 'flex', gap: '6px', alignItems: 'center',
                background: 'rgba(10, 15, 24, 0.85)',
                border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: '8px', padding: '6px 8px',
                backdropFilter: 'blur(8px)'
              }}
            >
              <label htmlFor="pm-gemini-key-input" style={{ color: '#fff', fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                Insert Gemini API key:
              </label>
              <input
                id="pm-gemini-key-input"
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="AIza..."
                autoComplete="off"
                style={{
                  width: '150px', padding: '5px 8px', fontSize: '12px',
                  background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '6px', color: '#fff', outline: 'none'
                }}
              />
              <button
                type="submit"
                style={{
                  background: 'rgba(162, 89, 255, 0.2)', border: '1px solid #a259ff',
                  color: '#a259ff', fontSize: '12px', fontWeight: 700,
                  padding: '5px 10px', borderRadius: '6px', cursor: 'pointer'
                }}
              >
                Save
              </button>
            </form>
          )
        )}
            {/* Account entry point — LAST child so it holds the top-right
                corner even when the dev toggles overflow leftward on phones.
                Renders nothing when accounts are not configured.

                onMyGames is REQUIRED, not optional: this toolbar is shared
                with the in-game overlay, and without it AccountButton falls
                back to a bare navigate('/my-games') that leaves hasStarted
                true — the route changed but the grid never mounted, which
                reads as "My Games is broken" until a refresh. */}
            {isOverlay && <AccountButton onMyGames={onMyGames} />}
      </div>

      {/* Close button for overlay */}
      {isOverlay && (
        <div style={{ position: 'absolute', top: '16px', left: '16px', zIndex: 100 }}>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
              color: '#fff', fontSize: '14px',
              padding: '6px 14px', borderRadius: '8px', cursor: 'pointer',
              transition: 'all 0.2s', backdropFilter: 'blur(8px)'
            }}
            onMouseEnter={(e) => e.target.style.background = 'rgba(255,255,255,0.2)'}
            onMouseLeave={(e) => e.target.style.background = 'rgba(255,255,255,0.08)'}
          >
            ✕ Close
          </button>
        </div>
      )}

      {/* Centered Grouped Layout Container */}
      <div className="pm-screenzero-main">
        {/* Hero logo and slogan */}
        <div className="pm-screenzero-hero" style={{
          zIndex: 3,
          pointerEvents: 'none',
          opacity: (transitionPhase === 'compiling' || transitionPhase === 'fading') ? 0.3 : 1,
          transition: 'all 0.6s ease-in-out'
        }}>
          <img
            src="/assets/Logo_PlayMint_(transparent).png"
            alt="PlayMint"
            className="pm-screenzero-logo"
            style={{ height: '38px', marginBottom: '12px', opacity: 0.95 }}
          />
          <p className="pm-screenzero-slogan" style={{
            margin: 0,
            fontFamily: 'var(--font-heading)',
            fontWeight: '700',
            color: 'var(--pm-text-secondary)',
            letterSpacing: '1.5px',
            opacity: 0.8,
            textTransform: 'uppercase',
            fontSize: 'clamp(14px, 2.5vw, 18px)',
            textAlign: 'center'
          }}>
            From words to worlds
          </p>
        </div>

        {/* ===== BOTTOM: Prompt dock ===== */}
        <div className="pm-screenzero-dock">
          {(transitionPhase === 'compiling' || transitionPhase === 'fading') ? (
            /* ===== COMPILER TERMINAL (Bottom-Docked Version) ===== */
            <div style={{
              width: 'min(640px, 100%)',
              background: 'rgba(6, 10, 16, 0.92)',
              border: '1px solid var(--pm-accent-teal)',
              borderRadius: '24px',
              padding: '24px',
              boxShadow: '0 12px 40px rgba(0, 0, 0, 0.6), 0 0 25px rgba(0, 229, 153, 0.15)',
              backdropFilter: 'blur(16px)',
              fontFamily: 'monospace',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              minHeight: '280px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '8px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ff5f56' }} />
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ffbd2e' }} />
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#27c93f' }} />
                </div>
                <span style={{ color: 'var(--pm-text-tertiary)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px' }}>PLAYMINT COMPILER v2.0</span>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px' }}>
                {terminalLogs.map((log, i) => {
                  let color = '#fff';
                  if (log.startsWith('[SYSTEM]')) color = 'var(--pm-accent-teal)';
                  else if (log.startsWith('[PROMPT]')) color = 'var(--pm-accent-orange)';
                  else if (log.startsWith('[THEME]')) color = '#8A2BE2';
                  else if (log.startsWith('[PHYSIC]')) color = '#3182CE';
                  else if (log.startsWith('[ENGINE]')) color = 'var(--pm-accent-teal)';

                  return (
                    <div key={i} style={{
                      color,
                      fontSize: '12px',
                      lineHeight: '1.5',
                      textAlign: 'left',
                      fontFamily: 'monospace',
                      textShadow: `0 0 6px ${color}40`,
                      whiteSpace: 'pre-wrap'
                    }}>
                      {log}
                    </div>
                  );
                })}
              </div>

              {fallbackChoice ? (
                <div data-testid="fallback-choice" style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontFamily: 'var(--pm-font-body, sans-serif)' }}>
                  <div role="alert" style={{ color: 'var(--pm-accent-orange)', fontSize: '13px', lineHeight: 1.45 }}>
                    {isGuestLimit(fallbackChoice.reason) || fallbackChoice.guestLimit
                      ? <strong style={{ display: 'block', fontSize: '15px', marginBottom: '4px' }}>Free guest limit reached</strong>
                      : null}
                    {fallbackChoice.reason} No AI art was made for this world.
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {fallbackChoice.guestLimit && canSignIn ? (
                      <button type="button" className="pm-btn pm-btn-primary" data-testid="guest-limit-signin" onClick={() => openSignIn()}>
                        Sign in to continue
                      </button>
                    ) : null}
                    <button type="button" className={`pm-btn ${fallbackChoice.guestLimit && canSignIn ? 'pm-btn-outline' : 'pm-btn-primary'}`} onClick={() => { const fc = fallbackChoice; setFallbackChoice(null); fc.retry(); }}>
                      Try again
                    </button>
                    <button type="button" className="pm-btn pm-btn-outline" onClick={() => {
                      const fc = fallbackChoice;
                      const label = THEME_LABELS[fc.themeKey];
                      const notice = `${fc.reason} Playing a built-in ${label} world instead.`;
                      setFallbackChoice(null);
                      fc.boot(buildStaticBoot(fc.config, fc.themeKey, notice).config);
                    }}>
                      Play a built-in {THEME_LABELS[fallbackChoice.themeKey]} world
                    </button>
                    <button type="button" className="pm-btn pm-btn-muted" onClick={resetToPrompt}>
                      Back
                    </button>
                  </div>
                </div>
              ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--pm-text-secondary)' }}>
                  <span>Compiling World Matrix</span>
                  <span style={{ color: 'var(--pm-accent-teal)', fontWeight: 'bold' }}>{Math.round(progress)}%</span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.06)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{
                    width: `${progress}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, var(--pm-accent-teal), #8A2BE2)',
                    boxShadow: '0 0 8px var(--pm-accent-teal)',
                    borderRadius: '3px',
                    transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                  }} />
                </div>
              </div>
              )}
              {isTransitioning && transitionPhase === 'compiling' && (
                <button type="button" className="pm-btn pm-btn-outline" onClick={() => {
                  onCancelBoot();
                  resetToPrompt();
                }}>Back to creator</button>
              )}
            </div>
          ) : (
            /* ===== PROMPT DOCK CONTENT ===== */
            <div ref={formRef} className="pm-screenzero-content">
              {/* Input card */}
              <div className="pm-prompt-card">
                {currentConfig?.remixParentTitle && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.35)', borderRadius: '12px', fontSize: '12px', color: 'var(--pm-accent-amber, #f59e0b)', marginBottom: '8px' }}>
                    <IconRemix /> Remixing: <strong>{currentConfig.remixParentTitle}</strong>
                  </div>
                )}
                <form onSubmit={handleGenerate}>
                  {bootError && <p role="alert">{bootError}</p>}
                  <textarea
                    aria-label="Describe your game"
                    aria-describedby={visibleArtIssue ? issueId : undefined}
                    rows={3}
                    disabled={isGenerating || promptReferences.busy}
                    value={prompt}
                    onChange={(e) => {setArtIssue(null);setPrompt(e.target.value);}}
                    placeholder={remixBase ? "What should change? e.g. 'add dragon enemies'" : "Describe your game (optional)"}
                  />
                  <PromptReferences controller={promptReferences} disabled={isGenerating || promptReferences.busy} context="create" />
                  {visibleArtIssue && <p ref={issueRef} id={issueId} role="alert" className="pm-art-issue">{visibleArtIssue}{example && <> <a href={'/create?'+new URLSearchParams({replay:'qualified',mode:example.mode,style:family,prompt:example.prompt,...(example.bossEnabled===false?{boss:'off'}:{})})} target="_blank" rel="noreferrer">Play a finished example in this style</a></>}</p>}
                {/* Game Mode Bubbles Selector */}
                <div className="pm-screenzero-modes">
                  <div className="modes-header">
                    <p>Select game mode</p>
                    <button type="button" className="pm-baseline-auto" aria-pressed={selectedMode === null} disabled={isGenerating || promptReferences.busy} onClick={() => setSelectedMode(null)}>Auto</button>
                    <button
                      type="button"
                      onClick={() => setShowInfoModal(true)}
                      className="info-btn"
                      title="View Game Mode Details"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="16" x2="12" y2="12" />
                        <line x1="12" y1="8" x2="12.01" y2="8" />
                      </svg>
                    </button>
                  </div>
                  <div className="mode-bubbles-row playable-row">
                    {AVAILABLE_MODES.map((mode) => {
                      const isActive = selectedMode === mode.key;
                      return (
                        <button
                          key={mode.key}
                          type="button"
                          disabled={isGenerating || promptReferences.busy}
                          onClick={() => setSelectedMode(isActive ? null : mode.key)}
                          className={`mode-bubble playable ${isActive ? 'active' : ''}`}
                          aria-pressed={isActive}
                        >
                          <img src={UX_MODE_ART[mode.key][0]} alt="" />
                          {isActive && <span className="pm-baseline-check" aria-hidden="true">✓</span>}
                          <span className="pm-baseline-mode-copy"><strong>{mode.label}</strong><span>{UX_MODE_ART[mode.key][1]}</span></span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="section-divider">
                    <span>Coming Soon</span>
                  </div>

                  <div className="mode-bubbles-row soon-row">
                    {COMING_SOON_MODES.map((mode) => (
                      <button
                        key={mode.key}
                        type="button"
                        onClick={() => showToast(`${mode.label} is coming soon!`)}
                        className="mode-bubble locked"
                      >
                        <span className="pm-baseline-lock-art"><img src={`/assets/beta/${UX_SOON_ART[mode.key]}`} alt="" loading="lazy" /><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></span>
                        <span>{mode.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                  {!remixBase && !isOverlay && (
                    <fieldset className="pm-visual-profiles">
                      <legend>{familySelector?'Art style':'Visual quality'}</legend>
                      <div className="pm-visual-profile-grid">
                        {familySelector ? Object.entries(artFamilies).map(([id,style])=>(
                          <button key={id} type="button" className="pm-visual-profile" aria-pressed={family===id}
                            disabled={isGenerating || promptReferences.busy} onClick={()=>{setFamily(id);setVisualProfile('advanced');setArtIssue(null);}}>
                            <strong>{style.title}</strong><small>{style.description}</small>
                          </button>
                        )) : VISUAL_PROFILES.map(profile => (
                          <button key={profile.id} type="button" className="pm-visual-profile"
                            aria-pressed={visualProfile === profile.id}
                            disabled={isGenerating || promptReferences.busy || !profile.available}
                            onClick={() => setVisualProfile(profile.id)}>
                            <strong>{profile.title}</strong>
                            <span>{profile.id === 'standard' ? 'Default' : profile.available ? 'Test' : 'Coming soon'}</span>
                            <small>{profile.description}</small>
                          </button>
                        ))}
                      </div>
                      {import.meta.env.PLAYMINT_PREMIUM_DIRECTIONS && <p><a href="/comparisons/gemini-preview/premium.html">Compare the two Gemini Premium art styles</a></p>}
                      {offlineArtPreview && visualProfile==='advanced' ? <p>A description is optional. Choose a mode or let Auto pick one. {import.meta.env.PLAYMINT_GENERATIVE_BETA ? 'Generate and Quick Start reuse compatible Gemini artwork. New prompts, missing artwork and new references can make billable Gemini calls. Replaying a completed game and supported gameplay adjustments are free of AI charges.' : 'This preview reuses available art. New AI spending is off.'}</p> : <p>Advanced test: upgraded scenery and enemies. Premium is coming soon.</p>}
                    </fieldset>
                  )}
                  <button
                    type="submit"
                    className="pm-btn pm-btn-primary"
                    disabled={isGenerating || promptReferences.busy}
                  >
                    {promptReferences.busy ? 'Analyse des références…' : replayMatches ? 'Play cached game' : 'Generate'}
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickStart}
                    className="pm-btn pm-btn-outline"
                    disabled={isGenerating || promptReferences.busy || (!offlineArtPreview && visualProfile === 'advanced')}
                    title={offlineArtPreview && visualProfile==='advanced' ? 'Reuse compatible Gemini artwork or generate missing artwork' : undefined}
                  >
                    Quick Start
                  </button>
                </form>
                {!isOverlay && (
                  <details className="pm-baseline-generation-options">
                    <summary>Generation settings</summary>
                    <div style={{display:'grid',gap:10,padding:'12px 0'}}>
                      <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>Levels <select value={campaignLevels} disabled={isGenerating || promptReferences.busy} onChange={e=>setCampaignLevels(e.target.value)}><option value="">Auto / prompt</option><option value="1">1 level</option><option value="2">2 levels</option><option value="3">3 levels</option></select></label>
                      {(!selectedMode||selectedMode==='standard')&&<label style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>Runner format <select value={runnerFormat} disabled={isGenerating || promptReferences.busy} onChange={e=>setRunnerFormat(e.target.value)}><option value="">Auto / prompt</option><option value="endless">Endless</option><option value="finite">Finite campaign</option></select></label>}
                      {selectedMode!=='standard'&&<label style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>Final boss <select value={bossChoice} disabled={isGenerating || promptReferences.busy} onChange={e=>setBossChoice(e.target.value)}><option value="">Auto / prompt</option><option value="yes">Enabled</option><option value="no">Disabled</option></select></label>}
                      <small>Combat defaults to 3 levels with a final boss. Runner is endless unless a finite campaign is requested. Explicit settings must agree with the prompt.</small>
                    </div>
                    {!import.meta.env.PLAYMINT_GENERATIVE_BETA && <label className="pm-baseline-cache-option"><input type="checkbox" checked={cacheOnly} disabled={isGenerating || promptReferences.busy} onChange={toggleCacheOnly} /> Cache only — reuse artwork without new AI image generation</label>}
                    {(forceFresh || demoMode) && <button className="pm-btn pm-btn-muted" type="button" onClick={() => {
                      try { localStorage.removeItem('PM_FORCE_FRESH'); localStorage.removeItem('PM_DEMO_MODE'); localStorage.removeItem('PM_QUALITY_MODE'); } catch { /* storage unavailable */ }
                      setForceFresh(false); setDemoMode(false);
                    }}>Reset legacy graphics test settings</button>}
                  </details>
                )}

                {/* Fresh-art escape hatch lives in the Creator Panel now: ask it
                    to "redraw everything" on a running game. The cache toggle
                    moved to the top-right next to the API key controls. */}

                {/* Suggestion Chips */}
                <div className="pm-prompt-chips">
                  {(offlineArtPreview && visualProfile==='advanced' ? ['lava runner','ice quest','forest sprint','Japanese city with robots','space quest'] : ['lava runner','ice quest','forest sprint','city runner lava','space quest']).map((example, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPrompt(example)}
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes scanlineSweep {
          0% { top: -5%; }
          100% { top: 105%; }
        }
        @keyframes parallaxFar {
          0% { transform: scale(1.06) translateX(1%); }
          100% { transform: scale(1.06) translateX(-1%); }
        }
        @keyframes parallaxMid {
          0% { transform: scale(1.12) translateX(2%); }
          100% { transform: scale(1.12) translateX(-2%); }
        }
        @keyframes parallaxNear {
          0% { transform: scale(1.2) translateX(3.5%); }
          100% { transform: scale(1.2) translateX(-3.5%); }
        }
        @keyframes float {
          0% { transform: translateY(0) scale(1); }
          100% { transform: translateY(-15px) scale(1.03); }
        }
        @keyframes dockRise {
          0% { opacity: 0; transform: translateY(20px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes sloganFade {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes toastFadeIn {
          from { opacity: 0; transform: translate(-50%, 20px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }

        .pm-screenzero-main {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          margin: auto;
          width: 100%;
          z-index: 3;
          position: relative;
          box-sizing: border-box;
        }

        .pm-ambient-world-label {
          position: absolute;
          top: 16px;
          right: 16px;
          z-index: 100;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 2px;
          pointer-events: none;
          text-align: right;
        }

        .pm-ambient-label-title {
          font-size: 9px;
          text-transform: uppercase;
          letter-spacing: 1.5px;
          color: var(--pm-text-tertiary);
          font-weight: 700;
          opacity: 0.65;
        }

        .pm-ambient-label-name {
          font-size: 12px;
          color: var(--pm-accent-teal);
          font-weight: 800;
          text-shadow: 0 0 10px rgba(0, 229, 153, 0.4);
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .pm-toast {
          position: fixed;
          bottom: 24px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(10, 15, 24, 0.95);
          border: 1px solid var(--pm-accent-teal);
          color: #fff;
          padding: 8px 16px;
          border-radius: 12px;
          width: max-content;
          max-width: min(420px, calc(100vw - 32px));
          max-height: 25dvh;
          overflow: auto;
          overflow-wrap: anywhere;
          box-sizing: border-box;
          bottom: max(86px, calc(env(safe-area-inset-bottom) + 76px));
          font-size: 13px;
          font-weight: 700;
          z-index: 10000;
          box-shadow: 0 8px 24px rgba(0,0,0,0.5), 0 0 12px rgba(0,229,153,0.25);
          animation: toastFadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          letter-spacing: 0.5px;
          pointer-events: none;
        }

        /* Default: Mobile first styles */
        .pm-screenzero-container {
          display: flex;
          flex-direction: column;
          align-items: center;
          overflow-y: auto;
          overflow-x: hidden;
          padding: 12px 16px;
          box-sizing: border-box;
          height: 100vh;
        }

        .pm-screenzero-hero {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          width: 100%;
          margin-bottom: 24px;
          animation: sloganFade 0.8s ease-out;
        }

        .pm-screenzero-logo {
          height: 30px;
          margin-bottom: 8px;
          opacity: 0.95;
        }

        .pm-screenzero-slogan {
          margin: 0;
          font-family: var(--font-heading);
          font-weight: 700;
          color: var(--pm-text-secondary);
          letter-spacing: 1.2px;
          opacity: 0.8;
          text-transform: uppercase;
          font-size: 13px;
          text-align: center;
        }

        .pm-screenzero-dock {
          width: 100%;
          margin-top: 0;
          padding: 0 4px 16px 4px;
          display: flex;
          flex-direction: column;
          align-items: center;
          z-index: 3;
          position: relative;
          animation: dockRise 0.6s ease-out;
          box-sizing: border-box;
        }

        .pm-screenzero-content {
          width: 100%;
          box-sizing: border-box;
        }

        .pm-prompt-card {
          background: rgba(10, 15, 24, 0.85);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 16px;
          box-shadow: 0 8px 32px rgba(0,0,0,0.3);
          padding: 12px;
          box-sizing: border-box;
          backdrop-filter: blur(16px);
        }

        .pm-prompt-card form {
          display: grid;
          grid-template-columns: 1fr auto;
          gap: 6px;
          background: rgba(0,0,0,0.3);
          border: 1px solid rgba(255,255,255,0.06);
          border-radius: 10px;
          padding: 4px;
        }

        .pm-prompt-card input {
          padding: 8px 12px;
          font-size: 13px;
          border-radius: 6px;
          background-color: transparent;
          border: none;
          color: #fff;
          outline: none;
          width: 100%;
          box-sizing: border-box;
        }

        .pm-prompt-card button.pm-btn-primary {
          padding: 6px 14px;
          font-size: 12px;
          border-radius: 6px;
          font-weight: bold;
          cursor: pointer;
        }

        .pm-prompt-card button.pm-btn-outline {
          display: none; /* Hide Quick Start on mobile form row to save width */
        }

        .pm-screenzero-modes {
          margin-top: 12px;
          text-align: center;
        }

        .pm-screenzero-modes p {
          margin: 0 0 8px 0;
          font-size: 10px;
          font-weight: 700;
          color: var(--pm-text-secondary);
          letter-spacing: 0.8px;
          text-transform: uppercase;
        }

        .pm-art-issue {margin:8px 0 0;padding:8px 12px;border-left:3px solid #ffc578;color:#ffdfaf;font-size:14px;line-height:1.45;overflow-wrap:anywhere;}
        .mode-bubbles-row {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
          justify-content: center;
          margin-bottom: 4px;
        }

        .mode-bubble {
          padding: 5px 11px;
          border-radius: 999px;
          font-size: 10px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          transition: all 0.2s cubic-bezier(0.25, 0.46, 0.45, 0.94);
          cursor: pointer;
        }

        .mode-bubble.playable {
          font-weight: 700;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: var(--pm-text-secondary);
        }
        .mode-bubble.playable:hover {
          background: rgba(255, 255, 255, 0.1);
          border-color: rgba(255, 255, 255, 0.2);
          color: #fff;
        }
        .mode-bubble.playable.active {
          background: rgba(0, 229, 153, 0.15);
          border: 1px solid var(--pm-accent-teal);
          color: var(--pm-accent-teal);
          box-shadow: 0 0 12px rgba(0, 229, 153, 0.2);
        }

        .mode-bubble.playable .dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.3);
          transition: background 0.2s ease;
        }
        .mode-bubble.playable.active .dot {
          background: var(--pm-accent-teal);
        }

        .mode-bubble.locked {
          font-weight: 500;
          background: rgba(255, 255, 255, 0.01);
          border: 1px dashed rgba(255, 255, 255, 0.06);
          color: var(--pm-text-tertiary);
          opacity: 0.5;
        }
        .mode-bubble.locked:hover {
          opacity: 0.8;
          border-color: rgba(255, 255, 255, 0.12);
          color: var(--pm-text-secondary);
        }

        .section-divider {
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 10px 0 6px 0;
          width: 100%;
        }
        .section-divider::before,
        .section-divider::after {
          content: '';
          flex: 1;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        }
        .section-divider span {
          padding: 0 8px;
          font-size: 8px;
          font-weight: 700;
          color: var(--pm-text-tertiary);
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }

        .mode-desc-bar {
          min-height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-top: 6px;
          padding: 0 4px;
        }

        .mode-desc-bar p {
          margin: 0;
          font-size: 10px;
          color: var(--pm-text-secondary);
          line-height: 1.4;
          transition: all 0.2s ease;
          text-align: center;
          font-style: italic;
          opacity: 0.95;
        }
        .mode-desc-bar p.hovered {
          color: var(--pm-text-primary);
          font-style: normal;
        }

        .pm-prompt-chips {
          display: none; /* Hide suggested chips on mobile by default to keep clean */
        }

        /* Desktop Layering: min-width: 641px */
        @media (min-width: 641px) {
          .pm-screenzero-container {
            padding: clamp(24px, 4vh, 48px) clamp(24px, 4vw, 48px);
          }
          .pm-screenzero-logo {
            height: 38px;
            margin-bottom: 12px;
          }
          .pm-screenzero-slogan {
            font-size: clamp(14px, 2.5vw, 18px);
            letter-spacing: 1.5px;
          }
          .pm-screenzero-dock {
            padding: 0 clamp(16px, 4vw, 48px) clamp(24px, 4vh, 48px);
          }
          .pm-screenzero-content {
            width: min(640px, 100%);
          }
          .pm-prompt-card {
            padding: 16px;
            border-radius: 20px;
          }
          .pm-prompt-card form {
            grid-template-columns: 1fr auto auto;
            gap: 8px;
            padding: 6px;
            border-radius: 12px;
          }
          .pm-prompt-card input {
            padding: 10px 14px;
            font-size: 14px;
          }
          .pm-prompt-card button.pm-btn-primary {
            padding: 8px 16px;
            font-size: 12px;
            border-radius: 8px;
          }
          .pm-prompt-card button.pm-btn-outline {
            display: inline-block;
            padding: 8px 12px;
            font-size: 11px;
            border-radius: 8px;
          }
          .pm-screenzero-modes {
            margin-top: 16px;
          }
          .pm-screenzero-modes p {
            font-size: 11px;
            margin-bottom: 10px;
          }
          .mode-bubbles-row {
            gap: 8px;
            margin-bottom: 8px;
          }
          .mode-bubble {
            padding: 6px 14px;
            font-size: 11px;
            gap: 6px;
          }
          .mode-bubble.playable .dot {
            width: 6px;
            height: 6px;
          }
          .mode-bubble.locked {
            border-color: rgba(255, 255, 255, 0.08);
          }
          .section-divider {
            margin: 12px 0 8px 0;
          }
          .section-divider span {
            font-size: 9px;
            padding: 0 10px;
          }
          .mode-desc-bar {
            margin-top: 8px;
            min-height: 26px;
          }
          .mode-desc-bar p {
            font-size: 11px;
          }
          .pm-prompt-chips {
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
            justify-content: center;
            margin-top: 12px;
          }
          .pm-prompt-chips button {
            background: rgba(255, 255, 255, 0.04);
            border: 1px solid rgba(255, 255, 255, 0.08);
            color: var(--pm-text-secondary);
            padding: 4px 10px;
            border-radius: 999px;
            font-size: 10px;
            cursor: pointer;
            transition: all 0.2s ease;
            opacity: 0.8;
          }
          .pm-prompt-chips button:hover {
            background: rgba(255, 255, 255, 0.1);
            color: #fff;
            opacity: 1;
          }
        }

        @media (max-height: 550px) {
          .pm-screenzero-slogan {
            display: none !important;
          }
          .pm-screenzero-logo {
            height: 22px !important;
            margin-bottom: 4px !important;
          }
          .pm-screenzero-hero {
            flex: 0 0 auto !important;
            margin-top: 8px !important;
            margin-bottom: 8px !important;
          }
          .pm-screenzero-dock {
            padding-bottom: 10px !important;
          }
          .pm-prompt-card {
            padding: 8px 10px !important;
            border-radius: 12px !important;
          }
          .pm-screenzero-modes {
            margin-top: 6px !important;
          }
          .pm-prompt-chips {
            display: none !important;
          }
          .section-divider {
            margin: 6px 0 4px 0 !important;
          }
        }

        /* Modal styling */
        .info-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(4, 6, 10, 0.85);
          backdrop-filter: blur(8px);
          z-index: 100000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          box-sizing: border-box;
          animation: sloganFade 0.3s ease-out;
        }

        .info-modal-card {
          background: rgba(16, 22, 34, 0.98);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 20px;
          width: 100%;
          max-width: 500px;
          max-height: 80vh;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6), 0 0 30px rgba(0, 229, 153, 0.05);
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          overflow: hidden;
        }

        .info-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 20px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        }

        .info-modal-header h3 {
          margin: 0;
          font-family: var(--font-heading);
          font-size: 13px;
          font-weight: 800;
          color: var(--pm-text-primary);
          letter-spacing: 1.2px;
        }

        .info-modal-close {
          background: none;
          border: none;
          color: var(--pm-text-secondary);
          cursor: pointer;
          font-size: 16px;
          padding: 4px;
          transition: color 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .info-modal-close:hover {
          color: #fff;
        }

        .info-modal-body {
          padding: 16px 20px;
          overflow-y: auto;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 12px;
          text-align: left;
        }

        .info-modal-section-title {
          font-size: 10px;
          font-weight: 800;
          color: var(--pm-accent-teal);
          text-transform: uppercase;
          letter-spacing: 0.8px;
          margin-top: 4px;
          margin-bottom: 2px;
        }
        .info-modal-section-title.soon {
          color: var(--pm-text-tertiary);
          margin-top: 12px;
        }

        .info-modal-item {
          display: flex;
          flex-direction: column;
          gap: 3px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.04);
          border-radius: 8px;
          padding: 8px 12px;
        }

        .info-modal-item-title {
          font-size: 12px;
          font-weight: 700;
        }
        .info-modal-item-title.playable {
          color: var(--pm-accent-teal);
        }
        .info-modal-item-title.locked {
          color: var(--pm-text-secondary);
        }

        .info-modal-item-desc {
          font-size: 10px;
          color: var(--pm-text-secondary);
          line-height: 1.4;
        }

        .modes-header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          margin-bottom: 8px;
        }
        .modes-header p {
          margin: 0 !important;
          font-size: 10px;
          font-weight: 700;
          color: var(--pm-text-secondary);
          letter-spacing: 0.8px;
          text-transform: uppercase;
        }
        .info-btn {
          background: none;
          border: none;
          color: var(--pm-text-secondary);
          cursor: pointer;
          padding: 2px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s;
        }
        .info-btn:hover {
          color: var(--pm-accent-teal);
          transform: scale(1.1);
        }

        /* Desktop Modal sizing */
        @media (min-width: 641px) {
          .info-modal-header h3 {
            font-size: 14px;
          }
          .info-modal-item-title {
            font-size: 13px;
          }
          .info-modal-item-desc {
            font-size: 11px;
          }
        }

        .pm-visual-profiles {min-width:0;margin:1rem 0 0;padding:.75rem;border:1px solid #4b365f;border-radius:12px;}
        .pm-visual-profiles legend {padding:0 .4rem;color:#f6efff;font-weight:700;font-size:.95rem;}
        .pm-visual-profile-grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.45rem;}
        .pm-visual-profile {display:flex;flex-direction:column;align-items:flex-start;gap:.3rem;min-width:0;border:1px solid #4b365f;border-radius:10px;padding:.65rem .5rem;background:#171124;color:#f6efff;text-align:left;}
        .pm-visual-profile[aria-pressed="true"] {border-color:#43e9ca;background:#112523;box-shadow:inset 0 0 0 1px #43e9ca;}
        .pm-visual-profile strong {font-size:clamp(.77rem,3vw,1rem);}
        .pm-visual-profile span {font-size:.68rem;color:#80efd5;}
        .pm-visual-profile:disabled {opacity:.68;cursor:not-allowed;}
        .pm-visual-profile:disabled span {color:#ffd373;}
        .pm-visual-profile small {font-size:.72rem;line-height:1.35;color:#c7b7d6;overflow-wrap:anywhere;}
        .pm-visual-profiles p {margin:.6rem 0 0;color:#c7b7d6;font-size:.75rem;line-height:1.4;}
        @media(max-width:380px){.pm-visual-profile-grid {grid-template-columns:1fr;}.pm-visual-profile {display:grid;grid-template-columns:1fr auto;}.pm-visual-profile small {grid-column:1/-1;}}
        /* Port of the beta visual shell, scoped to the historical composer.
           The world assets and generation handlers are intentionally untouched. */
        .pm-screenzero-container.pm-baseline-home {padding: 0 0 1.5rem; background: #0c0a16;}
        .pm-baseline-home > div[style*="position: fixed"], .pm-baseline-home > svg {pointer-events: none;}
        .pm-baseline-home > div[style*="position: fixed"], .pm-baseline-home > svg, .pm-baseline-home > .pm-legacy-generation-tools {display:none !important;}
        .pm-baseline-home .pm-screenzero-main {margin: 0 auto; justify-content: flex-start; padding-top: 0; flex: 0 0 auto;}
        .pm-baseline-home .pm-screenzero-hero {min-height: clamp(210px, 30vw, 350px); margin:0; background:linear-gradient(180deg,#120d2740,#1a092526 50%,#0c0a16 100%),url('/assets/beta/hero-world.webp') center / cover no-repeat;}
        .pm-baseline-home .pm-screenzero-logo {height:auto !important; width:clamp(228px,40vw,415px); filter:drop-shadow(0 5px 16px #220c3a);}
        .pm-baseline-home .pm-screenzero-slogan {color:#f6efff !important; opacity:1 !important; text-transform:none !important; font-style:italic; letter-spacing:0 !important;}
        .pm-baseline-home .pm-screenzero-dock {padding:0 12px 24px; margin-top:-1.1rem;}
        .pm-screenzero-container .pm-screenzero-content {width:min(100%, 720px);}
        .pm-screenzero-container .pm-prompt-card {padding:clamp(.65rem,2vw,1.1rem); border:1px solid #7a4d9f; border-radius:18px; background:#100c1beb; box-shadow:0 10px 38px #150b23b0,0 0 22px #a954f327;}
        .pm-screenzero-container .pm-prompt-card form {grid-template-columns:1fr; gap:.75rem; background:none;border:0;padding:0;}
        .pm-screenzero-container .pm-prompt-card textarea {display:block;width:100%;box-sizing:border-box;min-height:104px;padding:1rem;resize:vertical;color:#f6efff;line-height:1.5;font:inherit;font-size:1rem;background:#0e0b18;border:1px solid #3a294e;border-radius:11px;}
        .pm-screenzero-container .pm-prompt-card textarea::placeholder {color:#a89ab9;}
        .pm-screenzero-container .pm-prompt-card textarea:focus {outline:1px solid #75e6c4;}
        .pm-screenzero-container .pm-prompt-card button.pm-btn-primary {min-height:52px;border-radius:999px;font-size:1rem;background:linear-gradient(100deg,#59e5c4,#ffdf71);color:#102324;border:0;}
        .pm-screenzero-container .pm-prompt-card button.pm-btn-outline {display:block;min-height:44px;font-size:.9rem;}
        .pm-screenzero-container .pm-screenzero-modes {margin-top:1.5rem;text-align:left;}
        .pm-screenzero-container .modes-header {display:flex;align-items:center;justify-content:space-between;gap:.5rem;}
        .pm-screenzero-container .modes-header p {font-size:1.1rem;text-transform:none;letter-spacing:0;margin:0;color:#f6efff;}
        .pm-baseline-auto {border:1px solid #413253;border-radius:100px;background:transparent;color:#c7b7d6;padding:.42rem .75rem;min-height:36px;cursor:pointer;margin-left:auto;}
        .pm-baseline-auto[aria-pressed="true"] {color:#80efd5;border-color:#65bbac;}
        .pm-screenzero-container .mode-bubbles-row {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(.4rem,2vw,1rem);}
        .pm-screenzero-container .mode-bubble {position:relative;display:flex;flex-direction:column;align-items:stretch;gap:0;min-width:0;padding:0;text-align:left;border:1px solid #4b365f;border-radius:14px;background:#171124;color:#f6efff;}
        .pm-screenzero-container .mode-bubble.playable img {width:100%;aspect-ratio:1.6;object-fit:cover;border-radius:13px 13px 0 0;display:block;}
        .pm-screenzero-container .mode-bubble.playable.active {border-color:#43e9ca;box-shadow:inset 0 0 0 1px #43e9ca,0 0 22px #36d7b12a;background:#111c25;}
        .pm-baseline-check {position:absolute;right:-.2rem;top:-.3rem;background:#56ebce;color:#111f25;border-radius:100%;display:grid;place-items:center;width:1.5rem;height:1.5rem;font-size:1rem;}
        .pm-baseline-mode-copy {display:grid;gap:.35rem;padding:.65rem .5rem .85rem;}
        .pm-baseline-mode-copy strong {font-family:var(--font-heading);font-size:clamp(.85rem,3.3vw,1.16rem);line-height:1.14;}
        .pm-baseline-mode-copy span {font-size:.8125rem;line-height:1.35;color:#c7b7d6;font-weight:400;}
        .pm-screenzero-container .section-divider {margin:1.2rem 0 .65rem !important;justify-content:flex-start;}
        .pm-screenzero-container .section-divider::before,.pm-screenzero-container .section-divider::after {display:none;}
        .pm-screenzero-container .section-divider span {font-size:1.05rem;text-transform:none;color:#f6efff;padding:0;letter-spacing:0;}
        .pm-screenzero-container .mode-bubble.locked {border:1px solid #392d4d;background:#161120;opacity:1;overflow:hidden;text-align:center;}
        .pm-baseline-lock-art {position:relative;}
        .pm-baseline-lock-art img {display:block;width:100%;aspect-ratio:1.65;object-fit:cover;filter:brightness(.57);}
        .pm-baseline-lock-art svg {position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:22px;height:22px;color:#f1e5ff;}
        .pm-screenzero-container .mode-bubble.locked > span:last-child {padding:.6rem .2rem;font-size:.75rem;color:#ccc1d7;}
        .pm-screenzero-container .pm-prompt-chips {display:flex;flex-wrap:wrap;gap:.36rem;margin-top:.85rem;justify-content:flex-start;}
        .pm-screenzero-container .pm-prompt-chips button {min-height:40px;padding:.35rem .7rem;border:1px solid #413253;border-radius:100px;background:transparent;color:#c7b7d6;font-size:.8125rem;cursor:pointer;}
        @media(min-width:641px){.pm-screenzero-container .soon-row {grid-template-columns:repeat(6,minmax(0,1fr));}}
        .pm-baseline-generation-options {margin-top:.7rem;color:#c7b7d6;font-size:.8rem;}
        .pm-baseline-generation-options summary {cursor:pointer;padding:.35rem 0;}
        .pm-baseline-cache-option {display:flex;align-items:flex-start;gap:.5rem;padding:.5rem 0;line-height:1.4;}
        .pm-screenzero-container .pm-baseline-cache-option input {width:1rem;height:1rem;flex:none;accent-color:#41e3c3;padding:0;}
        @media(max-width:640px){.pm-baseline-home .pm-screenzero-main{padding-top:0;}}
      `}</style>

      {/* Info Modal Dialog */}
      {showInfoModal && (
        <div className="info-modal-backdrop" onClick={() => setShowInfoModal(false)}>
          <div className="info-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="info-modal-header">
              <h3>GAME PROTOCOLS REFERENCE</h3>
              <button className="info-modal-close" onClick={() => setShowInfoModal(false)}>✕</button>
            </div>
            <div className="info-modal-body">
              <div className="info-modal-section-title">Playable Protocols</div>
              {AVAILABLE_MODES.map(mode => (
                <div key={mode.key} className="info-modal-item">
                  <div className="info-modal-item-title playable">{mode.label}</div>
                  <div className="info-modal-item-desc">{mode.desc}</div>
                </div>
              ))}
              
              <div className="info-modal-section-title soon">Coming Soon</div>
              {COMING_SOON_MODES.map(mode => (
                <div key={mode.key} className="info-modal-item">
                  <div className="info-modal-item-title locked">{mode.label}</div>
                  <div className="info-modal-item-desc">{mode.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScreenZero;
