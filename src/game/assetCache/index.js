import {CONTEXT_ART_REV,qualifiedStyleIssues} from '../assetPipeline/contextArtQuality.js';
import { sharedWorldCandidate,neutralLibrarySlots } from '../visualQuality/sharedWorldReuse.js';
import { isDefaultAssetDirections } from '../assetPipeline/promptDesigner.js';
import { isCoherentFamily } from '../visualQuality/worldQuality.js';
import { resolveFamily, cachedFamily } from '../visualQuality/families.js';
import { canReusePremiumPack, isPremiumFamily, isLegacyWorldReference, hasPremiumCoreImages, premiumPackRevision, worldComposition } from '../visualQuality/coherence.js';
// Asset cache orchestration (added 2026-08-11, the "cached assets" client direction).
//
// Local-first: entries live in IndexedDB (idbBackend.js) keyed by a game id
// (crypto.randomUUID) with a secondary promptKey index for exact-match reuse.
// A later server backend (Vercel Blob/KV) implements the same backend interface
// and composes here — call sites never change.
//
// The one entry point generation call sites use is generateOrRestoreAssets():
// cache lookup happens BEFORE the only paid step (generateGameAssets), so an
// exact prompt/preset match boots with $0 Gemini spend — and works keyless,
// because the pipeline (which throws without a key) is never reached on a hit.
// Every cache failure degrades to a miss; nothing here may break generation.

import { questUpgradeCandidate, questUpgradeReady } from '../visualQuality/questPremium.js';
import { generateGameAssets, upgradeQuestPack, regenerateAssetSlots, isGeminiConfigured, ART_REV, auditPlayerSheet, cleanStoredProps } from '../assetPipeline';
import { resetUsageTally, getUsageTally } from '../assetPipeline/providers/geminiImage.js';
import { withGameAdmission } from '../assetPipeline/gameAdmissionClient.js';
import { loadImage } from '../assetPipeline/postprocess.js';
import { classifyGenerationError, generationFailureCause, generationFailureMessage, isSpendRestriction,motionFailureDiagnostic } from '../assetPipeline/generationErrors.js';
import * as backend from './idbBackend.js';
import * as server from './serverBackend.js';
import { matchCachedGame, localMatch, validateSemanticMatch } from './matcher.js';
import {scoreLibraryRecord} from '../assetPipeline/librarySearch.js';
import { mark as timeMark, annotate as timeAnnotate } from '../metrics.js';
import { QUICK_START_WORLDS, makeQuickStartKey } from '../quickStart.js';
import { MELEE_CLIP_SLOT } from '../meleeClip.js';

const SCHEMA_VERSION = 2;
// Versions a SAVED game may restore from by id (2026-11-07). The stored layout
// (config + assetMeta + one PNG per slot) never changed: commit 9f07e7a (Oct 6)
// bumped 1 → 2 only to flush reuse. But getGameById also rejected v1, so every
// game saved before Oct 6 — 65 of the 83 stored sets, incl. Community's
// "Snowfall Chronicle" — booted its built-in world ("artwork could not be
// loaded"). A game's OWN art always restores; reuse for NEW games (exact hit,
// matcher) stays on SCHEMA_VERSION.
const RESTORABLE_SCHEMAS = new Set([1, 2]);
const isRestorable = (entry) => !!entry && RESTORABLE_SCHEMAS.has(entry.schemaVersion);

// Redraw economics for the matcher's partial-reuse verdicts (tryMatchedReuse).
// Weights ≈ image calls the individual redraw path spends per slot: a player
// redraw rides the full static-base + animated-sheet ladder (~3 calls), every
// other slot is one call. A fresh set is ~8 calls, so redraws are accepted while
// they stay under ~60% of that. WORLD_SLOTS guard the semantic (not economic)
// boundary: a match whose backdrop largely clashes is a different world — fresh
// generation gives better coherence than restyling the scenery around a match.
const WORLD_SLOTS = ['background_far', 'background_mid', 'background_near', 'floor', 'surround', 'rim', 'cover'];
const PLAYER_REDRAW_WEIGHT = 3;
const MAX_REDRAW_WEIGHT = 5;

const readQualityMode = () => {
  try {
    return localStorage.getItem('PM_QUALITY_MODE') === '1';
  } catch {
    return false;
  }
};

// "Demo mode" toggle (ScreenZero top-right, persisted): forces the top-tier
// Gemini model on every slot for showcase-quality art (~$1+/game, see
// pipeline.js's runState.demoMode). Implies quality mode's rescue ladder.
const readDemoMode = () => {
  try {
    return localStorage.getItem('PM_DEMO_MODE') === '1';
  } catch {
    return false;
  }
};

// Cache-key quality tier: demo-tier art must never be silently handed to a
// normal or quality-mode lookup (it costs far more to produce), and vice versa.
const qualityTier = () => (readDemoMode() ? 'q2' : readQualityMode() ? 'q1' : 'q0');

// "Force fresh" toggle (ScreenZero top-right, persisted; added 2026-08-23 at the
// client's direction after the matcher kept reusing cached sets for test prompts):
// skip the exact-match AND matcher tiers and generate new art. The result is still
// persisted, so the same prompt later exact-hits as usual. "Cache only" wins when
// both are somehow set — it is the no-spend guard. Demo mode forces this on too.
const readForceFresh = () => {
  try {
    return localStorage.getItem('PM_FORCE_FRESH') === '1';
  } catch {
    return false;
  }
};

// "Cache only" toggle (ScreenZero top-right, persisted): hard no-image-spend
// mode — matched cache art or built-in theme art, never a fresh image run.
const readCacheOnly = () => {
  if (import.meta.env.PLAYMINT_FIXTURE_PREVIEW && !import.meta.env.PLAYMINT_HYBRID_PREVIEW) return true;
  try {
    return localStorage.getItem('PM_FORCE_CACHE') === '1';
  } catch {
    return false;
  }
};
export const readCacheOnlyFlag = readCacheOnly;

// Exact-match identity of a generatable game. The quality tier is part of the
// key on purpose: a quality-mode or demo-mode run must never silently reuse
// cheap-mode art (or the reverse — a cheap run reusing $1 demo art unasked).
export const makePromptKey = (prompt, gameType) =>
  `v1|${gameType || 'standard'}|${qualityTier()}|` +
  String(prompt || '').trim().toLowerCase().replace(/\s+/g, ' ');

// Presets key on the mode only — difficulty is re-randomized on every hit
// (only the art is reused), so it must not fragment the key.
export const makePresetKey = (mode) =>
  `v1|preset:${mode}|${qualityTier()}|`;

const cancelledError = () =>
  Object.assign(new Error('generation cancelled'), { cancelled: true });

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error('blob read failed'));
  reader.readAsDataURL(blob);
});

// Blob → data URL → decoded HTMLImageElement, per slot. Data URLs (not object
// URLs) on purpose: restored images are then behaviorally identical to fresh
// pipeline output (img.src is a data URL), so restyle/reboot paths need no
// special-casing. Required art failures invalidate the entry. Optional melee
// art can be skipped so a corrupt clip cannot make an existing game unplayable.
const rehydrateEntry = async (entry, cancelToken) => {
  const slots = Object.entries(entry.images || {});
  if (slots.length === 0) throw new Error('empty cache entry');
  const preloadedImages = {};
  for (const [slot, blob] of slots) {
    if (cancelToken?.cancelled) throw cancelledError();
    try {
      preloadedImages[slot] = await loadImage(await blobToDataUrl(blob), { crossOrigin: null });
    } catch (err) {
      if (slot !== MELEE_CLIP_SLOT) throw err;
    }
  }
  if (Object.keys(preloadedImages).length === 0) throw new Error('no readable cache art');
  return preloadedImages;
};

// Session/ownership facts are not part of the ART (see persistRun). Applied on
// write AND on read: entries persisted before 2026-11-04 can still carry a row id
// or an exemption flag, and a remix built from such an entry would UPDATE the
// parent's library row.
const SESSION_FIELDS = ['savedGameId', 'ownerId', 'rowId', 'autoSaveExempt', 'createdInSession',
  'visibility', 'isPublicGame', 'saveRunId', 'remixBase', 'staticNotice', 'allowRemix'];
const artOnlyConfig = (config) => {
  const out = { ...(config || {}) };
  for (const f of SESSION_FIELDS) delete out[f];
  return out;
};

