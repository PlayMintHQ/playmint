import {preparedSourcePlan,targetedMotionSlots} from './preparedSourcePlan.js';
import {resolveUnifiedSourceSlots} from './unifiedSourceLibrary.js';
import {cloudflarePlayerSheet,prioritizeCloudflareActor,cloudflarePosePlan,attachRequiredIdle} from './cloudflareSheetLayout.js';
import {runRequiredActorStages,runParallelActorStages,requiredActorStages,ensureActorReferences} from './actorStages.js';
import {fastActorPlan,atlasOrientationPlan,reusableVerifiedAtlas,verifiedMotionPack,verifiedRunnerCheckpoint,splitActorMotionPlan,mergeActorMotionGroups,actorReviewIssue,minorActionDeviationAllowed,motionRepairInstruction,sideActorReviewIssue,fastActorCheckpointKey,verifiedFastActorCheckpoint,overheadActorReviewIssue} from './fastActorAtlas.js';
import {runClipBatch} from './clipBatch.js';
import {recoveryContext,readRecovery,writeRecovery} from './requestRecovery.js';
import {motionRoute,pixelAvailability,isPixelLabCreditRefusal,nativeRunnerPilot,nativeRunnerAtlas,nativeActorBaseProvider,nativeQuestPilot,nativeQuestClipPlan,nativeQuestAtlas} from './motionRoute.js';
import {runWorldWorkers} from './worldWorkers.js';
import {applyContextualArtBrief,requireQualifiedStyle} from './contextArtQuality.js';
import { readPremiumLibrary,loadDirectLibraryRecords,loadLibraryReferences,premiumLibraryFamily } from './premiumLibrary.js';
import { CHEST_SLOTS } from './universalWorldContract.js';
import { sharedWorldPlan,stampAssetReuseContracts } from '../visualQuality/sharedWorldReuse.js';
import { coherentSlotSpec,runtimeReuseGeometry,runtimeRequiredStates,runtimeNeutralSlot } from './reuseGeometry.js';
import { isCoherentFamily, qualityStyle, modeLootSlots, modeLootSubjects } from '../visualQuality/worldQuality.js';
import { QUEST_LOOT_SLOTS, questPropSubjects, motionEvidence, internalMotionEvidence, acceptsInternalMotion, validQuestAnimation, QUEST_UPGRADE_KEEP, QUEST_UPGRADE_REDRAW, QUEST_UPGRADE_IMAGE_LIMIT, questUpgradeReady } from '../visualQuality/questPremium.js';
import { planBoss, bossDescription } from '../bosses/profile.js';
import { applyPromptWorldBrief, fullSceneSubject } from '../visualQuality/promptWorldBrief.js';
import {useSemanticDesigner,isSemanticDesign,preserveTraversalStructure,readCreationDesign} from './openPromptPolicy.js';
import { makeArtDirection } from '../visualQuality/direction.js';
import { isPremiumFamily, premiumPackContract, referenceInstruction, premiumCoreSlots } from '../visualQuality/coherence.js';
import { auditGeneratedSprites, inspectVisualSlot } from '../visualQuality/audit.js';
/**
 * Asset generation pipeline — the single entry point for every generation path
 * (ScreenZero prompt flow, App.jsx prompt flow, CreatorPanel regeneration).
 *
 * Per slot: Gemini with retry → post-process to the exact contract the game
 * expects. Gemini is the ONLY image provider (Pollinations was removed 2026-08-06
 * per client direction) — terminal failure of any required slot rejects, and
 * every caller handles it by downgrading to the built-in static theme asset set
 * (ScreenZero's toStaticThemeConfig; App surfaces it in the regen overlay).
 */
import { SLOT_SPECS, specForGame, BASELINE_SLOTS, GENERATED_SLOTS, GEMINI_SLOT_MODEL, GEMINI_SHEET_MODEL, GEMINI_PRO_SHEET_MODEL, PROPS_GRID_SPEC, BG_CLAUSE, GAPS_CLAUSE, RIG_PARTS_PROMPT, GUIDE_SHEET_PREAMBLE, GUIDED_POSES_SENTENCE, IDLE_POSE } from './slotSpecs';
import { extractRigParts, composeRigFrames, rigSwapsLimbs, renderPoseGuide, renderLocalRigPoses, extractRigArtwork, drawRigConstructionGuide } from './rig';
import { RIG_GRID,gridRigPrompt,actorLaneCount,guidedRigGeometry } from './rigGridPolicy.js';
import {localRigEligible,localRigPoses,rigPoseContract,directRigActor,fastActorMotionRoute,rigReviewPoses} from './localRigPlan.js';
import { acceptsRunnerSkeleton } from '../visualQuality/animationProfile.js';
import { animateHeroRun, PixelLabError, createPixelSprite, animatePixelClip, prepareHeroFrame } from './providers/pixellabAnimation';
import { finishPixellabSheet } from './pixellabRung';
import { selectMotionPhaseIndices, nativeMotionPlan } from './motionPhaseSelection.js';
import { pixelActorDescription } from './actorPrompt.js';
import { postProcessAsset, mirrorImage, rotateImageQuarter, drawToCanvas, alphaFraction, borderResidueFraction, topBandOpaqueFraction, brightResidueFraction, contentBoundsOf, processSheet, finalizeSheetFrames, loadImage, keyCellWithQuality, cleanKeyedEdges, alignFrames, maskIoU, composeFilmstrip, lockPalette, sliceRawGrid, removeEnclosedPockets, chromaResidueFraction, isBoxedSprite, sliceSheetFrames, stripFromFrames, whiteBorderFraction, hasEdgeBar, stripEdgeBars, cropCanvasToContent } from './postprocess';
import { reviewSprite as checkSprite, reviewGround as checkGround, reviewFastActorAtlas } from './qa';
import { withGameAdmission } from './gameAdmissionClient.js';
import { runGroundLadder, groundVerdict } from './groundGate';
import { bakeStochastic, proceduralGround, hashSeed, paletteOfCenter } from './tiling';
import * as gemini from './providers/geminiImage';
import { isSharedSpendRestriction, isSpendRestriction, stopsImageRun, generationFailureCause } from './generationErrors';
import { localDesign, designAssetPrompts, buildFinalPrompt, buildPropsGridPrompt, chromaFromPrompt,isDefaultAssetDirections } from './promptDesigner';
import { parsePromptKeywords } from '../promptUtils';
import { resolveArenaRules, arenaSurfaceKind, HAZARD_SUBJECTS, arenaKitPlan, isStarryWorld, designedArenaSpec } from '../modes/arenaHazards';
import { recordSheetAttempt, registerSheetReplayDeps } from './sheetDebug';
import { recordLayerAttempt, registerLayerReplayDeps } from './layerDebug';

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Cooperative cancellation for a generation run. The UI cancels the token when the
 * user abandons the run (closes the prompt overlay, starts a new generation, or
 * unmounts ScreenZero); the pipeline checks it between attempts and bails, and the
 * caller ignores results from a cancelled run. Cancellation is a REJECTION of the
 * whole run (never "drop optional slot and continue") flagged with err.cancelled,
 * so callers can tell it apart from a real failure and skip the static-theme boot.
 */
export const createCancelToken = () => ({
  cancelled: false,
  cancel() { this.cancelled = true; }
});

const cancelledError = () => Object.assign(new Error('Generation cancelled'), { cancelled: true });

// Revision of the art this build draws, stamped on every generated slot
// (meta.rev) and on assetMeta.artRev. Bump it when a CHARACTER-quality fix lands:
// the asset cache refuses to hand characters older than this to a NEW game and
// redraws them instead (assetCache, tryReuse). 2026-11-05 lesson: every sprite
// fix since Nov 3 reached only new art, while the client's re-tests replayed the
// Nov 3 sprites from the cache (shooter `9136bee3` reused `7a0f5208`'s player).
export const ART_REV = 20261209;

// Set once the animation endpoint proves unavailable this session (no key on the server,
// provider out of credit, quota, 404 on plain `npm run dev`): later heroes skip the PixelLab
// rung instead of retrying it on every run.
let pixellabUnavailable = false;

// The $0 replay harness re-runs the sheet slicer + scorer on captured raws with
// the CURRENT code — registration (instead of an import in sheetDebug) avoids a
// module cycle.
registerSheetReplayDeps({
  processSheet,
  evaluateAndCullCells: (...args) => evaluateAndCullCells(...args),
  sheetSpec: SLOT_SPECS.player_sheet
});

// Deterministic layer measurements — shared by the __PM_LAYER_DEBUG harness and
// the per-attempt capture in runSlot (the same numbers the gates read).
const measureLayerImage = (image, spec) => {
  const canvas = drawToCanvas(image, { width: image.naturalWidth, height: image.naturalHeight, fit: 'stretch' });
  return {
    transparent: alphaFraction(canvas),
    topBand: topBandOpaqueFraction(canvas),
    bright: brightResidueFraction(canvas, { minChannel: Math.round(225 * (spec.post.darken ?? 1)) })
  };
};

registerLayerReplayDeps({
  postProcessAsset,
  specFor: (slot) => SLOT_SPECS[slot],
  measureLayer: measureLayerImage
});

/**
 * Resolve the gen spec (model + imageSize) a slot actually calls Gemini with.
 * Precedence: an explicit PM_MODEL_PLAYER/PM_MODEL_SHEET probe override always
 * wins (A/B testing must work even in demo mode) > demo mode forces the pro-tier
 * model (and bumps imageSize to '2K' only for slots that already declare a size
 * hint — forcing one onto a slot that never asked for it just triggers a noisy,
 * pointless field-rejection retry) > the spec's own default.
 */
function resolveGenSpec(spec, slot, runState) {
  const override = runState.modelOverrides?.[slot];
  if (override) return { ...spec, gen: { ...spec.gen, model: override } };
  if (!runState.demoMode) return spec;
  return {
    ...spec,
    gen: {
      ...spec.gen,
      model: GEMINI_PRO_SHEET_MODEL,
      imageSize: spec.gen.imageSize ? '2K' : spec.gen.imageSize
    }
  };
}

/**
 * Generate one slot's raw image on Gemini (the only image provider).
 * `runState.skipGemini` is shared across a run: once one slot hits a hard failure
 * (dead quota, bad key), the remaining slots fail fast instead of each burning
 * retries and long quota waits — the caller downgrades to static theme art.
 * Returns { dataUrl, provider, attempts }.
 */
async function generateSlotImage(slot, prompt, seed, onProgress, maxAttemptsPerProvider, runState, onAttempt = () => {}, referenceImageDataUrl = null, specOverride = null) {
  const spec = specOverride || SLOT_SPECS[slot];
  let attempts = 0;
  let lastError = null;

  if (!gemini.isGeminiConfigured()) {
    throw new Error(`No Gemini API key configured — cannot generate "${slot}".`);
  }
  if (runState.skipGemini) {
    throw new Error(`Gemini is unavailable for this run — skipping "${slot}".`, { cause: runState.skipError });
  }
  const budgetLeft = () => runState.imageCalls < (runState.maxImageCalls ?? Infinity);
  for (let attempt = 1; attempt <= maxAttemptsPerProvider; attempt++) {
    if (runState.cancelToken?.cancelled) throw cancelledError();
    if(runState.skipError)throw runState.skipError;
    if (!budgetLeft()) {
      onProgress(`[COST] Gemini call budget reached — "${slot}" will not be generated.`, null);
      break;
    }
    runState.imageCalls++;
    attempts++;
    onAttempt({ provider: 'gemini', attempt, total: maxAttemptsPerProvider });
    try {
      const result = await gemini.generateImage({
        admission: runState.admission,
        prompt,
        aspectRatio: spec.gen.aspectRatio,
        ...(Array.isArray(referenceImageDataUrl) ? { referenceImageDataUrls: referenceImageDataUrl } : { referenceImageDataUrl }),
        model: spec.gen.model,
        imageSize: spec.gen.imageSize,
        recover:runState.premium&&!runState.demoMode,
        label: slot // cost-report attribution
      });
      if(result.fromCheckpoint){runState.imageCalls--;onProgress(`[CACHE] Recovered ${slot} from an earlier request ($0).`,null);}
      return { ...result, attempts };
    } catch (err) {
      lastError = err;
      console.warn(`[AssetPipeline] Gemini failed for "${slot}" (attempt ${attempt}): ${err.message}`);
      // A billing or credentials failure affects every slot in this run.
      if (stopsImageRun(err) || err.kind === 'safety') {
        runState.skipGemini = true;
        runState.skipError = err;
        break;
      }
      // A rejected param/prompt won't succeed on retry either, but it's scoped to
      // THIS slot's request — unlike auth/quota, it says nothing about whether
      // Gemini can serve the REST of the run, so skipGemini must stay untouched.
      if (['invalid-request', 'model-unavailable', 'safety'].includes(err.kind)) break;
      if (err.kind === 'quota') {
        // A long/absent retry window means daily or zero quota — dead for this run
        if (!err.retryDelayMs || err.retryDelayMs > 10000) {
          runState.skipGemini = true;
          runState.skipError = err;
          break;
        }
        if (attempt < maxAttemptsPerProvider) await sleep(err.retryDelayMs);
        continue;
      }
      if (attempt < maxAttemptsPerProvider) await sleep(2000 * attempt);
    }
  }

  const failure=new Error(`Image generation failed for asset "${slot}". Last error: ${lastError?.message || 'call budget exhausted'}`, { cause: lastError });
  if(lastError?.kind) failure.kind=lastError.kind;
  failure.slot=slot;
  throw failure;
}

// ---- Sheet frame scoring ---------------------------------------------------
// Module-level pure canvas math (no closure state) so the $0 replay harness in
// sheetDebug.js can re-run the exact shipping verdict on a captured raw sheet.

// A sheet of near-identical poses animates as a nervous shiver, not a run.
// Compare consecutive run frames on a coarse 12×12 alpha grid; if most pairs
// are effectively the same image, the model ignored the cycle choreography.
// The Math.max(2, …) floor matters for the 4-frame cycle: the old formula
// flagged a 4-frame set as static on ONE similar pair out of three.
export function framesLookStatic(runCells) {
  const signature = (cell) => {
    const small = document.createElement('canvas');
    small.width = 12; small.height = 12;
    const ctx = small.getContext('2d');
    ctx.drawImage(cell, 0, 0, 12, 12);
    return ctx.getImageData(0, 0, 12, 12).data;
  };
  const sigs = runCells.map(signature);
  let staticPairs = 0;
  for (let i = 1; i < sigs.length; i++) {
    let diff = 0;
    for (let p = 3; p < sigs[i].length; p += 4) diff += Math.abs(sigs[i][p] - sigs[i - 1][p]);
    if (diff / (144 * 255) < 0.015) staticPairs++;
  }
  return staticPairs >= Math.max(2, Math.floor((runCells.length - 1) / 2));
}

// Identity drift scoring. Same character in a new pose keeps its palette; a
// redesigned character shifts it — compare per-cell coarse color histograms
// (4×4×4 RGB buckets over opaque pixels) against the element-wise median of
// the RUN cells. L1 distance ranges 0..2; >0.9 = mostly different palette.
// Returns one distance per cell (jump scored against the run median too),
// or null when too few cells have content (geometry's job to reject).
function frameHistogramDistances(cells, runCount) {
  const histogram = (cell) => {
    const small = document.createElement('canvas');
    small.width = 32; small.height = 32;
    const ctx = small.getContext('2d');
    ctx.drawImage(cell, 0, 0, 32, 32);
    const data = ctx.getImageData(0, 0, 32, 32).data;
    const buckets = new Array(64).fill(0);
    let opaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      buckets[(data[i] >> 6) * 16 + (data[i + 1] >> 6) * 4 + (data[i + 2] >> 6)]++;
      opaque++;
    }
    return opaque ? buckets.map(b => b / opaque) : null;
  };
  const hists = cells.map(histogram);
  const runHists = hists.slice(0, runCount).filter(Boolean);
  if (runHists.length < 3) return null;
  const median = runHists[0].map((_, i) => {
    const col = runHists.map(h => h[i]).sort((a, b) => a - b);
    return col[Math.floor(col.length / 2)];
  });
  return hists.map((h) => {
    if (!h) return 0; // empty cell — geometry flags it
    let dist = 0;
    for (let i = 0; i < 64; i++) dist += Math.abs(h[i] - median[i]);
    return dist;
  });
}

// The IDLE cell used to get a height check only, so it was the least-validated
// frame in the sheet — and the only one shown while the player stands still
// (client 2026-11-04: "when idle the character appears duplicated with a white
// background"). It now has to pass the same identity/geometry bar as the run
// frames it sits next to:
//  - not boxed on a backdrop card,
//  - no leftover backdrop in its outer band (near-white AND chroma),
//  - ONE figure: its content width may not exceed the widest run frame by much
//    (two figures side by side are ~2x wide) and its main blob must hold most of
//    its pixels,
//  - the same character: colour histogram close to the run frames' median.
// Returns null when acceptable, else the reason (logged; idle falls back to frame 0).
export function idleCellIssue(idleCell, runCells, chroma) {
  if (!idleCell) return 'missing';
  const ib = contentBoundsOf(idleCell);
  if (!ib || (ib.maxY - ib.minY + 1) < idleCell.height * 0.3) return 'too small';
  if (idleCell.pmBoxed || isBoxedSprite(idleCell)) return 'boxed on its backdrop';
  if (chromaResidueFraction(idleCell, chroma) > 0.08) return 'backdrop colour left in the frame';
  if (cornerOpaqueFraction(idleCell) > 0.25) return 'backdrop left around the figure';
  const widths = runCells.map((c) => contentBoundsOf(c)).filter(Boolean).map((b) => b.maxX - b.minX + 1);
  if (widths.length) {
    const widest = Math.max(...widths);
    if ((ib.maxX - ib.minX + 1) > widest * 1.3) return 'wider than any run frame (more than one figure?)';
  }
  if (mainBlobFraction(idleCell) < 0.82) return 'split into several figures';
  const dists = frameHistogramDistances([...runCells, idleCell], runCells.length);
  if (dists && dists[dists.length - 1] > 0.9) return 'looks like a different character';
  return null;
}

// ---- Run-cycle smoothness (2026-11-05) -------------------------------------
// The per-frame gates judge frames one by one; nothing judged the SHIPPED cycle as
// an animation. A frame drawn at a different scale, or with the head at another
// height, pops once per loop — the client's "very jerky/stuttered" run. Measured
// on the final aligned strip (the same canvases the game slices). Calibrated on
// the 39 stored production sheets: the client-approved "Safari City Dash" cycle
// measures 3.1% / 3.1%; the stuttering Snowfall Chronicle / Glacier Run / Royal
// Chess cycles measure 8-23% / 7-20%.
export const CYCLE_LIMITS = { heightRange: 0.07, topRange: 0.06, stepRatio: 2.2 };
// Stored sheets (restore audit): only CLEAR pops are acted on — there is no
// re-roll there, and dropping frames for a mild size wobble costs phases.
export const STORED_CYCLE_LIMITS = { heightRange: 0.12, topRange: 0.10, stepRatio: 2.6 };

const medianOf = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * @param {HTMLCanvasElement[]} runFrames the run frames, in playback order
 * @returns {null | {issue: string, worst: number, score: number}}
 *   `worst` is the frame whose removal most likely fixes the cycle.
 */
export function runCycleIssue(runFrames, limits = CYCLE_LIMITS) {
  if (!runFrames || runFrames.length < 3) return null; // the scorer owns tiny cycles
  const boxes = runFrames.map((f) => contentBoundsOf(f, { alphaMin: 16 }));
  const empty = boxes.findIndex((b) => !b);
  if (empty >= 0) return { issue: 'has an empty run frame', worst: empty, score: 9 };
  const fh = runFrames[0].height;
  const hs = boxes.map((b) => b.maxY - b.minY + 1);
  const tops = boxes.map((b) => b.minY);
  const mh = medianOf(hs), mt = medianOf(tops);
  const heightRange = (Math.max(...hs) - Math.min(...hs)) / mh;
  const topRange = (Math.max(...tops) - Math.min(...tops)) / fh;
  const dev = runFrames.map((_, i) => Math.abs(hs[i] - mh) / mh + Math.abs(tops[i] - mt) / fh);
  const worstDev = dev.indexOf(Math.max(...dev));
  const score = heightRange + topRange;
  if (heightRange > limits.heightRange) {
    return { issue: `frame sizes jump by ${Math.round(heightRange * 100)}%`, worst: worstDev, score };
  }
  if (topRange > limits.topRange) {
    return { issue: `head height jumps by ${Math.round(topRange * 100)}% of the frame`, worst: worstDev, score };
  }
  // Motion uniformity, INCLUDING the loop point (last → first): one step that
  // changes the silhouette far more than the others is a visible hitch.
  const steps = runFrames.map((f, i) => 1 - maskIoU(f, runFrames[(i + 1) % runFrames.length]));
  const ms = medianOf(steps);
  const big = steps.indexOf(Math.max(...steps));
  if (ms > 0.02 && steps[big] / ms > limits.stepRatio) {
    const a = big, b = (big + 1) % runFrames.length;
    return {
      issue: `one step of the cycle jumps (${(steps[big] / ms).toFixed(1)}× the others)`,
      worst: dev[a] >= dev[b] ? a : b,
      score: score + steps[big] / ms / 10
    };
  }
  return null;
}

// The run-cycle verdict of a finished sheet ({img, frames}).
export function shippedCycleIssue(sheet) {
  const f = sheet?.frames;
  if (!sheet?.img || !f?.frameWidth) return null;
  const frames = sliceSheetFrames(sheet.img, f);
  return runCycleIssue(frames.slice(0, f.runFrameCount ?? frames.length));
}

/**
 * Drop one run frame from a strip laid out [run..., idle?, jump?], rebuilding
 * the frames meta (idle/jump indices shift down; a run frame that doubled as the
 * jump pose is remapped or dropped).
 */
export function dropRunFrame(cells, meta, index) {
  const runCount = meta.runFrameCount ?? cells.length;
  if (index < 0 || index >= runCount) return { cells, meta };
  const out = cells.filter((_, i) => i !== index);
  const shift = (v) => (v == null ? v : (v > index ? v - 1 : v));
  const next = { ...meta, cols: out.length, rows: 1, runFrameCount: runCount - 1 };
  if (meta.idleFrameIndex != null) next.idleFrameIndex = shift(meta.idleFrameIndex);
  if (meta.jumpFrameIndex != null) {
    if (meta.jumpFrameIndex === index) delete next.jumpFrameIndex;
    else next.jumpFrameIndex = shift(meta.jumpFrameIndex);
  }
  delete next.usedCells;
  return { cells: out, meta: next };
}

/**
 * Restore-time audit of a STORED player sheet ($0, deterministic). Stored art was
 * made by whatever pipeline was live at the time, and every later fix reached new
 * art only — so a saved/shared/cached game replayed Nov 3 defects verbatim (Japan
 * Neon City: a 2-frame run and an idle frame holding two figures on a white box;
 * Royal Chess Raid: two frames still on the green screen). This applies today's
 * gates to what is about to be shown:
 *   - stained (chroma), boxed, white-slab or empty RUN frames are culled while
 *     enough frames remain,
 *   - a bad idle frame is dropped (standing still shows frame 0),
 *   - a cycle that still stutters loses its worst frames (at most 2).
 * `needsRepair` says the sheet can't be made good for free (fewer than 4 run
 * frames left, or the cycle still fails): App's owner-only background repair
 * redraws it.
 * @returns {Promise<{img, frames, changed: boolean, needsRepair: boolean, notes: string[]}>}
 */
/**
 * Stored props (2026-11-07): strip grid-divider debris from enemy / obstacle /
 * collectible art made before the slicer erased dividers. $0, in memory — the
 * stored files are immutable, so this runs on every restore (small images, a
 * few ms). Returns { images (changed slots only), notes }.
 */
export async function cleanStoredProps(preloadedImages, slots = ['enemy', 'obstacle', 'collectible']) {
  const images = {};
  const notes = [];
  for (const slot of slots) {
    const image = preloadedImages?.[slot];
    if (!image) continue;
    try {
      const canvas = drawToCanvas(image, { width: image.naturalWidth || image.width, height: image.naturalHeight || image.height, fit: 'stretch' });
      const { removed } = stripEdgeBars(canvas);
      if (!removed) continue;
      const cropped = cropCanvasToContent(canvas);
      images[slot] = await loadImage(cropped.toDataURL('image/png'), { crossOrigin: null });
      notes.push(`${slot}: stray divider line removed`);
    } catch {
      /* a cleanup failure keeps the stored art */
    }
  }
  return { images, notes };
}

export async function auditPlayerSheet(img, frames, { promptUsed = '' } = {}) {
  const notes = [];
  const result = { img, frames, changed: false, needsRepair: false, notes };
  if (!img || !frames?.frameWidth || !frames?.frameHeight || !frames?.cols) {
    result.needsRepair = true;
    notes.push('no animation data');
    return result;
  }
  const rows = frames.rows || 1;
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  if (W < frames.cols * frames.frameWidth || H < rows * frames.frameHeight) {
    result.needsRepair = true;
    notes.push('frame size does not match the image');
    return result;
  }
  const cells = sliceSheetFrames(img, frames);
  const runCount = Math.min(frames.runFrameCount ?? cells.length, cells.length);
  const chroma = chromaFromPrompt(promptUsed);
  // A stain is PER FRAME (a cell the key missed). A green or pink character is
  // that colour in every frame — so a frame is stained only when it carries much
  // more screen colour than the cleanest run frame. Old prompts may not name the
  // screen colour; then both are measured.
  const residue = (c) => (chroma
    ? chromaResidueFraction(c, chroma)
    : Math.max(chromaResidueFraction(c, 'green'), chromaResidueFraction(c, 'magenta')));
  const runResidues = cells.slice(0, runCount).map(residue);
  const cleanest = runResidues.length ? Math.min(...runResidues) : 0;
  const stained = (c) => { const r = residue(c); return r > 0.08 && r > cleanest + 0.12; };
  const frameIssue = (c) => {
    if (!contentBoundsOf(c, { alphaMin: 16 })) return 'empty';
    if (stained(c)) return 'backdrop colour';
    if (isBoxedSprite(c)) return 'boxed';
    if (whiteBorderFraction(c) > 0.25) return 'white slab';
    return null;
  };

  // Strip layout we will rebuild: [run..., idle?, jump?] (dedicated cells only).
  let meta = { cols: cells.length, rows: 1, frameWidth: frames.frameWidth, frameHeight: frames.frameHeight, runFrameCount: runCount };
  const tail = [];
  if (frames.idleFrameIndex != null && frames.idleFrameIndex >= runCount && cells[frames.idleFrameIndex]) {
    tail.push(['idle', cells[frames.idleFrameIndex]]);
  }
  if (frames.jumpFrameIndex != null && frames.jumpFrameIndex >= runCount && cells[frames.jumpFrameIndex]) {
    tail.push(['jump', cells[frames.jumpFrameIndex]]);
  }
  let strip = cells.slice(0, runCount);
  const runJump = frames.jumpFrameIndex != null && frames.jumpFrameIndex < runCount ? frames.jumpFrameIndex : null;
  const rebuildMeta = () => {
    const m = { cols: strip.length + tail.length, rows: 1, frameWidth: frames.frameWidth, frameHeight: frames.frameHeight, runFrameCount: strip.length };
    tail.forEach(([kind], k) => { m[kind === 'idle' ? 'idleFrameIndex' : 'jumpFrameIndex'] = strip.length + k; });
    return m;
  };
  meta = { ...rebuildMeta(), ...(runJump != null ? { jumpFrameIndex: runJump } : {}) };
  let structural = false;
  const minKeep = 4;

  // 1. Bad run frames.
  for (let i = strip.length - 1; i >= 0; i--) {
    const why = frameIssue(strip[i]);
    if (!why) continue;
    if (strip.length - 1 < minKeep) { result.needsRepair = true; notes.push(`run frame ${i + 1}: ${why} (too few frames to drop it)`); continue; }
    ({ cells: strip, meta } = dropRunFrame(strip, { ...meta, cols: strip.length }, i));
    structural = true;
    notes.push(`dropped run frame ${i + 1} (${why})`);
  }

  // 2. Idle frame: today's idle gate.
  const idleAt = tail.findIndex(([k]) => k === 'idle');
  if (idleAt >= 0) {
    const issue = idleCellIssue(tail[idleAt][1], strip, chroma) || (whiteBorderFraction(tail[idleAt][1]) > 0.25 ? 'stands on a white slab' : null);
    if (issue) {
      tail.splice(idleAt, 1);
      structural = true;
      notes.push(`idle frame dropped (${issue})`);
    }
  }

  // 3. Cycle smoothness (at most two frames removed for it).
  let cycle = runCycleIssue(strip, STORED_CYCLE_LIMITS);
  for (let k = 0; cycle && k < 2 && strip.length - 1 >= minKeep; k++) {
    ({ cells: strip, meta } = dropRunFrame(strip, { ...meta, cols: strip.length }, cycle.worst));
    structural = true;
    notes.push(`dropped run frame for smoothness (${cycle.issue})`);
    cycle = runCycleIssue(strip, STORED_CYCLE_LIMITS);
  }
  if (cycle) { result.needsRepair = true; notes.push(`run cycle ${cycle.issue}`); }
  if (strip.length < minKeep) { result.needsRepair = true; notes.push(`only ${strip.length} run frame(s)`); }

  if (structural) {
    const runJumpNow = meta.jumpFrameIndex != null && meta.jumpFrameIndex < strip.length ? meta.jumpFrameIndex : null;
    const all = [...strip, ...tail.map(([, c]) => c)];
    const built = await stripFromFrames(all);
    result.img = built.img;
    result.frames = { ...rebuildMeta(), ...(runJumpNow != null ? { jumpFrameIndex: runJumpNow } : {}) };
    result.changed = true;
  }
  return result;
}

