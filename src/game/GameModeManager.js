import RunnerMode from './modes/RunnerMode';
import PlatformerMode from './modes/PlatformerMode';
import ShooterMode from './modes/ShooterMode';
import RpgMode from './modes/RpgMode';
import { findGameMode, requirePlayableMode } from './modes/catalog.js';

const implementations = new Map([['runner', RunnerMode], ['platformer', PlatformerMode], ['shooter', ShooterMode], ['rpg', RpgMode]]);

export default class GameModeManager {
  constructor(scene) {
    this.scene = scene;
    this.activeMode = null;
  }

  setMode(gameType) {
    // Older unrecognized saves (including dodge) historically opened as Runner.
    const mode = findGameMode(gameType);
    const type = mode ? requirePlayableMode(gameType).gameType : 'runner';
    const Mode = implementations.get(type);
    if (!Mode) throw new Error('Missing game mode implementation.');
    this.cleanup();
    this.activeMode = new Mode(this.scene);
    this.activeMode.init();
  }

  create() {
    if (this.activeMode) this.activeMode.create();
  }

  update(time, delta) {
    if (this.activeMode) this.activeMode.update(time, delta);
  }

  handleResize(gameSize) {
    if (this.activeMode && this.activeMode.handleResize) {
      this.activeMode.handleResize(gameSize);
    }
  }

  jump() {
    if (this.activeMode) this.activeMode.jump();
  }

  onConfigUpdate(newConfig, oldConfig) {
    if (this.activeMode) {
       this.activeMode.onConfigUpdate(newConfig, oldConfig);
    }
  }

  cleanup() {
    if (this.activeMode) {
      this.activeMode.cleanup();
      this.activeMode = null;
    }
  }
}
