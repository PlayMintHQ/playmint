const SURFACES = {
  water: { depth: 0x12283e, middle: 0x1d5260, lip: 0x70c9bb, shine: 0xb9ebd3 },
  lava: { depth: 0x351e2c, middle: 0xb13c2a, lip: 0xf78848, shine: 0xffd184 },
  void: { depth: 0x171629, middle: 0x332640, lip: 0x7d6775, shine: 0xa5959e },
};

function mix(base, target, amount) {
  const part = (shift) => Math.round(((base >> shift) & 255) * (1 - amount) + ((target >> shift) & 255) * amount);
  return (part(16) << 16) | (part(8) << 8) | part(0);
}

export function paintSurfaceLip(g, x, y, width, shade, { inset = 0, seams = 9 } = {}) {
  if (width <= inset * 2) return;
  x += inset;
  width -= inset * 2;
  const light = mix(shade, 0xf0d4a3, 0.45);
  const mid = mix(shade, 0xbc9477, 0.3);
  const dark = mix(shade, 0x161225, 0.5);
  g.fillStyle(dark, 0.9).fillRect(x, y + 3, width, 7);
  g.fillStyle(mid, 0.95).fillRect(x, y + 1, width, 4);
  g.fillStyle(light, 0.98).fillRect(x, y, width, 2);
  const step = Math.max(26, Math.ceil(width / seams));
  for (let i = 9; i + 10 < width; i += step) {
    g.fillStyle(light, 0.73).fillRect(x + i, y + 3, 7 + (i % 5), 2);
    g.fillStyle(dark, 0.95).fillRect(x + i + 8, y + 6, 3, 5);
  }
}

export function paintHazard(g, { x, top, width, kind }, terrainShade) {
  const { depth, middle, lip, shine } = SURFACES[kind];
  const rock = mix(terrainShade, middle, 0.27);
  g.fillStyle(depth, 0.98).fillRect(x, top, width, 220);
  if (kind === 'void') {
    g.fillStyle(middle, 0.72).fillRect(x, top, width, 11);
  } else {
    for (const [dy, opacity, height] of [[0, 0.91, 8], [8, 0.80, 14], [22, 0.44, 21], [43, 0.23, 24]]) {
      g.fillStyle(middle, opacity).fillRect(x, top + dy, width, height);
    }
    g.fillStyle(lip, 0.95).fillRect(x, top, width, 3);
    const step = Math.max(18, Math.ceil(width / 13));
    for (let i = 5; i + 9 < width; i += step) {
      const row = top + 8 + (i % 11);
      g.fillStyle(shine, 0.72).fillRect(x + i, row, 9, 2);
      g.fillStyle(lip, 0.54).fillRect(x + i - 2, row + 12, 14, 2);
      if (kind === 'lava') g.fillStyle(shine, 0.55).fillRect(x + i + 4, row - 6, 2, 2);
    }
  }
  // Draw material faces along the actual gap edges. The hazard contact line
  // stays level and the bank silhouettes never imply a walkable ledge.
  for (const [edge, direction] of [[x, 1], [x + width, -1]]) {
    const inset = Math.min(7, width / 4);
    g.fillStyle(rock).fillRect(direction > 0 ? edge : edge - inset, top, inset, 50);
    g.fillStyle(lip, 0.65).fillRect(direction > 0 ? edge : edge - 2, top + 1, 2, 17);
    g.fillStyle(depth, 0.85).fillRect(direction > 0 ? edge + inset - 2 : edge - inset, top + 14, 2, 55);
  }
}

export function paintArenaMarkings(scene, width, height, palette) {
  const g = scene.add.graphics().setDepth(-0.95);
  const shade = (palette.avg.r << 16) | (palette.avg.g << 8) | palette.avg.b;
  const light = mix(shade, 0x62bbd9, 0.44);
  const bright = mix(shade, 0xa46bcc, 0.54);
  if(scene.gameConfig?.assetMeta?.modeReview==='cyber-arena'){
    // Non-colliding painted street markings: never depict walls or walkable voids.
    for(let x=70;x<width-70;x+=230){
      g.fillStyle(0x152635,.26).fillRect(x-48,20,96,height-40);
      g.fillStyle(0x78a9c5,.48).fillRect(x-46,20,2,height-40).fillRect(x+46,20,2,height-40);
      for(let y=42;y<height-42;y+=86)g.fillStyle(0xc5c6ad,.58).fillRect(x-2,y,4,36);
      for(let y=70;y<height-70;y+=255){g.fillStyle(0x40b8d4,.52).fillRect(x-46,y,18,3);g.fillStyle(0xc255b5,.50).fillRect(x+28,y,18,3);}
    }
  }
  const step = Math.max(104, Math.ceil(width / 24));
  const rowStep = Math.max(132, Math.ceil(height / 24));
  for (let x = 26; x < width - 18; x += step) {
    g.fillStyle(light, 0.36).fillRect(x, 15, 2, height - 30);
    for (let y = 31 + (x % 38); y < height - 30; y += rowStep) {
      g.fillStyle(bright, 0.52).fillRect(x - 5, y, 13, 2);
      g.fillStyle(light, 0.47).fillRect(x + 2, y + 6, 21, 2);
    }
  }
}