const newGameId = () =>
  (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;

// Entry write (fire-and-forget from the normal generation path). preloadedImages
// (HTMLImageElements) and assetMeta are stripped from the persisted config — they
// are not structured-clonable. The bulk runner passes awaitServer so the Blob
// upload completes BEFORE the local LRU (12 entries) can evict the entry.
const persistRun = async ({ id, promptKey, sourcePrompt, createdAt, config, preloadedImages, assetMeta }, { awaitServer = false } = {}) => {
  try {
    const images = {};
    for (const [slot, img] of Object.entries(preloadedImages || {})) {
      if (!img?.src) continue;
      images[slot] = await (await fetch(img.src)).blob();
    }
    // Session/ownership facts are not part of the ART: a cache entry is shared by
    // every game (and user) that reuses it, so a row id, owner, exemption or
    // "created in this session" flag persisted here would ride into someone
    // else's boot on the next exact hit (2026-11-04 library-integrity pass).
    const { preloadedImages: _pi, assetMeta: _am, ...rest } = config || {};
    const cleanConfig = artOnlyConfig(rest);
    // `run` is run-scoped truth (tier/timing of ONE boot) — never persisted, or a
    // later restore would replay a stale outcome. `cost` IS persisted: it becomes
    // the entry's originalCost on restores.
    const { run: _runScoped, audit: _audit, ...persistedMeta } = assetMeta || {};
    const entry = {
      id,
      schemaVersion: SCHEMA_VERSION,
      promptKey: promptKey || null,
      sourcePrompt: sourcePrompt || '',
      createdAt: createdAt || Date.now(),
      lastAccess: Date.now(),
      config: cleanConfig,
      assetMeta: assetMeta ? persistedMeta : null,
      images
    };
    await backend.putGame(entry);
    // Write-through to the server cache (Vercel Blob) so the game's URL works
    // cross-device. Fire-and-forget normally; awaited for bulk population.
    const upload = server.putGame(entry);
    if (awaitServer) await upload;
  } catch (err) {
    console.warn('[AssetCache] persist skipped:', err?.message || err);
  }
};

// ── Run-truth telemetry (2026-08-14, for the client's cost/hit-rate reporting) ──
// assetMeta.cost is ALWAYS the CURRENT run's spend (an exact hit really is $0);
// the persisted generation cost survives as assetMeta.originalCost. Every slot
// carries source: 'cache'|'generated', and assetMeta.run summarizes the outcome
// (tier, matched game, redrawn slots, wall time). `run` is run-scoped and is
// stripped before persisting.

const zeroCost = () => ({
  estUsd: 0, imageCalls: 0, visionCalls: 0, animationCalls: 0, unknownCostCalls: 0, imageFailures: 0, visionFailures: 0,
  promptTokens: 0, outputTokens: 0, thoughtsTokens: 0, calls: []
});

const round4 = (n) => Math.round((n || 0) * 10000) / 10000;

const mergeCosts = (...parts) => {
  const sum = zeroCost();
  for (const c of parts) {
    if (!c) continue;
    sum.estUsd += c.estUsd || 0;
    sum.imageCalls += c.imageCalls || 0;
    sum.visionCalls += c.visionCalls || 0;
    sum.animationCalls += c.animationCalls || 0;
    sum.unknownCostCalls += Math.max(c.unknownCostCalls||0,(c.calls || []).filter(call=>call.costUnknown===true||call.estUsd===null).length);
    sum.imageFailures += c.imageFailures || 0;
    sum.visionFailures += c.visionFailures || 0;
    sum.promptTokens += c.promptTokens || 0;
    sum.outputTokens += c.outputTokens || 0;
    sum.thoughtsTokens += c.thoughtsTokens || 0;
    sum.calls.push(...(c.calls || []));
  }
  sum.estUsd = round4(sum.estUsd);
  return sum;
};

const runInfo = (tier, t0, extra = {}) => {
  // Mirror the outcome into the timing run (src/game/metrics.js) from the ONE
  // place every tier already funnels through, so the segmented report can never
  // disagree with assetMeta.run about which scenario a boot was.
  timeAnnotate({ tier, ...(extra.estUsd != null ? { estUsd: extra.estUsd } : {}) });
  return {
    tier,
    elapsedMs: Math.round(performance.now() - t0),
    ...extra
  };
};

// Per-browser outcome counters (PM_SPEND_TOTAL conventions) — the measured cache
// hit rate + per-tier averages that feed the cost report's pricing projection.
const STATS_KEY = 'PM_CACHE_STATS';
const readStats = () => {
  try {
    const s = JSON.parse(localStorage.getItem(STATS_KEY));
    return s && typeof s === 'object' ? s : null;
  } catch {
    return null;
  }
};
const bumpStats = (field, usd = 0, matcherUsd = 0) => {
  try {
    const s = readStats() || {
      exact: 0, reuse: 0, reusePartial: 0, fresh: 0, staticMiss: 0, restored: 0,
      freshUsd: 0, partialUsd: 0, matcherUsd: 0, since: new Date().toISOString()
    };
    s[field] = (s[field] || 0) + 1;
    if (field === 'fresh') s.freshUsd = round4((s.freshUsd || 0) + usd);
    if (field === 'reusePartial') s.partialUsd = round4((s.partialUsd || 0) + usd);
    s.matcherUsd = round4((s.matcherUsd || 0) + matcherUsd);
    if (['exact', 'reuse', 'reusePartial', 'fresh'].includes(field)) {
      const sample = s.successfulGenerationSpend || { runs: 0, estUsd: 0 };
      sample.runs++;
      sample.estUsd = round4(sample.estUsd + (field === 'reuse' ? matcherUsd : usd));
      s.successfulGenerationSpend = sample;
    }
    localStorage.setItem(STATS_KEY, JSON.stringify(s));
  } catch { /* stats are best-effort */ }
};
export const getCacheStats = () => readStats();
export const resetCacheStats = () => {
  try { localStorage.removeItem(STATS_KEY); } catch { /* ignore */ }
};

const restoredMeta = (entry) => {
  const { cost: originalCost, run: _run, ...rest } = entry.assetMeta || {};
  const slots = {};
  for (const [slot, m] of Object.entries(rest.slots || {})) slots[slot] = { ...m, source: 'cache' };
  for (const slot of Object.keys(entry.images || {})) {
    if (!slots[slot]) slots[slot] = { source: 'cache' };
  }
  return { ...rest, slots, ...(originalCost ? { originalCost } : {}), restoredFromCache: true };
};

// ── Stored art is re-checked on every reuse (2026-11-05) ─────────────────────
// Every sprite fix since Nov 3 reached NEW art only; the client's re-tests then
// replayed the stored Nov 3 sprites (exact prompt hits, Quick Start preset hits,
// matcher reuse, saved games). Two rules close that:
//   1. A NEW game never reuses characters drawn before ART_REV — they are
//      redrawn on reuse (staleCharacterSlots) and the fixed set is persisted.
//   2. Whatever stored sheet is shown goes through today's gates first, for free
//      (auditRestoredArt): bad idle / stained / slab frames dropped, and a sheet
//      that can't be fixed for free is flagged `needsRepair` for the owner's
//      background repair (App.jsx).
const slotRev = (assetMeta, slot) => Number(assetMeta?.slots?.[slot]?.rev) || 0;

export function staleCharacterSlots(assetMeta, images, gameType) {
  const topdown = gameType === 'shooter' || assetMeta?.view === 'topdown';
  const out = [];
  if (topdown) {
    for (const s of ['player', 'enemy']) if (images?.[s] && slotRev(assetMeta, s) < ART_REV) out.push(s);
    return out;
  }
  if (images?.player && slotRev(assetMeta, 'player') < ART_REV) out.push('player_sheet');
  return out;
}

export async function auditRestoredArt(preloadedImages, assetMeta) {
  const audit = { needsRepair: false, staleCast: false, notes: [] };
  const out = { preloadedImages, assetMeta: { ...(assetMeta || {}), audit } };
  // New checked quest sheets are immutable, and must not be cropped as single props
  // or culled again by the old restore-time animation audit.
  const contract=assetMeta?.visualQuality?.coherence;
  if(contract?.complete===true&&((contract.mode==='platformer'&&contract.revision>=3)||contract.revision>=4)){
    const valid=(contract.mode==='runner'?['player']:['player','enemy','boss']).every(slot=>{const img=preloadedImages?.[slot],m=assetMeta.slots?.[slot],frames=m?.frames;return m?.motionVerified===true&&frames&&img&&(img.naturalWidth||img.width)===frames.cols*frames.frameWidth&&(img.naturalHeight||img.height)===frames.rows*frames.frameHeight;});
    if(!valid)audit.notes.push('Stored quest animation dimensions do not match the manifest; no automatic paid repair.');
    return out;
  }
  // Props first (every view): grid-divider debris beside an enemy / obstacle /
  // coin is removed for free (2026-11-07 — the client's Runner obstacle).
  try {
    const props = await cleanStoredProps(preloadedImages);
    if (props.notes.length) {
      out.preloadedImages = { ...preloadedImages, ...props.images };
      preloadedImages = out.preloadedImages;
      audit.notes.push(...props.notes);
      console.info('[AssetCache] stored props cleaned:', props.notes.join('; '));
    }
  } catch { /* never breaks a restore */ }
  try {
    if (assetMeta?.view === 'topdown') {
      audit.staleCast = ['player', 'enemy'].some((s) => preloadedImages?.[s] && slotRev(assetMeta, s) < ART_REV);
      if (audit.staleCast) audit.notes.push('top-down characters drawn before the overhead checks');
      return out;
    }
    const player = preloadedImages?.player;
    const pMeta = assetMeta?.slots?.player;
    if (!player || !pMeta) return out;
    if (!pMeta.frames) {
      audit.needsRepair = true;
      audit.notes.push('static player');
      return out;
    }
    const res = await auditPlayerSheet(player, pMeta.frames, { promptUsed: pMeta.promptUsed || '' });
    // A PAID redraw only for sheets made before today's gates: a current-revision
    // sheet already went through them (or is the best a full ladder produced), and
    // flagging it would re-buy a repair on every reload.
    audit.needsRepair = res.needsRepair && slotRev(assetMeta, 'player') < ART_REV;
    audit.notes.push(...res.notes);
    if (res.changed) {
      out.preloadedImages = { ...preloadedImages, player: res.img };
      out.assetMeta = {
        ...out.assetMeta,
        slots: { ...(assetMeta.slots || {}), player: { ...pMeta, frames: res.frames, audited: true } }
      };
    }
    if (res.notes.length) console.info('[AssetCache] stored player sheet audit:', res.notes.join('; '));
  } catch (err) {
    console.warn('[AssetCache] sheet audit skipped:', err?.message || err); // never breaks a restore
  }
  return out;
}

// Redraw some slots of a cached set and persist the result as a NEW entry (the
// base entry is never modified). Shared by the matcher's partial reuse and by
// exact/preset hits whose characters predate ART_REV.
async function redrawOverEntry({ entry, baseImages, slots, config, userPrompt, promptKey, onProgress, cancelToken, t0, matcherCost = null, label, reason = '', tier = 'reuse-partial', awaitServer = false, bailOnFail = false, requiredReplacements = [], admission }) {
  const regenSlots = [...new Set(slots.map((s) => (s === 'player' && config?.gameType !== 'shooter' ? 'player_sheet' : s)))];
  let regen = null;
  try {
    regen = await regenerateAssetSlots({
      // The entry's stored design (when it has one) keeps the redraw in its style.
      config: { ...config, sourcePrompt: config?.sourcePrompt || entry.sourcePrompt || userPrompt || '', assetMeta: entry.assetMeta },
      instruction: userPrompt,
      slots: regenSlots,
      admission,
      onProgress,
      cancelToken
    });
  } catch (err) {
    if (err?.cancelled) throw err;
    if (requiredReplacements.length && isPaidAiUnavailable(err)) throw err;
    onProgress?.('[CACHE] Redraw failed — reusing the cached art as-is.', null);
  }
  const restriction = regen?.cost?.calls?.find((call) => isPaidAiUnavailable({ kind: call.failureKind }));
  if (restriction && requiredReplacements.some((slot) => {
    const key = slot === 'player_sheet' ? 'player' : slot;
    return !regen.preloadedImages[key] || regen.meta[key]?.dropped;
  })) {
    throw Object.assign(new Error(generationFailureMessage(restriction.failureKind)), { kind: restriction.failureKind });
  }
  // Quick Start pool: a failed redraw must NEVER be stored under the pool key (it would
  // read as "warm" and pin the old art for everyone). The caller serves the base as-is.
  // A redraw that ended on a STATIC player (animation failed) is not an upgrade either.
  if (bailOnFail && regen && regenSlots.includes('player_sheet') &&
      (regen.meta?.player?.animationFailed || !regen.meta?.player?.frames)) return null;
  if (bailOnFail && !regen) return null;
  // The new entry starts from CLEAN base props (divider debris stripped), so a
  // persisted redraw never re-uploads an old bar.
  const cleanedProps = await cleanStoredProps(baseImages,['enemy','obstacle','collectible'].filter(slot=>!entry.assetMeta?.slots?.[slot]?.frames)).catch(() => ({ images: {} }));
  const mergedImages = { ...baseImages, ...cleanedProps.images };
  const baseMeta = restoredMeta(entry); // slots marked 'cache', cost → originalCost
  const mergedSlots = { ...baseMeta.slots };
  const generatedSlots = [];
  for (const [slot, m] of Object.entries(regen?.meta || {})) {
    if (m.dropped) {
      if (mergedImages[slot]) continue; // failed redraw — keep the base art
      mergedSlots[slot] = { ...m, source: 'generated' };
      continue;
    }
    const img = regen.preloadedImages[slot];
    if (!img) {
      mergedSlots[slot] = { ...m, dropped: true, reason: 'missing image after redraw (internal)', source: 'generated' };
      continue;
    }
    mergedImages[slot] = img;
    mergedSlots[slot] = { ...m, source: 'generated' };
    generatedSlots.push(slot);
  }
  if (cancelToken?.cancelled) throw cancelledError();
  const cost = mergeCosts(matcherCost, regen?.cost);
  // The set is current once none of its characters predate ART_REV (the server
  // card's artRev reads this).
  const artRev = staleCharacterSlots({ ...baseMeta, slots: mergedSlots }, mergedImages, config?.gameType).length
    ? (baseMeta.artRev || 0) : ART_REV;
  const assetMeta = {
    ...baseMeta,
    slots: mergedSlots,
    artRev,
    cost,
    run: runInfo(tier, t0, {
      matchedGameId: entry.id,
      matchedLabel: label,
      reason,
      reusedSlots: Object.keys(mergedImages).filter((s) => !generatedSlots.includes(s)),
      generatedSlots,
      estUsd: cost.estUsd
    })
  };
  bumpStats('reusePartial', cost.estUsd, matcherCost?.estUsd || 0);
  if (!generatedSlots.length) {
    // Nothing new to persist — the base entry is reused as-is.
    return { gameId: entry.id, preloadedImages: mergedImages, assetMeta };
  }
  const gameId = newGameId();
  const stamped = { ...config, gameId, sourcePrompt: userPrompt || entry.sourcePrompt || '', dynamicAssetUrls: true };
  const persisted = persistRun({ id: gameId, promptKey, sourcePrompt: stamped.sourcePrompt, config: stamped, preloadedImages: mergedImages, assetMeta }, { awaitServer });
  if (awaitServer) await persisted;
  return { gameId, preloadedImages: mergedImages, assetMeta };
}

// Tier 2 of the ladder: no exact hit — ask the matcher whether any cached set
// fits the new prompt (LLM with a key, deterministic theme match without), then
// reuse it whole or redraw only the clashing slots. Returns a full result object
// or null (fall through the ladder). Never generates a full set.
async function tryMatchedReuse({ config, userPrompt, promptKey, onProgress, cancelToken, cacheOnly, t0, box, admission }) {
  // Shooter Arena is top-down; every other mode is side-view. Reuse never
  // crosses views — a profile sprite is unusable from above and vice versa.
  const view = config?.gameType === 'shooter' ? 'topdown' : 'side';
  // Candidates = this browser's cache ∪ the shared server population (cards are
  // entry-shaped, so the matcher consumes both interchangeably; local wins dedup).
  let candidates = [];
  try {
    // Procedural fallback sets (shipped 2026-09-23, removed 2026-09-27) are
    // still excluded from matching: they are a $0 stopgap, not showcase art — a
    // matcher must never prefer one over a fresh run or a real cached set.
    const local = ((await backend.listGames()) || [])
      // Forks (an edit of another game's art) answer only their own id — they
      // carry an edit, not the prompt's world.
      .filter((e) => e.schemaVersion === SCHEMA_VERSION && !e.assetMeta?.procedural && !e.assetMeta?.derivedFrom);
    const localIds = new Set(local.map((e) => e.id));
    const remote = (await server.listGames())
      .filter((c) => c.schemaVersion === SCHEMA_VERSION && !localIds.has(c.id) && !c.derivedFrom && !c.assetMeta?.derivedFrom);
    candidates = [...local, ...remote].filter(entry => cachedFamily(entry) === config.artFamily && canReusePremiumPack(entry,config.artFamily,config.gameType,config.worldComposition));
  } catch {
    return null;
  }
  timeMark('cache-candidates');
  if (!candidates.length) return null;

  let verdict = null;
  // Exact normalized prompt + same revision, family, mode, view and composition is
  // stronger than a theme-only guess. No paid semantic matcher is needed.
  const exactWorld=candidates.find(c=>isLegacyWorldReference(c,userPrompt,config.gameType));
  if(exactWorld)verdict={matchId:exactWorld.id,replaceSlots:[],reason:'exact compatible shared world'};
  let matcherCost = null;
  let llmFailed = false;
  if (!verdict&&!cacheOnly && isGeminiConfigured()&&(!import.meta.env.PLAYMINT_FIXTURE_PREVIEW||(!isCoherentFamily(config.artFamily)&&import.meta.env.PLAYMINT_HYBRID_PREVIEW&&import.meta.env.PLAYMINT_CLOUDFLARE_PREVIEW))) {
    // Snapshot the matcher call's cost NOW — the pipeline's own resetUsageTally
    // (full gen or partial redraw) would otherwise wipe it from run attribution.
    resetUsageTally();
    try {
      verdict = await matchCachedGame({ userPrompt, candidates, view, admission });
    } catch (err) {
      if (cancelToken?.cancelled) throw cancelledError();
      if (isPaidAiUnavailable(err)||classifyGenerationError(generationFailureCause(err))==='safety') throw err;
      verdict = null; // matcher failure → deterministic fallback below
      llmFailed = true;
    }
    matcherCost = getUsageTally();
    if (box) box.matcherCost = matcherCost; // no-match → the fresh run still owns this spend
  }
  // Which matcher actually decided: on the keyless path localMatch leaves no
  // call record anywhere, so without this "ran locally in 2ms" and "never ran"
  // look identical in the numbers.
  // (A null LLM verdict is usually an honest "no match", not a failure — the two
  // were conflated until 2026-08-23 and every fresh run read as a matcher error.)
  const matcherMode = verdict ? 'llm'
    : !isGeminiConfigured() ? 'local'
    : llmFailed ? 'llm-failed-local' : 'llm-no-match-local';
  // The offline matcher only stands in when the LLM could not run. An honest LLM
  // "nothing fits" must not be overridden by a theme-only guess.
  if (!verdict && !isCoherentFamily(config.artFamily) && (cacheOnly || !isGeminiConfigured() || llmFailed)) verdict = localMatch({ userPrompt, candidates, view });
  timeMark('matcher');
  timeAnnotate({ matcherMode });
  if (cancelToken?.cancelled) throw cancelledError();
  if (!verdict?.matchId) return null;

  // Cache-only never spends: reuse the whole set as-is even when the matcher
  // suggested redraws.
  let slots = cacheOnly ? [] : (verdict.replaceSlots || []);
  // Until targeted premium redraws carry the same reference contract, only reuse a whole compatible pack.
  if (isCoherentFamily(config.artFamily) && verdict.replaceSlots?.length) return null;

  const matchedCandidate = candidates.find((c) => c.id === verdict.matchId);
  const validation = validateSemanticMatch({ userPrompt, candidate: matchedCandidate, replaceSlots: slots });
  if (!validation.valid) {
    const matchRejected = validation.reason;
    timeAnnotate({ matchRejected, rejectedReplaceSlots: slots.length });
    onProgress?.(`[CACHE] Best cached match rejected (${matchRejected}) — generating a fresh set.`, null);
    return null;
  }

  // Cost-aware acceptance (2026-08-28, replacing the flat >3-slot cap that sent
  // world-fitting matches to a ~$0.49 fresh run): weigh the redraw in image
  // calls and accept while it stays well under a fresh set. Two rejections
  // remain, both annotated so the telemetry can tell "no candidate fit" apart
  // from "a match fit but was rejected here": the world itself clashing (2+
  // backdrop slots) and a redraw approaching fresh-run cost.
  const worldClashes = slots.filter((s) => WORLD_SLOTS.includes(s)).length;
  const redrawWeight = slots.reduce(
    (sum, s) => sum + (s === 'player' || s === 'player_sheet' ? PLAYER_REDRAW_WEIGHT : 1), 0
  );
  if (worldClashes >= 1 || redrawWeight > MAX_REDRAW_WEIGHT) {
    const matchRejected = worldClashes >= 1 ? 'world-clash' : 'redraw-too-expensive';
    timeAnnotate({ matchRejected, rejectedReplaceSlots: slots.length });
    onProgress?.(`[CACHE] Best cached match rejected (${matchRejected}: ${slots.join(', ')}) — generating a fresh set.`, null);
    return null;
  }

  // Load the matched entry: local first, else the server population (write the
  // server copy back locally so the next use of this game is instant).
  let entry = await backend.getGame(verdict.matchId);
  let fromServer = false;
  if (!entry) {
    entry = await server.getGame(verdict.matchId);
    fromServer = !!entry;
  }
  if (!entry || entry.schemaVersion !== SCHEMA_VERSION || cachedFamily(entry) !== config.artFamily || !canReusePremiumPack(entry,config.artFamily,config.gameType,config.worldComposition)) return null;
  let baseImages;
  try {
    baseImages = await rehydrateEntry(entry, cancelToken);
  } catch (err) {
    if (err?.cancelled) throw err;
    if (!fromServer) backend.deleteGame(entry.id);
    return null;
  }
  if (!hasPremiumCoreImages(baseImages,config.artFamily,config.gameType)) return null;
  timeMark('rehydrate');
  timeAnnotate({ source: fromServer ? 'server' : 'local' });
  if (fromServer) backend.putGame(entry);
  else backend.touch(entry.id);
  const label = entry.config?.gameName || entry.sourcePrompt || entry.id.slice(0, 8);
  const reason = verdict.reason ? ` (${verdict.reason})` : '';

  // Playerless population sets (bulk generates themes WITHOUT players): complete
  // the missing player on first real keyed use — the ANIMATED sheet path
  // (static base + sheet ≈ $0.09-0.18; the old "players later" static-only
  // top-up shipped every cache-matched game with the tilting bob, the top user
  // complaint 2026-08-16). The completed set persists, so later hits get the
  // animated player at $0.
  // Cache-only/keyless skip this; the scene's theme-player fallback covers them.
  // (Deliberately AFTER the redraw-cost cap — completing a player never
  // disqualifies an otherwise-good match.)
  const isShooterRun = config?.gameType === 'shooter';
  if (!cacheOnly && !isShooterRun && !baseImages.player && !slots.includes('player') && !slots.includes('player_sheet') && isGeminiConfigured()) {
    slots = [...slots, 'player_sheet'];
  }
  // Shooter sets made before arena cover existed (2026-11-04) have no obstacle
  // art: draw the cover prop once (one lite call) and persist the completed set.
  // Without it the arena falls back to the generic crate texture.
  if (!isCoherentFamily(config.artFamily) && !cacheOnly && isShooterRun && !baseImages.obstacle && !slots.includes('obstacle') && isGeminiConfigured()) {
    slots = [...slots, 'obstacle'];
  }

  // Characters drawn before ART_REV are never handed to a NEW game (the Nov 5
  // shooter test reused the Nov 3 front-view sprites through exactly this tier).
  const stale = cacheOnly || !isGeminiConfigured() ? [] : staleCharacterSlots(entry.assetMeta, baseImages, config?.gameType);
  if (isCoherentFamily(config.artFamily) && (stale.length || slots.length)) return null;
  for (const s of stale) if (!slots.includes(s) && !(s === 'player_sheet' && slots.includes('player'))) slots = [...slots, s];
  if (stale.length) onProgress?.(`[CACHE] Stored characters predate today's sprite checks — redrawing: ${stale.join(', ')}`, null);

  if (!slots.length) {
    // Whole-set reuse: the NEW prompt's config drives mode/physics; only art +
    // frames/facing meta come from the entry. gameId stays the entry's — art ids
    // are immutable (forkGameArt), so sharing one is safe.
    onProgress?.(`[CACHE] Matched cached game "${label}"${reason} — reusing ${Object.keys(baseImages).length} image(s), $0 art spend`, 90);
    if (cacheOnly && verdict.replaceSlots?.length) {
      onProgress?.(`[CACHE] Cache only is ON — reused as-is (skipped redrawing: ${verdict.replaceSlots.join(', ')})`, null);
    }
    const cost = mergeCosts(matcherCost);
    const audited = await auditRestoredArt(baseImages, restoredMeta(entry));
    const assetMeta = {
      ...audited.assetMeta,
      cost,
      run: runInfo('reuse', t0, {
        matchedGameId: entry.id,
        matchedLabel: label,
        reason: verdict.reason || '',
        reusedSlots: Object.keys(baseImages),
        generatedSlots: [],
        estUsd: cost.estUsd
      })
    };
    bumpStats('reuse', 0, matcherCost?.estUsd || 0);
    return {
      config: { ...config, gameId: entry.id, sourcePrompt: userPrompt, dynamicAssetUrls: true },
      preloadedImages: audited.preloadedImages,
      assetMeta,
      fromCache: true
    };
  }

  // Partial reuse: redraw only the clashing/stale slots (~$0.04/slot vs ~$0.40/game)
  // and persist a NEW entry under this prompt's key so the next identical prompt
  // exact-hits.
  onProgress?.(`[CACHE] Matched cached game "${label}"${reason} — reusing base art, redrawing: ${slots.join(', ')}`, 78);
  const redrawn = await redrawOverEntry({
    entry, baseImages, slots, config, userPrompt, promptKey, onProgress, cancelToken, t0,
    admission: verdict.replaceSlots?.length ? admission : false,
    matcherCost, label, reason: verdict.reason || '', requiredReplacements: verdict.replaceSlots || []
  });
  return {
    config: { ...config, gameId: redrawn.gameId, sourcePrompt: userPrompt, dynamicAssetUrls: true },
    preloadedImages: redrawn.preloadedImages,
    assetMeta: redrawn.assetMeta,
    fromCache: true
  };
}

/**
 * The single wrapper every generation call site uses.
 * Ladder: exact prompt match → matched reuse (LLM/local, whole or partial) →
 * cache-only static fallback OR full generation.
 * Returns { config, preloadedImages, assetMeta, fromCache } — call sites must
 * spread the RETURNED config (it carries gameId/sourcePrompt, and on cache hits
 * dynamicAssetUrls is forced true so keyless restores route to dyn_* textures).
 */

// Predefined themes whose curated static art boots the game. Exactly the five
// keys parsePromptKeywords can produce, so every one of them has real art in
// public/assets/themes.
export const THEME_KEYS = ['ice', 'lava', 'forest', 'city', 'space'];
export const THEME_LABELS = { ice: 'Ice', lava: 'Lava', forest: 'Forest', city: 'City', space: 'Space' };
export const pickRandomTheme = () => THEME_KEYS[Math.floor(Math.random() * THEME_KEYS.length)];

// The server's guest cap (api/generate.js, 429 "Guest generation limit reached.").
// The pipeline wraps provider errors in longer messages, so match on the text.
export const GUEST_LIMIT_RE = /Guest generation limit reached|free guest session is over/i;
export const isGuestLimit = (errOrText) => GUEST_LIMIT_RE.test(String(errOrText?.message ?? errOrText ?? ''));
const isPaidAiUnavailable = (err) => {
  const kind = classifyGenerationError(generationFailureCause(err));
  return isSpendRestriction(kind) || kind === 'billing';
};

// A short, user-facing reason for a failed generation. The server's own wording
// for the guest/daily limit is kept verbatim (it tells the user what to DO);
// everything else is generic — raw provider errors are not for players.
export const describeFailure = (err) => {
  const cause = generationFailureCause(err);
  const msg = String(cause?.message || cause || '');
  if(cause?.kind==='animation-quality'||err?.kind==='animation-quality'){
    const slot=cause?.slot||err?.slot;
    const diagnostic=motionFailureDiagnostic(err);
    return generationFailureMessage('animation-quality')+(diagnostic?' Check: '+diagnostic.stage+(diagnostic.issue?' ('+diagnostic.issue+')':'')+'.':'')+(typeof slot==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(slot)?' Artwork: '+slot.replaceAll('_',' ')+'.':'');
  }
  const limit = msg.match(/Guest generation limit reached\.(?: Sign in to create more games\.)?|Daily generation quota exceeded\.(?: Please return tomorrow\.)?/i);
  if (limit) return isGuestLimit(limit[0]) ? 'Your free guest session is over — you have used all of your free AI generations. Sign in (it\'s free) to keep creating games.' : limit[0];
  const slot = typeof cause?.slot==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(cause.slot)?cause.slot:null;
  return generationFailureMessage(classifyGenerationError(cause))+(slot?' Artwork: '+slot.replaceAll('_',' ')+'.':'');
};

// The built-in-world boot shape (config + static art routing).
export const buildStaticBoot = (config, themeKey, notice = null) => ({
  config: {
    ...config,
    themeKey,
    dynamicAssetUrls: null,
    preloadedImages: null,
    assetMeta: null,
    ...(notice ? { staticNotice: notice } : {})
  },
  preloadedImages: null,
  assetMeta: null,
  fromCache: false,
  staticBoot: true
});

const BUILT_IN_GAME_NAMES = {
  runner: 'Built-in Runner',
  platformer: 'Built-in Action Quest',
  shooter: 'Built-in Shooter Arena',
};

export function buildPromptFallback(config, themeKey, reason) {
  const fallback = buildStaticBoot({
    ...config,
    gameName: BUILT_IN_GAME_NAMES[config.gameType] || 'Built-in game',
    artFamily: 'retro', artFamilyChoice: 'auto',
    gameId: null,
    secondaryThemeKey: null,
    assetMetaLite: null,
  }, themeKey, `${reason} Playing with built-in artwork instead.`);
  return { ...fallback, fallbackReason: reason };
}

// Gemini is unavailable (no key / quota / fatal slot) or Cache only missed.
//  - The prompt names a built-in world (lava, forest…): boot that world's curated
//    art WITH a visible notice saying why.
//  - A custom world ("Japan", "clockwork castle") has no built-in equivalent. Booting
//    a RANDOM world under the player's title silently showed "Japan" as a space level,
//    so this rejects with a choice to retry or play with built-in artwork.
//    Cancellations always propagate before this is reached.
const buildFallbackBoot = ({ config, onProgress, reason = null, cacheOnlyMiss = false, failureKind = null, failureCause = null }) => {
  const why = reason || describeFailure(null);
  bumpStats('staticMiss');
  if (!isCoherentFamily(config.artFamily) && THEME_KEYS.includes(config?.themeKey)) {
    const themeKey = config.themeKey;
    timeAnnotate({ staticWorld: themeKey, staticWorldMatched: true });
    const fallback = buildPromptFallback(config, themeKey, why);
    onProgress?.(`[CACHE] ${fallback.config.staticNotice}`, null);
    return { ...fallback, failureKind };
  }
  timeAnnotate({ staticWorld: null, staticWorldMatched: false, fallbackChoice: true });
  const err = new Error(cacheOnlyMiss
    ? 'Cache only is ON and nothing cached matches this prompt.'
    : isCoherentFamily(config.artFamily) ? `${why} Coherent artwork is not ready. Retry or explicitly choose built-in art.` : `${why} This prompt has no built-in world to fall back to.`);
  err.needsFallbackChoice = true;
  if(failureKind)err.kind=failureKind;
  const diagnostic=motionFailureDiagnostic(failureCause);
  if(diagnostic){err.motionStage=diagnostic.stage;err.slot=diagnostic.slot;err.motionIssue=diagnostic.issue;}
  err.fallbackReason = cacheOnlyMiss
    ? 'Cache only is ON and nothing cached matches this prompt.'
    : isCoherentFamily(config.artFamily) ? `${why} Coherent artwork is not ready.` : why;
  err.cacheOnlyMiss = cacheOnlyMiss;
  err.fallbackConfig = config;
  throw err;
};

// Fresh generation with the fallback: a Gemini failure (no key, exhausted
// quota, fatal slot) never dead-ends the boot — it falls back to built-in
// theme art. Cancellations always propagate.
// promptKey MUST be forwarded: it was dropped here (2026-09-27 → 2026-11-05), so
// fresh runs were persisted without a key and exact prompt hits never happened.
const generateWithFallback = async ({ config, userPrompt, promptKey = null, onProgress, cancelToken, t0, extraCost = null, admission }) => {
  try {
    return await generateAndCache({ config, userPrompt, promptKey, onProgress, cancelToken, t0, extraCost, admission });
  } catch (err) {
    if (err?.cancelled || classifyGenerationError(generationFailureCause(err))==='safety') throw err;
    console.warn('[AssetCache] Fresh generation failed — using built-in theme art:', err?.message || err);
    return buildFallbackBoot({
      config, onProgress, reason: describeFailure(err), failureKind: classifyGenerationError(generationFailureCause(err)),failureCause:err
    });
  }
};

export function generateOrRestoreAssets(options) {
  return withGameAdmission(options.admission, async (admission) => {
    const result=await generateOrRestoreAssetsInRun({ ...options, admission });
    if(result?.preloadedImages?.loot_chest&&result.preloadedImages.loot_chest_open)result.config={...result.config,loot:{...result.config.loot,version:1,chests:true}};
    return result;
  });
}

async function generateOrRestoreAssetsInRun({ admission, config, userPrompt = '', promptKey = null, onProgress, cancelToken, cacheOnlyOverride=false,exactOnly=false,libraryOnly=false,preparedCandidates=null,libraryProbe=false }) {
  const artFamily = resolveFamily(config.artFamilyChoice || config.artFamily, userPrompt || config.sourcePrompt);
  config = { ...config, artFamily, worldComposition:worldComposition(config.gameType,userPrompt||config.sourcePrompt) };
  if (promptKey && isCoherentFamily(artFamily)) promptKey += '|art:' + artFamily + '|pack:' + premiumPackRevision(config.gameType,artFamily) + '|view:' + config.worldComposition;
  if(promptKey&&config.contextualArtQuality===true)promptKey+='|context-art:'+CONTEXT_ART_REV;
  const t0 = performance.now();
  const cacheOnly = libraryOnly||cacheOnlyOverride===true||readCacheOnly();

  // Force fresh (or demo mode, which forces it too — showcase art must never be a
  // silent cache reuse): straight to generation, no lookup, no matcher. Persists
  // normally, so an identical demo-mode prompt later exact-hits its own q2 entry.
  if (!cacheOnly && !import.meta.env.PLAYMINT_FIXTURE_PREVIEW && (readForceFresh() || readDemoMode())) {
    onProgress?.('[CACHE] Force fresh is ON — skipping cache lookup and matching; generating new art for this prompt.', null);
    timeAnnotate({ forcedFresh: true });
    return generateWithFallback({ config, userPrompt, promptKey, onProgress, cancelToken, t0, admission });
  }

  // Tier 1 — exact prompt match: instant whole-set restore, exactly $0.
  if (promptKey) {
    const compatible=entry=>entry?.schemaVersion===SCHEMA_VERSION&&cachedFamily(entry)===artFamily&&canReusePremiumPack(entry,artFamily,config.gameType,config.worldComposition)&&(!config.contextualArtQuality||entry.assetMeta?.contextArt?.revision===CONTEXT_ART_REV)&&(!entry.config?.gameType||entry.config.gameType===config.gameType)&&!entry.derivedFrom&&!entry.assetMeta?.derivedFrom;
    let entry=await backend.findByPromptKey(promptKey),shared=false;
    if(!compatible(entry)){entry=await server.findByPromptKey(promptKey,compatible);shared=!!entry;}
    if(shared)await backend.putGame(entry);
    timeMark('cache-lookup');
    if (entry && entry.schemaVersion === SCHEMA_VERSION && cachedFamily(entry) === artFamily && canReusePremiumPack(entry,artFamily,config.gameType,config.worldComposition) && (!entry.config?.gameType || entry.config.gameType === config.gameType)) {
      try {
        const rehydrated = await rehydrateEntry(entry, cancelToken);
        if (!hasPremiumCoreImages(rehydrated,artFamily,config.gameType)) throw new Error('Incomplete cached premium pack');
        timeMark('rehydrate');
        backend.touch(entry.id);
        // An exact hit (same prompt typed again, or a Quick Start — every Quick
        // Start of a mode shares one preset entry) must not replay characters
        // drawn before today's sprite checks: redraw just those, persist the fixed
        // set as a NEW entry under the same key (newest access wins next time).
        const stale = cacheOnly || !isGeminiConfigured() ? [] : staleCharacterSlots(entry.assetMeta, rehydrated, config?.gameType);
        if (!isCoherentFamily(artFamily) && !cacheOnly && isGeminiConfigured() && config?.gameType === 'shooter' && !rehydrated.obstacle) stale.push('obstacle');
        if (stale.length && isCoherentFamily(artFamily)) throw new Error('Premium pack needs a full refresh');
        if (stale.length) {
          onProgress?.(`[CACHE] Exact match found, but its characters predate today's sprite checks — redrawing: ${stale.join(', ')}`, 78);
          const label = entry.config?.gameName || entry.sourcePrompt || entry.id.slice(0, 8);
          const redrawn = await redrawOverEntry({
            entry, baseImages: rehydrated, slots: stale,
            config: { ...artOnlyConfig(entry.config), ...config, sourcePrompt: entry.sourcePrompt || userPrompt || '' },
            userPrompt, promptKey, onProgress, cancelToken, t0, label, admission,
            reason: 'exact hit with characters drawn before today\'s checks'
          });
          return {
            config: { ...artOnlyConfig(entry.config), artFamily, artFamilyChoice: config.artFamilyChoice, gameType: config.gameType, gameId: redrawn.gameId, sourcePrompt: entry.sourcePrompt || '', dynamicAssetUrls: true },
            preloadedImages: redrawn.preloadedImages,
            assetMeta: redrawn.assetMeta,
            fromCache: true
          };
        }
        const audited = await auditRestoredArt(rehydrated, restoredMeta(entry));
        const preloadedImages = audited.preloadedImages;
        if(config.contextualArtQuality&&qualifiedStyleIssues({...config,sourcePrompt:userPrompt,preloadedImages,assetMeta:audited.assetMeta},artFamily).length)throw Error('Cached context artwork needs qualification');
        onProgress?.('[CACHE] Exact match found — restored artwork from compatible cache ($0 artwork this run)', 90);
        onProgress?.('[CACHE] Want a fresh look? Open the Creator Panel in-game and ask it to redraw everything.', null);
        const assetMeta = {
          ...audited.assetMeta,
          cost: zeroCost(),
          run: runInfo('exact', t0, {
            matchedGameId: entry.id,
            reusedSlots: Object.keys(preloadedImages),
            generatedSlots: [],
            estUsd: 0
          })
        };
        bumpStats('exact');
        return {
          config: { ...artOnlyConfig(entry.config), artFamily, artFamilyChoice: config.artFamilyChoice, gameType: config.gameType, gameId: entry.id, sourcePrompt: entry.sourcePrompt || '', dynamicAssetUrls: true },
          preloadedImages,
          assetMeta,
          fromCache: true
        };
      } catch (err) {
        if (err?.cancelled||isPaidAiUnavailable(err)) throw err;
        // Premium compatibility failures are cache misses, not corruption. Keep
        // the original local art available to saved games even when it cannot
        // satisfy this new request.
        if (!isCoherentFamily(artFamily)) backend.deleteGame(entry.id); // legacy corrupt entry recovery
      }
    } else if (entry && entry.schemaVersion !== SCHEMA_VERSION) {
      backend.deleteGame(entry.id); // schema mismatch — drop
    }
  }

  if(exactOnly)return null; // No paid matching, generation or unrelated fallback.
  if(preparedCandidates){if(cacheOnly||!import.meta.env.PLAYMINT_HYBRID_PREVIEW)throw Error('Prepared completion is disabled.');return generateAndCache({config,userPrompt,promptKey,onProgress,cancelToken,t0,admission,preparedCandidates});}
  if(libraryOnly)return generateAndCache({config,userPrompt,promptKey,onProgress,cancelToken,t0,admission,libraryOnly:true,libraryProbe});

  // Tier 2 — matched reuse (prompt runs only; presets keep their exact key).
  // `box` carries the matcher call's cost out of a no-match so the fresh run
  // below still owns that spend in its report.
  const box = {};
  if (!config.contextualArtQuality&&String(userPrompt || '').trim()) {
    try {
      const reused = await tryMatchedReuse({ config, userPrompt, promptKey, onProgress, cancelToken, cacheOnly, t0, box, admission });
      if (reused) return reused;
    } catch (err) {
      if (!isPaidAiUnavailable(err)||classifyGenerationError(generationFailureCause(err))==='safety') throw err;
      return buildFallbackBoot({ config, onProgress, reason: describeFailure(err), failureKind:classifyGenerationError(generationFailureCause(err)) });
    }
  }

  // Tier 3 — cache-only miss: never dead-end. Built-in theme art, the prompt's
  // own world if it has one and a random one if it doesn't.
  if (cacheOnly) {
    return buildFallbackBoot({ config, onProgress, reason: 'Cache only is ON and nothing cached matches this prompt.', cacheOnlyMiss: true });
  }

  // A compatible exact V2 world can be upgraded without redrawing its backdrop or
  // original material. Never fall through to a full paid generation after an attempted upgrade.
  if(config.gameType==='platformer'&&isCoherentFamily(artFamily)&&premiumPackRevision(config.gameType,artFamily)<5){
    let local=[],remote=[];
    try{local=await backend.listGames()||[];}catch{/* local unavailable */}
    try{remote=await server.listGames()||[];}catch{/* remote unavailable */}
    const candidates=[...new Map([...remote,...local].filter(e=>questUpgradeCandidate(e,config,userPrompt)).map(e=>[e.id,e])).values()].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
    for(const candidate of candidates.slice(0,4)){
      const loaded=await loadEntryImages(candidate.id,cancelToken);
      if(!loaded||!questUpgradeReady(loaded.entry,loaded.images,config,userPrompt))continue;
      try{
        const result=await upgradeQuestPack({entry:loaded.entry,images:loaded.images,config,userPrompt,onProgress,cancelToken,admission});
        const gameId=newGameId(),cost=mergeCosts(box.matcherCost,result.assetMeta.cost);
        const preloadedImages=result.preloadedImages,assetMeta=result.assetMeta;
        const reusedSlots=Object.keys(preloadedImages).filter(slot=>['cache','catalog'].includes(assetMeta.slots?.[slot]?.source));
        assetMeta.cost=cost;assetMeta.run=runInfo('reuse-partial',t0,{matchedGameId:loaded.entry.id,reusedSlots,generatedSlots:Object.keys(preloadedImages).filter(s=>!reusedSlots.includes(s)),estUsd:cost.estUsd});
        const stampedConfig={...artOnlyConfig(loaded.entry.config),...config,gameId,sourcePrompt:userPrompt,dynamicAssetUrls:true};
        await persistRun({id:gameId,promptKey,sourcePrompt:userPrompt,config:stampedConfig,preloadedImages,assetMeta});
        return {config:stampedConfig,preloadedImages,assetMeta,fromCache:false};
      }catch(err){
        if(err?.cancelled)throw err;
        return buildFallbackBoot({config,onProgress,reason:describeFailure(err),failureKind:classifyGenerationError(generationFailureCause(err))});
      }
    }
    if(candidates.length)return buildFallbackBoot({config,onProgress,reason:'The previous premium artwork could not be loaded for a targeted upgrade. No full regeneration was started.'});
  }
  return generateWithFallback({ config, userPrompt, promptKey, onProgress, cancelToken, t0, extraCost: box.matcherCost, admission });
}

// ── Quick Start world pool (2026-11-07) ──────────────────────────────────────
// See src/game/quickStart.js. Each pool world stores its art under its own key
// (makeQuickStartKey); the newest entry under a key wins, locally or on the
// shared server population. A world with no entry yet starts from its pinned
// base set (characters drawn/redrawn once, persisted under the key) or, for the
// self-filling top-down pool, a fresh generation.

// Pool key → newest { id, createdAt } across this browser and the server cards.
export async function listQuickStartEntries() {
  const out = new Map();
  const consider = (e) => {
    if (!e?.promptKey || !String(e.promptKey).startsWith('v1|qs:') || e.schemaVersion !== SCHEMA_VERSION) return;
    const cur = out.get(e.promptKey);
    if (!cur || (e.createdAt || 0) > (cur.createdAt || 0)) out.set(e.promptKey, { id: e.id, createdAt: e.createdAt || 0 });
  };
  try { for (const e of (await backend.listGames()) || []) consider(e); } catch { /* local cache unavailable */ }
  try { for (const c of (await server.listGames()) || []) consider(c); } catch { /* server unavailable */ }
  return out;
}

// Local first, else the server (written back locally). Any restorable version.
async function loadEntryImages(id, cancelToken) {
  let entry = await backend.getGame(id);
  let fromServer = false;
  if (!isRestorable(entry)) {
    entry = await server.getGame(id);
    fromServer = !!entry;
  }
  if (!isRestorable(entry)) return null;
  try {
    const images = await rehydrateEntry(entry, cancelToken);
    if (fromServer) backend.putGame(entry);
    else backend.touch(entry.id);
    return { entry, images, fromServer };
  } catch (err) {
    if (err?.cancelled) throw err;
    return null;
  }
}

/**
 * Art for one Quick Start world. Returns the usual generation result shape
 * ({ config, preloadedImages, assetMeta, fromCache }) or null when the world
 * cannot be served (the caller picks another world or boots a built-in one).
 * `config` is the Quick Start's own config (it is NOT replaced: only art routing
 * comes back). `knownEntries` is listQuickStartEntries() when the caller already
 * has it. `generate` allows a fresh run (top-down self-fill).
 * `warm` (the warm-up tool) awaits the server upload.
 */
export function restoreQuickStartWorld(options) {
  return withGameAdmission(options.admission, (admission) => restoreQuickStartWorldInRun({ ...options, admission }));
}

async function restoreQuickStartWorldInRun({ admission, world, view, config, knownEntries = null, generate = false, onProgress, cancelToken, warm = false, forceRedraw = false }) {
  const t0 = performance.now();
  const key = makeQuickStartKey(view, world.id);
  // 'runner' view = the Runner's own pool (sprinter heroes); 'side' = Action Quest's.
  const artType = view === 'topdown' ? 'shooter' : view === 'runner' ? 'runner' : 'platformer';
  const cacheOnly = readCacheOnly();
  const canSpend = !cacheOnly && isGeminiConfigured();

  // Force fresh / demo: new art from the world prompt, never written to the pool.
  if (canSpend && !warm && (readForceFresh() || readDemoMode())) {
    onProgress?.(`[CACHE] Force fresh is ON — drawing a new ${world.label} world (not added to the Quick Start pool).`, null);
    return generateWithFallback({ config, userPrompt: world.prompt, promptKey: null, onProgress, cancelToken, t0, admission });
  }

  const known = knownEntries || await listQuickStartEntries();
  const ids = [known.get(key)?.id, world.baseArtId].filter(Boolean);
  for (const id of ids) {
    const loaded = await loadEntryImages(id, cancelToken);
    if (!loaded) continue;
    const { entry, images } = loaded;
    const isBase = id === world.baseArtId && id !== known.get(key)?.id;
    // What this set still needs before a NEW game may use it.
    const slots = [];
    if (canSpend) {
      slots.push(...staleCharacterSlots(entry.assetMeta, images, artType));
      if (view !== 'topdown' && !slots.includes('player_sheet') && (!images.player || (view === 'runner' && isBase))) slots.push('player_sheet');
      if (view === 'side' && !images.projectile) slots.push('projectile');
      if (view === 'topdown' && !images.obstacle) slots.push('obstacle');
      // Warm-up redo: redraw the hero even when its stored rev is current (new animation method).
      if (forceRedraw && view !== 'topdown' && !slots.includes('player_sheet')) slots.push('player_sheet');
    }
    const label = world.label;
    if (slots.length) {
      onProgress?.(`[CACHE] Quick Start world "${label}" — drawing ${slots.includes('player_sheet') || slots.includes('player') ? 'its animated player' : 'missing art'} once (${slots.join(', ')}); free for everyone after this.`, 78);
      const redrawn = await redrawOverEntry({
        entry, baseImages: images, slots,
        config: { ...artOnlyConfig(entry.config), ...config, gameType: artType, sourcePrompt: world.prompt },
        userPrompt: world.prompt, promptKey: key, onProgress, cancelToken, t0, label,
        admission: warm ? admission : false,
        reason: isBase ? 'Quick Start world: first use of a pooled art set' : 'Quick Start world: characters predate today\'s checks',
        tier: 'quickstart', awaitServer: warm, bailOnFail: true
      });
      if (!redrawn && warm) throw new Error('redraw failed (not stored)');
      if (redrawn) {
        return {
          config: { ...config, gameId: redrawn.gameId, sourcePrompt: world.prompt, dynamicAssetUrls: true },
          preloadedImages: redrawn.preloadedImages,
          assetMeta: redrawn.assetMeta,
          fromCache: true,
          quickStart: { worldId: world.id, upgraded: true }
        };
      }
    }
    const audited = await auditRestoredArt(images, restoredMeta(entry));
    onProgress?.(`[CACHE] Quick Start world "${label}" — restored from the shared pool ($0 this run)`, 90);
    bumpStats('exact');
    return {
      config: { ...config, gameId: entry.id, sourcePrompt: world.prompt, dynamicAssetUrls: true },
      preloadedImages: audited.preloadedImages,
      assetMeta: {
        ...audited.assetMeta,
        cost: zeroCost(),
        run: runInfo('quickstart', t0, { matchedGameId: entry.id, matchedLabel: label, reusedSlots: Object.keys(images), generatedSlots: [], estUsd: 0 })
      },
      fromCache: true,
      quickStart: { worldId: world.id, upgraded: false }
    };
  }

  if (generate && canSpend) {
    onProgress?.(`[CACHE] New Quick Start world "${world.label}" — generating it once; every later Quick Start reuses it for free.`, 76);
    const gen = await generateWithFallback({ config: { ...config, gameType: artType }, userPrompt: world.prompt, promptKey: key, onProgress, cancelToken, t0, admission });
    if (!gen.staticBoot) {
      return { ...gen, config: { ...config, gameId: gen.config.gameId, sourcePrompt: world.prompt, dynamicAssetUrls: true }, quickStart: { worldId: world.id, generated: true } };
    }
    return isPaidAiUnavailable({ kind: gen.failureKind }) ? gen : null;
  }
  return null;
}

/**
 * Warm-up (console: window.__PM_WARM_QUICKSTART()). Upgrades every pinned
 * side-view world once — draws the animated player (and a missing projectile)
 * through the real pipeline and uploads the result under the world's key — so
 * production Quick Starts are instant and $0 from the first click. Sequential,
 * budget-capped, resumable (worlds that already have an entry are skipped).
 */
export async function warmQuickStartPool({ view = 'side', budgetUsd = 4, redo = [] } = {}) {
  if (!isGeminiConfigured()) { console.warn('[QS-WARM] No Gemini key — nothing to do.'); return []; }
  if (readCacheOnly()) { console.warn('[QS-WARM] "Cache only" is ON in this browser — turn it off (ScreenZero top-right) and run again.'); return []; }
  const known = await listQuickStartEntries();
  const report = [];
  let total = 0;
  for (const world of QUICK_START_WORLDS[view] || []) {
    if (!world.baseArtId) continue;
    const key = makeQuickStartKey(view, world.id);
    if (known.has(key) && !redo.includes(world.id)) { report.push({ world: world.id, status: 'already warm', id: known.get(key).id }); continue; }
    if (total >= budgetUsd) { report.push({ world: world.id, status: 'skipped (budget)' }); continue; }
    const t0 = performance.now();
    console.log(`[QS-WARM] ${world.label}…`);
    try {
      const res = await restoreQuickStartWorld({
        world, view, knownEntries: known, warm: true, forceRedraw: redo.includes(world.id),
        config: { gameType: view === 'topdown' ? 'shooter' : view === 'runner' ? 'runner' : 'platformer', themeKey: world.theme, sourcePrompt: world.prompt, dynamicAssetUrls: true },
        onProgress: (text) => { if (text) console.log(`   ${text}`); }
      });
      const usd = res?.assetMeta?.cost?.estUsd || 0;
      total += usd;
      const player = res?.assetMeta?.slots?.player;
      report.push({
        world: world.id, status: res ? (res.quickStart?.upgraded ? 'upgraded' : 'reused as-is') : 'FAILED',
        id: res?.config?.gameId || null, estUsd: Math.round(usd * 1000) / 1000,
        animated: !!player?.frames, runFrames: player?.frames?.runFrameCount ?? null,
        secs: Math.round((performance.now() - t0) / 1000)
      });
    } catch (err) {
      report.push({ world: world.id, status: `FAILED: ${err?.message || err}` });
    }
  }
  console.table(report);
  console.log(`[QS-WARM] done — ≈$${total.toFixed(2)}`);
  return report;
}

/**
 * Fresh generation + cache persist (the ladder's tier 3, also the bulk runner's
 * engine). skipSlots skips whole slots ('player' = playerless population sets);
 * awaitPersist makes the local put AND Blob upload complete before returning.
 */
export async function generateAndCache({ config, userPrompt = '', promptKey = null, onProgress, cancelToken, skipSlots = [], awaitPersist = false, t0 = null, extraCost = null, trackStats = true, admission, libraryOnly=false,preparedCandidates=null,libraryProbe=false }) {
  if(libraryProbe&&!libraryOnly)throw Error('Library probe must run without paid generation.');
  const started = t0 ?? performance.now();
  let legacyReference = null, sharedWorldBases=[];
  if (isCoherentFamily(config.artFamily) && (libraryOnly||!readCacheOnly()) && !skipSlots.length) {
    // A selected curated Quick Start world provides an explicit, same-view background reference.
    // Otherwise use only an exact same-world and same-mode reference, never a loose theme match.
    try {
      const view = config.gameType === 'shooter' ? 'topdown' : 'side';
      const world = QUICK_START_WORLDS[view]?.find(w=>(!config.quickStartWorld||w.id===config.quickStartWorld) && w.prompt===userPrompt && w.baseArtId);
      if (world) {
        const loaded=await loadEntryImages(world.baseArtId,cancelToken);
        if (loaded?.images?.background_far && (loaded.entry.assetMeta?.view || 'side')===view) legacyReference={id:world.baseArtId,image:loaded.images.background_far};
      }
      const local = legacyReference ? [] : (await backend.listGames()) || [];
      let match = local.find(e => isLegacyWorldReference(e,userPrompt,config.gameType));
      if (!legacyReference && !match) match = (await server.listGames()).find(e => isLegacyWorldReference(e,userPrompt,config.gameType));
      if (match) {
        const loaded = await loadEntryImages(match.id,cancelToken);
        if (loaded?.images?.background_far && isLegacyWorldReference(loaded.entry,userPrompt,config.gameType)) {
          legacyReference = { id: match.id, image: loaded.images.background_far };
        }
      }
      if((libraryOnly||(!readForceFresh()&&!readDemoMode()))&&isDefaultAssetDirections(config,userPrompt)){
        const candidates=[...new Map([...await server.listGames(),...local].filter(e=>sharedWorldCandidate(e,config,userPrompt)).map(e=>[e.id,e])).values()];
        const exact=e=>String(e.sourcePrompt||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()===String(userPrompt||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
        const relevance=e=>scoreLibraryRecord({subject:e.sourcePrompt,keywords:e.assetMeta?.tags||[],name:e.config?.gameName},userPrompt);
        candidates.sort((a,b)=>Number(exact(b))-Number(exact(a))||relevance(b)-relevance(a)||neutralLibrarySlots(b).length-neutralLibrarySlots(a).length||(b.createdAt||0)-(a.createdAt||0));
        for(const candidate of candidates.slice(0,3)){
          const loaded=await loadEntryImages(candidate.id,cancelToken);
          if(loaded&&isDefaultAssetDirections(loaded.entry.config,loaded.entry.sourcePrompt)&&sharedWorldCandidate(loaded.entry,config,userPrompt))sharedWorldBases.push(loaded);
        }
      }
      if(legacyReference) onProgress?.('[ART] Upgrading the matching existing world without overwriting its original artwork.',null);
    } catch (error) { if (error?.cancelled) throw error; }
  }
  const { preloadedImages, assetMeta } = await generateGameAssets({ config, userPrompt, onProgress, cancelToken, skipSlots, admission, legacyReference,sharedWorldBases,libraryOnly,preparedCandidates });
  timeMark('assets-generated');
  // Run-truth telemetry: every generated slot is provenance-marked, the run cost
  // includes any pre-generation matcher spend, and the run block records timing.
  for (const m of Object.values(assetMeta.slots || {})) {
    if (m && !m.dropped && !['cache','catalog'].includes(m.source)) m.source = 'generated';
  }
  const cost = mergeCosts(extraCost, assetMeta.cost);
  assetMeta.cost = cost;
  const reusedSlots=Object.keys(preloadedImages).filter(slot=>['cache','catalog'].includes(assetMeta.slots?.[slot]?.source));
  const tier=reusedSlots.length?'reuse-partial':'fresh';
  assetMeta.run = runInfo(tier, started, {
    reusedSlots,generatedSlots:Object.keys(preloadedImages).filter(slot=>!reusedSlots.includes(slot)),
    ...(reusedSlots.length?{matchedGameId:assetMeta.slots?.background_far?.reusedFrom||assetMeta.slots?.[reusedSlots[0]]?.reusedFrom}:{}),estUsd:cost.estUsd
  });
  if (trackStats&&!libraryProbe) bumpStats(reusedSlots.length?'reusePartial':'fresh', cost.estUsd, extraCost?.estUsd || 0);
  const gameId = newGameId();
  const stampedConfig = { ...config, gameId, sourcePrompt: config?.sourcePrompt ?? userPrompt ?? '', ...(preloadedImages.loot_chest&&preloadedImages.loot_chest_open?{loot:{...config.loot,version:1,chests:true}}:{}) };
  // A speculative free-creation library probe must never publish an unaccepted
  // result to the shared cache. The caller commits only after prompt/style/slot gates.
  if(libraryProbe){
    let accepted=false;
    const commitLibraryProbe=async()=>{
      if(accepted||cancelToken?.cancelled||assetMeta.visualQuality?.coherence?.candidateOnly)return;
      accepted=true;
      if(trackStats)bumpStats(reusedSlots.length?'reusePartial':'fresh',cost.estUsd,extraCost?.estUsd||0);
      await persistRun({id:gameId,promptKey,sourcePrompt:stampedConfig.sourcePrompt,config:stampedConfig,preloadedImages,assetMeta},{awaitServer:awaitPersist});
    };
    return {config:stampedConfig,preloadedImages,assetMeta,fromCache:false,commitLibraryProbe};
  }
  // Preview source rights/quality are not approved: never upload mixed candidate packs.
  if(assetMeta.visualQuality?.coherence?.candidateOnly)return {config:{...stampedConfig,autoSaveExempt:true},preloadedImages,assetMeta,fromCache:false};
  const persist = persistRun(
    { id: gameId, promptKey, sourcePrompt: stampedConfig.sourcePrompt, config: stampedConfig, preloadedImages, assetMeta },
    { awaitServer: awaitPersist }
  );
  if (awaitPersist) await persist;
  return { config: stampedConfig, preloadedImages, assetMeta, fromCache: false };
}

// A NEW game derived from existing art (a remix applied over its parent's art):
// fresh id, persisted under the derived prompt's key, never touching the parent's
// entry. Returns the stamped config.
export function saveDerivedGame({ config, preloadedImages, assetMeta, promptKey = null, sourcePrompt = '' }) {
  const gameId = newGameId();
  const stamped = { ...config, gameId, sourcePrompt, dynamicAssetUrls: true };
  persistRun({ id: gameId, promptKey, sourcePrompt, config: stamped, preloadedImages, assetMeta });
  return stamped;
}

// Art ids are IMMUTABLE (2026-11-05). Exact hits, Quick Start and whole-set
// reuse hand several games — and users — the SAME art id, and the old
// updateGameArt() re-uploaded an edit under that id: "Purple Alien Dash" in
// Community now opened the "African City Dash" world somebody else had edited
// in. Every change of pixels (Quick Edit restyle, background player repair) now
// becomes a NEW id that points back at its base; the base is never touched, and
// the server refuses overwrites (api/games/upload.js).
// Forks answer only their own id: no promptKey (an exact hit on the original
// prompt must get the original) and excluded from the matcher (derivedFrom).
// Returns { gameId, persisted } — await `persisted` before pointing a saved row
// at the new id.
export function forkGameArt({ baseId = null, config, preloadedImages, assetMeta, instruction = '' }) {
  const gameId = newGameId();
  const base = String(config?.sourcePrompt || '').trim();
  const edit = String(instruction || '').trim();
  const sourcePrompt = edit && !base.toLowerCase().includes(edit.toLowerCase())
    ? (base ? `${base}, ${edit}` : edit)
    : base;
  const meta = { ...(assetMeta || {}), derivedFrom: baseId || null };
  const persisted = persistRun({
    id: gameId,
    promptKey: null,
    sourcePrompt,
    config: { ...(config || {}), gameId },
    preloadedImages,
    assetMeta: meta
  });
  return { gameId, persisted };
}

// Share-link / F5 restore path: id → rehydrated game, or null (miss/corrupt).
// Local first; on a local miss the server cache (Vercel Blob) is tried, and a
// server hit is written back into IndexedDB so the next open on this device is
// instant and free.
export async function getGameById(id) {
  const t0 = performance.now();
  let entry = await backend.getGame(id);
  timeMark('cache-lookup');
  let fromServer = false;
  // A local copy in a version we can't read must not hide the server copy.
  if (!isRestorable(entry)) {
    entry = await server.getGame(id);
    fromServer = !!entry;
    timeMark('server-fetch');
  }
  if (!isRestorable(entry)) return null;
  try {
    const preloadedImages = await rehydrateEntry(entry);
    timeMark('rehydrate');
    timeAnnotate({ source: fromServer ? 'server' : 'local' });
    if (fromServer) backend.putGame(entry);
    else backend.touch(entry.id);
    bumpStats('restored');
    // Saved / shared / Community plays show the STORED art — through today's
    // sheet gates, for free (bad idle and stained frames dropped).
    const audited = await auditRestoredArt(preloadedImages, restoredMeta(entry));
    return {
      config: { ...artOnlyConfig(entry.config), gameId: entry.id, dynamicAssetUrls: true },
      preloadedImages: audited.preloadedImages,
      assetMeta: {
        ...audited.assetMeta,
        cost: zeroCost(),
        run: runInfo('restored', t0, {
          matchedGameId: entry.id,
          // local IDB read vs a cross-device Blob download — very different
          // latencies, and the distinction the timing report is built on.
          source: fromServer ? 'server' : 'local',
          reusedSlots: Object.keys(preloadedImages),
          generatedSlots: [],
          estUsd: 0
        })
      }
    };
  } catch {
    if (!fromServer) backend.deleteGame(id); // corrupt LOCAL entry only
    return null;
  }
}

// Publish guard (2026-11-07): a game may only go public when its art can be
// restored by anyone. "Spiders" was published with art that never reached the
// server, so every visitor got the built-in world. Returns
// { ok: false } ONLY on a definite miss that this browser cannot repair by
// uploading its own copy; an unreachable store never blocks (ok, checked:false).
export async function ensureArtStored(gameId) {
  if (!gameId) return { ok: true, checked: false };
  try {
    const state = await server.probeGame(gameId);
    if (state === 'present') return { ok: true, checked: true };
    if (state === 'unknown') return { ok: true, checked: false };
    const entry = await backend.getGame(gameId);
    if (isRestorable(entry) && await server.putGame(entry)) return { ok: true, checked: true, uploaded: true };
    return { ok: (await server.probeGame(gameId)) === 'present', checked: true };
  } catch {
    return { ok: true, checked: false };
  }
}

// Share-button backfill: make sure this game's art exists on the server cache —
// covers games generated before the server backend existed and background
// uploads that failed. Cheap when already uploaded (one HEAD request).
export async function ensureUploaded(gameId) {
  if (!gameId) return false;
  try {
    if (!(await server.isAvailable())) return false;
    if (await server.hasGame(gameId)) return true;
    const entry = await backend.getGame(gameId);
    if (!entry) return false;
    return !!(await server.putGame(entry));
  } catch {
    return false;
  }
}
