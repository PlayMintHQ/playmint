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
    // Depth is visual only: stepped shadows and local material at the banks;
    // never paint a fake horizontal walkway across the opening.
    for(const [dy,alpha,height] of [[0,.5,9],[9,.33,18],[27,.18,25]])g.fillStyle(middle,alpha).fillRect(x,top+dy,width,height);
    const bank=Math.min(9,width/5);
    for(const [edge,sign] of [[x,1],[x+width,-1]])for(let row=0;row<5;row++){
      const w=Math.max(2,bank-row);const px=sign>0?edge:edge-w;
      g.fillStyle(mix(terrainShade,depth,.2+row*.12),.9).fillRect(px,top+row*11,w,12);
    }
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
    // Interconnected industrial districts rather than repeated motorway strips.
    for(let x=100;x<width-65;x+=320){
      g.fillStyle(0x111d2a,.22).fillRect(x-28,0,56,height);
      g.fillStyle(0x4c879e,.24).fillRect(x-29,0,2,height).fillRect(x+27,0,2,height);
      for(let y=90;y<height-90;y+=260){
        g.fillStyle(0x203445,.58).fillRect(x-63,y-52,126,104);
        g.lineStyle(2,0x597c91,.52).strokeRect(x-63,y-52,126,104);
        g.fillStyle(0x41c7de,.65).fillRect(x-63,y-52,26,3).fillRect(x+37,y+49,26,3);
        g.fillStyle(0xc255b5,.43).fillRect(x+60,y-38,3,18);
        for(let i=0;i<5;i++)g.fillStyle(0x7694a4,.30).fillRect(x-18+i*9,y-12,5,24);
      }
    }
    for(let y=145;y<height-80;y+=300){g.fillStyle(0x182634,.27).fillRect(0,y-18,width,36);for(let x=28;x<width-15;x+=95)g.fillStyle(0x56b2c5,.36).fillRect(x,y,24,2);}
    return;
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
