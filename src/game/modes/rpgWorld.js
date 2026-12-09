import {stageRandom} from '../progression.js';
// Compose a seeded RPG room using the existing source objects. Source sprites
// are scaled with nearest-neighbour filtering. Terrain is a local material,
// not a paid generation; no old side-view floor stretched into a top-down map.
const PALETTES={forest:['#496b3c','#385632','#577a42','#91a451','#b29a6c'],desert:['#c69a62','#b48753','#d5aa73','#e8c28c','#b58b60'],water:['#639d9a','#4e8386','#78b2a7','#a1c4ab','#cfba8b'],ice:['#9ab9c5','#779cae','#b6d2d8','#dfedf0','#b1bec8'],lava:['#6d4b42','#4e3834','#8d5b44','#b87348','#8b6a54'],ruins:['#6e7464','#545b4f','#838a73','#9da18b','#b5a589'],city:['#30394b','#202a39','#404c63','#5e7189','#586272'],space:['#354458','#253348','#43566c','#778da2','#546678']};
const DESIGNS={
 forest:{edge:['baobab','acacia','rock','grass'],near:['grass','slate','acacia'],village:['hut','cottage','cabin'],landmark:'baobab',gate:'gate'},
 desert:{edge:['palm','cactus','sandstone','sand'],near:['sand','rock','cactus'],village:['hut','sandstone','palm'],landmark:'pyramid',gate:'templeGate'},
 water:{edge:['palm','rock','grass'],near:['palm','sand','grass'],village:['hut','cottage'],landmark:'palm',gate:'gate'},
 ruins:{edge:['slate','rock','sandstone'],near:['rock','sandstone','grass'],village:['hut','sandstone'],landmark:'templeGate',gate:'templeGate'},
 ice:{edge:['slate','rock'],near:['slate','rock'],village:['cabin'],landmark:'cabin',gate:'gate'},
 lava:{edge:['slate','sandstone','rock'],near:['slate','rock'],village:['sandstone'],landmark:'templeGate',gate:'templeGate'},
 city:{edge:['urbanCrate'],near:['urbanCrate'],village:['urbanCrate'],landmark:'urbanCrate',gate:null},
 space:{edge:['urbanCrate'],near:['urbanCrate'],village:['urbanCrate'],landmark:'urbanCrate',gate:null}
};
export function roomComposition(plan,stage,width,height){
 const biome=plan.regions[stage-1]||'forest',d=DESIGNS[biome]||DESIGNS.forest,rand=stageRandom(plan.seed+'|rpg-world-v2',stage),objects=[];
 const add=(slot,x,y,size,kind='decor')=>objects.push({slot,x,y,size,kind});
 const choice=a=>a[Math.floor(rand()*a.length)];
 // Border groves and landmarks keep the traversal/quest interior clear.
 for(let x=95;x<width-100;x+=105+rand()*65){
  add(choice(d.edge),x,82+rand()*45,70+rand()*62);
  add(choice(d.edge),x,height-82-rand()*45,70+rand()*62);
 }
 for(let y=190;y<height-150;y+=130){if(Math.abs(y-height/2)<125)continue;add(choice(d.edge),90,y,72+rand()*42);add(choice(d.edge),width-90,y,72+rand()*42);}
 // Central path is always unobstructed. Small foreground props sit between
 // the standard roomPoints grid rows, not on pickups or enemy spawn cells.
 for(let i=0;i<45;i++){let x=160+rand()*(width-320),y=155+rand()*(height-310);if(Math.abs(y-height/2)<110)continue;const slot=choice(d.near);add(slot,x,y,slot==='grass'||slot==='sand'?26+rand()*25:38+rand()*28);}
 if(stage===1){d.village.forEach((slot,i)=>add(slot,300+i*220,height/2-210-(i%2)*35,135,'landmark'));add(d.landmark,width-380,height/2+235,175,'landmark');}
 else {add(d.landmark,width-335,height/2-230,stage===3?210:160,'landmark');add(choice(d.edge),265,height/2+235,125,'landmark');}
 return {biome,objects,gate:d.gate,palette:PALETTES[biome]||PALETTES.forest};
}
export function drawRpgTerrain(scene,plan,stage,width,height,library){
 const layout=roomComposition(plan,stage,width,height),{biome,palette}=layout,rand=stageRandom(plan.seed+'|terrain',stage);
 const sci=biome==='city'||biome==='space',key='pm-rpg-terrain-'+String(plan.seed||'').split('').reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261)+'-'+stage;
 // Canvas texture is drawn once per room, in native pixels; never redrawn
 // each tick. Low-res texture intentionally scales by 2 for a coherent style.
 if(!scene.textures.exists(key)){
  const tex=scene.textures.createCanvas(key,Math.ceil(width/2),Math.ceil(height/2)),ctx=tex.getContext(),w=tex.width,h=tex.height;
  ctx.fillStyle=palette[0];ctx.fillRect(0,0,w,h);
  const texture=library.grounds[biome]?.key;
  if(sci&&texture&&scene.textures.exists(texture)){const img=scene.textures.get(texture).getSourceImage();ctx.globalAlpha=.72;const pat=ctx.createPattern(img,'repeat');if(pat){ctx.fillStyle=pat;ctx.fillRect(0,0,w,h);}ctx.globalAlpha=1;}
  // Patchwork of irregular material clusters eliminates the stripe/grid effect.
  for(let i=0;i<1350;i++){const x=Math.floor(rand()*w),y=Math.floor(rand()*h),r=2+Math.floor(rand()*17);ctx.globalAlpha=sci?.07:.16;ctx.fillStyle=palette[1+Math.floor(rand()*3)];ctx.fillRect(x,y,r,Math.max(1,Math.floor(r*(.35+rand()*.45))));}ctx.globalAlpha=1;
  // A softly meandering path composed of contiguous small terrain cells.
  for(let x=0;x<w;x+=5){const cy=h/2+Math.sin(x/w*Math.PI*2+stage)*16,half=32+Math.sin(x*.025)*6;for(let y=Math.floor(cy-half);y<cy+half;y+=5){ctx.globalAlpha=.3+rand()*.25;ctx.fillStyle=palette[4];ctx.fillRect(x,y,5,5);}}
  ctx.globalAlpha=1;
  for(let i=0;i<6500;i++){const x=Math.floor(rand()*w),y=Math.floor(rand()*h);ctx.globalAlpha=.12+rand()*.15;ctx.fillStyle=palette[1+Math.floor(rand()*3)];ctx.fillRect(x,y,1+Math.floor(rand()*3),1+Math.floor(rand()*2));}
  ctx.globalAlpha=1;tex.refresh();tex.setFilter(1);
 }
 const floor=scene.add.image(0,0,key).setOrigin(0,0).setDisplaySize(width,height).setDepth(-.8);
 const scenery=[];
 for(const a of layout.objects){const prop=library.props[a.slot];if(!prop)continue;const shadow=scene.add.ellipse(a.x,a.y+a.size*.24,a.size*.68,a.size*.23,0x101915,.24).setDepth(0);const img=scene.add.image(a.x,a.y,prop.key).setDepth(1);const f=scene.textures.getFrame(prop.key);const sc=a.size/Math.max(f.width,f.height);img.setScale(sc);scenery.push(shadow,img);}
 return {floor,scenery,gate:layout.gate};
}
