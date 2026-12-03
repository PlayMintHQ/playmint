import { openArtTrial } from './session';
import { installArtRenderer } from './renderer';

async function decodeFile(file, frames) {
  const img = new Image();
  img.src = 'data:image/webp;base64,' + file.data;
  await img.decode();
  if (img.width !== frames * file.width || img.height !== file.height) throw Error('Invalid artwork dimensions');
  return { image: img, width: file.width, height: file.height };
}

export async function loadArtTrial(mode, secret) {
  if (!/^[0-9a-f]{64}$/.test(secret)) throw Error('Missing private link');
  const bytes = Uint8Array.from(secret.match(/../g), pair => parseInt(pair, 16));
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['decrypt']);
  const response = await fetch('/art-trial/' + mode + '.bin', { credentials: 'same-origin', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw Error('Artwork unavailable');
  const encrypted = new Uint8Array(await response.arrayBuffer());
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: encrypted.slice(0, 12) }, key, encrypted.slice(12));
  const pack = JSON.parse(new TextDecoder().decode(clear));
  if (pack.mode !== mode || pack.version !== 1) throw Error('Wrong artwork pack');
  for (const style of Object.values(pack.styles)) {
    await Promise.all(Object.entries(style).map(async ([id, slot]) => {
      style[id] = { frames: slot.frames, rig: slot.rig, files: await Promise.all(slot.files.map(file => decodeFile(file, slot.frames))) };
    }));
  }
  openArtTrial({ mode, styles: pack.styles, selected: 'premium', install: installArtRenderer });
}
