import { contextualWorld, contextualAssetKey, gateShape } from '../visualQuality/contextualWorld.js';
const styles = {
  fantasy: { stone: 0x46355f, edge: 0xc79ff3, light: 0xf9d991, crown: [[-52, -76], [-33, -99], [0, -112], [33, -99], [52, -76]] },
  forest: { stone: 0x243f3c, edge: 0x78bf89, light: 0xd1ed88, crown: [[-52, -71], [-34, -99], [-11, -90], [7, -112], [33, -101], [52, -71]] },
  future: { stone: 0x26334e, edge: 0x72b8ff, light: 0x75f2ff, crown: [[-52, -77], [-42, -100], [42, -100], [52, -77]] },
  ice: { stone: 0x274263, edge: 0xa1d4fe, light: 0xd5f9ff, crown: [[-52, -66], [-44, -94], [-24, -87], [0, -117], [21, -89], [39, -100], [52, -66]] },
  desert: { stone: 0x594438, edge: 0xe5ac66, light: 0xffe3a0, crown: [[-52, -80], [-39, -80], [-39, -99], [39, -99], [39, -80], [52, -80]] },
  lava: { stone: 0x4f2835, edge: 0xe98567, light: 0xffbe73, crown: [[-52, -65], [-37, -104], [-25, -87], [7, -109], [33, -93], [52, -65]] },
  neutral: { stone: 0x29394b, edge: 0x82abbc, light: 0x9bf5d8, crown: [[-52, -75], [-32, -99], [32, -99], [52, -75]] },
};

const tagTheme = new Map(Object.entries({
  fantasy: 'fantasy', medieval: 'fantasy', 'medieval fantasy': 'fantasy', 'dark fantasy': 'fantasy',
  forest: 'forest', jungle: 'forest', rainforest: 'forest', woodland: 'forest',
  cyberpunk: 'future', futuristic: 'future', neon: 'future', 'neon city': 'future', 'space station': 'future',
  snow: 'ice', winter: 'ice', ice: 'ice', arctic: 'ice',
  desert: 'desert', dunes: 'desert', 'sandy desert': 'desert',
  lava: 'lava', volcanic: 'lava', volcano: 'lava',
}));

const quickStartThemes = new Map(Object.entries({ 'desert-giants': 'desert', 'desert-outpost': 'desert', 'sky-castle': 'fantasy', 'sky-ruins': 'fantasy' }));
const builtInThemes = new Map(Object.entries({ forest: 'forest', ice: 'ice', lava: 'lava', city: 'future', space: 'future' }));

export function markerTheme(config, hasGeneratedArt) {
  if (!hasGeneratedArt) return builtInThemes.get(config.themeKey) || 'neutral';
  const tags = Array.isArray(config.assetMeta?.tags) ? config.assetMeta.tags : [];
  const matches = new Set(tags.map((tag) => tagTheme.get(String(tag).toLowerCase().trim())).filter(Boolean));
  if (matches.size > 1) matches.delete('fantasy');
  if (matches.size === 1) return matches.values().next().value;
  if (matches.size > 1) return 'neutral';
  return quickStartThemes.get(config.quickStartWorld) || (config.themeKey !== 'city' && builtInThemes.get(config.themeKey)) || 'neutral';
}


let markerSerial = 0;
const colors = {
  torii:['#642c25','#d7754c','#f6d5a5'],pylon:['#806145','#d5ac71','#f3d9a1'],
  earthen:['#7c4833','#c78c5d','#f0cd8b'],reef:['#305a68','#6fa4a0','#c7ecdf'],
  airlock:['#293e52','#8ea8bb','#70e8ee'],ruin:['#3e5146','#89997d','#dce6aa'],
  crystal:['#355575','#8dc3e0','#e3f9ff'],obsidian:['#412b37','#9b574b','#ffc77c'],
  arch:['#3c4754','#8799a6','#dae9d9']
};

