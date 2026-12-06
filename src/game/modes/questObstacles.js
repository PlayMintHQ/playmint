// Optional collision-bearing quest props. Geometry is authoritative; visual
// variants cannot block spawn, exit, existing platforms or compulsory gaps.
export function planQuestObstacles({ground,platforms=[],shape,motion,spawnX,exitX,canRoute=()=>true,max=2}){
 if(!Array.isArray(ground)||!ground.length||!shape||!motion||![motion.jump,motion.gravity,motion.speed,spawnX,exitX].every(Number.isFinite)||motion.gravity<=0||motion.jump<=0||motion.speed<=0)return [];
 const apex=motion.jump**2/(2*motion.gravity),reach=2*motion.jump*motion.speed/motion.gravity;
 const width=40,height=Math.min(36,Math.floor(apex*.24));
 const playerWidth=shape.right-shape.left,clearance=-shape.top+height+14;
 if(height<24||reach<width+playerWidth+100)return [];
 const rects=[];const margin=Math.max(140,playerWidth+72);
 for(const tile of ground){
  if(rects.length>=max)break;
  const min=Math.max(tile.left+margin,spawnX+200),maxX=Math.min(tile.right-margin,exitX-220);
  if(maxX<min)continue;
  const center=(min+maxX)/2;
  for(const x of [center,min,maxX]){
   const r={left:x-width/2,right:x+width/2,top:tile.top-height,bottom:tile.top,x,y:tile.top-height/2,width,height};
   if(platforms.some(p=>p.left<r.right+margin&&p.right>r.left-margin&&p.bottom>tile.top-clearance&&p.top<tile.top+2))continue;
   if(rects.some(p=>Math.abs(p.x-x)<2*margin))continue;
   if(!canRoute([...rects,r]))continue;
   rects.push(r);break;
  }
 }
 return rects;
}
