// Server half of the asset cache: Vercel Blob behind the same backend interface
// as idbBackend.js (added 2026-08-13). Reads are plain fetches against the public
// store (deterministic paths: games/<id>/meta.json + games/<id>/<slot>.png);
// writes go through the /api/games/upload token endpoint via @vercel/blob/client.
//
// Feature-flagged by VITE_BLOB_BASE_URL — unset means every method resolves
// null/false and the app behaves exactly as local-only. Same error posture as the
// local backend: NEVER throw; a server-cache failure must read as a miss.
//
// v1 scope: id-keyed lookups only (share links / F5 across devices).
// findByPromptKey/touch/deleteGame are local-only concerns for now.

import { upload } from '@vercel/blob/client';
import { mark as timeMark, annotate as timeAnnotate } from '../metrics.js';
import { MELEE_CLIP_SLOT } from '../meleeClip.js';

const UPLOAD_ENDPOINT = '/api/games/upload';

let warned = false;
const warnOnce = (err) => {
  if (warned) return;
  warned = true;
  console.warn('[AssetCache/server] degraded to local-only:', err?.message || err);
};

// The store's public base URL is self-configuring: the upload endpoint derives
// it from the server-side token (GET), so no client env var is required on the
// deployed site. Memoized per session only — the GET is HTTP-cached (1h) and a
// persistent cache would go stale the moment the store is swapped.
// VITE_BLOB_BASE_URL survives as a local-dev override (plain vite has no /api).
const ENV_BASE = (import.meta.env.VITE_BLOB_BASE_URL || '').replace(/\/+$/, '');
let basePromise = null;
const resolveBase = () => {
  if (import.meta.env.PLAYMINT_FIXTURE_PREVIEW) return Promise.resolve('');
  if (ENV_BASE) return Promise.resolve(ENV_BASE);
  if (!basePromise) {
    timeMark('blob-base-discovery-start');
    basePromise = fetch(UPLOAD_ENDPOINT)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data?.baseUrl || '')
      .catch(() => '') // no endpoint (plain vite dev) or offline — local-only
      .then((base) => { timeMark('blob-base-discovery'); return base; });
  }
  return basePromise;
};

export const isAvailable = async () => !!(await resolveBase());

const metaUrl = (base, id) => `${base}/games/${id}/meta.json`;
const slotUrl = (base, id, slot) => `${base}/games/${id}/${slot}.png`;

// Remote entry → the same shape idbBackend stores, so rehydrateEntry and the
// local write-back consume it unchanged.
export const getGame = async (id) => {
  const base = id ? await resolveBase() : '';
  if (!base) return null;
  try {
    const metaRes = await fetch(metaUrl(base, id), { cache: 'no-cache' });
    if (!metaRes.ok) return null;
    const meta = await metaRes.json();
    const slots = Array.isArray(meta.slots) ? meta.slots : [];
    if (!slots.length) return null;
    timeMark('server-meta');
    const images = {};
    await Promise.all(slots.map(async (slot) => {
      try {
        const res = await fetch(slotUrl(base, id, slot));
        if (!res.ok) throw new Error(`missing slot ${slot}`);
        images[slot] = await res.blob();
      } catch (err) {
        if (slot !== MELEE_CLIP_SLOT) throw err;
      }
    }));
    if (Object.keys(images).length === 0) return null;
    timeMark('server-images');
    timeAnnotate({ bytes: Object.values(images).reduce((sum, b) => sum + (b?.size || 0), 0) });
    return {
      id,
      schemaVersion: meta.schemaVersion,
      promptKey: meta.promptKey || null,
      sourcePrompt: meta.sourcePrompt || '',
      createdAt: meta.createdAt || Date.now(),
      lastAccess: Date.now(),
      config: meta.config || null,
      assetMeta: meta.assetMeta || null,
      images
    };
  } catch (err) {
    warnOnce(err);
    return null;
  }
};

// Three-state probe (2026-11-07): 'present' | 'missing' (a definite 404) |
// 'unknown' (no store configured, offline, CDN error). Callers that HIDE or
// REFUSE something act only on 'missing' — a flaky network must never make a
// Community game disappear or block a publish.
export const probeGame = async (id, { timeoutMs = 0 } = {}) => {
  const base = id ? await resolveBase() : '';
  if (!base) return 'unknown';
  const ctrl = timeoutMs && typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(metaUrl(base, id), { method: 'HEAD', signal: ctrl?.signal });
    if (res.ok) return 'present';
    return res.status === 404 ? 'missing' : 'unknown';
  } catch {
    return 'unknown';
  } finally {
    if (timer) clearTimeout(timer);
  }
};

// Cheap existence probe for ensureUploaded (no image downloads).
export const hasGame = async (id) => {
  const base = id ? await resolveBase() : '';
  if (!base) return false;
  try {
    const res = await fetch(metaUrl(base, id), { method: 'HEAD', cache: 'no-cache' });
    return res.ok;
  } catch {
    return false;
  }
};

