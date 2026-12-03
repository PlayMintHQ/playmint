import { renderFamily } from '../visualQuality/families.js';
import { arcadeFinish } from '../visualQuality/arcadeFinish.js';
// One seamless texture per liquid. Tile scrolling animates all visible gaps
// without repainting a canvas or creating particles during play.
export function liquidTexture(scene, kind) {
  const family = renderFamily(scene);
  const key = 'surface-flow-' + kind + '-' + family;
  if (scene.textures.exists(key)) return key;
  const lava = kind === 'lava';
  const tex = scene.textures.createCanvas(key, 256, 128);
  const c = tex.context;
  const gradient = c.createLinearGradient(0, 0, 0, 128);
  const colors = lava ? ['#fff0a0', '#ed812d', '#a33218', '#401922'] :
    ['#b2ece3', '#3dabb0', '#206a7b', '#113644'];
  if (family === 'cinematic') {
    colors[0] = lava ? '#fff7b2' : '#ccf3f5';
    colors[3] = lava ? '#25131c' : '#071d2c';
  } else if (family === 'illustrated') {
    colors[1] = lava ? '#ff9d52' : '#65c9bc';
    colors[2] = lava ? '#be4634' : '#368893';
  }
  [0,.08,.42,1].forEach((stop,i) => gradient.addColorStop(stop, colors[i]));
  c.fillStyle = gradient;
  c.fillRect(0,0,256,128);
  for (let band = 0; band < 11; band++) {
    c.beginPath();
    for (let x=0; x<=256; x+=2) {
      const phase = x * Math.PI / 128;
      const y = 3 + band * 9 + Math.sin(phase*2+band)*2 + Math.cos(phase*3+band*.7)*1.5;
      if (x===0) c.moveTo(x,y); else c.lineTo(x,y);
    }
    c.strokeStyle = lava ? (band%2 ? '#ffb84e' : '#481d27') : '#9ee5df';
    c.globalAlpha = .68 / (1 + band*.22);
    c.lineWidth = lava ? 2 + band*.35 : 1.5;
    c.stroke();
  }
  if (family === 'retro') {
    c.globalAlpha = 1;
    c.drawImage(arcadeFinish(tex.canvas),0,0);
  }
  tex.refresh();tex.setFilter(family === 'retro' ? 1 : 0);
  return key;
}
