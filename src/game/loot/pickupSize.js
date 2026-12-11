import {visibleBounds} from '../modes/platformerPlacement.js';

// World-space dimensions of the painted silhouette. Arena zoom can reach 0.5 on phones.
export const pickupSizes = {
  side: {coin:42, bonus:48, drop:60},
  arena: {coin:64, drop:80},
};

export function fitAdvancedPickup(pickup, kind) {
  const cfg=pickup.scene.gameConfig;
  if(cfg.visualProfile!=='advanced')return;
  const {left,right,top,bottom}=visibleBounds(pickup.frame);
  const width=right-left, height=bottom-top;
  if(width<=0 || height<=0)return;
  const target=pickupSizes[cfg.gameType==='shooter'?'arena':'side'][kind];
  pickup.setScale(target/Math.max(width,height));
  pickup.setDisplayOrigin((left+right)/2,(top+bottom)/2);
  if(kind==='drop'){
    const radius=Math.min(width,height)/2;
    pickup.body.setCircle(radius,(left+right)/2-radius,(top+bottom)/2-radius);
  }else{
    pickup.body.setSize(width,height,false).setOffset(left,top);
  }
  pickup.body.updateFromGameObject();
}
