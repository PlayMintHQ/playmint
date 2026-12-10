// Native placement of explicitly requested scenery from the contextual composer.
function seedInt(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
export function planSceneryLayout(scenery,seed){
 const subjects=[...new Set(scenery||[])];
 const small=s=>/grass tuft|sand pile/.test(s);
 const tree=s=>/\btree$/.test(s);
 const landmarks=subjects.filter(s=>!small(s)&&!tree(s));
 const trees=subjects.filter(tree),accents=subjects.filter(small);
 let state=seedInt(seed)||1;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)|0;return(state>>>0)/4294967296;};
 const out=[];
 const add=(subject,cx,baseline,scale,alpha,layer)=>{
  if(subject)out.push({subject,x:Math.round(cx-8*scale),y:baseline-16*scale,scale,alpha,layer,variant:Math.floor(rand()*10000)});
 };
 // Distinct silhouettes: one focal structure, other explicit structures
 // in supporting positions. Keep the central skyline readable.
 if(landmarks.length){
  add(landmarks[0],256,155,4,0.96,1);
  landmarks.slice(1,4).forEach((s,i)=>add(s,[103,409,182][i],145+i*9,2,0.88,1));
  if(landmarks.length===1&&/hut|cottage|cabin|house/.test(landmarks[0])){
   add(landmarks[0],151,164,3,.94,1);add(landmarks[0],365,160,2,.9,1);
  }
 }
 if(trees.length){
  for(let i=0;i<8;i++)add(trees[i%trees.length],24+i*66+Math.round(rand()*12),122+Math.round(rand()*6),1,.50,0);
  for(let i=0;i<6;i++)add(trees[i%trees.length],[28,92,155,356,420,484][i],177+Math.round(rand()*12),2,.88,2);
  for(let i=0;i<4;i++)add(trees[i%trees.length],[17,74,443,499][i],224+Math.round(rand()*7),3,.98,3);
  // In a purely natural scene, fill the middle with trees, not a landmark.
  if(!landmarks.length)for(let i=0;i<3;i++)add(trees[i%trees.length],184+i*72,169,2,.85,2);
 }
 if(accents.length)for(let i=0;i<14;i++)add(accents[i%accents.length],16+i*36+Math.round(rand()*9),220+Math.round(rand()*28),1,.86,4);
 return out.sort((a,b)=>a.layer-b.layer||a.y-b.y);
}

// The Advanced scene scrolls these placements as a separate plane, allowing
// the authored backdrop and its existing depth planes to remain intact.
export function addComposedScenery(scene,subjects){
  const strip=scene.add.container(0,0).setDepth(-1.5).setScrollFactor(0);
  const items=planSceneryLayout(subjects,scene.gameConfig.sourcePrompt);
  const copies=[0,1].flatMap(tile=>items.map(item=>{
    const sprite=scene.add.image(0,0,'scenery_'+item.subject.replaceAll(' ','_')).setOrigin(.5,1).setScrollFactor(0).setAlpha(item.alpha);
    strip.add(sprite);return {tile,item,sprite};
  }));
  strip.fit=(w,h)=>{
    const scale=Math.max(w/512,h/340),period=512*scale;
    strip.period=period;
    for(const {tile,item,sprite} of copies){
      const size=16*item.scale*scale,ratio=sprite.frame.width/sprite.frame.height;
      sprite.setPosition(tile*period+(item.x+8*item.scale)*scale,(item.y+16*item.scale-256)*scale);
      sprite.setDisplaySize(size*ratio,size);
    }
  };
  strip.speed=.19;strip.fit(scene.scale.width,scene.scale.height);
  return strip;
}