// Upload budget (client side). The token endpoint refuses files over 4MB (api/games/upload.js),
// and one refused file used to take the WHOLE set down: meta.json (the "entry complete" marker)
// is uploaded last, so a 403 on any image meant the game was never listed and shared links lost
// their art (2026-11-20: the 4:3 shooter ground plate, 2048x1536, crossed 4MB). The standard fix
// is to enforce the budget where the bytes are made: an over-budget PNG is progressively
// downscaled (x0.85 per step, smooth resample) until it fits, instead of being sent to fail.
// The scene reads each texture's real size, so a smaller plate is only slightly softer.
export const UPLOAD_BUDGET_BYTES = 3.6 * 1024 * 1024;
export async function fitForUpload(blob, budget = UPLOAD_BUDGET_BYTES) {
  if (!blob || blob.size <= budget || typeof createImageBitmap !== 'function') return blob;
  try {
    const bmp = await createImageBitmap(blob);
    let scale = 1;
    let out = blob;
    for (let i = 0; i < 8 && out.size > budget; i++) {
      scale *= 0.85;
      const w = Math.max(64, Math.round(bmp.width * scale));
      const h = Math.max(64, Math.round(bmp.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, w, h);
      out = await new Promise((resolve) => canvas.toBlob((b) => resolve(b || out), 'image/png'));
    }
    bmp.close?.();
    return out;
  } catch {
    return blob; // never worse than before: send the original
  }
}

export const putGame = async (entry) => {
  if (!entry?.id || !entry.config) return null;
  if (!(await resolveBase())) return null; // no store reachable — stay local-only
  try {
    const slots = Object.keys(entry.images || {});
    if (!slots.length) return null;
    const opts = { access: 'public', handleUploadUrl: UPLOAD_ENDPOINT };
    // Paths are write-once (the endpoint refuses overwrites). A retry of a
    // half-finished upload re-sends identical bytes, so "already exists" IS
    // success here.
    const put = (path, body, contentType) => upload(path, body, { ...opts, contentType })
      .catch((err) => { if (!/already exists/i.test(err?.message || '')) throw err; });
    await Promise.all(slots.map(async (slot) => {
      const blob=entry.images[slot],frames=entry.assetMeta?.slots?.[slot]?.frames;
      // Never resize an atlas without simultaneously changing its frame manifest.
      // Keep oversized sheets local rather than publishing an unreadable animation.
      if(frames&&blob.size>UPLOAD_BUDGET_BYTES)throw new Error('Animation atlas exceeds upload budget: '+slot);
      return put(`games/${entry.id}/${slot}.png`,frames?blob:await fitForUpload(blob),'image/png');
    }));
    // meta.json goes LAST: its presence is the "entry complete" marker the read
    // path and hasGame() key on, so a half-finished upload never looks whole.
    const meta = {
      schemaVersion: entry.schemaVersion,
      promptKey: entry.promptKey || null,
      sourcePrompt: entry.sourcePrompt || '',
      createdAt: entry.createdAt || Date.now(),
      config: entry.config,
      assetMeta: entry.assetMeta || null,
      slots
    };
    await put(`games/${entry.id}/meta.json`,
      new Blob([JSON.stringify(meta)], { type: 'application/json' }), 'application/json');
    return entry.id;
  } catch (err) {
    warnOnce(err);
    return null;
  }
};

// My Games card art (added 2026-09-27). Same store, same token endpoint, same
// deterministic-path contract — the endpoint's ALLOWED_PATH regex already admits
// `games/<id>/thumbnail.png` ([a-z][a-z0-9_]{0,31}\.png), so no server change was
// needed. It is deliberately NOT listed in meta.json's `slots`, so the game
// restore path (getGame) never downloads it as art.
// Keyed by the saved ROW id with a unique name per capture (2026-11-05): the old
// `games/<art_id>/thumbnail.png` was shared by every game using that art set, so
// one game's save replaced another game's card and social-preview image, and a
// fixed name sat behind a 5-minute CDN cache after every change.
export const putThumbnail = async (rowId, blob) => {
  if (!rowId || !blob) return null;
  if (!(await resolveBase())) return null; // no store reachable — the card falls back to a painted gradient
  try {
    const path = `games/${rowId}/thumb_${Date.now().toString(36)}.png`;
    await upload(path, blob, {
      access: 'public',
      handleUploadUrl: UPLOAD_ENDPOINT,
      contentType: 'image/png'
    });
    return path;
  } catch (err) {
    warnOnce(err);
    return null;
  }
};

// Relative stored path → absolute public URL. Card art is persisted as a PATH
// (the store's hostname can change; the read-path contract is the path), so the
// grid resolves it here, reusing the memoized base discovery.
export const publicUrl = async (path) => {
  if (!path) return '';
  const base = await resolveBase();
  return base ? `${base}/${path}` : '';
};

// Matcher candidate cards for the WHOLE shared population (entry-shaped, no
// images) via /api/games/list. [] on any failure — reads as "no candidates".
export const listGames = async () => {
  if (import.meta.env.PLAYMINT_FIXTURE_PREVIEW) return [];
  try {
    const res = await fetch('/api/games/list');
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.games) ? data.games : [];
  } catch {
    return [];
  }
};

export const findByPromptKey = async (promptKey,compatible=()=>true) => {
  if(!promptKey)return null;
  const cards=(await listGames()).filter(c=>c.promptKey===promptKey&&compatible(c)).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  for(const card of cards.slice(0,3)){const entry=await getGame(card.id);if(entry?.promptKey===promptKey&&compatible(entry))return entry;}
  return null;
};
export const touch = async () => false; // no server-side LRU in v1
export const deleteGame = async () => false; // cleanup is a dashboard concern in v1