// Opaque share of the four corner squares (15% of each side). A standing figure
// never fills the corners of its cell; an unkeyed backdrop (white or not) does.
function cornerOpaqueFraction(cell) {
  const w = cell.width, h = cell.height;
  const d = cell.getContext('2d').getImageData(0, 0, w, h).data;
  const cw = Math.max(2, Math.round(w * 0.15)), ch = Math.max(2, Math.round(h * 0.15));
  let n = 0, opaque = 0;
  for (const [x0, y0] of [[0, 0], [w - cw, 0], [0, h - ch], [w - cw, h - ch]]) {
    for (let y = y0; y < y0 + ch; y++) {
      for (let x = x0; x < x0 + cw; x++) {
        n++;
        if (d[(y * w + x) * 4 + 3] >= 128) opaque++;
      }
    }
  }
  return n ? opaque / n : 0;
}

// Share of opaque pixels in the largest 8-connected component (downscaled grid,
// so stray specks and thin gaps do not split a figure).
function mainBlobFraction(cell) {
  const W = 64, H = 64;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  c.getContext('2d').drawImage(cell, 0, 0, W, H);
  const d = c.getContext('2d').getImageData(0, 0, W, H).data;
  const on = new Uint8Array(W * H);
  let total = 0;
  for (let p = 0; p < W * H; p++) if (d[p * 4 + 3] >= 64) { on[p] = 1; total++; }
  if (!total) return 0;
  const seen = new Uint8Array(W * H);
  let best = 0;
  const stack = [];
  for (let p = 0; p < W * H; p++) {
    if (!on[p] || seen[p]) continue;
    let size = 0;
    stack.push(p); seen[p] = 1;
    while (stack.length) {
      const q = stack.pop(); size++;
      const x = q % W, y = (q / W) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const n = ny * W + nx;
          if (on[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
        }
      }
    }
    if (size > best) best = size;
  }
  return best / total;
}

// Per-frame quality verdict: instead of rejecting a whole sheet for one or two
// bad cells (the old all-or-nothing gates threw away the good frames), score
// every frame — geometry (empty/undersized) and identity (histogram outlier)
// — and CULL bad run frames, rebuilding a 1×N strip. The scene derives its
// layout entirely from the frames meta, so a strip needs no scene changes.
// gridMeta is the meta to keep when nothing is culled; pass null to always get
// a strip (the sheet path does this since the 4-frame layout — its 3×2 grid
// carries a prompted-empty cell that must never be registered as a frame).
// Small-cycle thresholds (runCount ≤ 4): at most 1 culled run frame, ≥3
// survivors, and a lower pose-jump IoU bar (contact↔pass deltas are larger by
// design in the 4-pose cycle).
export function evaluateAndCullCells(cells, gridMeta, runCountOverride = null, { preBadIndices = [] } = {}) {
  const runCount = Math.min(runCountOverride ?? gridMeta?.runFrameCount ?? cells.length, cells.length);
  const hasJump = cells.length > runCount;
  const jumpCell = hasJump ? cells[cells.length - 1] : null;
  const maxBadRun = runCount <= 4 ? 1 : 2;
  const minKept = runCount <= 4 ? 3 : 4;
  const lowIoU = runCount <= 4 ? 0.25 : 0.30;

  const bad = new Array(cells.length).fill(false);
  let geomIssue = null;
  // Deterministic pre-flags from the caller (e.g. unrescuable chroma-stained
  // cells). Tracked separately from organic failures: a stain is a KEYING
  // artifact, not an animation fault — culling it is free and correct, so it
  // must not burn the maxBadRun budget (2026-08-18: two stained cells pushed a
  // good sheet into the repair rung, which redrew them on a different tier and
  // shipped visibly mismatched frames). minKept still applies.
  const preBadSet = new Set(preBadIndices.filter((i) => i >= 0 && i < cells.length));
  for (const i of preBadSet) {
    bad[i] = true;
    geomIssue = geomIssue || 'has backdrop-stained frames';
  }
  cells.forEach((cell, i) => {
    const bounds = contentBoundsOf(cell);
    const issue = !bounds ? 'has empty cells'
      : (bounds.maxY - bounds.minY + 1 < cell.height * 0.3 ? 'has undersized frames' : null);
    if (issue) { bad[i] = true; geomIssue = geomIssue || issue; }
  });
  const dists = frameHistogramDistances(cells, runCount);
  let identityIssue = false;
  if (dists) {
    cells.forEach((_, i) => {
      if (dists[i] > 0.9) { bad[i] = true; if (i < runCount) identityIssue = true; }
    });
  }

  // Continuity scoring on ALIGNED copies (scoring unaligned cells would flag
  // placement drift, which alignment fixes for free, instead of content faults).
  // Consecutive run frames of one stride overlap substantially — a frame whose
  // every healthy neighbor shares almost no silhouette is a pose/identity jump;
  // a near-perfect overlap is a duplicated cell (animates as a stutter).
  const aligned = alignFrames(cells, { runFrameCount: runCount });
  const ious = [];
  for (let i = 1; i < runCount && i < aligned.length; i++) {
    ious[i] = (bad[i - 1] || bad[i]) ? null : maskIoU(aligned[i - 1], aligned[i]);
  }
  for (let i = 0; i < runCount; i++) {
    if (bad[i]) continue;
    const neighborIous = [i > 0 ? ious[i] : null, i + 1 < runCount ? ious[i + 1] : null]
      .filter((v) => v != null);
    if (neighborIous.length && neighborIous.every((v) => v < lowIoU)) bad[i] = true;
  }
  for (let i = 1; i < runCount; i++) {
    if (!bad[i] && ious[i] != null && ious[i] > 0.965) bad[i] = true; // duplicate — keep the first
  }

  // Only ORGANIC failures (geometry/identity/continuity) count against the
  // cull budget; pre-flagged stains are culled for free (minKept still guards).
  const badRunCount = bad.slice(0, runCount).filter((b, i) => b && !preBadSet.has(i)).length;
  const keptRun = cells.slice(0, runCount).filter((_, i) => !bad[i]);
  if (badRunCount > maxBadRun || keptRun.length < minKept) {
    return {
      issue: identityIssue ? 'draws a different character per frame' : (geomIssue || 'has inconsistent frames'),
      // Which frames failed — lets the repair rung redraw exactly these.
      badIndices: bad.map((b, i) => (b ? i : -1)).filter((i) => i >= 0)
    };
  }
  // Survivors must still read as one coherent cycle (same thresholds as the
  // old whole-sheet gates, applied to what actually ships).
  if (framesLookStatic(keptRun)) return { issue: 'has near-identical frames' };
  const heights = keptRun.map((c) => {
    const b = contentBoundsOf(c);
    return b.maxY - b.minY + 1;
  });
  if (Math.max(...heights) / Math.min(...heights) > 1.35) return { issue: 'has inconsistent frame sizes' };

  const jumpKept = hasJump && !bad[cells.length - 1];
  if (badRunCount === 0 && (!hasJump || jumpKept) && gridMeta) {
    return { keptCells: cells, framesMeta: gridMeta, dropped: 0 };
  }
  const keptCells = jumpKept ? [...keptRun, jumpCell] : keptRun;
  const framesMeta = {
    cols: keptCells.length,
    rows: 1,
    runFrameCount: keptRun.length,
    // jump dropped → omit jumpFrameIndex; playPlayerAnim falls back to frame 1
    ...(jumpKept ? { jumpFrameIndex: keptRun.length } : {})
  };
  return { keptCells, framesMeta, dropped: cells.length - keptCells.length };
}

// Drop vision-flagged frames from an already-culled kept set, rebuilding strip
// meta. Returns null when the survivors can't carry a cycle. A jumpFrameIndex
// BELOW runFrameCount means a run frame doubles as the jump pose — it must be
// remapped, never appended as an extra cell.
function cullFromKept(keptCells, framesMeta, badSet) {
  const runCount = framesMeta.runFrameCount ?? keptCells.length;
  const minRun = runCount <= 4 ? 3 : 4;
  const keptRun = [];
  for (let i = 0; i < runCount; i++) if (!badSet.has(i)) keptRun.push(keptCells[i]);
  if (keptRun.length < minRun) return null;
  const cellsOut = [...keptRun];
  let jumpMeta = {};
  const jumpIdx = framesMeta.jumpFrameIndex;
  if (jumpIdx != null && !badSet.has(jumpIdx)) {
    if (jumpIdx >= runCount) {
      cellsOut.push(keptCells[jumpIdx]); // dedicated jump cell rides along last
      jumpMeta = { jumpFrameIndex: keptRun.length };
    } else {
      let newIdx = 0;
      for (let i = 0; i < jumpIdx; i++) if (!badSet.has(i)) newIdx++;
      jumpMeta = { jumpFrameIndex: newIdx };
    }
  }
  return {
    keptCells: cellsOut,
    framesMeta: { cols: cellsOut.length, rows: 1, runFrameCount: keptRun.length, ...jumpMeta }
  };
}

/**
 * Generate and post-process all requested slots.
 * Returns { preloadedImages: { slot: HTMLImageElement }, meta: { slot: { provider, attempts, promptUsed } } }.
 */
export function generateAssets(options) {
  return withGameAdmission(options.admission, (admission) => generateAssetsInRun({ ...options, admission }));
}

