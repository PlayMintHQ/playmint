import {selectCatalogAsset} from './universalCatalog.js';
// Two individually reviewed iconic pickups from Kenney New Platformer Pack (CC0).
const common={source:'Kenney / New Platformer Pack',license:{id:'CC0-1.0',commercialUse:true,redistribution:true,reviewed:true},
  quality:{approved:true},width:64,height:64,role:'collectible',style:'arcade-icon',perspective:'icon',transparent:true,
  themes:['forest','city','space','ice','lava']};
const forestCommon={source:'Kenney / Top-down Shooter',license:common.license,quality:{approved:true},style:'topdown-cartoon',perspective:'topdown',themes:['forest'],transparent:true};
export const previewCatalog=[
  {...forestCommon,id:'kenney-td-survivor2',role:'player',subject:'survivor',width:51,height:43,url:'/assets/universal-preview/survivor.png'},
  {...forestCommon,id:'kenney-td-zombie2',role:'enemy',subject:'zombie',width:33,height:43,url:'/assets/universal-preview/zombie.png'},
  {...forestCommon,id:'kenney-td-grass01-muted',role:'floor',subject:'grass',width:64,height:64,transparent:false,tileable:true,url:'/assets/universal-preview/grass.png'},
  {...common,id:'kenney-npp-heart',subject:'heart',url:'/assets/universal-preview/heart.png'},
  {...common,id:'kenney-npp-gem-green',subject:'gem',url:'/assets/universal-preview/gem-green.png'}
];
export function previewPickup(theme,mode,subject){
  return selectCatalogAsset(previewCatalog,{role:'collectible',subject,style:'arcade-icon',perspective:'icon',theme,mode,transparent:true,minWidth:32,minHeight:32});
}

// Theme-specific art. No match means retain the shipped fallback.
export function previewWorldArt(theme,mode,role,subject){
  return selectCatalogAsset(previewCatalog,{role,subject,style:'topdown-cartoon',perspective:'topdown',theme,mode,
    ...(role==='floor'?{tileable:true}:{transparent:true})});
}
