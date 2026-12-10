const frameBounds = new WeakMap();

// Atlas crops use cut coordinates in the source image and x/y within the
// untrimmed sprite. The result is in unscaled sprite coordinates.
export function visibleBounds(frame) {
  if (frameBounds.has(frame)) return frameBounds.get(frame);
  const { cutX, cutY, cutWidth, cutHeight, x, y, realWidth, realHeight } = frame;
  let bounds = { left: x, right: x + cutWidth, top: y, bottom: y + cutHeight };
  try {
    const canvas = document.createElement('canvas');
    canvas.width = cutWidth;
    canvas.height = cutHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(frame.source.image, cutX, cutY, cutWidth, cutHeight, 0, 0, cutWidth, cutHeight);
    const pixels = ctx.getImageData(0, 0, cutWidth, cutHeight).data;
    let left = cutWidth, right = 0, top = cutHeight, bottom = 0;
    for (let row = 0; row < cutHeight; row++) {
      for (let col = 0; col < cutWidth; col++) {
        if (pixels[(row * cutWidth + col) * 4 + 3] <= 16) continue;
        left = Math.min(left, col);
        right = Math.max(right, col + 1);
        top = Math.min(top, row);
        bottom = row + 1;
      }
    }
    if (bottom) bounds = { left: left + x, right: right + x, top: top + y, bottom: bottom + y };
  } catch {
    // An unreadable image can still use Phaser's trim rectangle.
    if (!cutHeight) bounds = { left: 0, right: realWidth, top: 0, bottom: realHeight };
  }
  frameBounds.set(frame, bounds);
  return bounds;
}

export function enemyFootprint(enemy) {
  const { body, anims, texture, frame, width, scaleX, scaleY } = enemy;
  const animation = anims.currentAnim?.frames ?? [];
  const bounds = [frame, ...animation.map((entry) => entry.frame)]
    .filter((item) => item.texture === texture).map(visibleBounds);
  const foot = Math.max(...bounds.map((item) => item.bottom));
  const top = Math.min(...bounds.map((item) => item.top));
  const visibleHalfWidth = Math.max(...bounds.map((item) => Math.max(width / 2 - item.left, item.right - width / 2))) * scaleX;
  // Keep the authored body size. Move its bottom to the visible foot line.
  body.setOffset(body.offset.x, foot - body.sourceHeight);
  body.updateFromGameObject();
  return {
    bottom: body.bottom - enemy.y,
    left: Math.min(body.left - enemy.x, -visibleHalfWidth),
    right: Math.max(body.right - enemy.x, visibleHalfWidth),
    top: Math.min(body.top - body.bottom, (top - foot) * scaleY),
  };
}

// Calculate the walkable portion of the support. A side wall or low ceiling
// cuts out the part where the body or either facing of the sprite would overlap.
export function surfaceLanes(support, solids, footprint) {
  const { top: y } = support;
  let lanes = [[support.left - footprint.left + 2, support.right - footprint.right - 2]];
  for (const solid of solids) {
    if (solid.top >= y || solid.bottom <= y + footprint.top) continue;
    const blockedLeft = solid.left - footprint.right - 2;
    const blockedRight = solid.right - footprint.left + 2;
    lanes = lanes.flatMap(([left, right]) => {
      if (blockedRight <= left || blockedLeft >= right) return [[left, right]];
      return [[left, Math.min(right, blockedLeft)], [Math.max(left, blockedRight), right]];
    });
  }
  return lanes.filter(([left, right]) => right - left >= 8).map(([left, right]) => ({ left, right, y }));
}

export function findSurfaceLane(support, solids, footprint, desiredX) {
  let closest = null;
  for (const lane of surfaceLanes(support, solids, footprint)) {
    const x = Math.max(lane.left, Math.min(desiredX, lane.right));
    if (!closest || Math.abs(x - desiredX) < Math.abs(closest.x - desiredX)) closest = { ...lane, x };
  }
  return closest;
}

export function placeEnemy(enemy, support, solids, x) {
  const footprint = enemyFootprint(enemy);
  const lane = findSurfaceLane(support, solids, footprint, x);
  if (!lane) return null;
  enemy.body.reset(lane.x, lane.y - footprint.bottom);
  // Arcade's reset initially uses the sprite top-left. Apply body offsets now
  // so the first collision step starts at the same position as its sprite.
  enemy.body.updateFromGameObject();
  enemy.body.prev.copy(enemy.body.position);
  enemy.body.prevFrame.copy(enemy.body.position);
  enemy.body.autoFrame.copy(enemy.body.position);
  return lane;
}
