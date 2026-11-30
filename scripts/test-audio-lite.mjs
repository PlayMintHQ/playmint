import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AudioManager } from '../src/game/audio/AudioManager.js';
import { selectMusic } from '../src/game/audio/selection.js';
import { QUICK_START_WORLDS } from '../src/game/quickStart.js';

const source = selectMusic;
assert.equal(source({ themeKey: 'ice' }, false), 'ice');
assert.equal(source({ themeKey: 'forest' }, true), 'forest');
assert.equal(source({ themeKey: 'lava' }, true), 'volcanic');
assert.equal(source({ themeKey: null, assetMeta: { tags: ['medieval fantasy'] } }, true), 'fantasy');
assert.equal(source({ themeKey: 'city', assetMeta: { tags: ['cyberpunk'] } }, true), 'futuristic');
assert.equal(source({ themeKey: 'city', assetMeta: { tags: ['rooftop'] } }, true), 'neutral');
assert.equal(source({ themeKey: null, assetMeta: { tags: ['snow', 'desert'] } }, true), 'neutral');
assert.equal(source({ themeKey: null, assetMeta: { tags: ['fantasy', 'jungle'] } }, true), 'forest');
assert.equal(source({ sourcePrompt: 'This prompt mentions a volcano in the background.' }, true), 'neutral');
const arenaConfigs = [
  {},
  { themeKey: 'forest', assetMeta: { tags: ['jungle'] } },
  { themeKey: 'lava', sourcePrompt: 'A desert arena in ancient ruins', assetMeta: { tags: ['desert'] } },
  { themeKey: 'ice', sourcePrompt: 'A medieval castle', assetMeta: { tags: ['medieval fantasy'] } },
  { themeKey: 'city', assetMeta: { tags: ['cyberpunk'] } },
  { themeKey: 'space', gameName: 'Ancient Ruins Assault', assetMeta: { tags: ['ruins'] } },
  { themeKey: 'ice', secondaryThemeKey: 'lava', assetMeta: { tags: ['snow', 'volcanic'] } },
  ...QUICK_START_WORLDS.topdown.map((world) => ({
    quickStartWorld: world.id, sourcePrompt: world.prompt, themeKey: world.theme,
  })),
];
for (const config of arenaConfigs) {
  for (const usesGeneratedArt of [true, false]) {
    assert.equal(source({ ...config, gameType: 'shooter' }, usesGeneratedArt), 'combat');
  }
}
const desert = QUICK_START_WORLDS.side.find(({ id }) => id === 'desert-giants');
const config = { themeKey: 'lava', quickStartWorld: desert.id, sourcePrompt: desert.prompt };
for (const gameType of ['runner', 'platformer']) {
  assert.equal(source({ ...config, gameType }, true), 'desert');
  assert.equal(source({ ...config, gameType }, false), 'volcanic');
  assert.equal(source({ ...config, gameType, sourcePrompt: 'edited', assetMeta: { tags: ['forest'] } }, true), 'forest');
}

let now = 0;
let activeContexts = 0;
const played = [];
const gains = [];
class Context extends EventTarget {
  state = 'suspended';
  currentTime = 0;
  destination = {};

  constructor() {
    super();
    activeContexts += 1;
  }

  resume() {
    this.state = 'running';
    this.dispatchEvent(new Event('statechange'));
    return Promise.resolve();
  }

  suspend() {
    this.state = 'suspended';
    return Promise.resolve();
  }

  createGain() {
    const node = { connect() {}, gain: { value: 1 } };
    gains.push(node);
    return node;
  }

  createBufferSource() {
    return {
      connect() {},
      disconnect() {},
      start(...args) {
        this.args = args;
        played.push(this);
      },
      stop() { this.stopped = true; },
    };
  }

  decodeAudioData() { return Promise.resolve({ duration: 12 }); }
}

