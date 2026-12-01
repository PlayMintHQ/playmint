// The pixel checks report geometry and color evidence. Anatomy, exact identity
// and camera fidelity still require reviewed visual evidence.
export function inspectSpritePixels({ width, height, data }) {
  let visible = 0, soft = 0, edge = 0, minX = width, minY = height, maxX = -1, maxY = -1;
  let hash = 2166136261;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      hash = Math.imul(hash ^ (a < 16 ? 0 : (a << 12) | ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4)), 16777619);
      if (a < 16) continue;
      visible++;
      if (a < 224) soft++;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) edge++;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  const bounds = visible ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null;
  return { width, height, visible, soft, edge, bounds, signature: hash >>> 0 };
}

export function frameRects(imageWidth, imageHeight, layout) {
  const { cols, rows = 1, frameWidth, frameHeight, runFrameCount } = layout;
  if (![cols, rows, frameWidth, frameHeight].every((n) => Number.isSafeInteger(n) && n > 0) ||
      cols * frameWidth !== imageWidth || rows * frameHeight !== imageHeight || cols * rows > 32) return null;
  const count = runFrameCount ?? cols * rows;
  if (!Number.isSafeInteger(count) || count < 1 || count > cols * rows) return null;
  return Array.from({ length: count }, (_, i) => ({
    x: (i % cols) * frameWidth, y: Math.floor(i / cols) * frameHeight, width: frameWidth, height: frameHeight,
  }));
}

export function reportSprite(frames, { sheet = false, paleEdge = false, view = 'side' } = {}) {
  if (!frames?.length || frames.every((frame) => !frame.visible)) return { status: 'invalid', issues: ['empty-sprite'] };
  const usable = frames.filter((frame) => frame.bounds);
  const flags = [];
  if (paleEdge) flags.push('pale-edge-bar');
  if (sheet && usable.length !== frames.length) flags.push('empty-frame');
  const box = usable[0].bounds;
  if (usable.some((frame) => frame.visible > frame.width * frame.height * 0.96)) flags.push('check-transparency');
  if (usable.some((frame) => frame.soft / frame.visible > 0.20)) flags.push('soft-alpha');
  const footprints = usable.map(({ bounds }) => (bounds.y + bounds.height) / frames[0].height);
  const footDrift = Math.max(...footprints) - Math.min(...footprints);
  if (sheet && view === 'side' && footDrift > 0.10) flags.push('check-baseline');
  if (sheet && usable.length > 1 && new Set(usable.map(({ signature }) => signature)).size < usable.length) flags.push('duplicate-run-frame');
  if (sheet && usable.some(({ bounds }) => bounds.height > box.height * 1.33 || bounds.height < box.height * 0.67 ||
    bounds.width > box.width * 1.65 || bounds.width < box.width * 0.60)) flags.push('check-proportions');
  return {
    status: flags.length ? 'review' : 'pass',
    issues: flags,
    frameCount: frames.length,
    bounds: box,
    baseline: view === 'side' ? Math.round((box.y + box.height) * 100 / frames[0].height) : null,
    evidence: 'pixel-measurements',
  };
}