async function generateAssetsInRun({
  finalPrompts,
  slots = BASELINE_SLOTS,
  seed = Math.floor(Math.random() * 1000000),
  onProgress = () => {},
  concurrency = 3,
  maxAttemptsPerProvider = 2,
  cancelToken = null,
  // Combined-props plan from buildPropsGridPrompt (PM_GRID_PROPS): several small
  // keyed slots delivered by ONE image call, with per-cell fallback to the normal
  // individual path. Quality mode ignores it (the paid rescue rungs assume
  // individual calls).
  gridPlan = null,
  // 'shooter' disables the side-view facing-QA mirror correction below — a
  // top-down sprite has no left/right facing for that heuristic to fix.
  gameType = null,
  artFamily = null,
  // Overrides the per-run image-call backstop for THIS call only. Used by the
  // boot-time player-animation repair in App, which must stay cheap: it asks for
  // a single player_sheet (static base + one sheet attempt ≈ 3-4 calls) and must
  // never escalate into the full rescue ladder. PM_MAX_GEMINI_CALLS still wins
  // when it is set explicitly — a deliberate budget is a budget.
  maxImageCalls = null,
  // Repair only: the game already has a good static player — build the sheet from it
  // instead of redrawing the character. A normal restyle must redraw from scratch.
  reuseStaticBase = false,
  initialPreloadedImages = {},
  initialMeta = {},
  libraryReferences = {},
  boundedQuestUpgrade = false,
  legacyReference = null,
  anchorPremiumPack = false,
  motionTargets = null,
  composition = null,
  // Designer's description of the hero ("a hooded runner in red boots") — PixelLab needs a
  // noun phrase of what the character LOOKS like next to the reference frame.
  playerSubject = '', actorSubjects = {}, creationPrompt='',
  admission
}) {
  const reviewSprite = (image, options) => checkSprite(image, { ...options, admission });
  const reviewGround = (image, options) => checkGround(image, { ...options, admission });
  const preloadedImages = { ...initialPreloadedImages };
  const anchorEnabled = anchorPremiumPack && isCoherentFamily(artFamily);
  const fastActors=!!(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&anchorEnabled&&!boundedQuestUpgrade&&!motionTargets&&['runner','platformer','shooter'].includes(gameType));
  const pixelActors=!!(import.meta.env.PLAYMINT_PIXELLAB_PREVIEW&&artFamily==='retro'&&anchorEnabled);
  const pixelState=pixelAvailability(pixelActors);
  const nativeRunner=nativeRunnerPilot({fastActors,pixelActors,mode:gameType,family:artFamily});
  const nativeQuest=nativeQuestPilot({fastActors,pixelActors,mode:gameType,family:artFamily});
  const pixelRole=slot=>pixelState.active()&&['player','enemy','boss'].includes(slot);
  const animationRoute=()=>motionRoute({cloudflarePreview:!!(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&anchorEnabled),pixelActors:pixelState.active()});
  const switchOnCreditRefusal=error=>{
    if(cancelToken?.cancelled||fatal||!isPixelLabCreditRefusal(error))return false;
    if(!pixelState.active())return true; // another actor already observed the same definite billing refusal
    if(!pixelState.onRefusal(error))return false;
    onProgress('[ASSETS] PixelLab credits unavailable. Switching remaining actor artwork to the configured FLUX route; all quality checks remain active.',null);
    return true;
  };
  const pixelOptions={admission,isCancelled:()=>!!cancelToken?.cancelled||fatal,onProgress:text=>onProgress(text,null)};
  let worldReference = null;
  let pendingWorldReference = null;
  let earlyNativeActorTask = null;
  let earlyNativeActorError = null;
  let legacyReferenceUsed = false;
  const compactReference = image => {
    if (!image) return null;
    try {
      const w=image.naturalWidth||image.width, h=image.naturalHeight||image.height;
      if(!w||!h) return null;
      const scale=Math.min(1,768/Math.max(w,h));
      return drawToCanvas(image,{width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale)),fit:'stretch'}).toDataURL('image/jpeg',0.82);
    } catch { return null; }
  };
  const legacyImage = anchorEnabled ? compactReference(legacyReference?.image) : null;
  if(anchorEnabled&&preloadedImages.background_far){worldReference=compactReference(preloadedImages.background_far);if(!worldReference)throw new Error('Stored world reference unavailable.');}
  const meta = Object.fromEntries(Object.entries(initialMeta).map(([slot,m])=>[slot,{...m}]));
  // Cost controls (both read AT RUN START, like the provider toggle):
  // - qualityMode restores the expensive rescue rungs (pro sheet, per-frame
  //   escalation, QA regenerations, 2K sheet) that are OFF in the cost defaults.
  // - maxImageCalls is a hard backstop: once a run has spent this many Gemini
  //   image calls, remaining attempts fail and optional slots drop. Raised 12 →
  //   22 on 2026-08-23: a fresh run spends ≈7-8 calls, and at 12 the animated-
  //   player rescue rungs (flash attempt + up to 10 per-frame edits) starved
  //   silently — and when the combined props call is skipped the coin and a
  //   parallax layer were being DROPPED for budget. Worst case ≈ $1 at flat
  //   lite prices; normal runs are nowhere near it. PM_MAX_GEMINI_CALLS overrides.
  // - demoMode (PM_DEMO_MODE, UI-exposed in ScreenZero as "🎬 Demo mode") is the
  //   inverse of the cost defaults: force the priciest model tier on EVERY slot
  //   (resolveGenSpec above) instead of the cheapest, targeting ≈$1+/game per the
  //   worst-case math above (a normal ~7-8 call run at pro pricing alone already
  //   lands there). It implies qualityMode (same rescue ladder, and — critically —
  //   the props-grid batch call turns off so every prop gets its own full-quality
  //   call) and raises the default budget so THAT extra call volume, now on more
  //   expensive calls, doesn't re-trigger the same starvation the 12→22 bump fixed.
  const demoMode = !boundedQuestUpgrade && localStorage.getItem('PM_DEMO_MODE') === '1';
  const explicitBudget = parseInt(localStorage.getItem('PM_MAX_GEMINI_CALLS'), 10) || (demoMode ? 32 : 22);
  const runState = {
    skipGemini: false,
    admission,
    demoMode,
    qualityMode: !boundedQuestUpgrade && (demoMode || localStorage.getItem('PM_QUALITY_MODE') === '1'),
    imageCalls: 0,
    maxImageCalls: explicitBudget,
    // A caller-supplied cap lowers the budget but never raises it above the
    // deployment's own limit.
    ...(maxImageCalls != null ? { maxImageCalls: Math.min(maxImageCalls, explicitBudget) } : {}),
    // Probe/experiment knobs (A/B protocol): override the image model for the
    // static player / the sheet without touching slotSpecs. Normal runs leave
    // them unset; a passed probe flips the slotSpecs default instead. Wins over
    // demoMode too — a probe should behave the same whether demo mode is on.
    modelOverrides: {
      player: boundedQuestUpgrade?null:localStorage.getItem('PM_MODEL_PLAYER') || null,
      player_sheet: boundedQuestUpgrade?null:localStorage.getItem('PM_MODEL_SHEET') || null
    },
    cancelToken,
    gameType,
    premium: anchorEnabled,
    playerSubject
  };
  let doneCount = 0;
  const pendingActionMotion=new Set(anchorEnabled&&['platformer','shooter'].includes(gameType)?(motionTargets||['player','enemy','boss']).filter(role=>fastActors?!reusableVerifiedAtlas(initialMeta[role],gameType,role,initialPreloadedImages[role]):!(initialMeta[role]?.motionVerified&&initialMeta[role]?.actionMotionVerified)):[]);
  const rigOptions=slot=>({mode:gameType,family:artFamily,role:slot,subject:actorSubjects[slot]||(slot==='player'?playerSubject:''),worldPrompt:creationPrompt});
  // Staging: always anchor non-native movement to a real isolated actor; do not ask the image provider for six detached anatomical parts.
  const directRigSlots=new Set();
  const scheduledSlots=fastActors?ensureActorReferences(gameType,slots,initialPreloadedImages):slots;
  const plannedWork=Math.max(1,scheduledSlots.length+pendingActionMotion.size);
  // A required slot that dies rejects the whole run — stop idle workers from
  // starting more slots after the UI has moved on.
  let fatal = false;

  // Partial credit for in-flight slots so the bar moves between completions.
  // Fractions are capped per slot, and the total is clamped to 94 — 95 is
  // reserved for the caller's pipeline-complete report.
  const slotFraction = {};
  const noteSlotProgress = (slot, f) => {
    slotFraction[slot] = Math.max(slotFraction[slot] || 0, Math.min(f, 0.85));
  };
  const progressFor = () => {
    const partial = Object.values(slotFraction).reduce((a, b) => a + b, 0);
    return Math.min(94, 75 + Math.round(((doneCount + partial) / plannedWork) * 20));
  };
  const report = (text, pct) => onProgress(text, pct ?? progressFor());
  // Attempt-level ticker for one slot: attempt 1 is a silent progress-only tick
  // (text null — UI callbacks skip the log, keep the pct); retries emit a visible
  // "attempt N/M" line so a slow run demonstrably isn't a hung one.
  const attemptTicker = (slot) => {
    let ticks = 0;
    return ({ provider, attempt, total }) => {
      ticks++;
      noteSlotProgress(slot, 0.1 + ticks * 0.12);
      report(attempt > 1 ? `[ASSETS] ${slot}: ${provider} attempt ${attempt}/${total}...` : null);
    };
  };

  // Deterministic keying self-check — no vision model, works on the keyless free
  // path. Two failure smells after keying+cropping: almost nothing was removed
  // (gradient/vignette backdrop the flood couldn't latch onto), or the outer band of
  // the cropped sprite is full of opaque near-white pixels (leftover backdrop). Both
  // trigger one re-key with looser tolerances; the looser result is kept only when
  // it measurably improves without dissolving the sprite.
  const enforceKeyQuality = async (slot, spec, raw, img, chroma = null) => {
    if (!spec.post.keying) return img;
    const measure = (image) => {
      const canvas = drawToCanvas(image, { width: image.naturalWidth, height: image.naturalHeight, fit: 'stretch' });
      return {
        transparent: alphaFraction(canvas),
        residue: spec.post.crop ? borderResidueFraction(canvas, { chroma }) : 0,
        topBand: spec.post.crop ? 0 : topBandOpaqueFraction(canvas),
        // Whole-canvas pale-patch fraction (layers only). Measured POST-darken, so
        // the near-white bar scales with the slot's darken factor.
        bright: spec.post.crop ? 0 : brightResidueFraction(canvas, { minChannel: Math.round(225 * (spec.post.darken ?? 1)) })
      };
    };
    const before = measure(img);

    // Non-cropped keyed slots are the parallax layers: their contract is "everything
    // above the shapes is empty", so surviving backdrop shows as an opaque top band.
    if (!spec.post.crop) {
      if (before.topBand > 0.10) {
        report(`[ASSETS] Re-keying ${slot} (backdrop left in the top band)...`);
        const retried = await postProcessAsset(raw.dataUrl, spec, { keyOverrides: { seedTol: 70, stepTol: 24 }, chroma });
        const after = measure(retried);
        return after.transparent < 0.97 && after.topBand < before.topBand ? retried : img;
      }
      // Enclosed pale pockets (white sky partitioned off from the border by thin
      // shapes) live BELOW the top band — invisible to the check above. One re-key
      // with a looser white pass; safe on silhouette slots because the dissolve
      // guard trusts big white removals when the surviving content is near-black.
      if (before.bright > 0.03) {
        report(`[ASSETS] Re-keying ${slot} (pale patches left after keying)...`);
        const retried = await postProcessAsset(raw.dataUrl, spec, {
          keyOverrides: { seedTol: 70, stepTol: 24 },
          ...(spec.post.silhouette ? { whiteOverrides: { threshold: 215, hardCut: 240 } } : {}),
          chroma
        });
        const after = measure(retried);
        return after.transparent < 0.97 && after.bright < before.bright ? retried : img;
      }
      return img;
    }

    // A cropped sprite that is >92% transparent inside its own bounding box got
    // shredded by the flood (it rode a gradient into the interior) — one TIGHTER
    // re-key, kept only when it restores real coverage without leaving residue.
    if (before.transparent > 0.92) {
      report(`[ASSETS] Re-keying ${slot} (keying removed too much)...`);
      const retried = await postProcessAsset(raw.dataUrl, spec, { keyOverrides: { seedTol: 26, stepTol: 10 }, chroma });
      const after = measure(retried);
      const restored = after.transparent <= before.transparent - 0.1;
      return restored && after.residue <= 0.06 ? retried : img;
    }

    if (before.transparent >= 0.05 && before.residue <= 0.06) return img;
    report(`[ASSETS] Re-keying ${slot} (background leftovers detected)...`);
    const retried = await postProcessAsset(raw.dataUrl, spec, { keyOverrides: { seedTol: 70, stepTol: 24 }, chroma });
    const after = measure(retried);
    const spriteSurvived = after.transparent < 0.97;
    const improved = after.residue < before.residue || (before.transparent < 0.05 && after.transparent >= 0.05);
    return spriteSurvived && improved ? retried : img;
  };

  // Vision QA pass for character sprites: verify facing + background on the FINAL
  // post-processed image, correct client-side (mirror / looser re-key / one regen).
  // QA never fails a slot — a null review just means "proceed unverified".
  const applyQualityAssurance = async (slot, spec, raw, img, prompt) => {
    const outcome = { qa: null, mirrored: false, facingVerified: false };
    // Deliberately NOT gated on runState.skipGemini: that flag tracks the IMAGE
    // model's quota, while QA uses the text/vision model whose quota is separate.
    // This is exactly the run where QA matters most — images fell back to the free
    // provider (weaker facing/pose adherence) but vision review still works.
    if(runState.skipError)throw runState.skipError;
    if (!spec.qa || !gemini.isGeminiConfigured()) return { img, outcome };

    // The shooter's cover MATERIAL swatch: it must be a flat material, not a crate / block / scene. A
    // rejected or unreviewable swatch is reported as `coverIssue`, which feeds the optional-slot
    // retry-then-drop ladder (the game then draws a procedural slab, so nothing can look wrong).
    if (spec.qa.cover) {
      const review = await reviewGround(img.src, { label: `qa:${slot}` });
      const verdict = groundVerdict(review);
      outcome.qa = review;
      outcome.coverIssue = verdict.ok ? null : `cover swatch is not a flat material (${verdict.reason})`;
      return { img, outcome };
    }

    // The shooter's ground picture: fail-closed gate (below). Never the sprite verdicts.
    if (spec.qa.ground) {
      let off = false;
      try { off = localStorage.getItem('PM_ARENA_GROUND') === '0'; } catch { /* gate stays on */ }
      return off ? { img, outcome } : applyGroundGate(slot, spec, raw, img, prompt, outcome);
    }

    const chroma = chromaFromPrompt(prompt);
    // Native sprites have real alpha; measure it before vision sees a diagnostic matte.
    if(raw.provider==='pixellab'){
      const checked=await inspectVisualSlot(img,{slot,direction:{family:artFamily,view:runState.gameType==='shooter'?'topdown':'side'},chroma:null});
      if(checked.report.status!=='pass')throw Object.assign(Error('Native sprite failed pixel-level artwork review.'),{kind:'asset-processing',slot});
      img=checked.image;
    }
    // Strict source sprites must receive the same local alpha/background
    // cleanup as the completed atlas BEFORE vision sees them. The previous
    // FLUX path only re-keyed the raw image and left cards/edge bars intact.
    if(fastActors&&(!nativeRunner||!pixelState.active())&&['player','enemy','boss'].includes(slot)&&raw.provider!=='pixellab'){
      const overhead=runState.gameType==='shooter',kind=overhead?'topdown':'side-actor';
      const audit=async image=>inspectVisualSlot(image,{slot,direction:{family:artFamily,view:overhead?'topdown':'side'},chroma});
      const qualify=async candidate=>{
        ensureActive();
        if(candidate.report.status==='invalid')return {issue:'identity-or-isolation',review:null};
        const review=await reviewSprite(candidate.image.src,{kind,label:'qa:'+slot,admission,nativeMatte:true});
        ensureActive();
        return {review,issue:overhead?overheadActorReviewIssue(review):sideActorReviewIssue(review)};
      };
      let candidate=await audit(img),verdict=await qualify(candidate);
      if(verdict.issue==='identity-or-isolation'){
        // One free re-key pass. Never spend again reviewing identical pixels.
        ensureActive();
        const keyed=await postProcessAsset(raw.dataUrl,spec,{keyOverrides:{seedTol:60,stepTol:20},chroma});
        const cleaned=await audit(keyed);
        if(cleaned.report.status!=='invalid'&&cleaned.image.src!==candidate.image.src){
          const second=await qualify(cleaned);
          if(!second.issue||candidate.report.status==='invalid'){candidate=cleaned;verdict=second;}
        }
      }
      img=candidate.image;
      outcome.qa=verdict.review;
      outcome.sourcePixelReview=candidate.report;
      if(overhead){
        outcome.topdownOrientationIssue=verdict.issue;
        outcome.topdownOrientationVerified=verdict.issue===null;
        const turns=verdict.issue===null?QUARTERS_TO_RIGHT[verdict.review.facing]:0;
        if(turns){img=await rotateImageQuarter(img,turns);outcome.rotated=verdict.review.facing;}
      }else{
        outcome.sideOrientationIssue=verdict.issue;
        outcome.sideOrientationVerified=verdict.issue===null;
        if(!verdict.issue&&verdict.review.sideOrientation==='left'){img=await mirrorImage(img);outcome.mirrored=true;}
      }
      outcome.facingVerified=verdict.issue===null;
      // The outer source-repair budget permits at most ONE new image for a
      // confirmed visual defect; no new request is sent on a provider refusal.
      return {img,outcome};
    }
    // Shooter characters: overhead view + facing right (see qa.js TOPDOWN_SCHEMA).
    if (runState.gameType === 'shooter' && spec.qa.facing) {
      return applyTopdownQa(slot, spec, raw, img, prompt, chroma, outcome);
    }
    // Layers get their own review kind: their failure mode is rectangular vignette
    // "props" (mini paintings) rather than a wrong facing.
    const strictSideActor=fastActors&&!nativeRunner&&runState.gameType!=='shooter'&&['player','enemy','boss'].includes(slot);
    const kind = strictSideActor?'side-actor':spec.qa.clean ? 'layer' : 'sprite';
    const failed = (r) => r && (!r.backgroundClean || r.cutoutShapes === false);
    let review = await reviewSprite(img.src, { kind, label: `qa:${slot}`, admission,nativeMatte:raw.provider==='pixellab'||strictSideActor });
    if (failed(review)&&raw.provider==='pixellab')throw Object.assign(Error('Native transparent character failed artwork review.'),{kind:'asset-processing',slot});
    if (failed(review)) {
      report(`[ASSETS] QA: re-keying ${slot} background...`);
      img = await postProcessAsset(raw.dataUrl, spec, { keyOverrides: { seedTol: 60, stepTol: 20 }, chroma });
      review = (await reviewSprite(img.src, { kind, label: `qa:${slot}`, admission,nativeMatte:strictSideActor })) || (strictSideActor?null:review);
      // The regeneration below is a PAID full ladder walk — quality mode only.
      // The cost defaults keep the free corrections (re-key above, mirror below).
      if (failed(review) && runState.qualityMode && raw.provider!=='pixellab') {
        report(`[ASSETS] QA: regenerating ${slot}...`);
        try {
          const retryRaw = await generateSlotImage(slot, prompt, seed + 1, report, maxAttemptsPerProvider, runState);
          const retryImg = await postProcessAsset(retryRaw.dataUrl, spec, { chroma });
          img = retryImg;
          review = (await reviewSprite(img.src, { kind, label: `qa:${slot}` })) || review;
        } catch (err) {
          if(err?.cancelled||generationFailureCause(err)?.kind==='safety'||stopsImageRun(generationFailureCause(err)))throw err;
        console.warn(`[AssetPipeline] QA regeneration failed for "${slot}", keeping previous:`, err.message);
        }
      }
    }
    // Shooter's player/enemy are top-down and rotated at render time — no
    // left/right facing exists for this heuristic to correct.
    if (review && spec.qa.facing && (strictSideActor?review.sideOrientation==='left':!review.facingRight) && runState.gameType !== 'shooter') {
      report(`[ASSETS] QA: mirroring ${slot} to face right...`);
      img = await mirrorImage(img);
      outcome.mirrored = true;
    }
    outcome.qa = review;
    outcome.facingVerified = !!review && !!spec.qa.facing;
    if(strictSideActor){
      outcome.sideOrientationIssue=sideActorReviewIssue(review);
      outcome.sideOrientationVerified=outcome.sideOrientationIssue===null;
      outcome.facingVerified=outcome.sideOrientationVerified;
    }
    return { img, outcome };
  };

  // Top-down characters. A standing figure drawn instead of an overhead one is the
  // "lying down" defect: one redraw is spent on it even in cost mode, because the
  // sprite is unusable once the game rotates it. Facing is fixed for free by
  // rotating the art to point right (the game's rotation 0).
  const QUARTERS_TO_RIGHT = { up: 1, right: 0, down: 3, left: 2 };
  const applyTopdownQa = async (slot, spec, raw, img, prompt, chroma, outcome) => {
    let review = await reviewSprite(img.src, { kind: 'topdown', label: `qa:${slot}`, nativeMatte:raw.provider==='pixellab' });
    if(review&&!review.backgroundClean&&raw.provider==='pixellab')throw Object.assign(Error('Native transparent overhead character failed artwork review.'),{kind:'asset-processing',slot});
    if (review && !review.backgroundClean) {
      report(`[ASSETS] QA: re-keying ${slot} background...`);
      img = await postProcessAsset(raw.dataUrl, spec, { keyOverrides: { seedTol: 60, stepTol: 20 }, chroma });
      review = (await reviewSprite(img.src, { kind: 'topdown', label: `qa:${slot}` })) || review;
    }
    // Orientation first (free), then the shape checks on the right-facing art.
    const orient = async (image, rev) => {
      const turns = rev ? QUARTERS_TO_RIGHT[rev.facing] : undefined;
      return turns ? rotateImageQuarter(image, turns) : image;
    };
    // "Lying down" (client 2026-11-05, still seen after the overhead QA): judged by
    // the vision verdicts only. A silhouette-ratio rule was tried and dropped the
    // same day — a correct overhead hero with both guns held forward measured
    // 1.67:1 and was "redrawn" for nothing.
    const shapeProblem = (image, rev) => {
      if (rev && rev.overhead === false) return 'was not drawn from overhead';
      if (rev && rev.lyingDown === true) return 'looks like a figure lying on the ground';
      return null;
    };
    let oriented = await orient(img, review);
    let problem = shapeProblem(oriented, review);
    if (problem&&raw.provider==='pixellab')throw Object.assign(Error('PixelLab character does not match the overhead camera.'),{kind:'asset-processing',slot});
    if (problem) {
      report(`[ASSETS] QA: ${slot} ${problem} — redrawing once...`);
      try {
        const strictPrompt = `${prompt} IMPORTANT: seen from DIRECTLY ABOVE like a classic top-down shooter — ` +
          `a compact, roughly round silhouette: the top of the head and the broad shoulders fill the sprite, ` +
          `arms and weapon reach forward; no face, no legs or feet, the body is NOT stretched out lengthwise ` +
          `and never looks like a person lying on the ground; it points to the RIGHT edge of the image.`;
        const retryRaw = await generateSlotImage(slot, strictPrompt, seed + 7, report, maxAttemptsPerProvider, runState);
        const retryImg = await postProcessAsset(retryRaw.dataUrl, spec, { chroma: chromaFromPrompt(strictPrompt) });
        const retryReview = await reviewSprite(retryImg.src, { kind: 'topdown', label: `qa:${slot}` });
        const retryOriented = await orient(retryImg, retryReview);
        const retryProblem = shapeProblem(retryOriented, retryReview);
        if (!retryProblem || (problem === 'was not drawn from overhead' && retryProblem !== problem)) {
          img = retryImg;
          review = retryReview || review;
          oriented = retryOriented;
          problem = retryProblem;
        }
      } catch (err) {
        if(err?.cancelled||generationFailureCause(err)?.kind==='safety'||stopsImageRun(generationFailureCause(err)))throw err;
        console.warn(`[AssetPipeline] top-down redraw failed for "${slot}", keeping previous:`, err.message);
      }
    }
    if (problem) {
      outcome.topdownIssue = problem;
      report(`[ASSETS] ⚠ ${slot} still ${problem} after the redraw — shipped best effort.`);
    }
    if (review && QUARTERS_TO_RIGHT[review.facing]) {
      report(`[ASSETS] QA: rotated ${slot} to face right (was facing ${review.facing}).`);
      outcome.rotated = review.facing;
    }
    outcome.qa = review;
    outcome.facingVerified = !!review && review.facing !== 'unclear';
    if(fastActors){outcome.topdownOrientationIssue=overheadActorReviewIssue(review);outcome.topdownOrientationVerified=outcome.topdownOrientationIssue===null;outcome.facingVerified=outcome.topdownOrientationVerified;}
    return { img: oriented, outcome };
  };

  // Shooter GROUND gate (2026-11-21). The walkable region is defined by code, so the ground must be
  // ONLY a flat surface: the generator used to paint whole scenes (a rooftop with a skyline around
  // it, floating islands in clouds) and players walked over the painted walls. Ladder, FAIL-CLOSED
  // and always satisfying the REQUIRED slot (so a failed gate never kills the run):
  //   1. the picture passes the vision review          -> ship it            (role 'ground')
  //   2. it does not -> the proven seamless `floor` texture (one call, reviewed too) baked into a
  //      full-arena ground with the stochastic bake       (role 'ground', groundSource floor-bake)
  //   3. anything else (rejected again, no review, error) -> a procedural ground in the world's
  //      palette, no image at all, so it cannot contain geometry (groundSource procedural)
  // A missing review is NOT a pass. The scene (arenaGround.js) draws the picture only with role
  // 'ground'; sets without it (every older set) get the safe ground instead.
  const GROUND_BAKE = { w: 1000, h: 750 }; // half the 2000x1500 arena; the scene draws it at 2x
  const canvasToImage = (c) => loadImage(c.toDataURL('image/png'), { crossOrigin: null });
  const groundFromPixels = async (rgba) => {
    const c = document.createElement('canvas');
    c.width = GROUND_BAKE.w; c.height = GROUND_BAKE.h;
    c.getContext('2d').putImageData(new ImageData(rgba, GROUND_BAKE.w, GROUND_BAKE.h), 0, 0);
    return canvasToImage(c);
  };
  // In-memory record of every ground picture the gate saw (accepted or not) with the model's
  // verdict, for the dev lab (/?calibrate=ground-gen) and console inspection. Never persisted.
  const captureGroundDebug = (kind, src, review) => {
    try {
      if (typeof window === 'undefined') return;
      const list = (window.__PM_GROUND_DEBUG = window.__PM_GROUND_DEBUG || []);
      list.push({ at: Date.now(), kind, src, review });
      if (list.length > 12) list.shift();
    } catch { /* debug only */ }
  };

  // The model's one persistent habit on a ground request is a thin band of machinery / wall /
  // ledge hugging an outer edge (measured live: ~4 % of the top edge on the rooftop plate). The
  // ground is only a cover-scaled material, so the margin is trimmed BEFORE the gate sees it and
  // the trimmed picture is what ships: deterministic, free, and no geometry depends on the image.
  const GROUND_EDGE_TRIM = 0.07;
  const trimGroundEdges = async (image) => {
    try {
      const w = image.naturalWidth, h = image.naturalHeight;
      const dx = Math.round(w * GROUND_EDGE_TRIM), dy = Math.round(h * GROUND_EDGE_TRIM);
      if (w - 2 * dx < 256 || h - 2 * dy < 256) return image;
      const c = document.createElement('canvas');
      c.width = w - 2 * dx; c.height = h - 2 * dy;
      c.getContext('2d').drawImage(image, dx, dy, c.width, c.height, 0, 0, c.width, c.height);
      return await canvasToImage(c);
    } catch { return image; }
  };

  const applyGroundGate = async (slot, spec, raw, rawImg, prompt, outcome) => {
    const img = await trimGroundEdges(rawImg);
    const gseed = hashSeed(`ground|${seed}`);
    const floorSpec = specForGame('floor', runState.gameType);
    const ladder = await runGroundLadder({
      reviewPicture: async () => {
        const review = await reviewGround(img.src, { label: `qa:${slot}` });
        captureGroundDebug('plate', img.src, review);
        return review;
      },
      makeFloor: async () => {
        if (!finalPrompts.floor) return null;
        report(`[ASSETS] QA: ${slot} is not a pure ground — building it from the floor texture...`);
        const strict = `${finalPrompts.floor} IMPORTANT: a macro photograph of the floor surface only; nothing else is visible anywhere in the frame, and no band, strip, rail or ledge runs along any side of the image.`;
        const floorRaw = await generateSlotImage('floor', strict, seed + 13, report, maxAttemptsPerProvider, runState, () => {}, null, floorSpec);
        const floorImg = await postProcessAsset(floorRaw.dataUrl, floorSpec, {});
        if (floorImg.pmTile?.flat) throw new Error('floor texture is flat');
        outcome.floorModel = floorRaw.model || null;
        return floorImg;
      },
      reviewFloor: async (floorImg) => {
        const review = await reviewGround(floorImg.src, { label: 'qa:ground-floor' });
        captureGroundDebug('floor', floorImg.src, review);
        return review;
      },
      bakeFloor: async (floorImg) => {
        const c = document.createElement('canvas');
        c.width = floorImg.naturalWidth; c.height = floorImg.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(floorImg, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        return groundFromPixels(bakeStochastic({ data, w: c.width, h: c.height }, GROUND_BAKE.w, GROUND_BAKE.h, gseed));
      },
      makeProcedural: async () => groundFromPixels(proceduralGround(GROUND_BAKE.w, GROUND_BAKE.h, paletteOfCenter(img) || undefined, gseed))
    });
    outcome.qa = ladder.review;
    outcome.role = 'ground';
    outcome.groundSource = ladder.source;
    if (ladder.issue) outcome.groundIssue = ladder.issue;
    if (ladder.source !== 'picture') report(`[ASSETS] ${slot}: shipped a ${ladder.source} ground (${ladder.issue}).`);
    return { img: ladder.result || img, outcome };
  };

  // Sprite-sheet slots walk the normal Gemini ladder and fall back to their static
  // slot on ANY quality failure.
  const runSheetSlot = async (slot, spec, prompt) => {
    // Static base FIRST, sheet second. The finished static sprite (keyed, QA'd,
    // facing-corrected) is both (a) the identity reference for the sheet call —
    // on Gemini the sheet request is an image EDIT ("redraw this exact character
    // in nine poses") instead of a from-scratch imagination, which is what keeps
    // one consistent character across cells — and (b) the instant fallback when
    // the sheet fails any gate, with no third generation call.
    if (!preloadedImages[spec.fallbackSlot]) {
      await runSlot(spec.fallbackSlot);
    }
    if(anchorEnabled && preloadedImages[spec.fallbackSlot]) {
      const baseMeta=meta[spec.fallbackSlot];
      const checked=await inspectVisualSlot(preloadedImages[spec.fallbackSlot],{slot:'player',direction:{family:artFamily,view:'side'},chroma:baseMeta?.provider==='pixellab'?null:chromaFromPrompt(baseMeta?.promptUsed)});
      if(checked.report.status==='invalid')throw new Error('Hero background residue: cannot use a contaminated animation reference.');
      preloadedImages[spec.fallbackSlot]=checked.image;
    }
    let baseSrc = preloadedImages[spec.fallbackSlot]?.src || null;

    // Probe override / demo mode (pro model + 2K) > quality mode's 2K-only bump > spec default.
    let activeSpec = resolveGenSpec(spec, slot, runState);
    // Quality mode pays for the 2K supersampled sheet; the default is the spec's 1K.
    // (No-op when resolveGenSpec already bumped it to 2K under demo mode.)
    if (runState.qualityMode && activeSpec.gen?.imageSize) {
      activeSpec = { ...activeSpec, gen: { ...activeSpec.gen, imageSize: '2K' } };
    }

    const cfSheet=import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&slot==='player_sheet';
    if(cfSheet){
      const adapted=cloudflarePlayerSheet(activeSpec,prompt);
      activeSpec=adapted.spec;prompt=adapted.prompt;
    }
    report(`[ASSETS] Generating animated ${spec.outputKey || slot}...`);
    const onAttempt = attemptTicker(slot);
    try {
      // Which backdrop the sheet prompt asked for — drives per-cell despill/residue.
      const chroma = chromaFromPrompt(prompt);
      // Decoded static base: the palette-lock reference and the identity anchor for
      // repair/escalation calls. Optional — a decode failure only skips the lock.
      let baseCanvas = null;
      if (baseSrc) {
        try {
          const baseImg = await loadImage(baseSrc);
          baseCanvas = drawToCanvas(baseImg, {
            width: baseImg.naturalWidth || baseImg.width,
            height: baseImg.naturalHeight || baseImg.height,
            fit: 'stretch'
          });
          if(anchorEnabled){
            const reference=document.createElement('canvas');reference.width=baseCanvas.width;reference.height=baseCanvas.height;
            const ctx=reference.getContext('2d');ctx.fillStyle=chroma==='magenta'?'#ff00ff':'#00ff00';ctx.fillRect(0,0,reference.width,reference.height);
            ctx.drawImage(baseCanvas,0,0);baseSrc=reference.toDataURL('image/png');
          }
        } catch { /* palette lock is optional */ }
      }
      // A sheet whose cells kept a painted scene can't be keyed (non-uniform backdrop)
      // and would render the player as an opaque card — gate on transparency
      // deterministically, allow one regeneration, else fall back to static.
      const sheetTransparency = (img) => {
        const canvas = drawToCanvas(img, { width: img.naturalWidth, height: img.naturalHeight, fit: 'stretch' });
        return alphaFraction(canvas);
      };
      // ---- Shared single-frame machinery (repair rung + per-frame escalation) ----
      // Google's canonical edit phrasing: preservation language ("keep every
      // feature completely unchanged") + NAMED roles for each reference image.
      const framePrompt = (poseText, hasPrevFrame = false) =>
        (hasPrevFrame
          ? `You are given two images. Image 1 is the character reference; Image 2 is the ` +
            `previous animation frame — use it ONLY for pose continuity and scale. `
          : `You are given one image: the character reference. `) +
        `Redraw the exact character from Image 1, keeping every feature completely ` +
        `unchanged — same design, colors, outfit and held items, do not reinvent ` +
        `anything — in a new pose: ${poseText}. Full body in side profile facing right, ` +
        `same size and style as the reference, centered in the frame. ` +
        `${BG_CLAUSE(chroma)}. ${GAPS_CLAUSE}. No shadow, no ground, no motion lines, no text.`;

      // Sending a keyed (transparent) frame as a reference is ambiguous to the model —
      // compose it on white first.
      const onWhite = (canvas) => {
        const out = document.createElement('canvas');
        out.width = canvas.width;
        out.height = canvas.height;
        const ctx = out.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(canvas, 0, 0);
        return out.toDataURL('image/png');
      };

      // One reference-anchored image-edit for a single pose, keyed and edge-cleaned to
      // a cell canvas. Throws like any Gemini call — callers own abort bookkeeping.
      const generateSingleFrame = async (poseText, { width, height, extraRef = null, model = null }) => {
        runState.imageCalls++;
        const raw = await gemini.generateImage({
          admission,
          prompt: framePrompt(poseText, !!extraRef),
          aspectRatio: '1:1',
          referenceImageDataUrls: extraRef ? [baseSrc, extraRef] : [baseSrc],
          model: model || activeSpec.gen.model,
          imageSize: '0.5K', // frames land on 128px cells — 512px is 4× supersampling
          recover:cfSheet&&runState.premium&&!runState.demoMode,
          label: 'player_sheet:frame'
        });
        if(raw.fromCheckpoint)runState.imageCalls--;
        const img = await loadImage(raw.dataUrl);
        const cell = drawToCanvas(img, { width, height, fit: 'stretch' });
        return cleanKeyedEdges(removeEnclosedPockets(keyCellWithQuality(cell, { chroma }), { chroma }), {
          erode: 1,
          outline: !!spec.post.outline,
          despill: chroma
        });
      };

      // Targeted repair: when the grid sheet is mostly good but a few frames failed
      // the scorer, redrawing JUST those frames (reference-anchored, the previous
      // healthy frame as a second reference for pose continuity) is far cheaper than
      // a full regeneration or the 10-call escalation. Only meaningful when cell
      // indices map 1:1 onto the canonical pose table (the Gemini 3×3 spec).
      const tryRepairFrames = async (cells, verdict) => {
        const badIndices = verdict.badIndices || [];
        const runCount = activeSpec.frames.runFrameCount;
        // ONCE per game — this used to fire on every sheet attempt (up to 3×) and
        // was a main driver of the observed ~$1.20/game bills.
        if (repairUsed) return null;
        if (!baseSrc || !gemini.isGeminiConfigured() || runState.skipGemini) return null;
        if (spec.poses?.run?.length !== runCount) return null;
        if (badIndices.length < 1 || badIndices.length > 3) return null;
        if (runState.imageCalls + badIndices.length > runState.maxImageCalls) return null;
        repairUsed = true;
        report(`[ASSETS] Repairing ${badIndices.length} bad frame(s) individually...`);
        const repaired = cells.slice();
        let calls = 0;
        for (const idx of badIndices) {
          const poseText = idx < runCount ? spec.poses.run[idx] : spec.poses.jump;
          if (!poseText) return null;
          const neighbor = idx > 0 && !badIndices.includes(idx - 1) ? repaired[idx - 1] : null;
          try {
            calls++;
            repaired[idx] = await generateSingleFrame(poseText, {
              width: cells[idx].width,
              height: cells[idx].height,
              extraRef: neighbor ? onWhite(neighbor) : null,
              // Repairs render on the SAME tier as the sheet they patch (2026-08-18):
              // routing them to the 2.5 fallback saved nothing (lite bills the same
              // $30/M) and injected visibly mismatched frames into a 3.x sheet — the
              // "one frame from a different game" live complaint.
              model: activeSpec.gen.model
            });
            report(null);
          } catch (err) {
            console.warn(`[AssetPipeline] Frame repair failed (pose ${idx + 1}): ${err.message}`);
            if(err.kind==='safety')throw err;
            if (stopsImageRun(err) ||
                (err.kind === 'quota' && (!err.retryDelayMs || err.retryDelayMs > 10000))) {
              runState.skipGemini = true;
              runState.skipError = err;
            }
            return null;
          }
        }
        const reVerdict = evaluateAndCullCells(repaired, null, activeSpec.frames.runFrameCount);
        return reVerdict.issue ? null : { verdict: reVerdict, calls };
      };

      // Escalation rung: the cheap single-grid sheet failed its gates — draw every
      // pose as its OWN Gemini image-edit of the static reference. Per-frame identity
      // is far stronger than one grid image (each call re-anchors to the reference),
      // and the alignment pass in finalizeSheetFrames makes the independent frames
      // cohere. Hard-capped at 10 calls. Returns null on abort/insufficient
      // frames → static fallback.
      const generatePerFrameSheet = async () => {
        const independent=cfSheet&&anchorEnabled?cloudflarePosePlan(spec.poses?.run,IDLE_POSE,spec.poses?.jump):null;
        const runPoses=independent?.run||spec.poses?.run||[];
        const poses=independent?.poses||(spec.poses?.jump?[...runPoses,spec.poses.jump]:[...runPoses]);
        if (poses.length < 5) return null;
        report(`[ASSETS] Sheet failed its quality gates — drawing ${poses.length} poses individually via Gemini...`);

        const results = new Array(poses.length).fill(null);
        let calls = 0;
        let retryBudget = 1;
        let done = 0;
        let aborted = false, terminalFailure=null;
        const runFrame = async (idx) => {
          for (let frameAttempt = 1; frameAttempt <= 2 && !results[idx] && !aborted; frameAttempt++) {
            if(runState.cancelToken?.cancelled){aborted=true;terminalFailure=cancelledError();return;}
            if (calls >= 10 || runState.imageCalls >= runState.maxImageCalls) return;
            if (frameAttempt === 2) {
              if (retryBudget <= 0) return;
              retryBudget--;
            }
            calls++;
            try {
              results[idx] = await generateSingleFrame(poses[idx], { width: 128, height: 128 });
              done++;
              noteSlotProgress(slot, 0.5 + (done / poses.length) * 0.3);
              report(null);
            } catch (err) {
              console.warn(`[AssetPipeline] Per-frame pose ${idx + 1} failed: ${err.message}`);
              if(err.kind==='safety'){aborted=true;terminalFailure=err;runState.skipGemini=true;runState.skipError=err;return;}
              if (stopsImageRun(err)) {
                runState.skipGemini = true;
                runState.skipError = err;
                aborted = true;
                return;
              }
              if (err.kind === 'quota') {
                if (!err.retryDelayMs || err.retryDelayMs > 10000) {
                  runState.skipGemini = true;
                  runState.skipError = err;
                  aborted = true;
                  return;
                }
                await sleep(err.retryDelayMs);
              }
            }
          }
        };
        const queue = poses.map((_, i) => i);
        await Promise.all(Array.from({ length: cfSheet?1:3 }, async () => {
          while (queue.length && !aborted) await runFrame(queue.shift());
        }));
        if(terminalFailure)throw terminalFailure;
        if (aborted) return null;

        // Preserve run order; a missing jump frame just omits the trailing cell.
        const runCells = results.slice(0, runPoses.length).filter(Boolean);
        const jumpCell = spec.poses?.jump ? results[independent?.jumpIndex??runPoses.length] : null;
        const candidate = jumpCell ? [...runCells, jumpCell] : runCells;
        let verdict = evaluateAndCullCells(candidate, null, runCells.length);
        if (verdict.issue) {
          console.warn(`[AssetPipeline] Per-frame sheet rejected: ${verdict.issue}.`);
          return null;
        }
        if(independent){
          const idle=results[independent.idleIndex];
          if(idleCellIssue(idle,verdict.keptCells.slice(0,verdict.framesMeta.runFrameCount),chroma))return null;
          const complete=attachRequiredIdle(verdict,idle);
          if(!complete)return null;
          verdict={...verdict,...complete};
        }
        let keptCells = verdict.keptCells;
        if (baseCanvas) keptCells = lockPalette(keptCells, baseCanvas);
        // Numbered-strip vision check: facing (client-side mirror) + identity. The
        // frames are individually choreographed, so legsAlternate pressure doesn't
        // apply — but "different character per frame" is still terminal here.
        const strip = composeFilmstrip(keptCells);
        const pfReview = await reviewSprite(strip.toDataURL('image/png'), {
          kind: 'strip',
          label: 'qa:player_sheet',
          grid: { frameCount: keptCells.length, runFrameCount: verdict.framesMeta.runFrameCount }
        });
        if (pfReview && pfReview.sameCharacter === false) return null;
        const pfMirrored = !!(pfReview && pfReview.facingRight === false);
        let pfMeta = verdict.framesMeta;
        let finalSheet = await finalizeSheetFrames(keptCells, activeSpec, { mirror: pfMirrored, framesMeta: pfMeta, pixelated:artFamily==='retro' });
        // Same run-cycle gate as the sheet rungs: drop the worst frame (≤2, ≥4 kept).
        let pfCycle = finalSheet ? shippedCycleIssue(finalSheet) : null;
        for (let k = 0; finalSheet && pfCycle && k < 2 && (pfMeta.runFrameCount ?? keptCells.length) - 1 >= 4; k++) {
          ({ cells: keptCells, meta: pfMeta } = dropRunFrame(keptCells, pfMeta, pfCycle.worst));
          finalSheet = await finalizeSheetFrames(keptCells, activeSpec, { mirror: pfMirrored, framesMeta: pfMeta, pixelated:artFamily==='retro' });
          pfCycle = finalSheet ? shippedCycleIssue(finalSheet) : null;
        }
        return finalSheet && { sheet: finalSheet, review: pfReview, mirrored: pfMirrored, calls };
      };

      let sheet = null;
      // A finished sheet rejected only for a SOFT cosmetic verdict (frozen arms /
      // no leg swap) — ships if no later attempt produces something better.
      let softCandidate = null;
      let review = null;
      let mirrored = false;
      let provider = null;
      let servedModel = null;
      let attempts = 0;
      let perFrame = false;
      let repairUsed = false;
      let lastIssue = 'unknown';
      // Rescue ladder (2026-08-23, "the player is animated in EVERY path"):
      //   1-2  spec tier (lite; PM_MODEL_SHEET override respected) — the cost
      //        defaults, unchanged ("not go to flash" on normal runs)
      //   3    GEMINI_SHEET_MODEL (3.1-flash) — ALWAYS, fires only when both lite
      //        rolls failed (~+$0.10 then, $0 otherwise)
      //   4    GEMINI_PRO_SHEET_MODEL — quality mode only (the old pro rescue)
      //   then per-frame reference edits (below), then — ONLY if Gemini is dead
      //        or the call budget is gone — the static base, logged as a FAILURE.
      // Before this the cost defaults stopped at the static player by design and
      // papered over it with a tilt-bob; both are gone.
      // ---- PixelLab skeleton run cycle (Runner heroes, 2026-11-20) --------------------
      // The Gemini strip never alternates the arms (a side view hides the near/far swap).
      // PixelLab redraws OUR static hero in a skeleton pose per frame (runCycle.js), so
      // arms and legs swap by construction and the art stays crisp pixel art. ~3 PixelLab
      // generations per hero. Any failure falls through to the Gemini ladder below, so a
      // missing key / empty credit never makes a game worse than before.
      // PM_ANIM_PROVIDER='gemini' disables it.
      const animOff = (() => { try { return localStorage.getItem('PM_ANIM_PROVIDER') === 'gemini'; } catch { return false; } })();
      let pixelTrial=cfSheet&&animationRoute()==='native-clips';
      if(animationRoute()==='sheet')report('[ASSETS] Drawing complete hero motion sheet from the verified character reference.');
      let pixellabAnimated = false;
      const tryPixellabSheet = async () => {
        for (let attemptNo = 1; attemptNo <= (pixelTrial?1:2); attemptNo++) {
          if (runState.cancelToken?.cancelled) throw cancelledError();
          let res;
          try {
            if(pixelTrial){
              const source=baseCanvas||preloadedImages.player;
              const gait=nativeMotionPlan(runState.gameType,'player')?.baseGait||'run';
              const [run,jump]=await runClipBatch([{name:gait,run:()=>animatePixelClip(source,{...pixelOptions,motion:gait,frameCount:8,onProgress:()=>{}})},{name:'jump',run:()=>animatePixelClip(source,{...pixelOptions,motion:'jump',frameCount:4,onProgress:()=>{}})}],{cancelled:pixelOptions.isCancelled,onBatch:names=>report('[MOTION] player: '+names.join(' + '))});
              res={cells:[...run,prepareHeroFrame(source),jump[2]]};
            }else res = await animateHeroRun(baseCanvas || baseSrc, {
              admission,
              description: runState.playerSubject || 'game hero character',
              seed: attemptNo === 1 ? 0 : Math.floor(Math.random() * 1e6),
              onProgress: (text) => report(text),
              isCancelled: () => !!runState.cancelToken?.cancelled
            });
          } catch (err) {
            if (err?.kind === 'cancelled') throw cancelledError();
            if (pixelTrial||err?.kind==='safety'||isSharedSpendRestriction(err?.kind)) throw err;
            console.warn(`[AssetPipeline] PixelLab animation failed (${err?.kind || 'error'}): ${err?.message}`);
            if (isSpendRestriction(err?.kind) || err?.kind === 'billing') return null;
            if (['unconfigured', 'quota', 'busy', 'timeout'].includes(err?.kind)) {
              if (err.kind !== 'quota') pixellabUnavailable = true;
              return null;
            }
            continue;
          }
          const done = await finishPixellabSheet(res.cells, { baseCanvas, spec: activeSpec, review: reviewSprite, pixelated:artFamily==='retro' });
          if (done.issue) { report(`[ASSETS] PixelLab sheet rejected (${done.issue})`); continue; }
          return { sheet: done.sheet, review: done.review, mirrored: done.mirrored, calls: attemptNo };
        }
        return null;
      };
      if (animationRoute()!=='sheet' && (pixelTrial||acceptsRunnerSkeleton(runState.gameType, artFamily ?? 'retro')) && (pixelTrial||!animOff) && (pixelTrial||!pixellabUnavailable) && baseSrc) {
        try {
          const r = await tryPixellabSheet();
          if (r) {
            sheet = r.sheet; review = r.review; mirrored = r.mirrored;
            provider = 'pixellab'; servedModel = pixelTrial?'animate-with-text-v3':'pixellab-animate-with-skeleton-v3'; attempts += r.calls; pixellabAnimated = true;
          } else {
            report('[ASSETS] PixelLab animation unavailable — using the standard sheet pipeline.');
          }
        } catch (err) {
          if (err?.cancelled) throw err;
          if (isSharedSpendRestriction(err?.kind)) {
            runState.skipGemini = true;
            runState.skipError = err;
            throw err;
          }
          if(pixelTrial&&switchOnCreditRefusal(err)){pixelTrial=false;}
          else if(pixelTrial||err?.kind==='safety')throw err;
          console.warn('[AssetPipeline] PixelLab rung crashed:', err);
          report('[ASSETS] PixelLab animation unavailable — using the standard sheet pipeline.');
        }
      }
      if(pixelTrial&&!sheet)throw Object.assign(new Error('PixelLab animation did not pass the movement quality check.'),{kind:'animation-quality',slot:'player_sheet'});
      // ---- Rigged run cycle (Runner heroes, 2026-11-19) -------------------------
      // The one-call strip copies the reference's arms, so arms/legs never swap. A
      // parts sheet (1 call, ~$0.05) posed in code swaps them by construction and
      // bakes out the SAME sheet contract. Any failure falls through to the ladder
      // below, so behaviour is never worse than before. PM_RIG='0' disables it.
      // The rigged cut-out looked bad live (duplicated arms, smeared rotated pixels) — opt-in only.
      const rigOff = (() => { try { return localStorage.getItem('PM_RIG') !== '1'; } catch { return true; } })();
      let rigged = false;
      const tryRigSheet = async () => {
        const models = [activeSpec.gen.model, GEMINI_SHEET_MODEL];
        for (let i = 0; i < models.length; i++) {
          if (runState.cancelToken?.cancelled) throw cancelledError();
          if (runState.skipGemini || runState.imageCalls >= runState.maxImageCalls) return null;
          runState.imageCalls++;
          let raw;
          try {
            raw = await gemini.generateImage({
              admission,
              prompt: RIG_PARTS_PROMPT(chroma),
              aspectRatio: '16:9',
              referenceImageDataUrls: [baseSrc],
              model: models[i],
              imageSize: '1K',
              label: 'player_sheet:rig-parts'
            });
          } catch (err) {
            console.warn(`[AssetPipeline] Rig parts call failed: ${err.message}`);
            if (stopsImageRun(err)) {
              runState.skipGemini = true;
              runState.skipError = err;
              return null;
            }
            if (err.kind === 'quota') return null;
            continue;
          }
          const img = await loadImage(raw.dataUrl);
          const canvas = drawToCanvas(img, { width: img.naturalWidth, height: img.naturalHeight, fit: 'stretch' });
          const keyed = keyCellWithQuality(canvas, { chroma });
          const { parts, issue } = extractRigParts(keyed);
          if (!parts) { report(`[ASSETS] Rig parts sheet rejected (${issue})`); continue; }
          try { window.__PM_RIG_DEBUG = { parts, raw: raw.dataUrl }; } catch { /* debug only */ }
          const { cells, poses, framesMeta } = composeRigFrames(parts);
          if (!rigSwapsLimbs(poses)) return null;
          const finished = cells.map((cell) => cleanKeyedEdges(cell, { erode: 1, outline: !!spec.post.outline, despill: chroma }));
          const strip = composeFilmstrip(finished);
          const rigReview = await reviewSprite(strip.toDataURL('image/png'), {
            kind: 'strip', label: 'qa:player_sheet',
            grid: { frameCount: finished.length, runFrameCount: framesMeta.runFrameCount }
          });
          const rigMirrored = !!(rigReview && rigReview.facingRight === false);
          const rigSheet = await finalizeSheetFrames(finished, activeSpec, { mirror: rigMirrored, framesMeta });
          if (!rigSheet) continue;
          return { sheet: rigSheet, review: rigReview, mirrored: rigMirrored, calls: i + 1, model: models[i] };
        }
        return null;
      };
      if (!sheet && !rigOff && runState.gameType === 'runner' && baseSrc && gemini.isGeminiConfigured() && !runState.skipGemini) {
        report('[ASSETS] Building a rigged run cycle (parts sheet)...');
        const r = await tryRigSheet();
        if (r) {
          sheet = r.sheet; review = r.review; mirrored = r.mirrored;
          provider = 'gemini'; servedModel = r.model; attempts += r.calls; rigged = true;
        } else {
          report('[ASSETS] Rigged run cycle unavailable — using the standard sheet pipeline.');
        }
      }
      const isRepair = reuseStaticBase && slot === 'player_sheet';
      const tiers = isRepair && gemini.isGeminiConfigured()
        ? [GEMINI_SHEET_MODEL, GEMINI_SHEET_MODEL]
        : [activeSpec.gen.model, activeSpec.gen.model];
      if (!isRepair && gemini.isGeminiConfigured() && activeSpec.gen.model !== GEMINI_SHEET_MODEL) tiers.push(GEMINI_SHEET_MODEL);
      const proRescue = !!(runState.qualityMode && gemini.isGeminiConfigured() &&
        activeSpec.gen.model && activeSpec.gen.model !== GEMINI_PRO_SHEET_MODEL);
      if (proRescue) tiers.push(GEMINI_PRO_SHEET_MODEL);
      if(boundedQuestUpgrade)tiers.splice(2); // leave capacity for both other actor sheets
      // Cloudflare maps all legacy model tiers to one model; reserve capacity for quality-only recovery.
      if(cfSheet&&anchorEnabled&&!boundedQuestUpgrade)tiers.splice(1);
      const maxSheetAttempts = tiers.length;
      for (let attempt = 1; attempt <= maxSheetAttempts && !sheet; attempt++) {
        if (runState.cancelToken?.cancelled) throw cancelledError();
        if (attempt > 2 && runState.skipGemini) break;
        const tier = tiers[attempt - 1];
        if (attempt > 1) {
          report(attempt > 2
            ? `[ASSETS] Sheet ${lastIssue} — escalating to ${tier}...`
            : `[ASSETS] Sheet ${lastIssue}, regenerating...`);
        }
        const attemptSpec = tier !== activeSpec.gen.model
          ? { ...activeSpec, gen: { ...activeSpec.gen, model: tier } }
          : activeSpec;
        // The sheet is an image-editing call anchored to the static base; the
        // prompt preamble tells the model the attachment IS the character.
        const useReference = baseSrc && gemini.isGeminiConfigured() && !runState.skipGemini;
        // Runner heroes: attach the stick-figure pose guide as a 2nd reference (see
        // GUIDE_SHEET_PREAMBLE). OFF by default: PM_POSE_GUIDE='1' enables it.
        const guideOn = !cfSheet && useReference && !isRepair && runState.gameType === 'runner' &&
          (() => { try { return localStorage.getItem('PM_POSE_GUIDE') === '1'; } catch { return false; } })(); // opt-in: live test showed the model repeats right-lead poses and pastes stick figures
        const guideSrc = guideOn ? renderPoseGuide() : null;
        const sheetPrompt = guideOn
          ? GUIDE_SHEET_PREAMBLE + prompt.replace(/Frames 1 to 8 are[\s\S]*?(?=The arms swing opposite)/, GUIDED_POSES_SENTENCE)
          : useReference
          ? `Using the provided image of the character, redraw THIS EXACT character — keep ` +
            `every feature completely unchanged, do not reinvent anything about it — as the ` +
            `following sprite ${cfSheet?'sheet':'strip'}. ${prompt}` + (anchorEnabled?' Every empty area must be a single uniform specified key color. Never draw a transparency checkerboard, a patterned card, speckles, background texture, or a colored outline halo. Preserve the clean figure and silhouette.':'')
          : prompt;
        let raw;
        try {
          raw = await generateSlotImage(slot, sheetPrompt, seed + attempt * 13, report, maxAttemptsPerProvider, runState, onAttempt, guideOn ? [baseSrc, guideSrc] : (useReference ? baseSrc : null), attemptSpec);
        } catch (genErr) {
          if (genErr?.cancelled || generationFailureCause(genErr)?.kind==='safety') throw genErr;
          // A later rung dying (quota, budget, network) must not throw away a
          // working animated sheet already held as the standby candidate.
          if (softCandidate) {
            lastIssue = genErr?.message || 'generation error';
            report(`[ASSETS] Escalation failed (${lastIssue}) — keeping the earlier animated version.`);
            break;
          }
          throw genErr;
        }
        noteSlotProgress(slot, 0.8);
        provider = raw.provider;
        servedModel = raw.model || servedModel;
        attempts += raw.attempts;
        // Debug capture (in-memory, $0): the raw sheet + every verdict accrue on
        // this record — __PM_SHEET_DEBUG.download() after a run hands over full
        // diagnostic material, replay() re-scores it offline.
        const dbg = recordSheetAttempt({
          attempt,
          model: raw.model || attemptSpec.gen.model,
          prompt: sheetPrompt,
          rawDataUrl: raw.dataUrl,
          chroma,
          baseSrc
        });
        // Cells are keyed INDIVIDUALLY — whole-sheet flood keying can never reach the
        // backdrop of interior cells
        const processed = await processSheet(raw.dataUrl, attemptSpec, { chroma });
        const previewImg = processed.previewImg;
        dbg.slicedLayout = processed.layout; // which candidate layout the slicer picked
        // Trim trailing extras beyond the used cell count.
        const cells = processed.cells.slice(0, attemptSpec.frames.usedCells ?? processed.cells.length);
        // Extract the IDLE cell before scoring: the scorer's contract is "run
        // frames + optional trailing jump" — the idle stance is neither, so it
        // is validated deterministically on its own and re-inserted before
        // finalize; a bad idle is simply dropped (scene falls back to frame 0).
        const idleSlot = attemptSpec.frames.idleFrameIndex;
        let idleCell = null;
        let scoringCells = cells;
        if (idleSlot != null && cells.length > idleSlot + 1) {
          idleCell = cells[idleSlot];
          scoringCells = [...cells.slice(0, idleSlot), ...cells.slice(idleSlot + 1)];
          const ib = contentBoundsOf(idleCell);
          if (!ib || (ib.maxY - ib.minY + 1) < idleCell.height * 0.3 ||
              chromaResidueFraction(idleCell, chroma) > 0.08 || idleCell.pmBoxed) {
            idleCell = null;
          }
        }
        if (sheetTransparency(previewImg) < attemptSpec.post.minAlphaFraction) {
          lastIssue = 'kept a painted background';
          dbg.scorerIssue = lastIssue;
          continue;
        }
        // Deterministic per-cell chroma residue (post-rescue): a cell still
        // carrying screen color is pre-flagged bad — a green frame must never
        // reach the game (live defect 2026-08-16).
        const residues = scoringCells.map((c) => chromaResidueFraction(c, chroma));
        const stained = residues.map((r, i) => (r > 0.08 ? i : -1)).filter((i) => i >= 0);
        if (stained.length) dbg.stainedCells = stained.map((i) => ({ i, residue: +residues[i].toFixed(3) }));
        // A cell that is still a filled rectangle after keying + the card pass is a
        // frame sitting on its backdrop (live defect 2026-08-21: white box behind
        // every frame, inherited from a boxed static reference). Never ship it —
        // pre-flag like a stain so it culls for free; too many → the attempt fails
        // and the ladder re-rolls.
        const boxed = scoringCells.map((c, i) => (c.pmBoxed || isBoxedSprite(c) ? i : -1)).filter((i) => i >= 0);
        if (boxed.length) {
          dbg.boxedCells = boxed;
          report(`[ASSETS] Sheet: ${boxed.length} frame(s) still boxed on their backdrop — culling`);
        }
        const preBad = [...new Set([...stained, ...boxed])];
        // gridMeta null → ALWAYS rebuild a 1×N strip.
        let verdict = evaluateAndCullCells(scoringCells, null, attemptSpec.frames.runFrameCount, { preBadIndices: preBad });
        if (verdict.issue) {
          // Repair rung: a handful of scorer-flagged frames get individually
          // redrawn — but ONLY on the LAST attempt (2026-08-16): while a cheaper
          // escalation rung remains, escalating (~one call) beats repairing 2-3
          // frames (2-3 calls at flat per-image prices). On the final attempt
          // repair is what stands between the sheet and the static fallback.
          const repaired = attempt === maxSheetAttempts ? await tryRepairFrames(scoringCells, verdict) : null;
          if (repaired) {
            attempts += repaired.calls;
            verdict = repaired.verdict;
          } else {
            lastIssue = verdict.issue;
            dbg.scorerIssue = lastIssue;
            dbg.badIndices = verdict.badIndices;
            continue;
          }
        }
        // Vision double-check on a numbered filmstrip of exactly the frames that will
        // ship — per-frame verdicts (badFrames) feed one final cull, whole-strip
        // verdicts (different characters / legs never swap) fail the attempt.
        const stripMeta = verdict.framesMeta;
        review = await reviewSprite(composeFilmstrip(verdict.keptCells).toDataURL('image/png'), {
          kind: 'strip',
          label: 'qa:player_sheet',
          grid: { frameCount: verdict.keptCells.length, runFrameCount: stripMeta.runFrameCount ?? verdict.keptCells.length }
        });
        dbg.review = review;
        // Cost rule: vision verdicts are cull-only except the one terminal case
        // (wrong character) — a failed attempt here means another PAID generation,
        // so imperfect-but-coherent strips ship instead of being redone.
        if (review && review.sameCharacter === false) {
          lastIssue = 'looks like different characters (vision QA)';
          dbg.scorerIssue = lastIssue;
          continue;
        }
        // SOFT verdicts (legs never alternate / arms frozen) are cosmetic — they
        // are detected here but handled AFTER finalize: the working sheet is kept
        // as a standby candidate while one escalation tries for a better roll.
        // Discarding a soft-flawed sheet outright was a live failure 2026-08-16:
        // the arms gate threw away a good lite sheet, the premium re-roll broke
        // identity, and the game shipped the static bob at full price.
        // Per-frame leadingLeg answers (when present and sane) beat the lazy
        // whole-strip boolean: the judge is forced to commit per frame, and the
        // code derives alternation — a real cycle names BOTH 'left' and 'right'.
        const leading = Array.isArray(review?.leadingLeg) ? review.leadingLeg : null;
        const legsOk = leading && leading.length >= 2
          ? (leading.includes('left') && leading.includes('right'))
          : review?.legsAlternate;
        // Leg-lead is ADVISORY only (demoted 2026-08-16): both model tiers drew
        // all-right-lead strides repeatedly — escalating on it paid ~$0.10 per
        // run to re-roll into the same bias. The eight distinct phases carry the
        // motion; frozen ARMS remain a soft escalation trigger (the premium tier
        // demonstrably fixes those).
        if (review && legsOk === false) {
          report('[ASSETS] Note: run cycle keeps one leading leg (known model bias) — phases still animate.');
        }
        const softIssue = review && review.armsSwing === false ? 'arms never swing' : null;
        const visionBadSet = new Set((review?.badFrames || []).map((n) => n - 1)
          .filter((n) => n >= 0 && n < verdict.keptCells.length));
        if (visionBadSet.size) {
          const culled = cullFromKept(verdict.keptCells, stripMeta, visionBadSet);
          if (culled) {
            verdict = { ...verdict, ...culled, dropped: (verdict.dropped || 0) + visionBadSet.size };
          } else {
            // Full cull would dip below the survivor minimum — drop only the
            // WORST flagged frame instead of shipping all of them (a corrupt
            // frame shipping "as-is" was the green-frame live defect).
            const canRank = verdict.keptCells.length === scoringCells.length;
            const worst = canRank
              ? [...visionBadSet].sort((a, b) => (residues[b] || 0) - (residues[a] || 0))[0]
              : [...visionBadSet][0];
            const partial = cullFromKept(verdict.keptCells, stripMeta, new Set([worst]));
            if (partial) {
              verdict = { ...verdict, ...partial, dropped: (verdict.dropped || 0) + 1 };
              report('[ASSETS] Dropped the worst vision-flagged frame (full cull would leave too few).');
            } else {
              console.warn('[AssetPipeline] Vision flagged more frames than can be culled — shipping the strip as-is.');
            }
          }
        }
        // Deterministic cycle ASSEMBLY from the judge's per-frame leg labels
        // (2026-08-16, "legs switch very rarely"): models bias the cycle — pass
        // frames drawn as extra right-lead strides leave one left-lead frame in
        // four. Instead of trusting the model's cell order/balance, rebuild the
        // run as [right-stride, pass, left-stride, pass]: first right-lead and
        // first left-lead frame become the strides, neutral frames fill the
        // passes (reusing one neutral for both slots is a legitimate cycle
        // repeat), and biased stride DUPLICATES are dropped. No neutral at all →
        // the 2-frame [right, left] alternation (choppy but alternating beats
        // smooth-and-biased). Idempotent on a correct sheet; missing stride
        // labels already failed legsOk above. $0 — pure reordering.
        {
          const reviewRunCount = stripMeta.runFrameCount ?? verdict.keptCells.length;
          let labels = Array.isArray(review?.leadingLeg) && review.leadingLeg.length >= reviewRunCount
            ? review.leadingLeg.slice(0, reviewRunCount)
            : null;
          if (labels && visionBadSet.size) labels = labels.filter((_, i) => !visionBadSet.has(i));
          const metaNow = verdict.framesMeta;
          const runNow = metaNow.runFrameCount ?? verdict.keptCells.length;
          // Small cycles only: rebuilding an 8-phase cycle down to [R,pass,L,pass]
          // would DISCARD phases; with ≥5 run frames the drawn order stands.
          if (labels && labels.length === runNow && runNow >= 2 && runNow <= 4) {
            const runCells = verdict.keptCells.slice(0, runNow);
            const hasDedicatedJump = metaNow.jumpFrameIndex != null && metaNow.jumpFrameIndex >= runNow;
            const jumpCellNow = hasDedicatedJump ? verdict.keptCells[verdict.keptCells.length - 1] : null;
            const jumpSrc = !hasDedicatedJump && metaNow.jumpFrameIndex != null ? runCells[metaNow.jumpFrameIndex] : null;
            const idxR = labels.indexOf('right');
            const idxL = labels.indexOf('left');
            const neutrals = labels
              .map((v, i) => (v !== 'right' && v !== 'left' ? i : -1))
              .filter((i) => i >= 0);
            // Never collapse a 3-4 frame cycle into the 2-frame [right, left] flip:
            // that threw away good frames and read as "no convincing run
            // animation" (2026-11-04, a 4-frame R,L,L,R cycle shipped as 2 frames).
            // Without a passing pose the drawn order already alternates — keep it.
            if (idxR >= 0 && idxL >= 0 && (neutrals.length || runNow < 3)) {
              const newRun = neutrals.length
                ? [runCells[idxR], runCells[neutrals[0]], runCells[idxL], runCells[neutrals[1] ?? neutrals[0]]]
                : [runCells[idxR], runCells[idxL]];
              const ji = jumpSrc ? newRun.indexOf(jumpSrc) : -1;
              const cellsOut = jumpCellNow ? [...newRun, jumpCellNow] : newRun;
              verdict = {
                ...verdict,
                keptCells: cellsOut,
                framesMeta: {
                  cols: cellsOut.length,
                  rows: 1,
                  runFrameCount: newRun.length,
                  ...(jumpCellNow ? { jumpFrameIndex: newRun.length } : (ji >= 0 ? { jumpFrameIndex: ji } : {}))
                }
              };
              dbg.resequenced = { labels, order: ['right', neutrals.length ? 'pass' : null, 'left', neutrals.length ? 'pass' : null].filter(Boolean) };
            }
          }
        }
        // Re-insert the validated IDLE cell between the run frames and the jump:
        // strip order [run..., idle, jump] with idleFrameIndex/jumpFrameIndex
        // rebuilt (a dropped idle just omits the index — scene falls back to
        // frame 0 for idle).
        let keptCells = verdict.keptCells;
        let shipMeta = verdict.framesMeta;
        if (idleCell) {
          const runForIdle = keptCells.slice(0, shipMeta.runFrameCount ?? keptCells.length);
          const idleIssue = idleCellIssue(idleCell, runForIdle, chroma);
          if (idleIssue) {
            report(`[ASSETS] Idle pose rejected (${idleIssue}) — standing still uses the first run frame.`);
            dbg.idleRejected = idleIssue;
            idleCell = null;
          }
        }
        if (idleCell) {
          const runLen = shipMeta.runFrameCount ?? keptCells.length;
          const hasDedicatedJump = shipMeta.jumpFrameIndex != null && shipMeta.jumpFrameIndex >= runLen;
          const runPart = keptCells.slice(0, runLen);
          const jumpPart = hasDedicatedJump ? [keptCells[keptCells.length - 1]] : [];
          keptCells = [...runPart, idleCell, ...jumpPart];
          shipMeta = {
            cols: keptCells.length,
            rows: 1,
            runFrameCount: runLen,
            idleFrameIndex: runLen,
            ...(hasDedicatedJump
              ? { jumpFrameIndex: runLen + 1 }
              : (shipMeta.jumpFrameIndex != null ? { jumpFrameIndex: shipMeta.jumpFrameIndex } : {}))
          };
        }
        // Shared-palette lock against the static reference — kills per-frame color
        // flicker; its internal guard skips frames whose colors genuinely diverged.
        if (baseCanvas) keptCells = lockPalette(keptCells, baseCanvas);
        if(cfSheet&&anchorEnabled&&(!Number.isInteger(shipMeta.idleFrameIndex)||!Number.isInteger(shipMeta.jumpFrameIndex))){lastIssue='missing required idle or jump';dbg.scorerIssue=lastIssue;continue;}
        mirrored = !!(review && review.facingRight === false);
        sheet = await finalizeSheetFrames(keptCells, activeSpec, { mirror: mirrored, framesMeta: shipMeta, pixelated:artFamily==='retro' });
        // Run-cycle gate on the strip that will actually ship (2026-11-05): a
        // frame at another scale or head height pops once per loop. Drop the worst
        // frame (at most twice, never below 4 run frames) and re-check.
        let cycle = sheet ? shippedCycleIssue(sheet) : null;
        for (let k = 0; sheet && cycle && k < 2; k++) {
          if ((shipMeta.runFrameCount ?? keptCells.length) - 1 < 4) break;
          report(`[ASSETS] Run cycle ${cycle.issue} — dropping frame ${cycle.worst + 1}...`);
          ({ cells: keptCells, meta: shipMeta } = dropRunFrame(keptCells, shipMeta, cycle.worst));
          verdict = { ...verdict, dropped: (verdict.dropped || 0) + 1 };
          sheet = await finalizeSheetFrames(keptCells, activeSpec, { mirror: mirrored, framesMeta: shipMeta, pixelated:artFamily==='retro' });
          cycle = sheet ? shippedCycleIssue(sheet) : null;
        }
        if (cycle) dbg.cycleIssue = cycle.issue;
        if(cfSheet&&anchorEnabled&&sheet){
          const minRun=runState.gameType==='runner'?4:5;
          const actual=sliceSheetFrames(sheet.img,sheet.frames).slice(0,sheet.frames.runFrameCount);
          if(!validQuestAnimation(sheet.frames,minRun)||!motionEvidence(actual.map((cell,i)=>1-maskIoU(cell,actual[(i+1)%actual.length])),minRun).pass){lastIssue='failed required movement gate';dbg.scorerIssue=lastIssue;sheet=null;continue;}
        }
        if (!sheet) {
          lastIssue = 'had no visible content';
          dbg.scorerIssue = lastIssue;
        } else if (softIssue || cycle) {
          // Keep the WORKING sheet as a standby candidate (the best one by score
          // wins) and let the next rung try for a better roll — never discard a
          // usable animation, never ship a stutter while a cleaner roll is possible.
          const cand = { sheet, review, mirrored, model: raw.model || attemptSpec.gen.model, dbg, score: cycle ? 1 + cycle.score : 0.3 };
          if (!softCandidate || cand.score < softCandidate.score) softCandidate = cand;
          lastIssue = cycle ? `run cycle ${cycle.issue}` : `${softIssue} (vision QA)`;
          dbg.scorerIssue = lastIssue;
          dbg.outcome = 'soft-rejected (kept as standby)';
          dbg.framesMeta = sheet.frames;
          sheet = null; // loop continues to the stronger rung; candidate stands by
        } else {
          dbg.outcome = dbg.outcome || 'shipped';
          dbg.framesMeta = sheet.frames;
          if (verdict.dropped) {
            report(`[ASSETS] Dropped ${verdict.dropped} inconsistent frame(s) from the run cycle`);
          }
        }
      }

      // Escalation didn't produce a better sheet — ship the standby candidate
      // rather than falling back to the static player (an animated sheet with
      // frozen arms beats a tilting statue, and it is already paid for).
      // A standby that only failed the run-cycle gate (score ≥ 1) is a stutter:
      // the per-frame rung gets one go at a smoother cycle before it ships.
      const canPerFrame = () => !boundedQuestUpgrade && baseSrc && gemini.isGeminiConfigured() &&
        !runState.skipGemini && runState.imageCalls < runState.maxImageCalls;
      if (!sheet && softCandidate && softCandidate.score >= 1 && canPerFrame()) {
        report('[ASSETS] Every sheet roll stuttered — drawing the poses one by one for a smoother cycle...');
        const escalated = await generatePerFrameSheet();
        const escalatedCycle = escalated ? shippedCycleIssue(escalated.sheet) : null;
        const escalatedScore = escalated ? (escalatedCycle ? 1 + escalatedCycle.score : 0) : Infinity;
        if (escalated && escalatedScore < softCandidate.score) {
          sheet = escalated.sheet;
          review = escalated.review;
          mirrored = escalated.mirrored;
          provider = 'gemini';
          attempts += escalated.calls;
          perFrame = true;
        } else if (escalated) {
          attempts += escalated.calls;
        }
      }
      if (!sheet && softCandidate) {
        sheet = softCandidate.sheet;
        review = softCandidate.review;
        mirrored = softCandidate.mirrored;
        servedModel = softCandidate.model || servedModel;
        softCandidate.dbg.outcome = 'shipped (best standby)';
        report(softCandidate.score >= 1
          ? `[ASSETS] No smoother roll found — shipping the best animated version (${softCandidate.dbg.cycleIssue || 'run cycle'}).`
          : '[ASSETS] Escalation did not improve the sheet — shipping the earlier animated version.');
      }

      // Per-frame escalation — the last animation rung, for EVERY run since
      // 2026-08-23 (was quality mode only): Gemini alive + call budget left.
      if (!sheet && canPerFrame()) {
        const escalated = await generatePerFrameSheet();
        if (escalated) {
          sheet = escalated.sheet;
          review = escalated.review;
          mirrored = escalated.mirrored;
          provider = 'gemini';
          servedModel = servedModel || activeSpec.gen.model;
          attempts += escalated.calls;
          perFrame = true;
        }
      }
      if (!sheet) throw new Error(`sheet ${lastIssue}`);

      const outKey = spec.outputKey || slot;
      if(anchorEnabled && ['platformer','runner'].includes(runState.gameType)){
        const run=sliceSheetFrames(sheet.img,sheet.frames).slice(0,sheet.frames.runFrameCount);
        const motion=motionEvidence(run.map((cell,i)=>1-maskIoU(cell,run[(i+1)%run.length])),runState.gameType==='runner'?4:5);
        if(!validQuestAnimation(sheet.frames,runState.gameType==='runner'?4:5)||!motion.pass)throw new Error('Hero animation does not contain five visibly distinct running phases.');
      }
      if(anchorEnabled){
        const check=await inspectVisualSlot(sheet.img,{slot:'player',frames:sheet.frames,direction:{family:artFamily,view:'side'},chroma:pixelTrial?null:chroma});
        if(check.report.status==='invalid')throw new Error('Animation contains visible background residue.');
        sheet={...sheet,img:check.image};
      }
      preloadedImages[outKey] = sheet.img;
      meta[outKey] = {
        provider, attempts, promptUsed: prompt,
        ...(servedModel ? { model: servedModel } : {}),
        qa: review, mirrored, facingVerified: !!review,
        sheet: true, perFrame, ...(rigged ? { rigged: true } : {}), animSource: pixellabAnimated ? 'pixellab' : 'gemini', frames: sheet.frames,
        ...(anchorEnabled&&['platformer','runner'].includes(runState.gameType)?{motionVerified:true}:{})
      };
      delete slotFraction[slot];
      // The requested sheet has its own queue entry and is now complete.
      doneCount++;
      report(`[ASSETS] Upgraded: animated ${outKey} via ${provider}${perFrame ? ' (per-frame)' : ''}`);
    } catch (err) {
      if (err.cancelled || generationFailureCause(err)?.kind==='safety' || stopsImageRun(generationFailureCause(err))) throw err;
      // The static base is already generated, keyed and registered — keep it,
      // but this is a FAILURE of the always-animated contract, not a fallback:
      // say so loudly and stamp the reason on the player meta so the cost report
      // shows it (the old tilt-bob used to hide exactly this).
      console.warn(`[AssetPipeline] Sprite sheet failed (${err.message}) — keeping the static "${spec.fallbackSlot}" sprite.`);
      report(`[ASSETS] ⚠ Animated player FAILED after every rescue rung (${err.message}) — static sprite shipped.`);
      recordSheetAttempt({ outcome: 'static-fallback', reason: err.message });
      if (meta[spec.fallbackSlot]) meta[spec.fallbackSlot].animationFailed = err.message;
      delete slotFraction[slot];
    }
  };

  const runSlot = async (slot) => {
    if (cancelToken?.cancelled) throw cancelledError();
    const prompt = finalPrompts[slot];
    if (!prompt) throw new Error(`No prompt provided for asset slot "${slot}".`);
    // specForGame: the shooter's ground plate is 4:3 (a per-game override of the base spec).
    const baseSpec = specForGame(slot, runState.gameType);
    const coherent = anchorEnabled ? coherentSlotSpec(slot,runState.gameType,artFamily) : baseSpec;
    const spec = fastActors&&!nativeRunner&&artFamily!=='retro'&&['player','enemy','boss'].includes(slot)?{...coherent,canvas:{width:256,height:256}}:coherent;
    if (spec.frames) return runSheetSlot(slot, spec, prompt);
    // Probe override (PM_MODEL_PLAYER) / demo mode (pro tier on every slot): swap
    // the generation model+size for this slot only — post-processing/QA read the
    // unchanged contract fields. resolveGenSpec returns `spec` itself when neither
    // applies, so genSpec stays null and generateSlotImage falls back to SLOT_SPECS.
    const resolved = resolveGenSpec(spec, slot, runState);
    const genSpec = resolved !== spec ? resolved : (spec !== SLOT_SPECS[slot] ? spec : null);
    report(`[ASSETS] Generating ${slot}...`);
    const onAttempt = attemptTicker(slot);
    let assetStage='request';
    try {
      // Overlay layers that failed to key out (still mostly opaque) would cover the
      // layers behind them — reject so the optional-slot path drops them. The model
      // sometimes ignores the white-region instruction, so allow one fresh attempt.
      const checkTransparency = (img) => {
        if (!spec.post.minAlphaFraction) return null;
        const canvas = drawToCanvas(img, { width: img.naturalWidth, height: img.naturalHeight, fit: 'stretch' });
        const fraction = alphaFraction(canvas);
        if (fraction < spec.post.minAlphaFraction) {
          return `layer kept too little transparency (${Math.round(fraction * 100)}% transparent)`;
        }
        // A layer can pass the global transparency bar and still carry a painted sky —
        // the strip contract is a mostly-empty top band, so gate on that too.
        const topBand = topBandOpaqueFraction(canvas);
        if (topBand > 0.35) {
          return `layer kept a painted sky (${Math.round(topBand * 100)}% of the top band opaque)`;
        }
        // Enclosed pale pockets survive both checks above (below the top band,
        // opaque, un-floodable) — the shipped-white-patches failure mode.
        const bright = brightResidueFraction(canvas, { minChannel: Math.round(225 * (spec.post.darken ?? 1)) });
        return bright > 0.06
          ? `layer kept large pale patches (${Math.round(bright * 100)}% near-white)`
          : null;
      };
      const attemptOnce = async (attemptSeed, attemptPrompt) => {
        assetStage='request';
        let raw;
        if(!(fastActors&&gameType==='shooter')&&nativeActorBaseProvider({nativeRunner,pixelAvailable:pixelState.active(),slot})==='pixellab'){
          try{raw=await createPixelSprite({description:pixelActorDescription(actorSubjects[slot]||(slot==='player'?playerSubject:'')||prompt,gameType==='shooter'?'topdown':'side'),view:gameType==='shooter'?'topdown':'side',...pixelOptions});}
          catch(error){if(!switchOnCreditRefusal(error))throw error;}
        }
        // Native actors are independent of the scenery image. If the provider
        // refuses credit and the anchored fallback is needed, wait for the real world.
        const materialOnly=anchorEnabled&&slot==='floor'&&gameType!=='shooter';
        const isolatedMotionActor=anchorEnabled&&fastActors&&!nativeRunner&&['player','enemy','boss'].includes(slot);
        if(!raw&&slot!=='background_far'&&!isolatedMotionActor&&pendingWorldReference)await pendingWorldReference;
        if(runState.skipError)throw runState.skipError;
        let refImage = anchorEnabled ? (slot === 'background_far' ? legacyImage : materialOnly||isolatedMotionActor?null:worldReference) : null;
        let sourceInstruction='';
        const source=libraryReferences[slot];
        if(anchorEnabled&&slot!=='background_far'){
          const refs=refImage?[refImage]:[];
          if(slot==='loot_chest_open'&&preloadedImages.loot_chest){const closed=compactReference(preloadedImages.loot_chest);if(closed){refs.push(closed);sourceInstruction+=' Image '+refs.length+' is the exact closed chest. Open its lid, preserve materials, shape, lock, palette and anchor.';}}
          if(source?.dataUrl&&!materialOnly){refs.push(source.dataUrl);sourceInstruction+=' Image '+refs.length+' is a licensed source-library shape reference. Redraw it into the requested premium visual direction and camera; do not copy its old flat finish, background or cast shadow.';}
          if(refs.length)refImage=refs.length===1?refs[0]:refs;
        }
        const anchoredPrompt = anchorEnabled ? attemptPrompt + ' ' + (materialOnly?'Render only the specified terrain material, using the text art direction. No scenery image reference, no figure, horizon, or repeated landscape.':isolatedMotionActor?'Use the described art style and palette. Create a single isolated game actor without any scenery reference or attached environment. '+(gameType==='shooter'?'Use the exact overhead camera, pointing east.':'Use a fixed side camera facing right, not a front portrait or three-quarter camera.'):referenceInstruction(slot,!!legacyImage,composition,artFamily)) + (slot==='platform'?' This is a standalone elevated solid ledge with its own readable top and side face. Never compress or crop a scenery image.':slot==='obstacle'?' One isolated tangible obstacle, not a cropped or framed scene, landscape or texture swatch.':'') + sourceInstruction + (['player','enemy','boss',...QUEST_LOOT_SLOTS,...CHEST_SLOTS,'obstacle'].includes(slot)?' The empty background is the specified uniform key color, not a checkerboard, transparency preview, speckle pattern, halo or card.':'') : attemptPrompt;
        if(!raw)raw=await generateSlotImage(slot, anchoredPrompt, attemptSeed, report, maxAttemptsPerProvider, runState, onAttempt, refImage, genSpec);
        if(runState.skipError)throw runState.skipError;
        if (slot === 'background_far' && refImage) legacyReferenceUsed=true;
        noteSlotProgress(slot, 0.8);
        assetStage='postprocess';
        // The prompt is the single source of truth for which backdrop was asked for —
        // keying itself is color-agnostic, but residue checks and despill need it.
        const chroma = chromaFromPrompt(attemptPrompt);
        let img = await postProcessAsset(raw.dataUrl, raw.provider==='pixellab'?{...spec,canvas:{width:128,height:128},post:{...spec.post,fit:'contain-alpha',keying:false,outline:false,trimBorder:false}}:spec, { chroma:raw.provider==='pixellab'?null:chroma });
        // The same raw image can survive over-aggressive border trimming. Re-run
        // only local processing, not the paid generation. Preserve the flat/seam gate.
        if(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&slot==='floor'&&img.pmTile?.flat&&spec.post.trimBorder){
          const untrimmed=await postProcessAsset(raw.dataUrl,{...spec,post:{...spec.post,trimBorder:false}},{chroma});
          if(untrimmed.pmTile&&!untrimmed.pmTile.flat)img=untrimmed;
        }
        if (img.pmEdgeBars) report(`[QA] ${slot}: removed ${img.pmEdgeBars} stray divider line(s) beside the sprite.`);
        if (img.pmTile) {
          // Repeating tiles (Arena Kit): the seam measurement is free and always logged.
          const t = img.pmTile;
          report(`[QA] ${slot}: tile seam ${t.before.toFixed(1)} → ${t.after.toFixed(1)}${t.blended ? ' (cross-blended)' : ''}${t.after > 1.8 ? ' — still visible' : ''}`);
          // A dead-uniform tile carries no art: dropping it (no retry, no extra call) lets
          // the game draw its palette-aware built-in instead.
          if (t.flat) throw new Error('generated tile is flat (no detail to show)');
        }
        assetStage='quality';
        if(raw.provider!=='pixellab')img = await enforceKeyQuality(slot, spec, raw, img, chroma);
        const { img: finalImg, outcome } = await applyQualityAssurance(slot, spec, raw, img, attemptPrompt);
        if (spec.qa?.clean) {
          recordLayerAttempt({
            slot,
            rawDataUrl: raw.dataUrl,
            finalDataUrl: finalImg.src,
            measurements: measureLayerImage(finalImg, spec)
          });
        }
        return { raw, finalImg, outcome, libraryReferenceApplied:!!(raw.provider!=='pixellab'&&anchorEnabled&&slot!=='background_far'&&!materialOnly&&source?.dataUrl) };
      };

      // Vision verdict "not cutout shapes" (vignette panels) is as disqualifying for a
      // layer as failed keying — both feed the same retry-then-drop ladder.
      const layerIssue = (res) => (spec.qa?.cover ? null : checkTransparency(res.finalImg)) ||
        res.outcome.coverIssue ||
        (spec.optional && res.outcome.qa?.cutoutShapes === false
          ? 'layer is picture panels, not cutout shapes (vision QA)'
          : null);

      let result = await attemptOnce(seed, prompt);
      let sourceRedrawn=false;
      // Character sprites that are still a filled rectangle after keying + the
      // card pass are sitting on their backdrop (2026-08-21). One re-roll with an
      // explicit card ban — even in cost mode, because the sheet is an EDIT of
      // this sprite and would copy the box into every frame. If the second roll
      // is boxed too, ship it with a visible log rather than failing the run to
      // static theme art.
      const isBoxed = (res) => {
        if ((!spec.qa?.facing && slot!=='collectible') || !spec.post?.keying) return false;
        const image = res.finalImg;
        if (image.pmBoxed) return true; // judged before the edge chain, inside postProcessAsset
        const canvas = drawToCanvas(image, { width: image.naturalWidth, height: image.naturalHeight, fit: 'stretch' });
        return isBoxedSprite(canvas);
      };
      if(result.raw.provider==='pixellab'&&isBoxed(result))throw Object.assign(Error('PixelLab sprite contains a background card.'),{kind:'asset-processing',slot});
      if (isBoxed(result)) {
        report(`[ASSETS] ${slot} is still boxed on its backdrop after keying — re-rolling once...`);
        const noCardPrompt = prompt + '. The backdrop color touches the subject\'s outline directly on every side: ' +
          'there is NO card, panel, frame, box, label or white rectangle behind or around the subject';
        try {
          sourceRedrawn=true;
          const retry = await attemptOnce(seed + 11, noCardPrompt);
          if (!isBoxed(retry)) result = retry;
          else if (anchorEnabled) throw new Error('Premium sprite still contains a background card: '+slot);
          else report(`[ASSETS] ${slot} re-roll is boxed too — keeping it (check the backdrop prompt)`);
        } catch (err) {
          if (err.cancelled || anchorEnabled) throw err;
          console.warn(`[AssetPipeline] boxed re-roll failed for "${slot}", keeping first:`, err.message);
        }
      }
      // Repair a successfully delivered but visually defective source at most
      // once, before spending on motion. Never retry provider refusals.
      const sourceRepairIssue=result.outcome.sideOrientationIssue||result.outcome.topdownOrientationIssue;
      if(!sourceRedrawn&&fastActors&&(!nativeRunner||!pixelState.active())&&['invalid-orientation','identity-or-isolation'].includes(sourceRepairIssue)){
        ensureActive();
        const camera=gameType==='shooter'?'Use the exact overhead camera, pointing right.':'Use the exact side profile facing right, head upright.';
        const correction=sourceRepairIssue==='identity-or-isolation'?'Draw exactly one complete movable character. Its silhouette must be separated from the solid key-color background by generous empty margins on ALL sides. No ground, plinth, scene, backdrop card, shadow, other character or detached object. Preserve the requested appearance and attached equipment.':'Correct the camera; no front or rear view, no portrait, no tilted or ambiguous perspective.';
        report('[MOTION] '+slot+': source repair '+sourceRepairIssue+' before animation');
        result=await attemptOnce(seed+13,prompt+' '+camera+' '+correction);
      }
      if(result.outcome.sideOrientationIssue||result.outcome.topdownOrientationIssue){
        const issue=result.outcome.sideOrientationIssue||result.outcome.topdownOrientationIssue;
        throw Object.assign(Error('Source actor failed orientation or isolation: '+issue),{kind:'animation-quality',slot:slot+'_motion',motionStage:'vision-review',motionIssue:issue});
      }
      let qualityIssue = layerIssue(result);
      if (qualityIssue && spec.optional && !['background_mid','background_near'].includes(slot)) {
        report(`[ASSETS] Retrying ${slot} (${qualityIssue})...`);
        // Harsher variant: the model painted a full scene — demand cutouts explicitly
        const strictPrompt = spec.qa?.cover
          ? prompt + ', IMPORTANT: a macro photograph of the surface material only; nothing but the flat ' +
            'material fills the frame, with no object, no edge, no border and no perspective anywhere'
          : prompt +
          ', IMPORTANT: only flat solid silhouette cutout shapes on an empty pure white background, ' +
          'like paper cutouts, at least the upper half of the image must be completely blank white, ' +
          'absolutely no rectangular panels, no framed pictures, no scenery patches';
        result = await attemptOnce(seed + 7, strictPrompt);
        qualityIssue = layerIssue(result);
      }
      if (qualityIssue) throw new Error(qualityIssue);

      preloadedImages[slot] = result.finalImg;
      meta[slot] = {
        provider: result.raw.provider,
        ...(result.raw.upstreamProvider?{upstreamProvider:result.raw.upstreamProvider}:{}),
        ...(result.raw.fromCheckpoint?{fromCheckpoint:true}:{}),
        attempts: result.raw.attempts,
        promptUsed: prompt,
        ...(result.libraryReferenceApplied?{libraryReferenceApplied:true}:{}),
        ...(result.raw.model ? { model: result.raw.model } : {}),
        ...result.outcome
      };
      delete slotFraction[slot];
      doneCount++;
      report(`[ASSETS] Ready: ${slot} via ${result.raw.provider} (${doneCount}/${slots.length})`);
    } catch (err) {
      // A cancelled run rejects outright — never "drop optional and continue".
      if (err.cancelled) {
        fatal = true;
        throw err;
      }
      if (generationFailureCause(err)?.kind==='safety'||stopsImageRun(generationFailureCause(err))) { fatal=true; throw err; }
      if (spec.optional) {
        // Optional layers degrade gracefully — the game filters missing textures
        console.warn(`[AssetPipeline] Dropping optional slot "${slot}": ${err.message}`);
        meta[slot] = { dropped: true, reason: err.message };
        delete slotFraction[slot];
        doneCount++;
        report(`[ASSETS] Skipped optional layer ${slot} (${doneCount}/${slots.length})`);
        return;
      }
      if(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&assetStage!=='request'&&!generationFailureCause(err)?.kind){
        fatal=true;
        throw Object.assign(new Error('Artwork '+slot+' failed during '+assetStage),{kind:'asset-processing',slot,cause:err});
      }
      const message = `[Asset Pipeline Error] Failed to generate "${slot}".\n• Prompt: "${prompt}"\n• Reason: ${err.message}`;
      console.error(message);
      fatal = true;
      throw new Error(message, { cause: err });
    }
  };

  // Combined-props call (PM_GRID_PROPS): ONE image call delivers all grid member
  // slots; each cell is sliced raw and pushed through that slot's normal
  // single-slot chain (postProcessAsset → enforceKeyQuality → QA) so every
  // existing quality gate runs unchanged. Any cell that fails — or the whole
  // call — falls back to the slot's normal individual path: worst case is
  // today's behavior plus one wasted lite call.
  const runPropsGrid = async (plan) => {
    const members = plan.cellSlots;
    const gridReferenceSlots=new Set();
    const fallbackSlots = (list) => {
      for (const s of list) {
        if (SLOT_SPECS[s].optional) queue.push(s); // keeps the retry-then-drop tail position
        else queue.unshift(s);                     // required slots go first
      }
    };
    if (cancelToken?.cancelled) throw cancelledError();
    report(`[ASSETS] Generating ${members.length} props in one combined call...`);
    const onAttempt = attemptTicker('props_grid');
    members.forEach((s) => noteSlotProgress(s, 0.25));
    let raw;
    try {
      const gridRefs=worldReference?[worldReference]:[];
      let gridPrompt=worldReference?plan.prompt+' '+referenceInstruction('props_grid',false,composition,artFamily):plan.prompt;
      for(const slot of members){const ref=libraryReferences[slot];if(ref?.dataUrl&&gridRefs.length<3){gridRefs.push(ref.dataUrl);gridPrompt+=' Image '+gridRefs.length+' is the source shape reference only for the '+slot+' cell. Redraw it in the requested style and palette.';gridReferenceSlots.add(slot);}}
      raw = await generateSlotImage('props_grid', gridPrompt, seed, report,
        maxAttemptsPerProvider, runState, onAttempt, gridRefs.length>1?gridRefs:gridRefs[0]||null,
        { gen: { aspectRatio: plan.layout.aspectRatio, model: PROPS_GRID_SPEC.gen.model } });
    } catch (err) {
      if (err.cancelled || generationFailureCause(err)?.kind==='safety' || stopsImageRun(generationFailureCause(err))) { fatal = true; throw err; }
      console.warn(`[AssetPipeline] Combined props call failed (${err.message}) — falling back to individual slots.`);
      delete slotFraction['props_grid'];
      fallbackSlots(members);
      return;
    }
    if(runState.skipError)throw runState.skipError;
    members.forEach((s) => noteSlotProgress(s, 0.6));
    let cellUrls = null;
    try {
      cellUrls = await sliceRawGrid(raw.dataUrl, { ...plan.layout, chroma: chromaFromPrompt(plan.prompt) });
    } catch (err) {
      console.warn(`[AssetPipeline] Grid slicing failed (${err.message}) — falling back to individual slots.`);
    }
    if (!cellUrls) {
      delete slotFraction['props_grid'];
      fallbackSlots(members);
      return;
    }
    const chroma = chromaFromPrompt(plan.prompt);
    for (let i = 0; i < members.length; i++) {
      const slot = members[i];
      const spec = SLOT_SPECS[slot];
      const cellUrl = cellUrls[i];
      try {
        if (!cellUrl) throw new Error('grid cut produced a degenerate cell');
        let img = await postProcessAsset(cellUrl, spec, { chroma });
        if (img.pmEdgeBars) report(`[QA] ${slot}: removed ${img.pmEdgeBars} stray divider line(s) beside the sprite.`);
        img = await enforceKeyQuality(slot, spec, { dataUrl: cellUrl }, img, chroma);
        // Deterministic acceptance: the processed cell must contain real art. Keying
        // quality is enforceKeyQuality's job (same as the individual path); this
        // gate only catches empty/sliver cells the model or the cuts produced.
        const canvas = drawToCanvas(img, { width: img.naturalWidth, height: img.naturalHeight, fit: 'stretch' });
        const bounds = contentBoundsOf(canvas, { alphaMin: 16 });
        if (!bounds ||
            (bounds.maxX - bounds.minX + 1) < canvas.width * 0.1 ||
            (bounds.maxY - bounds.minY + 1) < canvas.height * 0.1) {
          throw new Error('grid cell had no usable content');
        }
        // A divider fused to the sprite (a white bar along one side) cannot be cut
        // off safely — redraw this prop on its own instead of shipping the bar.
        if (spec.post.edgeBars && hasEdgeBar(canvas)) throw new Error('a divider line is fused to the sprite');
        // A pickup is a compact object: a cell whose content is a long strip or a
        // sliver of a neighbour (a cell swap, a cut through the wrong gutter) goes
        // to the individual call instead of shipping as a "coin".
        if (slot === 'collectible') {
          const aspect = (bounds.maxX - bounds.minX + 1) / (bounds.maxY - bounds.minY + 1);
          if (aspect < 0.5 || aspect > 2) throw new Error(`collectible cell has an implausible shape (aspect ${aspect.toFixed(2)})`);
        }
        let outcome = { qa: null, mirrored: false, facingVerified: false };
        if (spec.qa) {
          const reviewed = await applyQualityAssurance(slot, spec, { dataUrl: cellUrl }, img, plan.prompt);
          img = reviewed.img;
          outcome = reviewed.outcome;
        }
        preloadedImages[slot] = img;
        meta[slot] = {
          provider: raw.provider,
          ...(raw.upstreamProvider?{upstreamProvider:raw.upstreamProvider}:{}),
          ...(raw.fromCheckpoint?{fromCheckpoint:true}:{}),
          attempts: raw.attempts,
          promptUsed: plan.prompt,
          ...(raw.model ? { model: raw.model } : {}),
          via: 'props_grid',
          ...(gridReferenceSlots.has(slot)?{libraryReferenceApplied:true}:{}),
          ...outcome
        };
        delete slotFraction[slot];
        doneCount++;
        report(`[ASSETS] Ready: ${slot} via combined props call (${doneCount}/${slots.length})`);
      } catch (err) {
        if (err.cancelled || generationFailureCause(err)?.kind==='safety' || stopsImageRun(generationFailureCause(err))) { fatal = true; throw err; }
        console.warn(`[AssetPipeline] Grid cell for "${slot}" rejected (${err.message}) — individual fallback.`);
        fallbackSlots([slot]);
      }
    }
    delete slotFraction['props_grid'];
  };

  const ensureActive=()=>{if(cancelToken?.cancelled)throw cancelledError();if(runState.skipError)throw runState.skipError;if(fatal)throw Object.assign(Error('Artwork run stopped'),{kind:'asset-processing'});};
  // A scoped checkpoint is consulted before the static sprite request, so
  // a completed, accepted motion atlas can survive later scene failures.
  const runnerCheckpoint=async slot=>{
    if(!nativeRunner||slot!=='player'||!admission||admission.authorization===undefined)return null;
    const identity=rigOptions(slot).subject;
    const payload=identity?.trim()?['verified-native-runner-isolated-actor-v2',ART_REV,gameType,artFamily,slot,pixelActorDescription(identity,'side'),runState.modelOverrides.player||null]:null;
    if(!payload)return null;
    const context=await recoveryContext(admission.authorization,admission,true);
    return context?{context,payload}:null;
  };
  const recoverRunnerAtlas=async slot=>{
    if(preloadedImages[slot])return false;
    const checkpoint=await runnerCheckpoint(slot);
    if(!checkpoint)return false;
    const saved=await readRecovery(checkpoint.context,checkpoint.payload);
    if(!saved)return false;
    try{
      const image=await loadImage(saved.dataUrl,{timeoutMs:10000});
      if(!verifiedRunnerCheckpoint(saved,image,ART_REV))return false;
      const cells=sliceSheetFrames(image,saved.meta.frames);
      const run=cells.slice(0,saved.meta.frames.runFrameCount);
      if(cells.some(cell=>!contentBoundsOf(cell,{alphaMin:16}))||!motionEvidence(run.map((cell,i)=>1-maskIoU(cell,run[(i+1)%run.length]))).pass)return false;
      ensureActive();
      preloadedImages[slot]=image;
      meta[slot]={...saved.meta,source:'cache',fromCheckpoint:true,motionAttempts:0,motionElapsedMs:0};
      doneCount+=scheduledSlots.filter(s=>s===slot||s==='player_sheet').length;
      gemini.recordExternalCall({kind:'recovered',label:'verified-runner-atlas',model:'animate-with-text-v3',estUsd:0});
      report('[CACHE] Exact verified Runner animation reused; no new sprite or motion requests.');
      return true;
    }catch(error){if(error?.cancelled||fatal)throw error;return false;}
  };
  const runFastActorAtlas=async slot=>{
    if(reusableVerifiedAtlas(meta[slot],gameType,slot,preloadedImages[slot]))return;
    ensureActive();
    // Already verified compatible atlases are complete assets, not static references.
    if(reusableVerifiedAtlas(meta[slot],gameType,slot,preloadedImages[slot])){
      if(slot==='player'&&slots.includes('player_sheet'))doneCount++;
      if(pendingActionMotion.delete(slot))doneCount++;
      report('[CACHE] '+slot+': existing verified animation atlas retained.');return;
    }
    // Defensive guard for callers with a sheet-only queue.
    const direct=directRigSlots.has(slot);
    if(!direct&&!preloadedImages[slot])await runSlot(slot);
    ensureActive();
    const plan=fastActorPlan(gameType,slot),base=preloadedImages[slot],old=meta[slot]||{};
    const fail=(message,stage='motion-contract',issue=null)=>Object.assign(Error(message),{kind:'animation-quality',slot:slot+'_motion',motionStage:stage,motionIssue:issue});
    if(!plan||(!direct&&!base))throw fail('Missing actor reference');
    if(plan.overhead&&old.topdownIssue)throw fail('Actor reference does not match overhead camera');
    let source=old.frames&&base?sliceSheetFrames(base,old.frames)[old.frames.idleFrameIndex??0]:base;
    if(!direct&&!source)throw fail('Missing actor idle reference');
    if(!nativeRunner&&!plan.overhead&&old.sideOrientationVerified!==true){
      // Cached/static source images must satisfy the same perspective contract.
      const image=drawToCanvas(source,{width:source.naturalWidth||source.width,height:source.naturalHeight||source.height,fit:'stretch'});
      const baseReview=await reviewSprite(image.toDataURL('image/png'),{kind:'side-actor',label:'qa:'+slot+'_source',admission,nativeMatte:true});
      const sourceIssue=sideActorReviewIssue(baseReview);
      if(sourceIssue)throw fail('Source actor camera or isolation unverified','vision-review',sourceIssue);
      if(baseReview.sideOrientation==='left')source=await mirrorImage(source);
    }
    if(plan.overhead&&old.topdownOrientationVerified!==true){
      const image=drawToCanvas(source,{width:source.naturalWidth||source.width,height:source.naturalHeight||source.height,fit:'stretch'});
      const baseReview=await reviewSprite(image.toDataURL('image/png'),{kind:'topdown',label:'qa:'+slot+'_source',admission,nativeMatte:true});
      const issue=overheadActorReviewIssue(baseReview);if(issue)throw fail('Source overhead camera or isolation unverified','vision-review',issue);
      const turns=QUARTERS_TO_RIGHT[baseReview.facing];if(turns)source=await rotateImageQuarter(source,turns);
    }
    const chroma=chromaFromPrompt(finalPrompts[slot])||'magenta';
    const frames=plan.frames;
    const spec={canvas:plan.canvas,frames,post:{fit:'stretch',keying:'flood',outline:false,pocketClean:true}};
    const nativeRun=nativeRunner&&slot==='player'&&pixelState.active();
    const nativeAction=nativeQuest&&!direct&&pixelState.active();
    const native=nativeRun||nativeAction;
    // Decide the strategy from the request and source BEFORE any motion call.
    // Never switch providers or animation routes after a provider refusal.
    const route=nativeAction?'native-quest-clips-v1':fastActorMotionRoute(rigOptions(slot),{native:nativeRun});
    const localRig=route==='source-rig-v1';
    report('[FAST] '+slot+': '+route);
    const t0=performance.now();
    let raw,processed,transforms,review;
    const actorSubject=rigOptions(slot).subject;
    const groups=splitActorMotionPlan(plan,{subject:actorSubject});
    const allowInternal=!native&&acceptsInternalMotion(actorSubject);
    const difference=(a,b)=>{
      const silhouette=1-maskIoU(a,b);
      if(!allowInternal||a.width!==b.width||a.height!==b.height||silhouette>=.08)return silhouette;
      const data=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      return Math.max(silhouette,internalMotionEvidence(data(a),data(b)));
    };
    const moving=clip=>motionEvidence(clip.map((cell,i)=>difference(cell,clip[(i+1)%clip.length]))).pass;
    const validMotion=(cells,f)=>cells.length===f.cols*f.rows&&cells.every(c=>!!contentBoundsOf(c,{alphaMin:16}))&&moving(cells.slice(0,f.runFrameCount))&&(gameType==='runner'||(moving(f.clips.attack.map(i=>cells[i]))&&difference(cells[f.clips.hurt[0]],cells[f.clips.hurt[1]])>=.035));
    const markReady=()=>{if(slot==='player'&&slots.includes('player_sheet'))doneCount++;if(pendingActionMotion.delete(slot))doneCount++;};
    let atlasCheckpoint=null;
    if(!nativeRun&&admission&&admission.authorization!==undefined&&source){
      try{
        const sourceData=drawToCanvas(source,{width:source.naturalWidth||source.width,height:source.naturalHeight||source.height,fit:'stretch'}).toDataURL('image/png');
        const payload=fastActorCheckpointKey({revision:ART_REV,mode:gameType,family:artFamily,role:slot,route,subject:actorSubject,source:sourceData,model:runState.modelOverrides[slot]||null});
        const context=payload&&await recoveryContext(admission.authorization,admission,true);
        if(context){atlasCheckpoint={context,payload};const saved=await readRecovery(context,payload);if(saved){const image=await loadImage(saved.dataUrl,{timeoutMs:10000});if(verifiedFastActorCheckpoint(saved,image,{revision:ART_REV,mode:gameType,role:slot,route})&&validMotion(sliceSheetFrames(image,saved.meta.frames),saved.meta.frames)){ensureActive();preloadedImages[slot]=image;meta[slot]={...saved.meta,source:'cache',fromCheckpoint:true,motionAttempts:0,motionElapsedMs:0};markReady();gemini.recordExternalCall({kind:'recovered',label:'verified-fast-actor-atlas',model:saved.meta.model,estUsd:0});report('[CACHE] Exact verified '+slot+' atlas recovered.');return;}}}
      }catch(error){if(error?.cancelled||fatal||runState.skipError)throw error;}
    }
    const motionQualityWarnings=[];
    const reviewGroup=async(cells,groupPlan,label,requestedActor=null)=>{
      ensureActive();
      const allowMinorActionDeviation=!native;
      const verdict=await reviewFastActorAtlas(cells,source,groupPlan,{admission,label,requestedActor,allowMinorActionDeviation});
      ensureActive();
      const issue=actorReviewIssue(verdict,groupPlan,!!requestedActor,{allowMinorActionDeviation});
      if(issue)throw fail('Actor vision review: '+issue,'vision-review',issue);
      const orientation=atlasOrientationPlan(verdict,groupPlan,{allowMinorActionDeviation});
      if(!orientation)throw fail('Actor orientation could not be verified','vision-review','invalid-orientation');
      if(minorActionDeviationAllowed(verdict,allowMinorActionDeviation))motionQualityWarnings.push('cosmetic-action-deviation');
      return {orientation,verdict};
    };
    if(nativeAction){
      const clipPlan=nativeQuestClipPlan(slot);
      if(!clipPlan)throw fail('Missing native Action Quest clip plan');
      const delivered=await runClipBatch(clipPlan.map(({motion,frameCount})=>({name:motion,run:()=>animatePixelClip(source,{...pixelOptions,motion,frameCount,onProgress:text=>report('[MOTION] '+slot+': '+text)})})),{cancelled:pixelOptions.isCancelled,onBatch:names=>report('[MOTION] '+slot+': '+names.join(' + '))});
      ensureActive();
      const cells=nativeQuestAtlas(slot,Object.fromEntries(clipPlan.map(({motion},i)=>[motion,delivered[i]])),prepareHeroFrame(source));
      if(!cells||cells.some(cell=>cell.pmBoxed||!contentBoundsOf(cell,{alphaMin:16})))throw fail('Incomplete native Action Quest clips','motion-contract');
      processed={cells};
      raw={provider:'pixellab',upstreamProvider:'pixellab',model:'animate-with-text-v3',attempts:clipPlan.length};
      const verified=await reviewGroup(cells,plan,'qa:'+slot+'_motion',actorSubject);
      transforms=verified.orientation;review=verified.verdict;
    }else if(nativeRun){
      const [run,jump]=await runClipBatch([
        {name:'run',run:()=>animatePixelClip(source,{...pixelOptions,motion:'run',frameCount:8,onProgress:text=>report('[FAST] player: '+text)})},
        {name:'jump',run:()=>animatePixelClip(source,{...pixelOptions,motion:'jump',frameCount:4,onProgress:text=>report('[FAST] player: '+text)})}
      ],{cancelled:pixelOptions.isCancelled,onBatch:names=>report('[MOTION] player: '+names.join(' + '))});
      ensureActive();
      const cells=nativeRunnerAtlas(run,jump,prepareHeroFrame(source),frames.runFrameCount);
      if(!cells||cells.some(cell=>cell.pmBoxed||!contentBoundsOf(cell,{alphaMin:16})))throw fail('Incomplete native run or jump animation','motion-contract');
      processed={cells};
      raw={provider:'pixellab',upstreamProvider:'pixellab',model:'animate-with-text-v3',attempts:2};
      const verified=await reviewGroup(cells,plan,'qa:'+slot+'_motion',actorSubject);
      transforms=verified.orientation;review=verified.verdict;
    }else if(localRig){
      if(!groups||!source)throw fail('Missing source for articulated animation');
      const ref=document.createElement('canvas');ref.width=384;ref.height=384;const ctx=ref.getContext('2d');ctx.fillStyle=chroma==='green'?'#00ff00':'#ff00ff';ctx.fillRect(0,0,384,384);ctx.imageSmoothingEnabled=artFamily!=='retro';const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height,k=Math.min(300/w,300/h);ctx.drawImage(source,(384-w*k)/2,(384-h*k)/2,w*k,h*k);
      const prompt=gridRigPrompt(chroma)+' Image 2 is a geometry-only construction guide: match its six separate component positions and relative proportions, but use only the character identity and visual style of Image 1. '+qualityStyle(artFamily);
      raw=await generateSlotImage(slot+'_motion',prompt,seed,report,1,runState,()=>{},[ref.toDataURL('image/png'),drawRigConstructionGuide(chroma).toDataURL('image/png')],{gen:{aspectRatio:RIG_GRID.aspectRatio,model:GEMINI_SLOT_MODEL,imageSize:'1K'}});
      ensureActive();
      const extracted=await extractRigArtwork(raw.dataUrl,{chroma});
      const issue=extracted.issue||guidedRigGeometry(extracted.parts);
      if(issue)throw fail('Articulated component rejected: '+issue,'rig-parts');
      const poses=localRigPoses(gameType,plan);
      if(!rigPoseContract(poses,plan))throw fail('Invalid local rig pose table','rig-poses');
      const cells=renderLocalRigPoses(extracted.parts,poses,{pixelated:artFamily==='retro'});
      if(cells.length!==frames.cols*frames.rows||cells.some(c=>!contentBoundsOf(c,{alphaMin:16})))throw fail('Incomplete rendered rig','rig-render');
      transforms=[];
      const reviewPoses=rigReviewPoses(plan);
      if(!reviewPoses)throw fail('Invalid rig review pose table','rig-poses');
      for(const g of groups){const groupPlan={...plan,frames:{cols:g.cols,rows:g.rows},poses:reviewPoses.slice(g.start,g.start+g.cols*g.rows).map((pose,j)=>'Cell '+(j+1)+': '+pose).join('. ')};const verified=await reviewGroup(cells.slice(g.start,g.start+g.cols*g.rows),groupPlan,'qa:'+slot+'_motion',null);transforms.push(...verified.orientation);}
      processed={cells};
    }else{
      if(!groups||!source)throw fail('Missing motion group plan or actor reference');
      // The old 128px nearest-neighbour PixelLab reference discarded detail
      // from Illustrated/Cinematic. Use a correctly keyed 384px reference.
      const ref=document.createElement('canvas');ref.width=384;ref.height=384;
      const ctx=ref.getContext('2d');ctx.fillStyle=chroma==='green'?'#00ff00':'#ff00ff';ctx.fillRect(0,0,384,384);ctx.imageSmoothingEnabled=artFamily!=='retro';
      const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height,k=Math.min(300/w,300/h);
      ctx.drawImage(source,(384-w*k)/2,(384-h*k)/2,w*k,h*k);
      const reference=ref.toDataURL('image/png'),parts=[],orientations=[];
      let attempts=0,repaired=false;
      for(const [i,g] of groups.entries()){
        ensureActive();
        const poses=g.poses.map((pose,j)=>'Cell '+(j+1)+': '+pose).join('. ')+'.';
        const groupPlan={...plan,frames:{cols:g.cols,rows:g.rows},poses};
        const groupSpec={canvas:g.canvas,frames:groupPlan.frames,post:spec.post};
        const prompt='Create a sprite sheet from Image 1. Exactly '+g.cols+' columns and '+g.rows+' rows, '+g.poses.length+' evenly sized square cells, one complete isolated actor in every cell, left to right then top to bottom. '+poses+' Preserve the exact source identity, outfit, equipment, colors, silhouette and visual detail. '+qualityStyle(artFamily)+' '+(plan.overhead?'Orthographic camera directly overhead, facing right (east); do not show side-view bodies.':'Orthographic side profile facing right, head above feet.')+' Keep every pose inside the center 75 percent of its cell, generous empty gutters, identical actor scale, no ground, shadow, scenery, lettering, lines, or duplicate actors. '+BG_CLAUSE(chroma)+'.';
        const label=slot+'_motion';
        const generate=async(extra='')=>{
          const result=await generateSlotImage(label,prompt+extra,seed,report,1,runState,()=>{},reference,{gen:{aspectRatio:g.aspectRatio,model:GEMINI_SLOT_MODEL,imageSize:'1K'}});
          attempts+=result.attempts;raw=result;ensureActive();
          return processSheet(result.dataUrl,groupSpec,{chroma,inset:1});
        };
        const usable=x=>x?.cells?.length===g.cols*g.rows&&x.cells.every(c=>c&&!c.pmBoxed&&contentBoundsOf(c,{alphaMin:16}));
        const inspect=async(group)=>{
          if(!usable(group))throw fail('Incomplete '+slot+' motion group '+(i+1),'motion-contract','incomplete-group');
          return reviewGroup(group.cells,groupPlan,'qa:'+slot+'_motion',null);
        };
        let group=await generate(),verified;
        try{verified=await inspect(group);}
        catch(error){
          // A paid request that was refused never enters the repair path.
          // An explicit successful but defective image can be redrawn once.
          const instruction=error?.kind==='animation-quality'&&motionRepairInstruction(error.motionIssue);
          if(repaired||!instruction)throw error;
          ensureActive();repaired=true;
          report('[MOTION] '+slot+': repairing group '+(i+1)+' ('+error.motionIssue+')');
          group=await generate(' CORRECTION: '+instruction);
          verified=await inspect(group);
        }
        parts.push(group.cells);orientations.push(...verified.orientation);
      }
      const merged=mergeActorMotionGroups(groups,parts,plan);
      if(!merged||orientations.length!==merged.length)throw fail('Incomplete merged actor atlas');
      processed={cells:merged};transforms=orientations;
      raw={...raw,attempts};
    }
    const cells=await Promise.all(processed.cells.map(async(cell,i)=>{
      const transform=transforms[i];if(!transform)return cell;
      const image=transform==='mirror'?await mirrorImage(cell):await rotateImageQuarter(cell,transform);
      return drawToCanvas(image,{width:cell.width,height:cell.height,fit:'contain-alpha'});
    }));
    ensureActive();
    const sheet=await finalizeSheetFrames(cells,spec,{framesMeta:frames,anchor:plan.overhead?'center':'feet',pixelated:artFamily==='retro'});
    if(!sheet)throw fail('Missing actor atlas');
    const checked=await inspectVisualSlot(sheet.img,{slot,frames:sheet.frames,direction:{family:artFamily,view:plan.overhead?'topdown':'side'},chroma:native?null:chroma});
    const finalCells=sliceSheetFrames(checked.image,sheet.frames);
    const run=finalCells.slice(0,frames.runFrameCount);
    const f=sheet.frames;
    if(checked.report.status==='invalid'||!validQuestAnimation(f,frames.runFrameCount)||!validMotion(finalCells,f))throw fail('Movement atlas failed pixel-level motion check','pixel-motion','pixel-motion');
    ensureActive();
    preloadedImages[slot]=checked.image;
    meta[slot]={...old,provider:raw.provider,upstreamProvider:raw.upstreamProvider,model:raw.model,frames:f,sheet:true,animSource:native?'pixellab':localRig?'local-rig':'gemini',baseProvider:old.provider,baseModel:old.model,promptUsed:old.promptUsed||finalPrompts[slot],orientationVerified:true,facingVerified:true,motionVerified:true,requestedActorVerified:native&&review?.matchesRequestedActor===true,actionMotionVerified:gameType!=='runner',motionAttempts:raw.attempts,motionRoute:route,motionQualityWarnings:[...new Set(motionQualityWarnings)],motionView:plan.overhead?'topdown':'side',motionElapsedMs:Math.round(performance.now()-t0),orientationCorrections:transforms.filter(Boolean).length,visualQuality:checked.report};
    delete meta[slot].animationFailed;
    if(nativeRun){
      const checkpoint=await runnerCheckpoint(slot);
      if(checkpoint){
        try{
          const dataUrl=drawToCanvas(checked.image,{width:checked.image.naturalWidth||checked.image.width,height:checked.image.naturalHeight||checked.image.height,fit:'stretch'}).toDataURL('image/png');
          const saved={revision:ART_REV,dataUrl,meta:meta[slot]};
          if(verifiedRunnerCheckpoint(saved,checked.image,ART_REV)&&!cancelToken?.cancelled&&!fatal)await writeRecovery(checkpoint.context,checkpoint.payload,saved);
        }catch{/* optional local cache; never retry a paid request */}
      }
    }
    if(atlasCheckpoint&&!fatal&&!runState.skipError&&!cancelToken?.cancelled){try{const dataUrl=drawToCanvas(checked.image,{width:checked.image.naturalWidth||checked.image.width,height:checked.image.naturalHeight||checked.image.height,fit:'stretch'}).toDataURL('image/png');const saved={revision:ART_REV,dataUrl,meta:meta[slot]};if(verifiedFastActorCheckpoint(saved,checked.image,{revision:ART_REV,mode:gameType,role:slot,route}))await writeRecovery(atlasCheckpoint.context,atlasCheckpoint.payload,saved);}catch{/* optional cache only */}}
    if(direct&&scheduledSlots.includes(slot))doneCount++;
    markReady();
    report('[FAST] '+slot+': verified animation atlas ready');
  };

  const runActionMotion = async slot => {
      const overhead=runState.gameType==='shooter';
      if(!preloadedImages[slot])throw Object.assign(new Error('Missing '+slot+' animation reference'),{kind:'asset-processing',slot:slot+'_motion'});
      if(['cache','catalog'].includes(meta[slot]?.source)&&meta[slot]?.reuseContract&&meta[slot]?.motionVerified&&meta[slot]?.actionMotionVerified)return;
      const hero=slot==='player'&&!overhead, original=hero?meta.player.frames:null;
      if(hero&&!validQuestAnimation(original,5))throw Object.assign(new Error('Missing verified hero frames'),{kind:'animation-quality',slot:'player_motion'});
      const previous=hero?sliceSheetFrames(preloadedImages.player,original):null;
      const actorFrames=meta[slot]?.frames;
      const source=hero?previous[original.idleFrameIndex]:actorFrames?sliceSheetFrames(preloadedImages[slot],actorFrames)[actorFrames.idleFrameIndex??0]:preloadedImages[slot];
      if(!source||!(source.naturalWidth||source.width)||!(source.naturalHeight||source.height))throw Object.assign(new Error('Invalid '+slot+' animation reference'),{kind:'asset-processing',slot:slot+'_motion'});
      const chroma=chromaFromPrompt(meta[slot]?.promptUsed)||'magenta';
      const ref=document.createElement('canvas');ref.width=384;ref.height=384;
      const ctx=ref.getContext('2d');ctx.fillStyle=chroma==='green'?'#00ff00':'#ff00ff';ctx.fillRect(0,0,384,384);ctx.imageSmoothingEnabled=artFamily!=='retro';
      const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height,k=Math.min(340/w,340/h);
      ctx.drawImage(source,(384-w*k)/2,364-h*k,w*k,h*k);
      const request='Edit Image 1 into a 3 columns by 4 rows sprite sheet. EXACT same actor, outfit, equipment, colors and proportions. '+qualityStyle(artFamily)+(overhead?'. Directly overhead orthographic view, head and shoulders seen from above, facing east in ALL poses, never a side view or front view.':'. Orthographic side view facing right.')+' Twelve isolated cells with wide empty gutters. Row 1: three distinct running phases with alternating legs or species-appropriate movement. Row 2: three genuine attack phases: anticipation, firing or contact strike, recovery; use only the actor’s existing equipment. Row 3: relaxed idle, recoil from impact, recovery from impact. Row 4: three distinct slower walking phases, alternating feet. Same scale, centered body and stable anchor in every cell, no changes to identity. '+BG_CLAUSE(chroma)+'. '+GAPS_CLAUSE+'. No scenery, shadows, text, frame lines, or duplicate figures.';
      const layout={cols:3,rows:4,runFrameCount:3,idleFrameIndex:6,attackFrameIndex:4,hurtFrameIndex:7};
      const sheetSpec={canvas:{width:768,height:1024},frames:layout,post:{fit:'stretch',keying:'flood',outline:false,pocketClean:true}};
      report('[ASSETS] Animating '+slot+' movement and attack from its world sprite...');
      let raw, nativeCells;
      let nativeMotion=pixelRole(slot)&&animationRoute()==='native-clips';
      if(nativeMotion){
       try{
        const clip=(motion,frameCount=4)=>animatePixelClip(source,{...pixelOptions,motion,frameCount,onProgress:()=>{}});
        // Each action comes from a distinct actual clip. Reuse the already
        // verified run frames for the side hero, rather than paying twice.
        const phases=(cells,count)=>{
          const aligned=alignFrames(cells,{runFrameCount:cells.length,anchor:overhead?'center':'feet',pixelated:true});
          const distances=aligned.map(a=>aligned.map(b=>1-maskIoU(a,b)));
          const chosen=selectMotionPhaseIndices(distances,count);
          if(!chosen)throw Object.assign(Error('Incomplete native motion clip'),{kind:'animation-quality',slot:slot+'_motion'});
          return chosen.map(i=>cells[i]);
        };
        const plan=nativeMotionPlan(runState.gameType,slot);
        const names=plan.actionClips;
        const clips=await runClipBatch(names.map(name=>({name,run:()=>clip(name)})),{cancelled:pixelOptions.isCancelled,onBatch:batch=>report('[MOTION] '+slot+': '+batch.join(' + '))});
        const byName=Object.fromEntries(names.map((name,i)=>[name,clips[i]]));
        const running=phases(hero?previous.slice(0,original.runFrameCount).map(prepareHeroFrame):byName[plan.baseGait],3);
        const attack=phases(byName.attack,3);
        const hurt=phases(byName.hurt,2);
        const walk=running; // same delivered gait, slower walk playback
        nativeCells=[...running,...attack,prepareHeroFrame(source),...hurt,...walk];
        raw={provider:'pixellab',model:'animate-with-text-v3',attempts:names.length};
       }catch(error){if(!switchOnCreditRefusal(error))throw error;nativeMotion=false;nativeCells=null;}
      }
      if(!nativeMotion)raw=await generateSlotImage(slot+'_motion',request,seed,report,1,runState,()=>{},ref.toDataURL('image/png'),{gen:{aspectRatio:'3:4',model:GEMINI_SLOT_MODEL}});
      // A successful HTTP image response is not proof of a usable animation.
      // Preserve provider refusals, and distinguish local decoding/QA failures.
      const motionError=(message,cause)=>Object.assign(new Error(message),{kind:'animation-quality',slot:slot+'_motion',...(cause?{cause}:{})});
      try {
      const processed=nativeCells?{cells:nativeCells}:await processSheet(raw.dataUrl,sheetSpec,{chroma});
      if(processed.cells.length!==12||processed.cells.some(cell=>cell.pmBoxed||!contentBoundsOf(cell,{alphaMin:16})))throw motionError('Incomplete '+slot+' animation sheet');
      const sheet=await finalizeSheetFrames(processed.cells,sheetSpec,{framesMeta:layout,anchor:overhead?'center':'feet',pixelated:artFamily==='retro'});
      if(!sheet)throw motionError('Missing '+slot+' animation frames');
      const check=await inspectVisualSlot(sheet.img,{slot,frames:sheet.frames,direction:{family:artFamily,view:overhead?'topdown':'side'},chroma:nativeMotion?null:chroma});
      const cells=sliceSheetFrames(check.image,sheet.frames);
      const moving=clip=>motionEvidence(clip.map((cell,i)=>1-maskIoU(cell,clip[(i+1)%clip.length]))).pass;
      if(check.report.status==='invalid'||!moving(cells.slice(0,3))||!moving(cells.slice(3,6))||!moving(cells.slice(9,12))||1-maskIoU(cells[7],cells[8])<.035)throw motionError('Invalid or static '+slot+' movement or attack');
      if(hero){
        const n=previous.length, width=original.frameWidth,height=original.frameHeight;
        const extra=[...cells.slice(3,9),...cells.slice(9,12)];
        const cols=Math.min(8,n+extra.length),rows=Math.ceil((n+extra.length)/cols);
        const atlas=document.createElement('canvas');atlas.width=width*cols;atlas.height=height*rows;
        const ac=atlas.getContext('2d');ac.imageSmoothingEnabled=artFamily!=='retro';
        for(let i=0;i<cols*rows;i++){const cell=i<n?previous[i]:extra[i-n]||previous[original.idleFrameIndex];const k=Math.min(width/cell.width,height/cell.height);ac.drawImage(cell,(i%cols)*width+(width-cell.width*k)/2,Math.floor(i/cols)*height+height-cell.height*k,cell.width*k,cell.height*k);}
        preloadedImages.player=await loadImage(atlas.toDataURL('image/png'));
        meta.player={...meta.player,motionVerified:true,frames:{...original,cols,rows,hurtFrameIndex:n+4,attackFrameIndex:n+1,clips:{walk:nativeMotion?Array.from({length:original.runFrameCount},(_,i)=>i):[n+6,n+7,n+8],attack:[n,n+1,n+2],hurt:[n+4,n+5]}},actionMotionVerified:true,motionAttempts:raw.attempts,...(nativeMotion?{locomotionSource:'shared-native-gait'}:{})};
      }else{
        preloadedImages[slot]=check.image;
        meta[slot]={...meta[slot],motionVerified:true,frames:{...sheet.frames,clips:{walk:nativeMotion?[0,1,2]:[9,10,11],attack:[3,4,5],hurt:[7,8]}},animSource:nativeMotion?'pixellab':'gemini',actionMotionVerified:true,motionAttempts:raw.attempts,...(nativeMotion?{locomotionSource:'shared-native-gait'}:{}),...(raw.upstreamProvider?{motionUpstreamProvider:raw.upstreamProvider}:{}),promptUsed:request};
      }
      if(pendingActionMotion.delete(slot))doneCount++;
      report('[ASSETS] Motion verified: '+slot);
      } catch(err) {
        if(err?.cancelled||err?.kind)throw err;
        throw Object.assign(new Error('Could not process '+slot+' animation'),{kind:'asset-processing',slot:slot+'_motion',cause:err});
      }
  };

  // Simple promise pool: at most `concurrency` slots in flight (a full 6-wide
  // burst just converts into image-model 429s)
  const queue = [...scheduledSlots];
  if(fastActors)onProgress('[ARTWORK] Starting new artwork and animation generation',75);
  if (anchorEnabled && queue.includes('background_far')) {
    // Draw the world first; the remaining existing calls share its image as reference.
    queue.splice(queue.indexOf('background_far'),1);
    pendingWorldReference=(async()=>{
      await runSlot('background_far');
      worldReference=compactReference(preloadedImages.background_far);
      if(!worldReference)throw new Error('Premium world reference unavailable.');
    })().catch(error=>{fatal=true;if(!runState.skipError)runState.skipError=error;throw error;});
    // Observe rejection immediately even when independent actor lanes start first.
    pendingWorldReference.catch(()=>{});
    if(nativeRunner&&queue.includes('player')&&!preloadedImages.player&&pixelState.active()){
      for(const slot of ['player','player_sheet']){const i=queue.indexOf(slot);if(i>=0)queue.splice(i,1);}
      // The PixelLab sprite does not consume worldReference. Start its paid
      // request while the independently required backdrop is in flight.
      // The normal actor lane joins this task instead of dispatching it twice.
      earlyNativeActorTask=(async()=>{
        if(!await recoverRunnerAtlas('player')){await runSlot('player');await runFastActorAtlas('player');}
      })().catch(error=>{earlyNativeActorError=error;fatal=true;if(!runState.skipError)runState.skipError=error;});
    }
    // Non-native fast actors consume no scenery reference. Run their existing
    // two actor lanes alongside the single backdrop request; scenery lanes
    // below wait before dispatching, keeping the total at three active calls.
    if(!fastActors||nativeRunner){
      try{await pendingWorldReference;}
      catch(error){fatal=true;if(!runState.skipError)runState.skipError=error;await earlyNativeActorTask;throw earlyNativeActorError&&!earlyNativeActorError.cancelled?earlyNativeActorError:error;}
      if(earlyNativeActorError)throw earlyNativeActorError;
    }
    const priorities=['floor','platform','enemy','boss','obstacle','collectible','projectile','player','player_sheet'];
    const rank=s=>priorities.includes(s)?priorities.indexOf(s):priorities.length;
    queue.sort((a,b)=>rank(a)-rank(b));
  }
  if(boundedQuestUpgrade)queue.sort((a,b)=>(a==='player_sheet'?-1:0)-(b==='player_sheet'?-1:0));
  // Grid task first (its members are the required gameplay props — same "playable
  // core before optional layers" FIFO rule as the plain slot order). It only runs
  // when EVERY member is in this run's slot list — a partial overlap would desync
  // the prompt's cell order from the slice order.
  let activeGrid = null;
  if (gridPlan && !runState.qualityMode && gridPlan.cellSlots.every((s) => queue.includes(s))) {
    activeGrid = gridPlan;
    for (const s of gridPlan.cellSlots) queue.splice(queue.indexOf(s), 1);
    queue.unshift('__props_grid__');
  }
  if(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&anchorEnabled){
    const ordered=prioritizeCloudflareActor(queue);
    queue.splice(0,queue.length,...ordered);
  }
  // Preview only: fail early on any mandatory actor before spending on props.
  // Existing compatible cached actors use the same validated motion contract.
  // Targeted edits keep their existing isolated slot workflow.
  const earlyActorGate=!!(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&anchorEnabled&&!motionTargets&&requiredActorStages(runState.gameType).length);
  const validateActor=async ({role,actionMotion})=>{
    if(role==='player'&&earlyNativeActorTask){await earlyNativeActorTask;if(earlyNativeActorError)throw earlyNativeActorError;return;}
    if(runState.skipError)throw runState.skipError;
    if(fastActors){await runFastActorAtlas(role);return;}
    if(role==='player'&&runState.gameType!=='shooter'&&!meta.player?.motionVerified)
      throw Object.assign(new Error('Hero animation did not pass; remaining artwork requests skipped.'),{kind:'animation-quality',slot:'player_sheet'});
    if(actionMotion)await runActionMotion(role);
  };
  const executeSlot=async item=>{
    ensureActive();
    if(runState.skipError)throw runState.skipError;
    if(fastActors&&(item==='player_sheet'||directRigSlots.has(item)))return;
    if(nativeRunner&&item==='player'&&await recoverRunnerAtlas(item))return; // handled once in the actor authoring stage
    if(item==='__props_grid__')await runPropsGrid(activeGrid);
    else await runSlot(item);
    if(runState.skipError&&stopsImageRun(generationFailureCause(runState.skipError)))throw runState.skipError;
    if(anchorEnabled&&item==='player_sheet'&&!meta.player?.motionVerified)throw Object.assign(new Error('Hero animation did not pass; remaining upgrade requests skipped.'),{kind:'animation-quality',slot:'player_sheet'});
  };
  if(earlyActorGate&&!boundedQuestUpgrade){
    report(fastActors?'[FAST] Creating bounded actor atlases and scene artwork in parallel.':'[ASSETS] Creating character motion and independent scene artwork in parallel.');
    await runWorldWorkers({
      queue,actorSlots:requiredActorStages(runState.gameType).flatMap(stage=>stage.slots),
      runActors:(actorQueue,stopped,fail)=>(fastActors?runParallelActorStages:runRequiredActorStages)({mode:runState.gameType,queue:actorQueue,runSlot:executeSlot,validate:validateActor,cancelled:stopped,concurrency:nativeQuest?1:2,onFailure:fail}),
      runScene:async item=>{if(pendingWorldReference)await pendingWorldReference;return executeSlot(item);},
      dependencies:slot=>slot==='loot_chest_open'?['loot_chest',...(activeGrid?.cellSlots?.includes('loot_chest')?['__props_grid__']:[])]:[],
      shouldStop:()=>!!cancelToken?.cancelled||!!runState.skipError,
      onFailure:error=>{fatal=true;if(!runState.skipError||(runState.skipError.cancelled&&!error?.cancelled))runState.skipError=error;},
      concurrency,actorConcurrency:actorLaneCount(runState.gameType,fastActors)
    });
  }else{
    if(earlyActorGate)await runRequiredActorStages({mode:runState.gameType,queue,runSlot:executeSlot,validate:validateActor,cancelled:()=>!!cancelToken?.cancelled});
    const workers=Array.from({length:Math.min(anchorEnabled?1:concurrency,queue.length)},async()=>{
      while(queue.length&&!fatal&&!cancelToken?.cancelled)await executeSlot(queue.shift());
    });
    await Promise.all(workers);
  }
  if(pendingWorldReference)await pendingWorldReference;
  if (cancelToken?.cancelled) throw cancelledError();
  if(anchorEnabled&&runState.gameType==='runner'&&(!motionTargets||motionTargets.includes('player'))&&!meta.player?.motionVerified)throw Object.assign(new Error('Runner animation did not pass the movement check.'),{kind:'animation-quality',slot:'player_sheet'});
  if(anchorEnabled&&['platformer','shooter'].includes(runState.gameType)){
    const overhead=runState.gameType==='shooter';
    if(!overhead&&(!motionTargets||motionTargets.includes('player'))&&!meta.player?.motionVerified)throw Object.assign(new Error('Hero animation did not pass the movement check; no further image requests.'),{kind:'animation-quality',slot:'player_sheet'});
    if(!motionTargets)for(const slot of modeLootSlots(runState.gameType))if(!preloadedImages[slot]||meta[slot]?.dropped)throw Object.assign(new Error('Missing required pickup artwork: '+slot),{kind:'asset-processing',slot});
    if(!earlyActorGate)for(const slot of motionTargets||['player','enemy','boss'])await runActionMotion(slot);
  }

  return { preloadedImages, meta, backgroundAnchored:!!worldReference, legacyReferenceUsed };
}

