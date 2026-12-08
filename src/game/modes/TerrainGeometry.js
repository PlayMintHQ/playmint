import { liquidTexture } from '../visualQuality/liquidSurface.js';
import { paintHazard, paintSurfaceLip } from '../visualQuality/terrainArt.js';
import { groundRect, runnerGapSpacing, runnerGapWidth } from './terrainPlan';

const color = {
  void: { dark: 0x141221, light: 0x705160, edge: 0xf6ce88 },
  water: { dark: 0x103850, light: 0x48cbd4, edge: 0xb8eece },
  lava: { dark: 0x65253c, light: 0xff7947, edge: 0xffcf70 },
};
const causes = { void: 'fall', water: 'drown', lava: 'burn' };

export default class TerrainGeometry {
  constructor(scene, artwork, plan = null) {
    this.scene = scene;
    this.scrolling = !plan;
    this.artwork = artwork;
    this.group = scene.physics.add.staticGroup();
    this.graphics = scene.add.graphics().setDepth(-0.3);
    this.lips = scene.visualDirection ? scene.add.graphics().setDepth(-0.15) : null;
    this.pool = [];
    this.liquids = [];
    this.liquidArtEnabled = !!this.lips;
    this.flowEnabled = this.liquidArtEnabled && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    this.animateLiquids = (_time, delta) => {
      if (!this.flowEnabled || scene.isGamePaused || scene.isGameOver) return;
      for (const tile of this.liquids) {
        if (tile.visible) tile.tilePositionX += Math.min(delta, 67) * tile.flowRate;
      }
    };
    scene.events.on('postupdate', this.animateLiquids);
    if (plan) this.render(plan.ground, plan.gaps);
  }

  render(ground, gaps, offset = 0) {
    const { scene, graphics, artwork } = this;
    graphics.clear();
    this.lips?.clear();
    const cap = Math.max(22, artwork.height);
    for (let i = 0; i < ground.length; i++) {
      const record = ground[i];
      const width = record.right - record.left;
      const x = record.left + offset;
      let slot = this.pool[i];
      if (!slot) {
        const solid = scene.add.rectangle(0, 0, width, record.bottom - record.top, 0, 0).setOrigin(0);
        scene.physics.add.existing(solid, true);
        this.group.add(solid);
        const tile = scene.add.tileSprite(0, 0, width, cap, artwork.texture, artwork.frame).setOrigin(0);
        tile.setDepth(-0.2);
        tile.setTileScale(artwork.scaleX,scene.gameConfig?.assetMeta?.modeReview==='winter-runner'?cap/(scene.textures.get(artwork.texture).getSourceImage().height||cap):artwork.scaleY);
        slot = { solid, tile };
        this.pool.push(slot);
      }
      const { solid, tile } = slot;
      if (solid.width !== width || solid.height !== record.bottom - record.top) solid.setSize(width, record.bottom - record.top);
      solid.setPosition(x, record.top);
      solid.body.enable = true;
      solid.body.updateFromGameObject();
      tile.setVisible(true).setPosition(x, record.top);
      if (tile.width !== width) tile.setSize(width, cap);
      graphics.fillStyle(artwork.shade).fillRect(x, record.top + cap, width, record.bottom - record.top - cap);
      if (this.lips && !scene.coherentWorld && !scene.activeTheme?.catalogTerrainOwnLip && scene.gameConfig?.assetMeta?.modeReview!=='winter-runner') {
        const camera = scene.cameras.main;
        const left = this.scrolling ? Math.max(x, camera.scrollX - 160) : x;
        const right = this.scrolling ? Math.min(x + width, camera.scrollX + camera.width / camera.zoom + 160) : x + width;
        if (right > left) paintSurfaceLip(this.lips, left, record.top, right - left, artwork.shade);
      }
    }
    for (let i = ground.length; i < this.pool.length; i++) {
      const { solid, tile } = this.pool[i];
      solid.body.enable = false;
      tile.setVisible(false);
    }
    let index = 0;
    for (const gap of gaps) {
      this.drawGap(gap, offset);
      if(scene.gameConfig?.assetMeta?.nativeScenery&&gap.kind!=='void'){
        // Bridge the vertical bank above the liquid surface, only INSIDE the
        // actual opening. The solid terrain and physics bounds stay unchanged.
        const left=ground.find(s=>Math.abs(s.right-gap.left)<.01),right=ground.find(s=>Math.abs(s.left-gap.right)<.01);
        const lip=Math.min(8,(gap.right-gap.left)/4);
        for(const [bank,x] of [[left,gap.left+offset],[right,gap.right+offset-lip]])if(bank&&gap.top>bank.top){
          this.lips?.fillStyle(artwork.shade,1).fillRect(x,bank.top,lip,gap.top-bank.top+4);
        }
      }
      if (!this.liquidArtEnabled || gap.kind === 'void') continue;
      const key = liquidTexture(scene, gap.kind);
      const width = gap.right - gap.left;
      let tile = this.liquids[index];
      if (!tile) {
        tile = scene.add.tileSprite(0, 0, width, 128, key).setOrigin(0).setDepth(-0.23).setAlpha(1);
        this.liquids[index] = tile;
      }
      if (tile.texture.key !== key) tile.setTexture(key);
      if (!scene.gameConfig?.assetMeta?.nativeScenery&&key.startsWith('surface_')&&scene.visualDirection?.family==='retro') tile.setTileScale(2,2);
      else tile.setTileScale(1,1);
      if (tile.width !== width) tile.setSize(width, 128);
      tile.setPosition(gap.left + offset, gap.top).setVisible(true);
      tile.flowRate = gap.kind === 'lava' ? .016 : .036;
      index++;
    }
    for (; index < this.liquids.length; index++) this.liquids[index].setVisible(false);
  }

