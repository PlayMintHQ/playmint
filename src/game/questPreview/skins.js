const pathPattern = /^\/action-quest\/([0-9a-f]{64})\/?$/;
const trialPath = () => import.meta.env.PLAYMINT_QUEST_PREVIEW && pathPattern.exec(location.pathname);

let skins;
let enabled = false;

export const hasQuestSkins = () => Boolean(skins && trialPath());
export const usingGemini = () => enabled;
export function selectGemini(value) { enabled = value; }

export async function loadQuestSkins() {
  const match = trialPath();
  if (!match) return;
  const { default: pack } = await import('./sprites.json');
  const bytes = text => Uint8Array.from(atob(text), character => character.charCodeAt(0));
  const raw = Uint8Array.from(match[1].match(/../g), hex => parseInt(hex, 16));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(pack.iv) }, key, bytes(pack.data));
  skins = await Promise.all(JSON.parse(new TextDecoder().decode(clear)).map(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    return image;
  }));
}

// Render each pose at the native frame's foot line. Phaser keeps advancing
// the original AnimationState and physics body for both looks.
export function attachQuestSkin(enemy, index) {
  if (!hasQuestSkins()) return;
  const role = index % skins.length;
  const image = skins[role];
  const textures = enemy.scene.textures;
  const frames = new Map();
  const poses = enemy.anims.currentAnim?.frames.map(pose => pose.frame) || [enemy.frame];
  for (const original of new Set(poses)) {
    const key = 'quest-preview/' + role + '/' + original.texture.key + '/' + original.name;
    if (!textures.exists(key)) {
      const canvas = textures.createCanvas(key, original.realWidth, original.realHeight);
      const scale = Math.min(original.realWidth / image.width, original.height / image.height);
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const x = Math.max(0, Math.min(original.realWidth - width, Math.round(original.x + (original.width - width) / 2)));
      const y = original.y + original.height - height;
      canvas.context.imageSmoothingEnabled = false;
      canvas.context.drawImage(image, x, y, width, height);
      canvas.refresh();
    }
    frames.set(original, textures.getFrame(key));
  }
  for (const method of ['renderCanvas', 'renderWebGL']) {
    const draw = enemy[method];
    if (typeof draw !== 'function') continue;
    enemy[method] = function (renderer, sprite, camera, parentMatrix) {
      const original = sprite.frame;
      const frame = enabled && frames.get(original);
      if (!frame) return draw.call(this, renderer, sprite, camera, parentMatrix);
      sprite.frame = frame;
      sprite.texture = frame.texture;
      try {
        return draw.call(this, renderer, sprite, camera, parentMatrix);
      } finally {
        sprite.texture = original.texture;
        sprite.frame = original;
      }
    };
  }
}
