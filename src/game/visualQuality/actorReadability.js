import { GEMINI_ART_POLICY } from '../advanced/geminiArt.js';
import { visibleBounds } from '../modes/platformerPlacement.js';

const roleSizes = { player: 1, enemy: 0.78, heavy: 0.92, boss: 1.32 };
const litSheets = new WeakMap();

// Adjust display exposure once for the whole performance. Keeping one curve across
// poses avoids flicker. Only the renderer receives this canvas; receipts and cached
// Gemini images keep their original bytes.
export function lightActorSheet(config, role, image) {
  if (config.artPolicy !== GEMINI_ART_POLICY || !Object.hasOwn(roleSizes, role)) return image;
  if (litSheets.has(image)) return litSheets.get(image);

  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth || image.width;
  canvas.height = image.naturalHeight || image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const rgba = pixels.data;
  const histogram = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 192) continue;
    histogram[Math.round(rgba[i] * 0.2126 + rgba[i + 1] * 0.7152 + rgba[i + 2] * 0.0722)]++;
    count++;
  }

  let sum = 0;
  const highlight = histogram.findIndex(n => (sum += n) >= count * 0.75);
  if (!count || highlight >= 116) {
    litSheets.set(image, image);
    return image;
  }
  const gamma = Math.max(0.44, Math.log(116 / 255) / Math.log(Math.max(1, highlight) / 255));
  const curve = Uint8ClampedArray.from({ length: 256 }, (_, n) => 255 * (n / 255) ** gamma);
  for (let i = 0; i < rgba.length; i += 4) {
    if (!rgba[i + 3]) continue;
    rgba[i] = curve[rgba[i]];
    rgba[i + 1] = curve[rgba[i + 1]];
    rgba[i + 2] = curve[rgba[i + 2]];
  }
  ctx.putImageData(pixels, 0, 0);
  litSheets.set(image, canvas);
  return canvas;
}

// Keep walking clearances, melee reach and cover collisions in world units.
// Side-view art grows up from its feet; overhead art grows around its centre.
export function fitGeminiActor(actor) {
  const scene = actor?.scene;
  if (scene?.gameConfig.artPolicy !== GEMINI_ART_POLICY || !actor.body || !actor.active) return;
  const role = actor.texture.key.slice(4);
  if (!Object.hasOwn(roleSizes, role) || actor.texture.key !== 'dyn_' + role) return;
  const bounds = visibleBounds(actor.texture.get(0));
  const w = Math.max(1, bounds.right - bounds.left);
  const h = Math.max(1, bounds.bottom - bounds.top);
  const arena = scene.gameConfig.gameType === 'shooter';
  const { width, height } = scene.scale;
  const zoom = scene.cameras.main.zoom || 1;
  const wanted = arena ? Math.min(98, width * 0.22, height * 0.18)
    : Math.min(148, width * 0.37, height * 0.24);
  const scale = wanted * roleSizes[role] / (zoom * Math.max(h, w / (arena ? 1 : 1.2)));
  if (!Number.isFinite(scale) || scale <= 0 || Math.abs(scale - actor.scaleY) < 0.001) return;

  const body = actor.body, old = actor.scaleY;
  const relY = arena ? 0.5 : 1;
  const oldX = body.offset.x + body.sourceWidth / 2;
  const oldY = body.offset.y + body.sourceHeight * relY;
  const anchorX = (bounds.left + bounds.right) / 2;
  const anchorY = arena ? (bounds.top + bounds.bottom) / 2 : bounds.bottom;
  const hitWidth = body.sourceWidth * old / scale;
  const hitHeight = body.sourceHeight * old / scale;
  actor.x += (oldX - actor.displayOriginX) * old - (anchorX - actor.displayOriginX) * scale;
  actor.y += (oldY - actor.displayOriginY) * old - (anchorY - actor.displayOriginY) * scale;
  actor.setScale(scale);
  const dx = anchorX - hitWidth / 2, dy = anchorY - hitHeight * relY;
  if (body.isCircle) body.setCircle(hitWidth / 2, dx, dy);
  else body.setSize(hitWidth, hitHeight, false).setOffset(dx, dy);
  body.updateFromGameObject();
}
