import { AudioManager } from './AudioManager';
import clips from './effectClips.json';
import { renderJapanLoop } from './japanLoops.js';

const assets = import.meta.glob('./media/*', { eager: true, import: 'default', query: '?url&no-inline' });
const tracks = Object.fromEntries(['neutral', 'fantasy', 'forest', 'futuristic', 'ice', 'desert', 'volcanic', 'combat']
  .map((category) => [category, assets[`./media/${category}.mp3`]]));

for (const name of ['japan-traditional','japan-urban','japan-battle']) tracks[name] = () => renderJapanLoop(name);

export const gameAudio = new AudioManager({ tracks, effectUrl: assets['./media/effects.wav'], victoryUrl: assets['./media/victory.mp3'], clips });
