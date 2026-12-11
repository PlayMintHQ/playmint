import { GEMINI_ART_POLICY } from '../advanced/geminiArt.js';
import { heroHeight } from '../visualQuality/worldScale.js';
import {visibleBounds} from '../modes/platformerPlacement.js';

// World-space dimensions of the painted silhouette. Arena zoom can reach 0.5 on phones.
export const pickupSizes = {
  side: {coin:42, bonus:48, drop:60},
  arena: {coin:64, drop:80},
};

const pickupProportions = {
  side: {coin: 0.46, bonus: 0.55, drop: 0.62},
  arena: {coin: 0.60, drop: 0.72},
};

export function pickupSize(cfg, kind) {
  const view = cfg.gameType === 'shooter' ? 'arena' : 'side';
  return cfg.artPolicy === GEMINI_ART_POLICY
    ? Math.round(heroHeight(cfg.gameType) * pickupProportions[view][kind])
    : pickupSizes[view][kind];
}

export function fitAdvancedPickup(pickup, kind) {
  const cfg=pickup.scene.gameConfig;
  if(cfg.visualProfile!=='advanced')return;
  // Fit the painted symbol itself. The old case bounds leave standalone icons
  // less than half their intended size and give them an unrelated hit area.
  const {left,right,top,bottom}=visibleBounds(pickup.frame);
  const width=right-left, height=bottom-top;
  if(width<=0 || height<=0)return;
  const target=pickupSize(cfg,kind);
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
