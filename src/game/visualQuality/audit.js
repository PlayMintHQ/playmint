import { hasEdgeBar, loadImage, stripEdgeBars } from '../assetPipeline/postprocess.js';
import { artDirectionKey, isVisualReplacementCompatible } from './direction.js';
import { frameRects, inspectSpritePixels, reportSprite } from './spriteReport.js';

const spriteSlots = ['player', 'enemy', 'projectile', 'collectible', 'obstacle'];
const MAX_SAMPLE = 192;

function sample(image, rect, maximum = MAX_SAMPLE) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, maximum / Math.max(rect.width, rect.height));
  canvas.width = Math.max(1, Math.round(rect.width * scale));
  canvas.height = Math.max(1, Math.round(rect.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const measure = (c) => inspectSpritePixels(c.getContext('2d').getImageData(0, 0, c.width, c.height));

export async function inspectVisualSlot(image, { slot, frames, direction, verifiedReplacement, identity, geometryKey } = {}) {
  const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
  if (!width || !height) return { image, report: { status: 'invalid', issues: ['empty-sprite'] } };
  const rects = frames ? frameRects(width, height, frames) : [{ x: 0, y: 0, width, height }];
  if (!rects) return { image, report: { status: 'review', issues: ['check-frame-layout'] } };
  const sampled = rects.map((rect) => sample(image, rect));
  const options = { sheet: !!frames, paleEdge: sampled.some(hasEdgeBar), view: direction?.view };
  const before = sampled.map(measure);
  const initial = reportSprite(before, options);

  // Detached pale bars can be corrected once on small still props. Hero
  // sheets, their real frames, and body/anchor metadata stay untouched.
  if (!frames && slot !== 'player' && options.paleEdge && width <= MAX_SAMPLE && height <= MAX_SAMPLE) {
    const canvas = sample(image, rects[0]);
    if (stripEdgeBars(canvas).removed > 0 && !hasEdgeBar(canvas)) {
      const corrected = measure(canvas);
      if (corrected.visible >= before[0].visible * 0.87) {
        const repaired = await loadImage(canvas.toDataURL('image/png'));
        const report = reportSprite([corrected], { ...options, paleEdge: false });
        return { image: repaired, report: { ...report, correction: 'removed-detached-edge-bar' } };
      }
    }
  }

  if (initial.status === 'invalid' && verifiedReplacement?.image) {
    if (isVisualReplacementCompatible({ slot, identity, geometryKey, directionKey: artDirectionKey(direction) }, verifiedReplacement)) {
      return { image: verifiedReplacement.image, report: { ...verifiedReplacement.report, correction: 'verified-compatible-reuse' } };
    }
  }
  return { image, report: initial };
}

export async function auditGeneratedSprites(images, slots, direction) {
  const directionKey = artDirectionKey(direction);
  for (const slot of spriteSlots) {
    const metadata = slots[slot];
    if (!metadata || metadata.dropped || !images[slot]) continue;
    try {
      const result = await inspectVisualSlot(images[slot], { slot, frames: metadata.frames, direction });
      metadata.visualQuality = { ...result.report, directionKey };
      if (result.report.status === 'invalid') {
        delete images[slot];
        metadata.dropped = true;
        metadata.reason = 'No visible sprite after local image validation';
      } else {
        images[slot] = result.image;
      }
    } catch {
      // Canvas reads can be restricted by an external asset host. The existing
      // acceptance gates remain in force when there is no local evidence.
      metadata.visualQuality = { status: 'unmeasured', directionKey };
    }
  }
}
