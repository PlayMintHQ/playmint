export function chestReward({mode,hearts,maxHearts,shield,random=()=>0}){
 if(mode==='runner')return ['gem','magnet',shield?'gem':'shield','double'][Math.min(3,Math.max(0,Math.floor(random()*4)))];
 if(mode!=='platformer'&&mode!=='shooter')return null;
 if(hearts<maxHearts&&hearts>0)return 'heart';
 if(!shield)return 'shield';
 return mode==='platformer'?'melee':['triple','rapid','pierce'][Math.min(2,Math.max(0,Math.floor(random()*3)))];
}
export function canPlaceChest({enabled,placed,attempt=0,mode}){
 return !!enabled&&!placed&&(mode!=='runner'||attempt%4===0);
}
export function markChestOpened(pickup){
 if(!pickup?.active||pickup.lootType!=='chest'||pickup.chestOpened)return false;
 pickup.chestOpened=true;return true;
}