function gateTexture(scene, shape, family, kind) {
  const key = 'pm-context-gate-'+(++markerSerial);
  const size = family === 'retro' ? (scene.gameConfig?.assetMeta?.nativeScenery?128:64) : 256;
  const tex = scene.textures.createCanvas(key,size,size);
  const c = tex.getContext();
  c.scale(size/128,size/128);
  const [stone,edge,light] = colors[shape] || colors.arch;
  const rect=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h);};
  const poly=(pts,fill)=>{c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();};
  const portal=kind==='boss'?'#ffbf77':light;
  c.fillStyle='rgba(10,12,16,.55)';c.beginPath();c.ellipse(64,124,56,4,0,0,Math.PI*2);c.fill();
  // Separate silhouettes, not the same door with a new color.
  if(shape==='torii'){
    rect(23,28,12,96,stone);rect(93,28,12,96,stone);
    rect(15,35,98,9,edge);poly([[5,19],[15,26],[113,26],[123,19],[117,35],[11,35]],stone);
    rect(52,26,24,16,edge);rect(25,46,8,4,light);rect(95,46,8,4,light);
  } else if(shape==='pylon'||shape==='earthen'){
    const earthen=shape==='earthen';
    poly([[8,124],[earthen?19:29,20],[46,20],[42,124]],stone);
    poly([[86,124],[82,20],[earthen?109:99,20],[120,124]],stone);
    rect(25,18,78,15,edge);rect(31,35,66,8,stone);
    for(let y=48;y<116;y+=18){rect(20,y,20,3,edge);rect(88,y,20,3,edge);}
    if(earthen)for(let y=48;y<108;y+=20){rect(12,y,14,4,light);rect(102,y,14,4,light);}
  } else if(shape==='airlock'){
    poly([[10,124],[10,36],[28,14],[100,14],[118,36],[118,124]],stone);
    poly([[23,124],[23,42],[36,27],[92,27],[105,42],[105,124]],edge);
    poly([[35,124],[35,46],[45,37],[83,37],[93,46],[93,124]],'#14242e');
    rect(15,48,5,50,portal);rect(108,48,5,50,portal);
    rect(47,20,34,4,portal);
  } else if(shape==='crystal'||shape==='obsidian'||shape==='reef'){
    poly([[8,124],[17,52],[8,37],[28,9],[45,26],[39,67],[43,124]],stone);
    poly([[85,124],[89,67],[83,26],[100,9],[120,37],[111,52],[120,124]],stone);
    poly([[17,52],[28,9],[45,26],[30,66]],edge);poly([[111,52],[100,9],[83,26],[98,66]],edge);
    poly([[29,42],[43,17],[64,7],[85,17],[99,42],[87,51],[64,30],[41,51]],edge);
    rect(28,85,5,12,light);rect(95,85,5,12,light);
  } else {
    c.beginPath();c.moveTo(12,124);c.lineTo(12,60);c.arc(64,60,52,Math.PI,0);c.lineTo(116,124);c.closePath();c.fillStyle=stone;c.fill();
    c.beginPath();c.moveTo(34,124);c.lineTo(34,60);c.arc(64,60,30,Math.PI,0);c.lineTo(94,124);c.closePath();c.fillStyle='#19282b';c.fill();
    c.strokeStyle=edge;c.lineWidth=4;c.stroke();
    for(let y=70;y<121;y+=13){rect(16,y,16,2,edge);rect(96,y,16,2,edge);}
    if(shape==='ruin'){poly([[15,65],[8,45],[22,49],[32,69]],edge);poly([[105,65],[120,47],[114,74],[98,82]],edge);}
  }
  // Reuse the current world's existing terrain artwork on architectural
  // surfaces, not on the portal opening. This is a material composite, not
  // a claim that the library already supplies a dedicated gate sprite.
  const floor=scene.gameConfig?.preloadedImages?.floor;
  if(floor && (floor.naturalWidth||floor.width)>0){
    c.save();c.globalAlpha=family==='retro'?.28:.40;
    for(const x of [23,93]){
      c.drawImage(floor,0,0,floor.naturalWidth||floor.width,floor.naturalHeight||floor.height,x,52,12,66);
    }
    c.restore();
  }
  // Readable opening with a restrained style-aware glow.
  if(family!=='retro'){
    const glow=c.createLinearGradient(0,49,0,124);glow.addColorStop(0,'rgba(0,0,0,0)');glow.addColorStop(1,portal);
    c.globalAlpha=family==='cinematic'?.24:.36;c.fillStyle=glow;c.fillRect(43,54,42,69);c.globalAlpha=1;
  }
  rect(38,120,52,3,portal);
  c.strokeStyle=portal;c.lineWidth=family==='retro'?4:2.5;
  c.beginPath();c.moveTo(59,76);c.lineTo(70,84);c.lineTo(59,92);c.stroke();
  tex.refresh();tex.setFilter(family==='retro'?1:0);
  scene.events.once('shutdown',()=>{if(scene.textures.exists(key))scene.textures.remove(key);});
  return key;
}

export function createLevelMarker(scene, x, floorY, kind) {
  const cfg = scene.gameConfig || {};
  const { family, world } = contextualWorld(cfg, scene.visualDirection);
  const legacyTheme = markerTheme(cfg, !!cfg.dynamicAssetUrls && scene.textures.exists('dyn_bg_far'));
  const shape = gateShape(world==='default'?legacyTheme:world);
  const nativeCastle=cfg.assetMeta?.nativeScenery?.recipe==='castle-exterior';
  const supplied = nativeCastle?null:contextualAssetKey(scene,'exit',kind);
  const key = supplied || gateTexture(scene,nativeCastle?'arch':shape,family,kind);
  const image = scene.add.image(0,0,key).setOrigin(.5,1);
  const ratio = Math.min(120/image.width,124/image.height);
  image.setScale(ratio);
  const label = scene.add.text(0,-132,kind==='boss'?'BOSS ARENA':kind==='finish'?'FINISH':'EXIT',{
    fontFamily:'sans-serif',fontStyle:'bold',fontSize:'12px',color:'#fff8ed',
    backgroundColor:'#171120',padding:{x:5,y:3}
  }).setOrigin(.5);
  return scene.add.container(x,floorY,[image,label]).setDepth(-.25).setName(kind+'-'+legacyTheme+'-marker');
}
