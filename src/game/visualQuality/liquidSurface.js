import { arcadeLiquid } from './arcadeMaterials.js';
import { renderFamily } from '../visualQuality/families.js';
// One seamless texture per liquid. Tile scrolling animates all visible gaps
// without repainting a canvas or creating particles during play.
export function liquidTexture(scene, kind) {
  const family = renderFamily(scene);
  if (family==='retro') return arcadeLiquid(scene,kind);
  const animated=family==='illustrated'||family==='cinematic';
  const frame=animated ? Math.floor(scene.time.now/(kind==='lava'?105:72))%24 : 0;
  const t=frame*Math.PI/12;
  const key = 'surface-flow-' + kind + '-' + family+'-'+frame;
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
      const y = 3 + band * 9 + Math.sin(phase*2+band+t)*3 + Math.cos(phase*3+band*.7-t)*(animated?3:1.5);
      if (x===0) c.moveTo(x,y); else c.lineTo(x,y);
    }
    c.strokeStyle = lava ? (band%2 ? '#ffb84e' : '#481d27') : '#9ee5df';
    c.globalAlpha = .68 / (1 + band*.22);
    c.lineWidth = lava ? 2 + band*.35 : 1.5;
    c.stroke();
  }
  if(animated){
    const film=family==='cinematic';
    for(let j=0;j<20;j++){
      const x=(j*83+frame*(lava?1:2))%256;
      const pulse=(1+Math.sin(j*2.7+t))*.5;
      const y=8+(j*19)%89+Math.sin(t+j)*3;
      c.globalAlpha=.12+.48*pulse;
      c.fillStyle=lava?(film?'#ffca65':'#ffa456'):(film?'#c2fff8':'#8de1e0');
      c.beginPath();c.ellipse(x,y,2+(film?20:12)*pulse,lava?1+3*pulse:1.4,0,0,Math.PI*2);c.fill();
      if(lava && pulse>.65){
        c.beginPath();c.ellipse(x,y-2,3+pulse*3,2+pulse*2,0,Math.PI,2*Math.PI);
        c.strokeStyle='#ffe2a6';c.lineWidth=1.3;c.stroke();
      }
    }
  }
  tex.refresh();tex.setFilter(0);
  return key;
}