const DESIGN_SOURCE_LABELS = {
  gemini: 'semantic AI art director (configured provider)',
  local: 'local templates',
  stored: "the game's own stored art direction",
  'gemini+stored': "Gemini art director, keeping the game's style"
};

// The art direction a game was generated with, stored on assetMeta so later
// edits can KEEP it (2026-11-04: every restyle used to invent a brand-new style
// guide from the edit sentence alone, so "add dragon enemies" repainted the ice
// world). Small (a few hundred bytes); persists with the cache entry and the row.
const compactDesign = (design) => (design ? {
  source: design.source,
  styleGuide: design.styleGuide,
  subjects: design.subjects,
  entities: design.entities || {}
} : null);

const WORLD_SLOT_SET = new Set(['background_far', 'background_mid', 'background_near', 'floor', 'surround', 'rim', 'cover']);
const CAST_SLOT_SET = new Set(['player', 'player_sheet', 'enemy']);
const THEME_WORLD_WORDS = { ice: 'an icy frozen world', lava: 'a volcanic lava world', forest: 'a lush forest world', city: 'a city world', space: 'an outer-space world' };

// Combined-props eligibility (DEFAULT ON since 2026-08-16; PM_GRID_PROPS='0' is
// the kill switch — read at run start like the other cost knobs): ≥3 grid-able
// slots in this run — a restyle or partial redraw of 1-2 props stays on the
// individual path by construction. Returns the grid plan or null (kill switch,
// quality mode, too few slots, or the chroma pick collided to white).
function planPropsGrid(slots, design, namedBySlot, onProgress, gameType) {
  // The outcome rides on `design` into assetMeta.propsGrid so the COST REPORT
  // can explain a run that cost ~4 extra calls (2026-08-23: a skipped grid was
  // only visible in the live terminal and got lost with the tab).
  const skip = (why) => { design.propsGridStatus = `skipped: ${why}`; return null; };
  if (localStorage.getItem('PM_GRID_PROPS') === '0') return skip('PM_GRID_PROPS kill switch');
  // Quality mode (and demo mode, which implies it) pays for individual calls +
  // rescue rungs, each on its own full-quality call — never gridded.
  if (localStorage.getItem('PM_QUALITY_MODE') === '1' || localStorage.getItem('PM_DEMO_MODE') === '1') return skip('quality mode');
  // Shooter skips platform/obstacle, so its remaining grid-able slots (enemy,
  // collectible, projectile) can still hit the >=3 threshold — but cellEssence
  // prompts are side-view text with no top-down branch, unlike the per-slot
  // scaffolds. Individual calls stay correct; the combined grid would not.
  if (gameType === 'shooter') return skip('shooter uses top-down scaffolds, not grid-able');
  const gridSlots = PROPS_GRID_SPEC.cellOrder.filter((s) => slots.includes(s));
  if (gridSlots.length < 3) return skip(`only ${gridSlots.length} grid-able slot(s) in this run`);
  const plan = buildPropsGridPrompt(gridSlots, design.subjects, design.styleGuide, namedBySlot);
  // Every skip is VISIBLE — a silent bail made "why didn't the price drop"
  // undiagnosable from the terminal.
  onProgress(plan
    ? `[ASSETS] Combined props call: ${gridSlots.join(', ')} in one image.`
    : `[ASSETS] Combined props call skipped (green+magenta subject collision) — individual calls.`,
  null);
  if (!plan) return skip('green+magenta subject chroma collision');
  design.propsGridStatus = `combined: ${gridSlots.join(', ')}`;
  return plan;
}

