import { AudioManager } from './AudioManager';
import clips from './effectClips.json';

const assets = import.meta.glob('./media/*', { eager: true, import: 'default', query: '?url&no-inline' });
const tracks = Object.fromEntries(['neutral', 'fantasy', 'forest', 'futuristic', 'ice', 'desert', 'volcanic', 'combat', 'japan-traditional', 'japan-urban', 'japan-battle']
  .map((category) => [category, assets[`./media/${category}.mp3`]]));

export const gameAudio = new AudioManager({ tracks, effectUrl: assets['./media/effects.wav'], victoryUrl: assets['./media/victory.mp3'], clips });
