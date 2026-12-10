import Phaser from 'phaser';
import GameManagerScene from './GameManagerScene';

const config = {
  parent: 'phaser-game-container',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  pixelArt: true,
  roundPixels: true,
  input: {
    activePointers: 4,
    keyboard: true,
    mouse: true,
    touch: true
  },
  physics: {
    default: 'arcade',
    arcade: {
       // Global gravity can be default, but we set it per-object anyway
      gravity: { y: 0 },
      debug: false
    }
  }
};

// A browser can pass Phaser's one-time capability probe and still decline a
// context for this game (e.g. resource pressure in a mobile webview). Hand
// Phaser the actual context so that detection and rendering use one canvas.
function createGameSurface() {
  const canvas = document.createElement('canvas');
  const options = { alpha: false, antialias: false, stencil: true };
  if (window.WebGLRenderingContext) {
    try {
      const gl = canvas.getContext('webgl', options) || canvas.getContext('experimental-webgl', options);
      if (gl && !gl.isContextLost()) return { type: Phaser.WEBGL, canvas, context: gl };
    } catch { /* Continue with the 2D renderer. */ }
  }

  // A canvas previously bound to a lost GL context cannot change context type.
  const flat = document.createElement('canvas');
  const context = flat.getContext('2d', { alpha: false });
  if (!context) throw new Error('No drawing context available');
  return { type: Phaser.CANVAS, canvas: flat, context };
}

let gameInstanceCount = 0;

const startGame = (parent) => {
  gameInstanceCount++;
  console.log(`[PHASER] Creating Phaser.Game instance #${gameInstanceCount}`);
  const game = new Phaser.Game({ ...config, ...createGameSurface(), parent });
  game.scene.add('GameManagerScene', GameManagerScene, true);
  window.__PHASER_GAME = game;
  return game;
};

export default startGame;
