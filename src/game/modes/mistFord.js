// The bridge deck sits on the existing floor collider. Place it within the
// authored route, including short levels, without changing jump distances.
function crossing(mode) {
  const end = mode.platforms.getChildren().at(-1)?.x ?? mode.worldWidth;
  const scale = Math.min(2, mode.worldWidth / 256);
  const half = 128 * scale;
  const entry = mode.scene.activeTheme.spawnX || 150;
  const center = Math.max(half, Math.min(mode.worldWidth - half, 760, entry + (end - entry) * .55));
  return { center, scale, floor: mode.scene.LOGICAL_FLOOR_Y };
}

export function showFord(mode, visible) {
  if (!mode.fordArt && visible) {
    const { center, scale, floor } = crossing(mode);
    const river = mode.scene.add.sprite(center, floor, 'ford_crossing').setOrigin(.5, 0)
      .setScale(scale).setDepth(.05).play('ford_current');
    const rail = mode.scene.add.image(center, floor, 'ford_rail').setOrigin(.5, 1)
      .setScale(scale).setDepth(-.5);
    mode.fordArt = { river, rail };
  }
  if (mode.fordArt) {
    const { river, rail } = mode.fordArt;
    river.setVisible(visible);
    rail.setVisible(visible);
    if (visible) river.anims.resume();
    else river.anims.pause();
  }
}

export function createMistFord(mode) {
  const { center, scale, floor } = crossing(mode);
  mode.scene.add.image(mode.placeGroundExit(), floor + 1, 'ford_waymarker')
    .setOrigin(.5, 1).setScale(2).setDepth(-.5);
  for (const [offset, rise] of [[-36, 20], [0, 40], [36, 20]]) {
    const x = center + offset * scale;
    // Keep currency clear of authored platforms and the standard health/weapon drops.
    const clear = y => !mode.platforms.getChildren().some(p =>
      x + 12 > p.body.left && x - 12 < p.body.right && y + 12 > p.body.top && y - 12 < p.body.bottom
    ) && !mode.collectibles.getChildren().some(item => Math.abs(x - item.x) < 30 && Math.abs(y - item.y) < 28);
    const y = [rise, rise + 14, rise + 28].map(h => floor - h * scale).find(clear);
    if (y === undefined) continue;
    const gem = mode.collectibles.create(x, y, 'ford_gem').setScale(3).setDepth(3);
    gem.body.setAllowGravity(false);
  }
}