// Stamp each generated slot's meta with its canonical entity noun (design.taxonomy:
// LLM-tagged when the designer ran, user-named/local otherwise). Cache and search
// metadata only — never read by gameplay code. The sheet's output lands under the
// 'player' key, so taxonomy slot names line up with meta keys as-is.
// Every slot this build drew carries the revision it was drawn by (see ART_REV).
function stampRev(meta) {
  for (const m of Object.values(meta)) {
    if (m && !m.dropped) m.rev = ART_REV;
  }
}

function attachEntityTags(meta, design) {
  const ents = design.taxonomy?.entities || {};
  for (const [slot, noun] of Object.entries(ents)) {
    if (meta[slot] && !meta[slot].dropped) meta[slot].entity = noun;
  }
}

// Defensive invariant, not a fix for a reproduced bug: generateAssets() already
// throws (the `fatal` flag) on any required-slot failure DURING generation, so
// there is currently no reachable path where a required slot reaches this check
// with `dropped: false` but no backing image — this guards against a FUTURE
// regression in that control flow, in a codebase with no automated test suite.
// `outKey` follows the same `spec.outputKey || slot` convention runSheetSlot
// already uses (player_sheet stores its result under the 'player' key).
function assertSlotCompleteness(slots, preloadedImages, meta) {
  for (const slot of slots) {
    const spec = SLOT_SPECS[slot];
    const outKey = spec.outputKey || slot;
    if (spec.optional !== true && (!preloadedImages[outKey] || meta[outKey]?.dropped)) {
      throw new Error(`[Asset Pipeline Error] Internal invariant violated: slot "${outKey}" produced no image despite not being reported as dropped.`);
    }
  }
}

