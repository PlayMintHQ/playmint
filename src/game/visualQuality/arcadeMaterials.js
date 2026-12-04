import { rpgTerrain, tileMaterial } from './worldTiles.js';
import { paintArenaCover } from './arcadeArchitecture.js';
// Fixed-size seamless pixel tiles. The cycle closes in space and time so
// adjacent stretches of the same river share reflections and flowing crust.
const water = ['#102e53','#184364','#205475','#266c89','#3390a2','#53b8ba','#91d5cb','#d1efdf'];
const lava = ['#322535','#51303a','#773741','#ad4238','#d65430','#ef7d36','#ffaf49','#ffe590'];

export function arcadeLiquid(scene,kind) {
  const phase = Math.floor(scene.time.now/(kind==='lava'?125:80))%16;
  const key = 'arcade-fluid-'+kind+'-'+phase;
  if (scene.textures.exists(key)) return key;
  const tex=scene.textures.createCanvas(key,128,64), c=tex.context;
  const image=c.createImageData(128,64);
  const molten=kind==='lava', time=phase*Math.PI/8;
  const ramp=(molten?lava:water).map(hex=>parseInt(hex.slice(1),16));
  for (let y=0;y<64;y++) {
    for (let x=0;x<128;x++) {
      const u=x*Math.PI/64, v=y*Math.PI/32;
      const wave=Math.sin(u*2+time+Math.sin(v*2-time)*.6);
      const crest=Math.sin(u*3-time+v*7+wave*1.6);
      const curl=Math.cos(u*2+Math.sin(v*3+time)*1.3-time);
      const fissure=Math.abs(curl+.57*Math.sin(v*4+wave+time));
      const index=molten ? (fissure<.09?7:fissure<.2?6:fissure<.36?5:Math.floor(1.7+1.6*crest)) :
        Math.floor(2.6+1.4*wave+1.1*curl+(crest>.8?2.5:0));
      const shade=y<2+wave ? 7 : Math.min(7,Math.max(0,index));
      const color=ramp[shade], i=4*(128*y+x);
      image.data[i]=color>>16;image.data[i+1]=(color>>8)&255;
      image.data[i+2]=color&255;image.data[i+3]=255;
    }
  }
  c.putImageData(image,0,0);tex.refresh();tex.setFilter(1);
  return key;
}

// Relief belongs on the exposed surface only. The underlying generated
// material remains visible between the mortar joints and metal fittings.
export function arcadeStructure(source,role,theme) {
  if (role==='ground') {
    const tile=rpgTerrain(tileMaterial({tiles:theme}));
    if (tile) {
      const out=document.createElement('canvas');out.width=source.width;out.height=source.height;
      const c=out.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(tile,0,0,out.width,out.height);
      c.globalCompositeOperation='destination-in';c.drawImage(source,0,0);return out;
    }
  }
  const stone=theme==='forest', basalt=theme==='lava', steel=theme==='city'||theme==='space';
  if (!(stone||basalt||steel)) return source;
  const out=document.createElement('canvas');
  out.width=source.width;out.height=source.height;
  const c=out.getContext('2d');c.drawImage(source,0,0);
  c.save();c.globalCompositeOperation='source-atop';c.scale(out.width/192,out.height/96);
  if (role==='cover' && steel) {
    paintArenaCover(c);
    for (const x of [17,143]) {
      c.fillStyle='#192532';c.fillRect(x,18,32,12);
      c.fillStyle='#7792a1';c.fillRect(x,17,32,2);
      for(let j=0;j<5;j++){c.fillStyle='#46535e';c.fillRect(x+j*6,20,3,7);}
    }
    for (let x=20;x<176;x+=12) {
      c.fillStyle=x%24===8?'#d49646':'#393b42';c.fillRect(x,72,12,4);
    }
    for(const x of [9,179]) for(const y of [10,82]){
      c.fillStyle='#1f2c37';c.fillRect(x,y,5,4);c.fillStyle='#c2c9bd';c.fillRect(x,y,3,1);
    }
  } else if (role==='ground' && (stone||basalt)) {
    for(let row=0;row<3;row++){
      const y=8+row*27;
      for(let i=-1;i<5;i++){
        const x=i*48+(row%2)*24;
        c.fillStyle='rgba(20,18,34,.76)';
        c.fillRect(x,y,48,2);c.fillRect(x,y+2,2,11);c.fillRect(x+2,y+13,2,13);
        c.fillStyle=basalt?'#975b49':'#8f9179';c.fillRect(x+4,y+2,27,1);
        c.fillStyle=basalt?'#ec924c':'#aab777';c.fillRect(x+8,y+3,6,1);
      }
    }
    for(let x=0;x<192;x+=7) {
      const drop=2+Math.floor(3+3*Math.sin(x*1.7));
      c.fillStyle=basalt?'#bd6848':'#526842';c.fillRect(x,1,6,drop);
      c.fillStyle=basalt?'#f8ae68':'#a2b471';c.fillRect(x+1,1,4,2);
    }
  }
  c.restore();return out;
}
