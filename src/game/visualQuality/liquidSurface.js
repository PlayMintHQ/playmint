import { contextualWorld, contextualAssetKey, surfaceColors } from './contextualWorld.js';

// One seamless, world-specific texture per liquid. Tile scrolling animates
// gaps without repainting a canvas or creating particles during play.
export function liquidTexture(scene, kind) {
  // A flame pit uses existing burn physics, but its art is semantically fire.
  const prompt=String(scene.gameConfig?.sourcePrompt||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(kind==='lava'&&/\b(fire pits?|fire pools?|burning ground|fosses? de feu|brasier[s]?)\b/.test(prompt)&&!/\b(lava|lave|magma)\b/.test(prompt))kind='fire';
  const nativeCastle=scene.gameConfig?.assetMeta?.nativeScenery?.recipe==='castle-exterior';
  const supplied = nativeCastle&&kind==='water'?null:contextualAssetKey(scene, 'surface', kind);
  if (supplied) return supplied;
  const { family, world } = contextualWorld(scene.gameConfig, scene.visualDirection);
  const key = 'surface-flow-' + family + '-' + world + '-' + kind;
  if (scene.textures.exists(key)) return key;
  const hot = kind === 'lava' || kind === 'fire';
  const colors = surfaceColors(kind, world);
  const tex = scene.textures.createCanvas(key, 256, 128);
  const c = tex.context;
  if (family === 'retro') {
    // Quantized bands and repeating clusters, not a smoothed illustration.
    for (let y=0;y<128;y+=4) {
      c.fillStyle=colors[y<8?0:y<30?1:y<76?2:3];
      c.fillRect(0,y,256,4);
    }
    for (let y=4;y<110;y+=12) for(let x=0;x<256;x+=16) {
      const n=(x/16*17+y*11)%23;
      c.globalAlpha=.6-y/256;
      c.fillStyle=colors[hot?1:0];
      c.fillRect(x, y+(n%3)*4, 4+(n%3)*4, 4);
    }
  } else {
    const gradient = c.createLinearGradient(0,0,0,128);
    [0,.08,.42,1].forEach((stop,i)=>gradient.addColorStop(stop,colors[i]));
    c.fillStyle=gradient;c.fillRect(0,0,256,128);
    for(let band=0;band<15;band++){
      c.beginPath();
      for(let x=0;x<=256;x+=2){
        const phase=x*Math.PI/128;
        const y=3+band*7+Math.sin(phase*2+band)*2+Math.cos(phase*3+band*.7)*1.5;
        if(!x)c.moveTo(x,y);else c.lineTo(x,y);
      }
      c.strokeStyle=hot?(band%2?colors[0]:colors[3]):colors[0];
      c.globalAlpha=(family==='cinematic'?.52:.72)/(1+band*.18);
      c.lineWidth=family==='cinematic'?1.2:2.4;c.stroke();
    }
  }
  c.globalAlpha=1;
  tex.refresh();tex.setFilter(family==='retro'?1:0);
  return key;
}