// Arena Kit kill switch (project pattern: a localStorage PM_* flag read at run start).
// '0' = the pre-kit behaviour: the shooter generates `floor` and draws the drop and rim
// from code only.
const arenaKitEnabled = () => {
  try { return localStorage.getItem('PM_ARENA_KIT') !== '0'; } catch { return true; }
};

/**
 * The subject of the shooter's cover MATERIAL swatch: the world's own solid, hard-wearing surface (what
 * its cover blocks are made of), never an object. Built from the designed ground so the two belong together.
 */
function coverMaterialSubject(design) {
  const world = String(design.subjects?.floor || design.subjects?.background_far || '').replace(/\s+/g, ' ').slice(0, 90);
  return `the hard surface material that solid cover blocks in this world are made of ` +
    `(for example riveted metal plate, rough stone slab, scorched concrete, hammered alloy or weathered wood), ` +
    `matching the world of: ${world || 'this game world'}`;
}

/**
 * Prompts for the shooter's Arena Kit slots (surround = the drop below the platform,
 * rim = its edge band) when the arena's rules need them. `spec` is the designer's
 * verdict for THIS prompt (carries the subject text); `edit` is an optional restyle
 * instruction ("make the drop a river") appended to the subject.
 *   → { slots: ['surround','rim'], prompts: {…}, kinds: {surround:'void', rim:'void'|'water'} }
 */
