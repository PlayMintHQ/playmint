import React from 'react';
import { createRoot } from 'react-dom/client';
import startGame from '../src/game/index.js';
import { gameAudio } from '../src/game/audio/index.js';
import MobileControls from '../src/components/MobileControls.jsx';
import config from './quest.json';
import './controls.css';
import './play.css';

const el = id => document.getElementById(id);
const roles = ['chaser', 'ranged', 'heavy'];
const touch = navigator.maxTouchPoints > 0;
const textures = new Map();
let scene, showA = false;

function applyLook() {
  const mode = scene?.gameModeManager?.activeMode;
  if (!mode?.requiredEnemies) return;
  for (const enemy of mode.requiredEnemies) {
    const role = enemy.encounter?.role;
    if (!textures.has(role) || !enemy.active) continue;
    const key = (showA ? 'trial-' : 'vq-quest-') + role;
    if (enemy.texture.key !== key) enemy.setTexture(key);
  }
}
function select(a) {
  showA = a;
  el('current').setAttribute('aria-pressed', String(!a));
  el('trial').setAttribute('aria-pressed', String(a));
  applyLook();
}
el('current').onclick = () => select(false);
el('trial').onclick = () => select(true);
el('restart').onclick = () => window.dispatchEvent(new Event('restart-game'));

window.addEventListener('scene-ready-for-capture', () => {
  scene = window.__PHASER_GAME.scene.getScene('GameManagerScene');
  for (const [role, image] of textures) {
    const key = 'trial-' + role;
    if (!scene.textures.exists(key)) scene.textures.addImage(key, image);
  }
  applyLook();
  scene.events.on('postupdate', applyLook);
  scene.events.once('shutdown', () => scene.events.off('postupdate', applyLook));
  el('hud').hidden = false;
  el('entry').hidden = true;
  el('result').hidden = true;
  el('controls').hidden = false;
});
window.addEventListener('game-over', ({ detail }) => {
  el('outcome').textContent = detail.isWin ? 'Victoire' : 'Fin de la partie';
  el('result').hidden = false;
  el('controls').hidden = true;
});
window.addEventListener('update-progress', ({ detail }) => {
  el('health').textContent = '♥ ' + detail.hearts + '/' + detail.maxHearts;
  el('health').setAttribute('aria-label', detail.hearts + ' points de vie sur ' + detail.maxHearts);
});
el('keys').hidden = touch;
el('play').onclick = event => {
  el('play').disabled = true;
  el('play').textContent = 'Ouverture…';
  gameAudio.prepare(event);
  window.__GAME_LIVE_CONFIG = config;
  if (touch) createRoot(el('controls')).render(<MobileControls gameType="platformer" themeKey="forest" projectilesEnabled />);
  startGame(el('game'));
};
async function unlockTrial() {
  const secret = location.hash.slice(1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) throw Error('private');
  const bytes = text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('Action Quest preview v1 ' + secret));
  const proof = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  const response = await fetch('/api/quest-preview', { headers: { Authorization: 'Bearer ' + proof }, cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw Error('private');
  const { iv, ciphertext } = await response.json();
  const key = await crypto.subtle.importKey('raw', bytes(secret.replace(/-/g, '+').replace(/_/g, '/')), 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, key, bytes(ciphertext));
  return JSON.parse(new TextDecoder().decode(clear));
}
unlockTrial().then(art => Promise.all(roles.map(async role => {
  const image = new Image();
  image.src = 'data:image/png;base64,' + art[role];
  await image.decode();
  if (image.width !== 54 || image.height !== 48) throw Error();
  textures.set(role, image);
}))).then(() => {
  el('play').disabled = false;
  el('play').textContent = 'Jouer';
}).catch(() => { el('play').textContent = 'Lien privé requis'; });