const scope = new EventTarget();
const storage = new Map();
const requests = [];
let resolveSlow;
const success = { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
Object.assign(scope, {
  document: Object.assign(new EventTarget(), { hidden: false }),
  AudioContext: Context,
  localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  performance: { now: () => now },
  setTimeout,
  clearTimeout,
  fetch: async (url) => {
    requests.push(url);
    if (url === 'missing') return { ok: false };
    if (url === 'slow') return new Promise((resolve) => { resolveSlow = resolve; });
    return success;
  },
});

const makeManager = () => new AudioManager({
  tracks: { neutral: 'neutral', forest: 'forest', volcanic: 'slow', ice: 'missing' },
  effectUrl: 'effects',
  clips: { jump: [0, 1], damage: [1, 1], gameOver: [2, 1] },
  scope,
});
const manager = makeManager();
const tick = () => new Promise((resolve) => setImmediate(resolve));
const playingMusic = () => played.filter((source) => source.loop && !source.stopped);
const effects = () => played.filter((source) => !source.loop);
const activate = () => manager.unlock({ type: 'pointerup', pointerType: 'touch', isTrusted: true });

const scene = manager.begin('forest');
scene.play('jump');
manager.unlock({ type: 'pointerdown', pointerType: 'touch', isTrusted: true });
manager.unlock({ type: 'keydown', isTrusted: false });
assert.equal(activeContexts, 0);
assert.deepEqual(requests, []);
activate();
await tick();
assert.equal(activeContexts, 1);
assert.deepEqual(requests, ['effects', 'forest']);
assert.equal(playingMusic().length, 1);
assert.equal(gains[0].gain.value, 0.35);
assert.equal(gains[1].gain.value, 0.65);
scene.play('jump');
scene.play('jump');
assert.equal(effects().length, 1);
now += 50;
scene.play('jump');
assert.equal(effects().length, 2);

// The mix can pause after a full loop and resume at the wrapped position.
manager.context.currentTime = 14;
scene.setPaused(true);
scene.play('jump');
assert.equal(playingMusic().length, 0);
assert.ok(effects().every((source) => source.stopped));
scene.setPaused(false);
await tick();
assert.deepEqual(playingMusic().map((node) => node.args), [[0, 2]]);
manager.setPreferences({ music: 0.21, effects: 0.82, muted: true });
assert.equal(playingMusic().length, 0);
assert.deepEqual(gains.map((node) => node.gain.value), [0, 0]);
assert.deepEqual(makeManager().getPreferences(), { music: 0.21, effects: 0.82, muted: true });
manager.setPreferences({ muted: false });
await tick();
assert.deepEqual(gains.map((node) => node.gain.value), [0.21, 0.82]);
scope.document.hidden = true;
scope.document.dispatchEvent(new Event('visibilitychange'));
assert.equal(playingMusic().length, 0);
scope.document.hidden = false;
scope.document.dispatchEvent(new Event('visibilitychange'));
await tick();
assert.equal(playingMusic().length, 1);
scene.finish('damage');
scene.finish('damage');
scene.play('jump');
scene.result('gameOver');
scene.result('gameOver');
assert.equal(playingMusic().length, 0);
assert.deepEqual(effects().slice(2).map((node) => node.args), [[0, 1, 1], [15, 2, 1]]);

const restart = manager.begin('forest');
await tick();
assert.deepEqual(playingMusic().map((node) => node.args), [[0, 0]]);
assert.equal(requests.filter((url) => url === 'forest').length, 1);
const pending = manager.begin('volcanic');
const switched = manager.begin('neutral');
await tick();
resolveSlow(success);
await tick();
pending.dispose();
restart.dispose();
assert.equal(playingMusic().length, 1);
assert.equal(manager.session.track, 'neutral');
switched.dispose();
const failed = manager.begin('ice');
await tick();
assert.equal(playingMusic().length, 0);
failed.play('jump');
assert.equal(effects().length, 5);
failed.dispose();
assert.ok(effects().every((source) => source.stopped));
scope.clearTimeout(manager.idleTimer);

const mediaRoot = new URL('../src/game/audio/', import.meta.url);
const cues = JSON.parse(await readFile(new URL('effectClips.json', mediaRoot), 'utf8'));
assert.notDeepEqual(cues.victory, cues.gameOver);
assert.notDeepEqual(cues.victory, cues.waveComplete);
const wave = await readFile(new URL('media/effects.wav', mediaRoot));
const sampleRate = wave.readUInt32LE(24);
const dataSize = wave.readUInt32LE(wave.indexOf('data') + 4);
const duration = dataSize / (2 * sampleRate);
let previousEnd = 0;
for (const [offset, length] of Object.values(cues)) {
  assert.ok(offset >= previousEnd && length > 0 && offset + length <= duration);
  previousEnd = offset + length;
}
console.log('Audio Lite passed selection, gesture gating, mix, lifecycle, stale loads, failures and sound bank bounds.');
