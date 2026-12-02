let images;
let enabled = false;

export const hasQuestSkins = () => Boolean(images);
export const usingGemini = () => enabled;
export function selectGemini(value) { enabled = value; }

export async function loadQuestSkins(secret) {
  const { default: pack } = await import('./sprites.json');
  const bytes = text => Uint8Array.from(atob(text), character => character.charCodeAt(0));
  const raw = Uint8Array.from(secret.match(/../g), hex => parseInt(hex, 16));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(pack.iv) }, key, bytes(pack.data));
  const decoded = await Promise.all(Object.entries(JSON.parse(new TextDecoder().decode(clear))).map(async ([role, data]) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    if (image.width !== 54 || image.height !== 48) throw Error('Invalid comparison texture');
    return [role, image];
  }));
  images = new Map(decoded);
}

// Swap artwork only for the draw call. Physics, placement, pursuit, attack
// timing and damage flashes continue to use the live encounter actor.
export function attachQuestSkin(enemy, role) {
  const image = images?.get(role);
  if (!image || enemy.texture.key !== 'vq-quest-' + role) return;
  const textures = enemy.scene.textures;
  const key = 'gemini-comparison-' + role;
  if (!textures.exists(key)) textures.addImage(key, image);
  const texture = textures.get(key);
  const frame = texture.get();
  for (const method of ['renderCanvas', 'renderWebGL']) {
    const draw = enemy[method];
    if (typeof draw !== 'function') continue;
    enemy[method] = function (renderer, sprite, camera, parentMatrix) {
      if (!enabled) return draw.call(this, renderer, sprite, camera, parentMatrix);
      const original = sprite.frame;
      sprite.texture = texture;
      sprite.frame = frame;
      try {
        return draw.call(this, renderer, sprite, camera, parentMatrix);
      } finally {
        sprite.texture = original.texture;
        sprite.frame = original;
      }
    };
  }
}
