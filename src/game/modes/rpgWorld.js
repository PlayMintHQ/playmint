import {rpgBiomeProp} from './rpgHarmony.js';
import {aiForestProp} from './rpgAiPack.js';
import {stageRandom} from '../progression.js';
import {rpgArt} from './rpgArt.js';
const BASE={
 forest:['#3e5b35','#263e2e','#577742','#8fa85a','#b49b69','#244b4c','#82c7b1'],
 desert:['#bc8b56','#90613e','#d6ab72','#e8c48b','#e0c08e','#426e71','#90c7aa'],
 water:['#779769','#476b55','#9eb37d','#d5d29a','#d7bb85','#276575','#79c8c0'],
 ice:['#8eafbe','#5f849a','#bbd5dc','#eef5f0','#c5c6b8','#346782','#a0e2e9'],
 lava:['#6d4940','#372b31','#966450','#c5855c','#b28d69','#9b362b','#ffad54'],
 ruins:['#65705d','#414d48','#89917c','#b0aa8b','#b4a58c','#365c60','#7cbaaa'],
 city:['#343e50','#222a3c','#4f5c70','#8290a1','#6b7b8c','#29475b','#50e7ee'],
 space:['#39495b','#222e40','#516a7e','#8095a1','#788a97','#253c5c','#67c9f3']
};
const DESIGNS={
 forest:{edge:['baobab','baobab2','acacia','acacia2'],near:['grass','grass2','rock','slate','acacia2'],village:['hut','hut2','hut3','cottage','cabin','cabin2'],landmark:'baobab2',gate:'gate'},
 desert:{edge:['palm','palm2','cactus','cactus2','sandstone','sandstone2'],near:['sand','sand2','rock','termite','cactus2'],village:['hut','hut2','hut3','sandstone','palm'],landmark:'pyramid',gate:'templeGate'},
 water:{edge:['palm','palm2','rock','acacia'],near:['grass','grass2','sand','rock'],village:['hut','hut2','cottage','cabin'],landmark:'palm',gate:'gate'},
 ruins:{edge:['slate','rock','sandstone','sandstone2','baobab'],near:['rock','sandstone','grass','grass2'],village:['hut2','sandstone','cottage2'],landmark:'templeGate2',gate:'templeGate'},
 ice:{edge:['slate','rock','cabin'],near:['slate','rock'],village:['cabin','cabin2','cottage'],landmark:'cabin2',gate:'gate2'},
 lava:{edge:['slate','sandstone','sandstone2','rock'],near:['slate','rock','sandstone'],village:['sandstone','hut2'],landmark:'templeGate2',gate:'templeGate'},
 city:{edge:['urbanCrate'],near:['urbanCrate'],village:['urbanCrate'],landmark:'urbanCrate',gate:null},
 space:{edge:['urbanCrate'],near:['urbanCrate'],village:['urbanCrate'],landmark:'urbanCrate',gate:null}
};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rgb(hex){return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]}
function mix(a,b,t){const x=typeof a==='string'?rgb(a):a,y=typeof b==='string'?rgb(b):b;return x.map((v,i)=>Math.round(v+(y[i]-v)*t));}
function css(c){return 'rgb('+c.join(',')+')'}
function paletteFor(biome,art){const base=BASE[biome]||BASE.forest;return base.map((c,i)=>css(mix(c,art==='dark'?(i===6?'#73dbb3':'#152b36'):art==='cinematic'?'#dca16c':art==='illustrated'?'#ecd8a5':c,art==='dark'?.42:art==='cinematic'?.23:art==='illustrated'?.12:0)));}
function hash(x,y,seed){let n=Math.imul(x+12345,374761393)^Math.imul(y+9987,668265263)^seed;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
function noise(x,y,seed){let ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);let a=hash(ix,iy,seed),b=hash(ix+1,iy,seed),c=hash(ix,iy+1,seed),d=hash(ix+1,iy+1,seed);return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;}
const pathY=(x,w,h,stage)=>h/2+Math.sin(x/w*Math.PI*2+stage)*22;
export function roomComposition(plan,stage,width,height){
 const biome=plan.regions[stage-1]||'forest',d=DESIGNS[biome]||DESIGNS.forest,rand=stageRandom(plan.seed+'|world-layout-v3',stage),objects=[],sci=['city','space'].includes(biome);
 const add=(slot,x,y,size,kind='decor')=>objects.push({slot,x,y,size,kind});
 const choice=a=>a[Math.floor(rand()*a.length)];
 // Continuous tree lines frame each playable clearing; no random tree inside
 // the spawn or exit corridor. Buildings and landmarks are intentionally placed.
 for(let x=45;x<width-25;x+=sci?170:55+rand()*43){
   add(choice(d.edge),x,72+rand()*36,sci?90:108+rand()*82,'border');
   add(choice(d.edge),x,height-33-rand()*45,sci?90:108+rand()*82,'border');
 }
 for(let y=145;y<height-90;y+=sci?180:76){if(Math.abs(y-height/2)<155)continue;add(choice(d.edge),52+rand()*26,y,sci?76:120+rand()*50,'border');add(choice(d.edge),width-52-rand()*26,y,sci?76:120+rand()*50,'border');}
 const clusters=[[260,220],[760,220],[1220,220],[260,height-215],[760,height-215],[1220,height-215]];
 for(const [cx,cy] of clusters){
  for(let i=0;i<(sci?4:11);i++){const angle=rand()*Math.PI*2,r=35+rand()*125,x=clamp(cx+Math.cos(angle)*r,120,width-120),y=clamp(cy+Math.sin(angle)*r,130,height-105);if(Math.abs(y-pathY(x,width,height,stage))<105)continue;const slot=choice(d.near);add(slot,x,y,sci?38+rand()*25:slot.startsWith('grass')||slot.startsWith('sand')?26+rand()*38:48+rand()*48,'understory');}
 }
 if(stage===1){
  for(let i=0;i<(sci?3:5);i++){const x=340+i*205,y=height/2-182-(i%2)*52;add(d.village[i%d.village.length],x,y,sci?110:145+rand()*35,'building');}
  add(d.landmark,width-330,height/2+245,sci?130:220,'landmark');
  if(!sci)add('chest',570,height/2+155,62,'chest');
 }else{
  add(d.landmark,width-330,height/2-210,sci?130:stage===3?240:190,'landmark');
  add(choice(d.edge),240,height/2+225,sci?90:160,'border');
  if(!sci)add('chest',width-425,height/2+245,66,'chest');
 }
 return {biome,objects,gate:d.gate,palette:paletteFor(biome,plan.art||'retro')};
}
function terrain(scene,plan,stage,width,height,library,layout){
 const art=rpgArt(plan.art).id,{biome,palette}=layout,sci=['city','space'].includes(biome),sand=biome==='desert',frost=biome==='ice',wet=['forest','water','ice','lava'].includes(biome);
 const key='pm-rpg-terrain-v6-'+(library.harmony?.directionId||'experimental')+'-'+art+'-'+width+'x'+height+'-'+String(plan.seed||'').split('').reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261)+'-'+stage;
 if(!scene.textures.exists(key)){
  const scale=art==='retro'?3:2,tex=scene.textures.createCanvas(key,Math.ceil(width/scale),Math.ceil(height/scale)),ctx=tex.getContext(),w=tex.width,h=tex.height,rand=stageRandom(plan.seed+'|texture-v5',stage),seed=Math.floor(rand()*2147483647);
  const cols=palette.map(c=>c.match(/\d+/g).map(Number));const [mid,deep,light,hi,trail,water,foam]=cols;
  const cell=art==='retro'?2:1,colors=ctx.createImageData(w,h),pixels=colors.data;
  for(let y=0;y<h;y+=cell)for(let x=0;x<w;x+=cell){
   const X=x*scale,Y=y*scale,n=noise(X/180,Y/180,seed)*.72+noise(X/48,Y/48,seed+17)*.28,grain=hash(x,y,seed+11),dist=Math.abs(Y-pathY(X,width,height,stage)),edge=Math.min(X,Y,width-X,height-Y);
   const material=library.harmony?.authored&&art==='cinematic'?Math.round(n*5)/5:n;
   let c=mix(deep,light,clamp(material*.97+.03,0,1));
   if(n>.7)c=mix(c,hi,(n-.7)*.8);
   c=mix(c,grain>.55?hi:deep,.035+Math.abs(grain-.5)*.08);
   if(sci){
    const seam=(x%48<1||y%48<1);c=mix(mid,seam?deep:light,seam?.42:n*.18);
    if((x%48<2||y%48<2)&&!seam)c=mix(c,hi,.18);
   }
   if(sand){const wave=.5+.5*Math.sin(X*.026+Math.sin(Y*.018)*2+n*2);c=mix(c,wave>.8?hi:deep,Math.abs(wave-.5)*.17);}
   const roadWidth=stage===1?70:53,road=clamp((roadWidth+8*n-dist)/15,0,1);
   c=mix(c,trail,road*.85);if(road>.1&&road<.8)c=mix(c,deep,.15);
   // Broad color bands are terrain, not impassable painted geometry.
   // Shoreline only outside the movement rectangle. No invisible hazards.
   if(wet&&edge<45+17*n){let wave=.5+.5*Math.sin(X*.07+Y*.05+n*6);c=mix(c,water,.85);c=mix(c,foam,wave>.9?.34:.06);}
   if(edge<28)c=mix(c,deep,.34);
   if(art==='dark')c=mix(c,deep,.18+Math.max(0,dist-80)/height*.15);
   for(let dy=0;dy<cell&&y+dy<h;dy++)for(let dx=0;dx<cell&&x+dx<w;dx++){let i=((y+dy)*w+x+dx)*4;pixels[i]=c[0];pixels[i+1]=c[1];pixels[i+2]=c[2];pixels[i+3]=255;}
  }
  ctx.putImageData(colors,0,0);
  if(library.harmony&&library.grounds[biome]?.key){const image=scene.textures.get(library.grounds[biome].key).getSourceImage(),pattern=ctx.createPattern(image,'repeat');if(pattern){ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);for(let x=0;x<w;x+=4){const y=pathY(x*scale,width,height,stage)/scale;ctx.rect(x,y-38/scale,4,76/scale);}ctx.clip('evenodd');ctx.globalAlpha=library.harmony.authored?(art==='cinematic'?.28:.22):.45;ctx.fillStyle=pattern;ctx.fillRect(0,0,w,h);ctx.restore();}}
  // Reuse the library's top-down surface tile on the outside strip, not
  // as a repeating scene plate. Only visible outside the playable border.
  const surface=library.harmony?null:library.props[biome==='lava'?'lavaTile':'waterTile'];
  if(wet&&surface&&scene.textures.exists(surface.key)){
    const im=scene.textures.get(surface.key).getSourceImage(),pat=ctx.createPattern(im,'repeat');
    if(pat){ctx.globalAlpha=.18;ctx.fillStyle=pat;const b=12;ctx.fillRect(0,0,w,b);ctx.fillRect(0,h-b,w,b);ctx.fillRect(0,0,b,h);ctx.fillRect(w-b,0,b,h);ctx.globalAlpha=1;}
  }
  // Village stone paving and road details. Hand-painted-style flecks use
  // the same seed across presets; no per-frame texture work.
  for(let i=0;i<4600;i++){
   let x=Math.floor(rand()*w),y=Math.floor(rand()*h),X=x*scale,Y=y*scale,dist=Math.abs(Y-pathY(X,width,height,stage));
   if(sci){if(i>450)continue;ctx.fillStyle=i%3?'#8297aa':'#172a3d';ctx.globalAlpha=.15;ctx.fillRect(x,y,1+rand()*4,1);}
   else if(dist<50){ctx.fillStyle=i%3===0?css(deep):css(hi);ctx.globalAlpha=.14+rand()*.1;ctx.fillRect(x,y,1+rand()*3,1+rand()*2);}
   else if(!sand&&!frost&&biome!=='lava'){ctx.fillStyle=i%11===0?'#e4c078':i%3===0?css(deep):css(hi);ctx.globalAlpha=.30;ctx.fillRect(x,y,1,1+Math.floor(rand()*3));if(i%11===0)ctx.fillRect(x-1,y,3,1);}
   else{ctx.fillStyle=i%3?css(hi):css(deep);ctx.globalAlpha=.19;ctx.fillRect(x,y,2+rand()*4,1);}
  }
  ctx.globalAlpha=1;
  if(stage===1&&!sci){for(let i=0;i<420;i++){const x=(250+rand()*(width-420))/scale,y=(height/2-90+rand()*185)/scale;ctx.globalAlpha=.15;ctx.fillStyle=i%3?css(deep):css(hi);ctx.fillRect(x,y,3+rand()*5,2+rand()*3);}ctx.globalAlpha=1;}
  if(sci){ctx.strokeStyle=art==='dark'?'#328d91':'#6aa9c3';ctx.globalAlpha=.55;ctx.lineWidth=1;for(const sign of [-1,1]){ctx.beginPath();for(let x=0;x<=w;x+=5){const y=pathY(x*scale,width,height,stage)/scale+sign*28/scale;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();}ctx.globalAlpha=1;}
  if(stage===3&&!sci){const cx=(width-350)/scale,cy=(height/2)/scale,R=175/scale;ctx.save();ctx.globalAlpha=.52;ctx.strokeStyle=css(hi);ctx.lineWidth=3/scale;ctx.beginPath();ctx.arc(cx,cy,R,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=.27;ctx.beginPath();ctx.arc(cx,cy,R*.82,0,Math.PI*2);ctx.stroke();for(let i=0;i<8;i++){const a=i*Math.PI/4,x=cx+Math.cos(a)*R,y=cy+Math.sin(a)*R;ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(x,y-7);ctx.lineTo(x+7,y);ctx.lineTo(x,y+7);ctx.closePath();ctx.fillStyle=css(hi);ctx.fill();}ctx.restore();}
  // Local ambient light over the ground (separate from actor visibility).
  if(art!=='retro'){
   const lights=art==='dark'?[[430,height/2,135],[width-115,height/2,140],[width-330,height/2-210,160]]:[[width*.35,height*.30,330],[width*.75,height*.70,270]];
   for(const [X,Y,R] of lights){let g=ctx.createRadialGradient(X/scale,Y/scale,0,X/scale,Y/scale,R/scale);g.addColorStop(0,art==='dark'?'rgba(246,175,79,.32)':art==='cinematic'?'rgba(255,209,127,.23)':'rgba(255,242,173,.16)');g.addColorStop(1,'rgba(255,219,140,0)');ctx.fillStyle=g;ctx.fillRect((X-R)/scale,(Y-R)/scale,2*R/scale,2*R/scale);}
  }
  tex.refresh();tex.setFilter(art==='retro'?1:0);
 }
 return scene.add.image(0,0,key).setOrigin(0,0).setDisplaySize(width,height).setDepth(-.8);
}
export function drawRpgTerrain(scene,plan,stage,width,height,library){
 const layout=roomComposition(plan,stage,width,height),art=rpgArt(plan.art).id;
 if(library.harmony?.authored){layout.objects=layout.objects.filter((o,i)=>o.kind!=='border'||i%3!==1).filter((o,i)=>o.kind!=='understory'||i%3!==2);}
 if(library.harmony?.palettes[layout.biome])layout.palette=library.harmony.palettes[layout.biome].map(c=>css(rgb(c)));
 const floor=terrain(scene,plan,stage,width,height,library,layout),scenery=[],blockers=[],lights=[];let chest=null;
 const scale=art==='retro'?1:art==='dark'?1.08:1.04;
 for(const a of layout.objects){
  const generated=library.harmony?rpgBiomeProp(library,layout.biome,a.slot):layout.biome==='forest'?aiForestProp(library,a.slot):null;
  const prop=generated||(!library.harmony?rpgBiomeProp(library,layout.biome,a.slot):null);if(!prop)continue;
  const size=a.size*scale,f=scene.textures.getFrame(prop.key),sc=size/Math.max(f.width,f.height);
  const shadow=scene.add.ellipse(a.x+size*.09,a.y,size*.66,size*.23,0x0c201c,library.harmony?.authored?.12:art==='dark'?.50:.31).setDepth(.2);
  const img=scene.add.image(a.x,a.y,prop.key).setOrigin(.5,.83).setScale(sc).setDepth(library.harmony?.authored?2+a.y/height*3:1+a.y/height*2);
  if(!generated){if(art==='dark')img.setTint(0x9db5bd);else if(art==='cinematic')img.setTint(0xffddb5);}
  scenery.push(shadow,img);if(a.kind==='chest')chest=img;
  if(a.kind==='building'&&stage===1&&!['city','space'].includes(layout.biome)){
   // Footprint only, not the overhanging roof. Keep the main road clear.
   const body=scene.add.zone(a.x,a.y-8,Math.min(92,size*.52),Math.min(66,size*.28));scene.physics.add.existing(body,true);blockers.push(body);scenery.push(body);
  }
  if(a.kind==='building'||a.kind==='landmark')lights.push({x:a.x,y:a.y+12});
 }
 // Warm lantern glows and small visible sources improve focal hierarchy in
 // the dark and illustrated presets. Use baked textures, no custom WebGL.
 if(art==='dark'||art==='illustrated'){
  const key='pm-rpg-lantern-glow';if(!scene.textures.exists(key)){const t=scene.textures.createCanvas(key,96,96),c=t.getContext(),g=c.createRadialGradient(48,48,1,48,48,48);g.addColorStop(0,'rgba(255,210,115,.60)');g.addColorStop(.24,'rgba(255,168,62,.25)');g.addColorStop(1,'rgba(255,150,62,0)');c.fillStyle=g;c.fillRect(0,0,96,96);t.refresh();}
  for(const a of lights){const g=scene.add.image(a.x,a.y,key).setDisplaySize(art==='dark'?172:104,art==='dark'?172:104).setDepth(3.2).setAlpha(art==='dark'?.82:.4);const flame=scene.add.circle(a.x,a.y,3.8,0xffdca1,.95).setDepth(3.3);scenery.push(g,flame);}
 }
 return {floor,scenery,gate:layout.gate,blockers,chest};
}