function planArenaKit({ config, design, rules, spec, styleGuide, edit = '', only = null }) {
  const starry = isStarryWorld(`${config.sourcePrompt || ''} ${config.gameName || ''}`);
  const plan = arenaKitPlan(rules, { spec, themeKey: config.themeKey, starry });
  const tail = edit ? `; adjusted for this change: ${String(edit).replace(/\s+/g, ' ').slice(0, 120)}` : '';
  const out = { slots: [], prompts: {}, kinds: {} };
  for (const slot of ['surround']) { // the rim is drawn by code now (Readability Contract): no generated strip
    if (!plan[slot] || (only && !only.includes(slot))) continue;
    out.slots.push(slot);
    out.prompts[slot] = buildFinalPrompt(slot, { ...design.subjects, [slot]: `${plan[slot]}${tail}` }, styleGuide, { gameType: config.gameType });
    out.kinds[slot] = slot === 'surround' ? 'void' : rules.edge;
  }
  return out;
}

/**
 * Full generation for a game config: design prompts (LLM or local), then generate
 * all baseline assets. The ONE call every UI path uses.
 * Gemini is the only image provider — without a configured key this rejects
 * immediately, and every caller downgrades to built-in static theme art.
 */
export function generateGameAssets(options) {
  return withGameAdmission(options.admission, (admission) => generateGameAssetsInRun({ ...options, admission }));
}

