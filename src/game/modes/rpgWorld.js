import {stageRandom} from '../progression.js';
import {rpgBiomeProp} from './rpgHarmony.js';
const PX=3.2;
const pathY=(x,w,h,stage)=>h/2+Math.sin(x/w*Math.PI*2+stage)*16;
export function roomComposition(plan,stage,width,height){
 const biome=plan.regions[stage-1]||'forest',rand=stageRandom(plan.seed+'|mistwood-map-v1',stage),objects=[];
 const add=(slot,x,y,kind='decor',scale=PX)=>objects.push({slot,x,y,kind,scale,size:scale});
 const urban=['city','space'].includes(biome),step=urban?190:biome==='desert'?145:165;
 for(let x=80;x<width-30;x+=step){add(rand()<.5?'tree':'tree2',x,110+Math.floor(rand()*45),'border');add(rand()<.5?'tree':'tree2',x,height+20-Math.floor(rand()*38),'border');}
 for(const x of [70,width-70])for(const y of [265,835])add('tree2',x,y,'border');
 if(stage===1){
  for(const [i,x] of [345,650,955,1260].entries())add(i%2?'house2':'house',x,height/2-168-(i%2)*30,'building');
  add('sign',505,height/2+105,'small');add('chest',570,height/2+155,'chest');add('landmark',width-330,height/2+260,'landmark');
 }else{add('landmark',width-360,height/2-235,'landmark');add('chest',width-425,height/2+245,'chest');}
 const clusters=[[260,250],[760,220],[1050,250],[300,height-215],[720,height-215],[1250,height-185]];
 for(const [cx,cy] of clusters)for(let i=0;i<5;i++){const x=Math.round(cx+(rand()-.5)*140),y=Math.round(cy+(rand()-.5)*100);if(Math.abs(y-pathY(x,width,height,stage))<105)continue;if(stage===2&&([[width*.25,height*.76],[width*.73,height*.23],[width*.86,height*.24],[width*.67,height*.82]].some(([a,b])=>Math.hypot(x-a,y-b)<115)))continue;add(i%3===0?'rock':i%3===1?'small':'bush',x,y,'small');}
 return {biome,objects,gate:biome==='desert'||biome==='ruins'?'templeGate':'gate'};
}
function terrain(scene,plan,stage,width,height,library,layout){
 const biome=layout.biome,key='pm-mistwood-map-v1-'+width+'x'+height+'-'+String(plan.seed||'').split('').reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261)+'-'+stage;
 if(!scene.textures.exists(key)){
  const tex=scene.textures.createCanvas(key,Math.ceil(width/PX),Math.ceil(height/PX)),ctx=tex.getContext(),w=tex.width,h=tex.height;
  const pattern=slot=>ctx.createPattern(scene.textures.get(slot.key).getSourceImage(),'repeat');
  ctx.imageSmoothingEnabled=false;ctx.fillStyle=pattern(library.grounds[biome]);ctx.fillRect(0,0,w,h);
  ctx.fillStyle=pattern(rpgBiomeProp(library,biome,'road'));
  for(let x=0;x<w;x+=4){const y=Math.round(pathY(x*PX,width,height,stage)/PX/2)*2,r=stage===1?23:18;ctx.fillRect(x,y-r,4,r*2);}
  if(stage===1){for(const x of [345,650,955,1260]){const xx=Math.floor((x-82)/PX),yy=Math.floor((height/2-168)/PX);ctx.fillRect(xx,yy-5,52,30);}}
  if(stage===3){const cx=Math.round((width-350)/PX),cy=Math.round(height/2/PX),r=46;for(let y=-r;y<=r;y+=2){const span=Math.floor(Math.sqrt(r*r-y*y)/2)*2;ctx.fillRect(cx-span,cy+y,span*2,2);}}
  tex.refresh();tex.setFilter(1);
 }
 return scene.add.image(0,0,key).setOrigin(0,0).setDisplaySize(width,height).setDepth(-.8);
}
export function drawRpgTerrain(scene,plan,stage,width,height,library){
 const layout=roomComposition(plan,stage,width,height),floor=terrain(scene,plan,stage,width,height,library,layout),scenery=[],blockers=[];let chest=null;
 for(const a of layout.objects){const prop=rpgBiomeProp(library,layout.biome,a.slot);if(!prop)throw Error('Missing native world slot '+a.slot);const img=scene.add.image(a.x,a.y,prop.key).setOrigin(.5,.91).setScale(a.scale).setDepth(2+a.y/height*3);scenery.push(img);if(a.kind==='chest')chest=img;if(a.kind==='building'&&stage===1){const body=scene.add.zone(a.x,a.y-18,Math.min(92,img.displayWidth*.60),42);scene.physics.add.existing(body,true);blockers.push(body);scenery.push(body);}}
 return {floor,scenery,gate:layout.gate,blockers,chest};
}