  drawGap(gap, offset) {
    const { dark, light, edge } = color[gap.kind];
    const x = gap.left + offset;
    const width = gap.right - gap.left;
    const g = this.graphics;
    if (this.lips || this.scene.coherentWorld) {
      if(this.scene.gameConfig?.assetMeta?.modeReview==='winter-runner'&&gap.kind==='void')g.fillStyle(0x172638,.96).fillRect(x,gap.top-35,width,35);
      paintHazard(g, { x, top: gap.top, width, kind: gap.kind }, this.artwork.shade);
      return;
    }
    g.fillStyle(dark, 0.94).fillRect(x, gap.top, width, 220);
    g.fillStyle(light, gap.kind === 'void' ? 0.45 : 0.95).fillRect(x, gap.top, width, 4);
    if (gap.kind !== 'void') {
      for (let i = 12; i < width - 8; i += 29) {
        g.fillStyle(light, 0.42).fillRect(x + i, gap.top + 10 + i % 13, Math.min(16, width - i), 2);
      }
    }
    const rim = gap.top - 35;
    for (const sign of [-1, 1]) {
      const boundary = sign < 0 ? x : x + width;
      g.lineStyle(3, edge, 0.9).lineBetween(boundary, rim - 19, boundary, gap.top);
      g.fillStyle(edge, 0.9).fillRect(boundary + sign * (sign < 0 ? 13 : 1), rim + 3, 12, 4);
    }
  }

  bodies() {
    return this.pool.map(({ solid }) => solid.body).filter((body) => body.enable);
  }

  destroy() {
    this.scene.events.off('postupdate', this.animateLiquids);
    for (const tile of this.liquids) if (tile.scene) tile.destroy();
    for (const { tile } of this.pool) if (tile.scene) tile.destroy();
    if (this.group.scene) this.group.destroy(true, true);
    if (this.graphics.scene) this.graphics.destroy();
    if (this.lips?.scene) this.lips.destroy();
    this.pool.length = 0;
  }
}

export function hazardCause(body, gaps, x, floorY) {
  const opening = gaps.find((gap) => x > gap.left && x < gap.right);
  if (opening && opening.kind !== 'void' && body.bottom >= opening.top + 4) return causes[opening.kind];
  return body.top > floorY + 126 ? 'fall' : null;
}

export class RunnerTerrain {
  constructor(mode, kind, artwork) {
    this.mode = mode;
    this.kind = kind;
    this.field = new TerrainGeometry(mode.scene, artwork);
    this.cursor = -720;
    this.next = Math.max(1230, mode.baseSpeed * 2.75);
    this.ground = [];
    this.gaps = [];
  }

