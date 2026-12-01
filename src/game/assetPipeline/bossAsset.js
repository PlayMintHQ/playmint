import { bossDescription } from '../bosses/profile.js';
import { alphaFraction, contentBoundsOf, hasEdgeBar, loadImage, removeBorderBackground, removeStrayFragments } from './postprocess.js';
import { GEMINI_SHEET_MODEL } from './slotSpecs.js';

const ASSET_VERSION = 1;

export function bossAssetRequest(profile) {
  if (!profile?.requested?.label || profile.artDirection?.style !== 'pixel-art') return null;
  const { gameType, artDirection, requested } = profile;
  const { theme, style, perspective, palette } = artDirection;
  if (perspective !== (gameType === 'shooter' ? 'topdown' : 'side')) return null;
  const identity = bossDescription(profile);
  const colorDirection = typeof palette === 'string' ? palette.slice(0, 180) : '';
  return {
    key: JSON.stringify(['boss', ASSET_VERSION, gameType, perspective, theme, style,
      requested.id, requested.label.toLowerCase(), colorDirection, profile.animation?.version ?? 1, 'idle-v1']),
    model: GEMINI_SHEET_MODEL,
    aspectRatio: '1:1',
    imageSize: '1K',
    label: 'boss',
    prompt: [
      `One game boss sprite: ${identity}. ${perspective === 'topdown'
        ? 'Orthographic directly overhead view. Facing right, with a readable front and silhouette.'
        : 'Orthographic side profile. Facing right, feet planted on a common bottom baseline.'}`,
      `PlayMint retro pixel art, ${theme} environment. ${colorDirection ? 'World palette: ' + colorDirection + '.' : ''}`,
      'Show the entire figure with margin on all four sides. Solid pure magenta background for alpha extraction,',
      'no scenery, floor, shadow, text, borders, extra figures or sprite-sheet dividers. Single idle pose.',
    ].join(' '),
  };
}

async function normalizeBossImage(src) {
  const image = await loadImage(src);
  if (image.width < 256 || image.height < 256 || image.width > 1536 || image.height > 1536) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d').drawImage(image, 0, 0);
  // One free deterministic cleanup. Reject solid cards, edge clipping, or
  // nearly empty sprites before asking for a visual identity review.
  removeBorderBackground(canvas);
  removeStrayFragments(canvas);
  const bounds = contentBoundsOf(canvas, { alphaMin: 16 });
  const transparent = alphaFraction(canvas);
  if (!bounds || bounds.minX < 2 || bounds.minY < 2 || bounds.maxX >= canvas.width - 2 ||
      bounds.maxY >= canvas.height - 2 || transparent < 0.1 || transparent > 0.94 || hasEdgeBar(canvas)) return null;
  const width = bounds.maxX - bounds.minX + 1;
  const height = bounds.maxY - bounds.minY + 1;
  const scale = 160 / Math.max(width, height);
  const cropped = document.createElement('canvas');
  cropped.width = Math.ceil(width * scale) + 4;
  cropped.height = Math.ceil(height * scale) + 4;
  const ctx = cropped.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, bounds.minX, bounds.minY, width, height, 2, 2, width * scale, height * scale);
  return { src: cropped.toDataURL('image/png'), bounds };
}

/**
 * Single-attempt adapter contract. This entry point exists for fixtures and
 * provider simulations. There is deliberately no Gemini transport wired into
 * the runtime. An approved trial must bind an admission-aware, single-attempt
 * server gateway. Identity approval is evidence separate from image QA.
 */
export async function prepareBossAsset(profile, { simulatedImage, reviewIdentity, cache, inspect = normalizeBossImage } = {}) {
  const request = bossAssetRequest(profile);
  if (!request) return { status: 'unsupported' };
  try {
    const cached = await cache?.get(request.key);
    if (cached?.key === request.key && cached.source === 'simulated' &&
        cached.verified?.identity === profile.requested.label &&
        cached.verified?.perspective === profile.artDirection.perspective) return cached;
    if (!simulatedImage) return { status: 'disabled', key: request.key };
    const raw = await simulatedImage(request);
    const image = raw && await inspect(raw);
    if (!image) return { status: 'invalid-image', key: request.key };
    const evidence = await reviewIdentity?.(image, profile);
    if (evidence?.identity !== profile.requested.label || evidence.perspective !== profile.artDirection.perspective) {
      return { status: 'unverified', key: request.key };
    }
    const asset = { status: 'reviewed', source: 'simulated', key: request.key, verified: evidence, image };
    await cache?.set(request.key, asset);
    return asset;
  } catch {
    return { status: 'unavailable', key: request.key };
  }
}