async function generateGameAssetsInRun({ config, userPrompt = '', onProgress = () => {}, cancelToken = null, skipSlots = [], admission, legacyReference = null, sharedWorldBases=[], libraryOnly=false,preparedCandidates=null }) {
  // Resolve compatible library and cached slots even when Gemini is unavailable.
  const noPaid=libraryOnly||!gemini.isGeminiConfigured();
  if(preparedCandidates&&!import.meta.env.PLAYMINT_HYBRID_PREVIEW)throw Error('Prepared source completion requires guarded staging.');
  gemini.resetUsageTally();
  const designInput={admission,userPrompt,gameType:config.gameType,artFamily:config.artFamily,themeKey:config.themeKey,assetDesignDirections:config.assetDesignDirections};
  const semantic=useSemanticDesigner({configured:!noPaid,libraryOnly,fixture:!!import.meta.env.PLAYMINT_FIXTURE_PREVIEW,guardedPreview:!!(import.meta.env.PLAYMINT_HYBRID_PREVIEW&&import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW),prompt:userPrompt});
  const design = readCreationDesign(admission,designInput) || (semantic ? await designAssetPrompts(designInput) : localDesign(designInput));
  if(cancelToken?.cancelled)throw cancelledError();
  const contextArt=config.contextualArtQuality===true?applyContextualArtBrief(design,config,userPrompt||config.sourcePrompt):null;
  const explicitWorld=applyPromptWorldBrief(design,userPrompt||config.sourcePrompt);
  const direction = makeArtDirection({ ...config, sourcePrompt: userPrompt || config.sourcePrompt }, design);
  if(!explicitWorld&&!contextArt&&direction&&isDefaultAssetDirections(config,userPrompt)){
    const normalize=s=>String(s||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
    const paletteSource=sharedWorldBases.find(b=>{const d=b?.entry?.assetMeta?.visualQuality?.direction;return !!d&&d.family===direction.family&&d.theme===direction.theme&&d.style===direction.style&&normalize(b.entry.sourcePrompt)===normalize(userPrompt)&&!!b.entry.assetMeta?.design?.styleGuide;});
    if(paletteSource){const old=paletteSource.entry.assetMeta.visualQuality.direction,guide=paletteSource.entry.assetMeta.design.styleGuide;
      for(const field of ['styleSummary','colorPalette','accentPalette'])if(typeof guide[field]==='string')design.styleGuide[field]=guide[field];
      for(const field of ['palette','accent','lighting'])direction[field]=old[field];
      if(old.view===direction.view&&old.composition===direction.composition&&runtimeReuseGeometry(old.mode,'background_far',old.family)===runtimeReuseGeometry(direction.mode,'background_far',direction.family)){
        const subjects=paletteSource.entry.assetMeta.design.subjects||{};
        if(typeof subjects.background_far==='string'&&old.view==='side'){design.subjects.background_far=subjects.background_far;direction.material=old.material;direction.density=old.density;}
      }
    }
  }
  if(config.gameType!=='shooter')design.subjects.background_far=fullSceneSubject(design.subjects.background_far,userPrompt||config.sourcePrompt);
  design.styleGuide = { ...design.styleGuide, artDirection: direction };
  onProgress(`[DESIGN] Asset prompts composed via ${DESIGN_SOURCE_LABELS[design.source] || design.source}...`, 73);

  // Slots whose entity the user explicitly named get identity-first styling
  // (natural colors + accent rim-light) instead of accent-as-dominant.
  const namedBySlot = {
    enemy: design.entities?.enemy,
    obstacle: design.entities?.hazard,
    collectible: design.entities?.collectible
  };
  const finalPrompts = {};
  for (const slot of [...GENERATED_SLOTS, 'player_sheet', 'projectile', 'collectible']) {
    finalPrompts[slot] = buildFinalPrompt(slot, design.subjects, design.styleGuide,
      { userNamed: !!namedBySlot[slot], gameType: config.gameType });
  }

  // Shooter Arena: a fixed top-down camera has no parallax to hide and no
  // platforms — skip those slots regardless of what the caller passed. The
  // obstacle slot IS generated since 2026-11-04: it is the arena's cover prop.
  const effectiveSkipSlots = config.gameType === 'shooter'
    ? [...new Set([...skipSlots, 'background_mid', 'background_near', 'platform', 'obstacle', 'collectible'])]
    : skipSlots;

  // The player is always attempted as an animated sprite sheet (stored under the
  // 'player' key), falling back to the static player sprite when the gates reject.
  // GENERATED_SLOTS order matters: required gameplay slots precede the optional
  // parallax layers, so the FIFO worker pool finishes the playable core first —
  // keep it that way.
  // skipSlots (bulk population): 'player' in the list means NO player art at all
  // (neither sheet nor static — the scene falls back to the theme player); other
  // slot names are simply filtered out of the run.
  // Shooter never substitutes player_sheet — its player is a single static
  // top-down sprite rotated at render time, not a run-cycle animation.
  let slots = GENERATED_SLOTS.map(s =>
    (s === 'player' && !effectiveSkipSlots.includes('player') && config.gameType !== 'shooter') ? 'player_sheet' : s);
  // Platformer and Shooter games shoot — generate their projectile too (optional
  // slot: on failure the game keeps its static SVG bolt). Runners never fire, skip
  // the cost.
  if (config.gameType === 'platformer' || config.gameType === 'shooter') slots.push('projectile');
  // Both modes spawn score pickups (optional slot: on failure the game keeps the
  // static coin.svg). Last in the FIFO so required slots always come first.
  slots.push('collectible');
  // Shooter arenas with a surface hazard (lava / acid / water pools, or an island
  // in deep water) get the surface drawn in the world's style — one lite call,
  // optional (the game paints a built-in surface without it).
  const arenaRulesNow = config.gameType === 'shooter'
    ? resolveArenaRules({ ...config, assetMeta: { ...(config.assetMeta || {}), arena: design.arena || config.assetMeta?.arena } })
    : null;
  const hazardSurface = arenaRulesNow ? arenaSurfaceKind(arenaRulesNow) : null;
  if (hazardSurface) {
    finalPrompts.hazard = buildFinalPrompt('hazard', { ...design.subjects, hazard: HAZARD_SUBJECTS[hazardSurface] }, design.styleGuide, { gameType: config.gameType });
    slots.push('hazard');
  }
  // Arena Kit: the shooter's `floor` was only ever the haze under the platform (the ground
  // is background_far), so that call becomes the `surround` (the drop, when the arena has
  // one) and the edge gets its own `rim` strip. A wall arena with no pits needs neither.
  let kit = null;
  if (config.gameType === 'shooter' && arenaKitEnabled()) {
    kit = planArenaKit({ config, design, rules: arenaRulesNow, spec: design.arena || designedArenaSpec(config), styleGuide: design.styleGuide });
    slots = slots.filter((s) => s !== 'floor');
    for (const slot of kit.slots) { finalPrompts[slot] = kit.prompts[slot]; slots.push(slot); }
    if (kit.slots.length) onProgress(`[ASSETS] Arena kit: ${kit.slots.join(' + ')} (edge ${arenaRulesNow.edge})`, null);
  }
  // Shooter cover material (optional, gated): code draws the blocks, the picture is only the grain.
  if (config.gameType === 'shooter' && arenaKitEnabled()) {
    finalPrompts.cover = buildFinalPrompt('cover', { ...design.subjects, cover: coverMaterialSubject(design) }, design.styleGuide, { gameType: config.gameType });
    slots.push('cover');
  }
  slots = slots.filter(s => !effectiveSkipSlots.includes(s));
  // Classic Runner has obstacles, not enemies or weapons.
  if(config.gameType==='runner')slots=slots.filter(s=>!['enemy','boss','projectile'].includes(s));
  const premium = isCoherentFamily(direction?.family) && !skipSlots.length;
  let bossDesign = null;
  if (premium) {
    // One painting already includes its own mid/near depth. Do not stack old-style cutout strips.
    slots=slots.filter(s=>!['background_mid','background_near'].includes(s));
    // Shooter coins now have a real runtime spawn, so the themed texture is required.
    if(config.gameType==='shooter')slots.push('collectible');
    if (config.gameType==='platformer'||config.gameType==='shooter') {
      const profile=planBoss({...config,progression:{levels:3},bossEnabled:true,assetMeta:{tags:design.taxonomy?.tags||[],visualQuality:{direction}}},{prompt:userPrompt||config.sourcePrompt||''});
      const subject=(isSemanticDesign(design)?design.subjects.boss:null)||contextArt?.subjects.boss||bossDescription(profile)||('A distinctive final guardian of this world: '+String(design.subjects?.enemy||design.subjects?.background_far||'fantasy world').slice(0,160));
      bossDesign={label:profile?.requested?.label||'World Guardian',name:profile?.verified?.name||profile?.requested?.label||'World Guardian'};
      design.subjects.boss=subject;
      finalPrompts.boss=buildFinalPrompt('boss',design.subjects,design.styleGuide,{userNamed:true,gameType:config.gameType});
      slots.push('boss');
    }
    if(config.gameType==='platformer'){
      const subjects=questPropSubjects(direction,(namedBySlot.obstacle||isSemanticDesign(design))?design.subjects.obstacle:null);
      if(isSemanticDesign(design)&&design.subjects.platform)subjects.platform=design.subjects.platform+'; material: '+direction.material;
      Object.assign(design.subjects,subjects);
      for(const slot of ['obstacle',...QUEST_LOOT_SLOTS])finalPrompts[slot]=buildFinalPrompt(slot,design.subjects,design.styleGuide,{userNamed:slot==='obstacle'&&!!namedBySlot.obstacle,gameType:config.gameType});
      slots.push(...QUEST_LOOT_SLOTS);
    }
    if(config.gameType!=='platformer'){
      Object.assign(design.subjects,modeLootSubjects(config.gameType,direction));
      for(const slot of modeLootSlots(config.gameType))finalPrompts[slot]=buildFinalPrompt(slot,design.subjects,design.styleGuide,{gameType:config.gameType});
      slots.push(...modeLootSlots(config.gameType));
    }
    // Same material description for the ground and its raised platforms.
    if(config.gameType!=='shooter') {
      const material=direction.material;
      finalPrompts.floor=buildFinalPrompt('floor',{...design.subjects,floor:material+'; continuous side-view terrain cross section, narrow natural walkable top and solid material below'},design.styleGuide,{gameType:config.gameType});
      design.subjects.platform=preserveTraversalStructure(design,material);
      finalPrompts.platform=buildFinalPrompt('platform',design.subjects,design.styleGuide,{gameType:config.gameType});
    }
  }
  if(premium){
    const chestMaterial=String(direction.material||'the world material').slice(0,160);
    Object.assign(design.subjects,{loot_chest:'one closed treasure chest, clear lock, solid lid, '+chestMaterial,loot_chest_open:'one open treasure chest with visible reward, same chest material, base, lock and proportions, '+chestMaterial});
    for(const slot of CHEST_SLOTS){finalPrompts[slot]=buildFinalPrompt(slot,design.subjects,design.styleGuide,{gameType:config.gameType});slots.push(slot);}
  }
  slots=[...new Set(slots)];
  if(preparedCandidates&&config.gameType==='runner')slots=slots.filter(s=>premiumCoreSlots(config.gameType).includes(s==='player_sheet'?'player':s));
  const allRequestedSlots=[...slots];
  const adapter={geometryFor:runtimeReuseGeometry,requiredStatesFor:runtimeRequiredStates,neutralFor:runtimeNeutralSlot};
  const libraryIndex=premium?await readPremiumLibrary():[];
  const catalogRecords=await loadDirectLibraryRecords(libraryIndex,direction,finalPrompts,{slots,adapter,loadImage,cancelToken});
  const reused=premium?sharedWorldPlan(sharedWorldBases,direction,finalPrompts,{...adapter,slots,userPrompt,catalogRecords}):{};
  const prepared=preparedSourcePlan(preparedCandidates,config,userPrompt,slots,{requireFullScene:!!(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&config.unifiedSourcePreview)});
  const unified= premium&&import.meta.env.PLAYMINT_HYBRID_PREVIEW&&config.unifiedSourcePreview===true
    ?await resolveUnifiedSourceSlots({config,direction,prompt:userPrompt,requested:slots,occupied:[...Object.keys(reused),...prepared.reused],cancelToken})
    :{images:{},meta:{},reused:[],selected:[]};
  const previewSourceSlots=[...new Set([...prepared.reused,...unified.reused])].filter(s=>!reused[s]);
  const reusable=[...new Set([...Object.keys(reused),...previewSourceSlots])];
  const initialPreloadedImages={...prepared.images,...unified.images,...Object.fromEntries(Object.keys(reused).map(s=>[s,reused[s].image]))};
  const initialMeta={...prepared.meta,...unified.meta,...Object.fromEntries(Object.keys(reused).map(s=>[s,{...reused[s].meta,source:reused[s].meta.provider==='catalog'?'catalog':'cache',reusedFrom:reused[s].entryId,reuseContract:reused[s].contract}]))};
  if(unified.reused.length)onProgress('[LIBRARY] '+unified.reused.length+' imported source slots decoded and retained for staging review.',null);
  if(reusable.length){slots=slots.filter(s=>!reusable.includes(s==='player_sheet'?'player':s));onProgress('[CACHE] Compatible library artwork: '+reusable.join(', ')+' reused without image requests.',null);}
  if(import.meta.env.PLAYMINT_FIXTURE_PREVIEW)onProgress('[LIBRARY] Missing or incompatible visual slots: '+(slots.join(', ')||'none')+'.',null);
  if(cancelToken?.cancelled)throw cancelledError();
  if(noPaid&&import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&premium&&!verifiedMotionPack(config.gameType,initialPreloadedImages,initialMeta)){
    const missingSlots=requiredActorStages(config.gameType).map(s=>s.role).filter(role=>!reusableVerifiedAtlas(initialMeta[role],config.gameType,role,initialPreloadedImages[role]));
    throw Object.assign(Error('Compatible verified motion is still missing.'),{kind:'library-slot-miss',missingSlots,reusedSlots:reusable.filter(s=>!missingSlots.includes(s))});
  }
  if(noPaid&&slots.length){
    const missingSlots=slots.map(s=>s==='player_sheet'?'player':s);
    const error=Object.assign(new Error('Compatible individual artwork is still missing: '+missingSlots.join(', ')+'. Gemini is disabled; no paid generation was attempted.'),{kind:'library-slot-miss',missingSlots,reusedSlots:reusable});
    throw error;
  }
  const libraryReferences=noPaid?{}:await loadLibraryReferences(libraryIndex,direction,slots,{prompt:userPrompt,subjects:design.subjects,cancelToken});
  if(design.entities?.collectible||config.gameType==='runner')delete libraryReferences.collectible;
  if(Object.keys(libraryReferences).length)onProgress('[LIBRARY] High-resolution source references selected for missing slots: '+Object.keys(libraryReferences).join(', ')+'. The configured image provider adapts these, rather than treating them as finished premium art.',null);
  // Draw hero, enemy and boss separately, not as tiny cells in a props grid.
  const lootSlots=modeLootSlots(config.gameType).filter(s=>slots.includes(s));
  // Explicit score items have a dedicated image and compact silhouette gate in every mode.
  const smallExtras=(config.gameType==='platformer'?['projectile']:[]).filter(s=>slots.includes(s));
  const gridPlan = premium ? (buildPropsGridPrompt([...lootSlots,...smallExtras],design.subjects,design.styleGuide,namedBySlot)||buildPropsGridPrompt(lootSlots,design.subjects,design.styleGuide,{})) : planPropsGrid(premium?slots.filter(s=>!['enemy','platform','obstacle'].includes(s)):slots, design, namedBySlot, onProgress, config.gameType);
  const { preloadedImages, meta, backgroundAnchored, legacyReferenceUsed } = noPaid ? {preloadedImages:initialPreloadedImages,meta:initialMeta,backgroundAnchored:!!reused.background_far?.anchor,legacyReferenceUsed:false} : await generateAssets({
    artFamily: direction?.family, admission, finalPrompts, slots, onProgress, cancelToken, gridPlan, gameType: config.gameType, playerSubject: design.subjects?.player || '',actorSubjects:design.subjects,creationPrompt:userPrompt,
    anchorPremiumPack: !skipSlots.length, legacyReference, composition:direction?.composition,initialPreloadedImages,initialMeta,libraryReferences,
  });
  for(const [slot,ref] of Object.entries(libraryReferences)){if(meta[slot]?.provider==='gemini'&&meta[slot]?.libraryReferenceApplied&&preloadedImages[slot]){const {dataUrl,...provenance}=ref;meta[slot].libraryReference=provenance;}}
  // Existing decoded source candidates retain their original pixels. Audit the
  // newly generated and independently qualified assets, not the retained source art.
  const auditImages=Object.fromEntries(Object.entries(preloadedImages).filter(([s])=>!previewSourceSlots.includes(s)));
  await auditGeneratedSprites(auditImages, meta, direction);
  for(const s of Object.keys(preloadedImages))if(!previewSourceSlots.includes(s)){if(auditImages[s])preloadedImages[s]=auditImages[s];else delete preloadedImages[s];}
  if (cancelToken?.cancelled) throw cancelledError();
  // Which surface the hazard texture shows — the scene only uses it for that kind.
  if (hazardSurface && meta.hazard) meta.hazard.kind = hazardSurface;
  // Which edge kind the kit art was drawn for: the scene only uses it while the rules still match.
  if (kit) for (const slot of kit.slots) if (meta[slot]) meta[slot].kind = kit.kinds[slot];

  const generated = Object.values(meta).filter(m => !m.dropped&&['gemini','pixellab'].includes(m.provider)&&m.source!=='cache'&&m.source!=='catalog').length;
  onProgress(
    `[ASSETS] Complete — ${generated} generated asset slot(s). ` +
    `Prompt design: ${design.source}.`,
    95
  );
  const cost = reportRunCost(onProgress);

  // assetMeta rides on the game config so provider usage stays inspectable after
  // generation (DevTools: window.__GAME_LIVE_CONFIG.assetMeta)
  attachEntityTags(meta, design);
  stampRev(meta);
  if(premium)stampAssetReuseContracts(preloadedImages,meta,direction,finalPrompts,{...adapter,slots:allRequestedSlots});
  if (design.taxonomy?.tags?.length) {
    onProgress(`[DESIGN] Tags: ${design.taxonomy.tags.join(', ')}`, null);
  }
  const assetMeta = {
    artRev: ART_REV,
    ...(bossDesign?{bossDesign}:{}),
    ...(contextArt?{contextArt}:{}),
    designSource: design.source,
    ...(unified.reused.length?{unifiedLibrary:{version:1,reviewOnly:true,selected:unified.selected,missingAtGeneration:slots.map(s=>s==='player_sheet'?'player':s)}}:{}),
    design: compactDesign(design),
    ...(reused.background_far?{libraryAnchor:reused.background_far.anchor}:{}),
    visualQuality: { version: 1, direction, coherence: premiumPackContract({direction,images:preloadedImages,meta,backgroundAnchored,legacyReferenceId:reused.background_far?.entryId|| (legacyReferenceUsed ? legacyReference?.id : null),previewSourceSlots,requiredExtraSlots:allRequestedSlots.filter(s=>['cover','rim','surround','hazard',...CHEST_SLOTS].includes(s))}) },
    // The art director's verdict on this prompt's arena rules (shooter only; the
    // runtime guards it with `src` so cache reuse across prompts can't inherit it).
    ...(design.arena ? { arena: design.arena } : {}),
    // Perspective the art was drawn for. Shooter Arena stamps 'topdown'; every
    // other mode is side-view. The cache matcher refuses to reuse across views
    // (a profile sprite is unusable from above).
    view: config.gameType === 'shooter' ? 'topdown' : 'side',
    slots: meta,
    ...(design.taxonomy?.tags?.length ? { tags: design.taxonomy.tags } : {}),
    ...(design.propsGridStatus ? { propsGrid: design.propsGridStatus } : {}),
    ...(cost ? { cost } : {})
  };
  assertSlotCompleteness(allRequestedSlots, preloadedImages, meta);
  if(import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW&&premium&&!skipSlots.length&&!verifiedMotionPack(config.gameType,preloadedImages,meta))throw Object.assign(Error('Required character orientation or motion could not be verified.'),{kind:'animation-quality'});
  if (isCoherentFamily(direction?.family) && !skipSlots.length && !assetMeta.visualQuality.coherence?.complete) throw Object.assign(new Error('Premium pack incomplete: '+(assetMeta.visualQuality.coherence?.missing || []).join(', ')),{kind:'asset-processing',missingSlots:assetMeta.visualQuality.coherence?.missing||[]});
  if(contextArt&&!skipSlots.length&&!previewSourceSlots.length)requireQualifiedStyle({...config,sourcePrompt:userPrompt||config.sourcePrompt,artFamily:direction.family,preloadedImages,assetMeta},direction.family);
  return { preloadedImages, meta, promptSet: finalPrompts, design, assetMeta };
}

// Estimated spend line for the terminal (skipped on all-free runs). The number
// comes from usageMetadata + a static price table — an estimate, not a bill.
function reportRunCost(onProgress) {
  const cost = gemini.getUsageTally();
  if (!cost || (!cost.imageCalls && !cost.visionCalls && !cost.animationCalls && !cost.calls?.length)) return null;
  const failures = (cost.imageFailures || 0) + (cost.visionFailures || 0);
  onProgress(
    `[COST] ≈ $${cost.estUsd.toFixed(2)} estimated — ${cost.imageCalls} image call(s), ` +
    `${cost.visionCalls} vision call(s), ${cost.animationCalls||0} animation call(s)` +
    (cost.unknownCostCalls ? `, ${cost.unknownCostCalls} call(s) with unknown cost` : '') +
    (cost.thoughtsTokens ? `, ${cost.thoughtsTokens} thinking tokens` : '') +
    (failures ? `, ${failures} FAILED call(s)` : ''),
    95
  );
  return cost;
}

/**
 * Art direction for a partial redraw. Three kinds of edit, three scopes:
 *  - REPAIR (empty instruction): the game's own stored design, verbatim — the
 *    animated sheet must be the SAME character, so no new design is invented.
 *  - WHOLE LOOK (world slots AND cast slots redrawn — "African city level"): the
 *    instruction is the new art direction; the old world's theme must not pull it
 *    back (a "Japan" restyle over a space game stayed spacey).
 *  - TARGETED (only some elements — "add dragon enemies", "make it night"): the
 *    designer sees the ORIGINAL prompt plus the change, and the stored style guide
 *    is kept, so a new enemy is drawn in the existing world's palette and style and
 *    a night sky is still the same world.
 */
async function designRedraw({ config, instruction, slots, admission }) {
  const prior = config.assetMeta?.design || null;
  const text = String(instruction || '').trim();
  if (!text && prior?.subjects && prior?.styleGuide) {
    return { ...prior, source: 'stored', taxonomy: null };
  }
  const redrawsWorld = slots.some((s) => WORLD_SLOT_SET.has(s));
  const redrawsCast = slots.some((s) => CAST_SLOT_SET.has(s));
  const wholeLook = redrawsWorld && redrawsCast;
  if (!text || wholeLook) {
    const parsedTheme = text ? parsePromptKeywords(text).themeKey : null;
    return designAssetPrompts({
      admission,
      userPrompt: text,
      gameType: config.gameType,
      themeKey: parsedTheme || (text ? null : config.themeKey),
      // The instruction IS the art direction for a whole-look restyle. Reusing the
      // original assetDesignDirections would make the keyless path regenerate the
      // same subjects and silently ignore the request.
      assetDesignDirections: text ? null : config.assetDesignDirections
    });
  }
  const world = String(config.sourcePrompt || '').trim()
    || prior?.subjects?.background_far
    || THEME_WORLD_WORDS[config.themeKey]
    || '';
  const sameText = world && world.toLowerCase() === text.toLowerCase();
  const userPrompt = !world || sameText
    ? text
    : `${world}. Requested change: ${text}. Keep everything else about this world exactly as it is.`;
  const design = await designAssetPrompts({
    admission,
    userPrompt,
    gameType: config.gameType,
    themeKey: parsePromptKeywords(world || text).themeKey || config.themeKey || null,
    assetDesignDirections: null
  });
  if (prior?.styleGuide && !sameText) {
    // Keep the established look: same style summary and palettes. A pure scenery
    // edit (night, rain) changes the environment palette but keeps the cast accent.
    design.styleGuide = redrawsWorld
      ? { ...design.styleGuide, accentPalette: prior.styleGuide.accentPalette || design.styleGuide.accentPalette }
      : { ...prior.styleGuide };
    design.source = `${design.source}+stored`;
  }
  return design;
}

/**
 * Cherry-pick regeneration: redo ONLY the requested slots for an already-running
 * game (Creator Panel "restyle" intent). The edit instruction steers the prompt
 * designer so the new art follows the request; the caller merges the returned
 * images/meta over the retained ones and remounts the game.
 */
// Exact-world V2 to V3 upgrade. Existing background, material, cast identities,
// projectile and collectible are never redrawn. New cache entry only on success.
export function upgradeQuestPack(options){
 return withGameAdmission(options.admission,admission=>upgradeQuestPackInRun({...options,admission}));
}
async function upgradeQuestPackInRun({entry,images,config,userPrompt,onProgress=()=>{},cancelToken,admission}){
 if(!questUpgradeReady(entry,images,config,userPrompt)||!gemini.isGeminiConfigured())throw new Error('No compatible stored quest pack to upgrade.');
 const a=entry.assetMeta,direction=a.visualQuality.direction;
 const motionOnly=a.visualQuality.coherence.revision===3;
 const stored=a.design;
 const design={...stored,source:'stored',subjects:{...stored.subjects,...questPropSubjects(direction,stored.entities?.hazard?stored.subjects.obstacle:null)},styleGuide:{...stored.styleGuide,artDirection:direction}};
 const kept=motionOnly?Object.keys(images).filter(s=>a.slots[s]&&!a.slots[s].dropped):QUEST_UPGRADE_KEEP;
 const initialPreloadedImages=Object.fromEntries(kept.map(s=>[s,images[s]]));
 const initialMeta=Object.fromEntries(kept.map(s=>[s,{...a.slots[s],source:'cache'}]));
 // Extract ONLY the verified original idle cell; never send an entire old sheet as one hero.
 const playerFrames=a.slots.player.frames;
 const cells=sliceSheetFrames(images.player,playerFrames);
 const idle=cells[playerFrames.idleFrameIndex];
 if(!idle||!contentBoundsOf(idle,{alphaMin:16}))throw new Error('Original hero idle pose unavailable.');
 if(!motionOnly){initialPreloadedImages.player=await loadImage(idle.toDataURL('image/png'));initialMeta.player={provider:a.slots.player.provider,promptUsed:a.slots.player.promptUsed||'',source:'cache'};}
 gemini.resetUsageTally();
 const slots=motionOnly?[]:[...QUEST_UPGRADE_REDRAW];
 const finalPrompts=Object.fromEntries(slots.map(s=>[s,buildFinalPrompt(s,design.subjects,design.styleGuide,{gameType:'platformer'})]));
 finalPrompts.player=buildFinalPrompt('player',design.subjects,design.styleGuide,{gameType:'platformer'});
 const gridPlan=buildPropsGridPrompt(QUEST_LOOT_SLOTS,design.subjects,design.styleGuide,{});
 onProgress(motionOnly?'[ART] Updating only character movement and combat; preserving all world props.':'[ART] Upgrading this world’s animation, platforms, obstacles and loot. Preserving its original background.',74);
 const result=await generateAssets({artFamily:direction.family,admission,finalPrompts,slots,onProgress,cancelToken,gridPlan,gameType:'platformer',maxImageCalls:motionOnly?3:QUEST_UPGRADE_IMAGE_LIMIT,initialPreloadedImages,initialMeta,anchorPremiumPack:true,boundedQuestUpgrade:true,composition:direction.composition,playerSubject:design.subjects.player});
 const {preloadedImages,meta}=result;
 if(cancelToken?.cancelled)throw cancelledError();
 // Audit only changed images; retained assets and their manifests stay intact.
 const changed=motionOnly?['player','enemy','boss']:Object.keys(meta).filter(s=>!['background_far','floor','projectile','collectible'].includes(s));
 const subset=Object.fromEntries(changed.map(s=>[s,preloadedImages[s]]));
 const subsetMeta=Object.fromEntries(changed.map(s=>[s,meta[s]]));
 await auditGeneratedSprites(subset,subsetMeta,direction);
 for(const s of changed){if(subset[s])preloadedImages[s]=subset[s];else delete preloadedImages[s];meta[s]=subsetMeta[s];if(meta[s]){meta[s].source='generated';meta[s].rev=ART_REV;}}
 const coherence=premiumPackContract({direction,images:preloadedImages,meta,backgroundAnchored:result.backgroundAnchored,legacyReferenceId:entry.id});
 if(!coherence?.complete)throw new Error('Targeted premium upgrade incomplete: '+(coherence?.missing||[]).join(', '));
 const cost=reportRunCost(onProgress);
 return {preloadedImages,assetMeta:{...a,design,slots:meta,visualQuality:{...a.visualQuality,coherence},upgradeFrom:entry.id,cost}};
}

export function regenerateAssetSlots(options) {
  return withGameAdmission(options.admission, (admission) => regenerateAssetSlotsInRun({ ...options, admission }));
}

async function regenerateAssetSlotsInRun({ config, instruction = '', slots, onProgress = () => {}, cancelToken = null, maxImageCalls = null, reuseStaticBase = false, admission, targetedAnimation=false }) {
  if (!gemini.isGeminiConfigured()) {
    throw new Error('No Gemini API key configured — asset regeneration requires a key.');
  }
  gemini.resetUsageTally();
  const motionTargets=targetedAnimation?targetedMotionSlots(config.gameType,slots):null;
  if(targetedAnimation&&!import.meta.env.PLAYMINT_HYBRID_PREVIEW)throw Error('Targeted animation is restricted to guarded staging.');
  const design = targetedAnimation?localDesign({userPrompt:config.sourcePrompt+'; requested correction: '+instruction,gameType:config.gameType,themeKey:config.themeKey,assetDesignDirections:null}):await designRedraw({ config, instruction, slots, admission });
  if(targetedAnimation&&config.assetMeta?.design?.styleGuide)design.styleGuide={...config.assetMeta.design.styleGuide};
  const direction = makeArtDirection(config, design);
  if(targetedAnimation&&motionTargets.length){for(const slot of motionTargets)design.subjects[slot]=String(design.subjects[slot]||'')+'; explicit requested correction: '+String(instruction).slice(0,400)+'; preserve the current world and requested role.';}
  design.styleGuide = { ...design.styleGuide, artDirection: direction };
  onProgress(`[DESIGN] Asset prompts composed via ${DESIGN_SOURCE_LABELS[design.source] || design.source}...`, 73);

  const namedBySlot = {
    enemy: design.entities?.enemy,
    obstacle: design.entities?.hazard,
    collectible: design.entities?.collectible
  };
  const finalPrompts = {};
  // A hazard-surface redraw shows the arena's own surface kind.
  const redrawSurface = slots.includes('hazard') ? arenaSurfaceKind(resolveArenaRules(config)) : null;
  if (slots.includes('hazard') && !redrawSurface) slots = slots.filter((s) => s !== 'hazard');
  const subjectsFor = redrawSurface ? { ...design.subjects, hazard: HAZARD_SUBJECTS[redrawSurface] } : design.subjects;
  // Arena Kit redraws ("make the drop a river"): only when the arena still has such an
  // edge, with the edit text steering the subject; a slot the rules don't need is dropped.
  let kit = null;
  if (config.gameType === 'shooter' && slots.includes('cover')) {
    finalPrompts.cover = buildFinalPrompt('cover', { ...design.subjects, cover: `${coverMaterialSubject(design)}${instruction ? `; adjusted for this change: ${String(instruction).replace(/\s+/g, ' ').slice(0, 120)}` : ''}` }, design.styleGuide, { gameType: config.gameType });
  }
  if (config.gameType === 'shooter' && slots.some((s) => s === 'surround' || s === 'rim')) {
    kit = planArenaKit({
      config, design, rules: resolveArenaRules(config), spec: designedArenaSpec(config),
      styleGuide: design.styleGuide, edit: instruction, only: slots.filter((s) => s === 'surround' || s === 'rim')
    });
    slots = slots.filter((s) => (s !== 'surround' && s !== 'rim') || kit.slots.includes(s));
    for (const slot of kit.slots) finalPrompts[slot] = kit.prompts[slot];
  }
  for (const slot of slots) {
    if (finalPrompts[slot]) continue; // kit prompts are already composed
    finalPrompts[slot] = buildFinalPrompt(slot, subjectsFor, design.styleGuide,
      { userNamed: !!namedBySlot[slot], gameType: config.gameType });
    // Sheet slots fall back to their static slot on gate failure — that fallback
    // run needs its own prompt present.
    const fallbackSlot = SLOT_SPECS[slot].fallbackSlot;
    if (fallbackSlot && !finalPrompts[fallbackSlot]) {
      finalPrompts[fallbackSlot] = buildFinalPrompt(fallbackSlot, design.subjects, design.styleGuide,
        { gameType: config.gameType });
    }
  }

  // The shooter ground's fail-closed ladder falls back to the floor texture: it needs that prompt
  // even when only the ground is being redrawn (the slot list does not include `floor`).
  if (config.gameType === 'shooter' && slots.includes('background_far') && !finalPrompts.floor) {
    finalPrompts.floor = buildFinalPrompt('floor', subjectsFor, design.styleGuide, { gameType: config.gameType });
  }
  const gridPlan = planPropsGrid(slots, design, namedBySlot, onProgress, config.gameType);
  const { preloadedImages, meta } = await generateAssets({
    artFamily: direction?.family,
    admission,
    finalPrompts,
    slots,
    onProgress,
    cancelToken,
    gridPlan,
    gameType: config.gameType,
    maxImageCalls,
    reuseStaticBase,
    anchorPremiumPack:targetedAnimation&&motionTargets.length>0,
    motionTargets,
    composition:direction?.composition,
    initialMeta:targetedAnimation&&config.preloadedImages?.background_far&&!slots.includes('background_far')?{background_far:config.assetMeta?.slots?.background_far||{}}:{},
    initialPreloadedImages: reuseStaticBase ? (config.preloadedImages || {}) : targetedAnimation&&config.preloadedImages?.background_far&&!slots.includes('background_far')?{background_far:config.preloadedImages.background_far}:{},
    playerSubject: design.subjects?.player || ''
  });
  await auditGeneratedSprites(preloadedImages, meta, direction);
  if (cancelToken?.cancelled) throw cancelledError();
  if (redrawSurface && meta.hazard) meta.hazard.kind = redrawSurface;
  if (kit) for (const slot of kit.slots) if (meta[slot]) meta[slot].kind = kit.kinds[slot];

  const updated = Object.values(meta).filter(m => !m.dropped).length;
  onProgress(
    `[ASSETS] Updated ${updated}/${slots.length} slot(s).`,
    95
  );
  const cost = reportRunCost(onProgress);
  attachEntityTags(meta, design);
  stampRev(meta);
  if (design.taxonomy?.tags?.length) {
    onProgress(`[DESIGN] Tags: ${design.taxonomy.tags.join(', ')}`, null);
  }
  assertSlotCompleteness(slots, preloadedImages, meta);
  if(targetedAnimation){
    const outputs=slots.map(s=>s==='player_sheet'?'player':s);
    for(const slot of motionTargets){const m=meta[slot];if(!m?.motionVerified||!m.frames||(config.gameType!=='runner'&&!m.actionMotionVerified))throw Error('Targeted animation failed: '+slot);}
    return {preloadedImages:Object.fromEntries(outputs.filter(s=>preloadedImages[s]).map(s=>[s,preloadedImages[s]])),meta:Object.fromEntries(outputs.filter(s=>meta[s]).map(s=>[s,meta[s]])),design,cost};
  }
  return { preloadedImages, meta, design, cost };
}