  ensure(through) {
    const { mode } = this;
    const { gameConfig, progress, LOGICAL_FLOOR_Y, player } = mode.scene;
    const width = runnerGapWidth({
      speed: mode.baseSpeed, jump: gameConfig.jumpForce, gravity: gameConfig.gravity,
      playerWidth: player.body.width, visualWidth: mode.runnerVisualWidth||player.body.width, difficulty: gameConfig.difficulty, stage: progress.stage,
    });
    const spacing = runnerGapSpacing(mode.baseSpeed, gameConfig.difficulty, progress.stage);
    while (!this.finished && (!this.ground.length || this.ground.at(-1).right < through)) {
      if (mode.finishDistance && this.next + width + Math.max(400, mode.baseSpeed * 1.25) >= mode.finishDistance) {
        this.ground.push(groundRect(this.cursor, Math.max(through, mode.finishDistance + 2400), LOGICAL_FLOOR_Y));
        this.finished = true;
        break;
      }
      this.ground.push(groundRect(this.cursor, this.next, LOGICAL_FLOOR_Y));
      if (width) this.gaps.push({
        left: this.next, right: this.next + width, top: LOGICAL_FLOOR_Y + 35, kind: this.kind,
      });
      this.cursor = this.next + width;
      this.next += spacing + width;
    }
  }

  update() {
    const { mode } = this;
    const { scene, distance } = mode;
    const offset = scene.player.x - distance;
    this.ensure(distance + Math.max(scene.cameras.main.width, 1200) + 360);
    this.ground = this.ground.filter((tile) => tile.right > distance - scene.player.x - 100);
    this.gaps = this.gaps.filter((gap) => gap.right > distance - scene.player.x - 100);
    this.field.render(this.ground, this.gaps, offset);
    const nextGap = this.gaps.find((gap) => gap.left > distance && gap.left - distance < mode.runSpeed * (scene.gameConfig.assetMeta?.modeReview==='winter-runner'?2.2:1.45));
    if (nextGap && nextGap !== this.warned && mode._collisionsEnabled) {
      this.warned = nextGap;
      const message = { void: 'Gap ahead', water: 'Deep water ahead', lava: 'Lava ahead' }[nextGap.kind];
      scene.fx?.popText(scene.player.x + 82, scene.LOGICAL_FLOOR_Y - 104, message, '#ffdc9b');
    }
    return hazardCause(scene.player.body, this.gaps, distance + scene.player.body.center.x - scene.player.x, scene.LOGICAL_FLOOR_Y);
  }

  allowsPickup(x) {
    const {mode}=this,worldX=x-mode.scene.player.x+mode.distance;
    // Includes the full three-coin line and the optional reward beside it.
    const margin=76;
    this.ensure(worldX+margin);
    return this.ground.some(g=>worldX-margin>=g.left&&worldX+margin<=g.right)
      && !this.gaps.some(g=>worldX+margin>g.left&&worldX-margin<g.right);
  }

  allowsObstacle(x) {
    const { mode } = this;
    const worldX = x - mode.scene.player.x + mode.distance;
    const { jumpForce, gravity } = mode.scene.gameConfig;
    const safety = mode.runSpeed * (2 * (jumpForce||750) / (gravity||1800) * 0.68 + 0.30) + Math.max(40,mode.scene.player.body.halfWidth);
    this.ensure(worldX + safety);
    return !this.gaps.some((gap) => worldX >= gap.left - safety && worldX <= gap.right + safety);
  }

  refresh() {
    const { mode } = this;
    const { gameConfig, progress, player } = mode.scene;
    const width = runnerGapWidth({
      speed: mode.baseSpeed, jump: gameConfig.jumpForce, gravity: gameConfig.gravity,
      playerWidth: player.body.width, visualWidth: mode.runnerVisualWidth||player.body.width, difficulty: gameConfig.difficulty, stage: progress.stage,
    });
    for (const gap of this.gaps.slice()) {
      if (gap.right < mode.distance || gap.right - gap.left <= width) continue;
      const following = this.ground.find((tile) => tile.left === gap.right);
      if (following) {
        following.left = gap.left;
      } else {
        this.cursor = gap.left;
      }
      this.gaps.splice(this.gaps.indexOf(gap), 1);
    }
  }
}
