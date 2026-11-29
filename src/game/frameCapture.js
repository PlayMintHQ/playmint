// A real frame of the real game (2026-09-29, revised 2026-10-03).
//
// The My Games card was composited from the game's own ASSETS: background image,
// scrim, player sprite on a painted ground line. That is a reconstruction of what
// the game looks like, not what it looks like — and for a static-art boot (no
// preloadedImages at all) there was nothing to reconstruct from, so the card fell
// back to a sampled background colour. The client's verdict on that: the
// thumbnail has to BE a frame of the game, not a sample colour.
//
// The frame is already being rendered to a canvas 60 times a second. Phaser's
// renderer.snapshot() reads the pixels back out of the current frame buffer
// (readPixels, not a canvas.toDataURL hack), so this needs no
// `preserveDrawingBuffer: true` — which matters, because turning that on costs
// every frame of the whole app, and no other feature needs it.
//
// Cost: one readPixels + one 320x180 draw. Local, free, and off the render path
// by construction (Phaser defers the read until after the current frame is done).

import { THUMB_W, THUMB_H } from './savedGames/thumbnail';
import { classifyThumbnailImage } from './savedGames/thumbnailQuality';

/**
 * Grabs the running game's canvas and returns it as a PNG Blob, cropped into
 * the card's 16:9 aspect from the bottom-left corner of the viewport so the
 * ground, player, platforms, enemies, and coins are visible.
 *
 * Resolves null — never rejects — when there is no game, no renderer, or the
 * snapshot came back empty. A missing thumbnail is cosmetic; a thrown error
 * here would take down the auto-save that is waiting on it.
 *
 * @returns {Promise<Blob|null>}
 */
export const captureGameFrame = (game) =>
  new Promise((resolve) => {
    const renderer = game && game.renderer;
    if (!renderer || typeof renderer.snapshot !== 'function') {
      resolve(null);
      return;
    }
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    const guard = setTimeout(() => done(null), 4000);
    try {
      renderer.snapshot((image) => {
        clearTimeout(guard);
        try {
          done(toCardBlob(image, game));
        } catch (err) {
          console.warn('[frameCapture] snapshot returned an unusable image:', err);
          done(null);
        }
      }, 'image/png');
    } catch (err) {
      clearTimeout(guard);
      console.warn('[frameCapture] snapshot failed:', err);
      done(null);
    }
  });

/** Crops a frame to 16:9 at card size, smartly tracking the player. */
const toCardBlob = (image, game) => {
  const srcW = image?.width || image?.videoWidth || 0;
  const srcH = image?.height || image?.videoHeight || 0;
  if (!srcW || !srcH) return null;
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  const targetAspect = THUMB_W / THUMB_H;
  const srcAspect = srcW / srcH;
  let sw = srcW;
  let sh = srcH;
  if (srcAspect > targetAspect) sw = Math.round(srcH * targetAspect);
  else sh = Math.round(srcW / targetAspect);

  // Default to center crop
  let px = srcW / 2;
  let py = srcH / 2;

  // Try to find the player on screen to focus the crop exactly on them
  if (game) {
    const scene = game.scene.getScene('GameManagerScene');
    if (scene && scene.player && scene.cameras.main) {
      const cam = scene.cameras.main;
      const vw = cam.worldView.width;
      const vh = cam.worldView.height;
      if (vw > 0 && vh > 0) {
        // Calculate the player's percentage across the camera viewport
        const pctX = (scene.player.x - cam.worldView.x) / vw;
        const pctY = (scene.player.y - cam.worldView.y) / vh;
        px = pctX * srcW;
        py = pctY * srcH;
      }
    }
  }

  // Center the crop window around the player's coordinates
  let sx = Math.round(px - sw / 2);
  let sy = Math.round(py - sh / 2);

  // Clamp strictly to the image bounds so we never draw out of bounds
  sx = Math.max(0, Math.min(sx, srcW - sw));
  sy = Math.max(0, Math.min(sy, srcH - sh));

  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, THUMB_W, THUMB_H);
  return classifyThumbnailImage(canvas) === 'blank' ? null : canvasToBlob(canvas);
};

const canvasToBlob = (canvas) =>
  new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob || null), 'image/png');
  });

/** Capture the first non-blank game frame from the same Phaser instance. */
export const captureGameFrameWhenReady = () =>
  new Promise((resolve) => {
    const game = typeof window !== 'undefined' ? window.__PHASER_GAME : null;
    if (!game) { resolve(null); return; }

    let settled = false;
    let attemptTimer;
    let readyTimer;
    const finish = (blob) => {
      if (settled) return;
      settled = true;
      clearTimeout(attemptTimer);
      clearTimeout(readyTimer);
      clearTimeout(deadline);
      window.removeEventListener('scene-ready-for-capture', start);
      resolve(blob);
    };
    const tryCapture = async (attempt) => {
      if (settled || window.__PHASER_GAME !== game) { finish(null); return; }
      const blob = await captureGameFrame(game);
      if (settled || window.__PHASER_GAME !== game) { finish(null); return; }
      if (blob || attempt === 3) { finish(blob); return; }
      attemptTimer = setTimeout(() => tryCapture(attempt + 1), 1000);
    };
    const start = () => {
      clearTimeout(readyTimer);
      window.removeEventListener('scene-ready-for-capture', start);
      attemptTimer = setTimeout(() => tryCapture(1), 100);
    };

    const deadline = setTimeout(() => finish(null), 12000);
    window.addEventListener('scene-ready-for-capture', start);
    // The scene-ready event can precede this effect on a fast load.
    readyTimer = setTimeout(start, 500);
  });
