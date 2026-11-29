// Exercise the browser's local config generator through Vite without an AI call.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });

const vite = await createServer({ server: { middlewareMode: true, hmr: false } });
try {
  const { generateGameConfig } = await vite.ssrLoadModule('/src/game/geminiService.js');
  const gameType = async (prompt, options) => (await generateGameConfig(prompt, undefined, options)).config.gameType;

  assert.equal(await gameType('an endless runner in the snow', { mode: 'shooter_arena' }), 'shooter');
  assert.equal(await gameType('a shooter arena in a forest', { mode: 'action_quest' }), 'platformer');
  assert.equal(await gameType('a platformer in a neon city', { mode: 'standard' }), 'runner');
  assert.equal(await gameType('a shooter arena in a forest', { suggestedMode: 'standard' }), 'shooter');
  assert.equal(await gameType('run past enemies in a forest', { suggestedMode: 'standard' }), 'runner');
  assert.equal(await gameType('a platformer in a neon city'), 'platformer');
  console.log('Mode selection and prompt inference passed (6 assertions).');
} finally {
  await vite.close();
}
