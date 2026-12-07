// Deterministic rewards on already reachable ground lanes. Never change physics.
export function planQuestRouteLoot({ lanes=[], solids=[], startX=0, endX, stage=1, chests=false, powers=false }) {
  if (!Number.isFinite(endX) || endX <= startX+90) return [];
  const min=startX+75, max=endX-55, width=max-min;
  const candidates=[];
  for(const lane of lanes) {
    if(![lane.left,lane.right,lane.y].every(Number.isFinite)) continue;
    const left=Math.max(min,lane.left+19), right=Math.min(max,lane.right-19);
    if(right<left) continue;
    for(let i=0;i<=Math.max(1,Math.ceil((right-left)/40));i++){
      const n=Math.max(1,Math.ceil((right-left)/40)), x=left+(right-left)*i/n, y=lane.y-21;
      if(solids.some(s=>x+16>s.left&&x-16<s.right&&y+16>s.top&&y-16<s.bottom))continue;
      candidates.push({x,y});
    }
  }
  const order=stage===1?['melee','heart','shield']:['heart','melee','shield'];
  if(chests)order.push('chest');
  if(powers)order.push(...(stage===1?['power_fire','power_ice']:stage===2?['power_lightning','power_poison']:['power_wind','power_energy']));
  const placed=[];
  order.forEach((type,index)=>{
    const fractions=powers?(chests?[.12,.47,.86,.67,.28,.72]:[.12,.47,.86,.28,.72]):(chests?[.18,.45,.82,.65]:[.18,.5,.82]);
    const target=min+width*fractions[index];
    const valid=candidates.filter(p=>placed.every(q=>Math.abs(p.x-q.x)>=75));
    valid.sort((a,b)=>Math.abs(a.x-target)-Math.abs(b.x-target)||a.y-b.y);
    if(valid.length)placed.push({...valid[0],type});
  });
  return placed.sort((a,b)=>a.x-b.x);
}
