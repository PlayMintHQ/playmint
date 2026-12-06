import {selectCatalogAsset} from './universalCatalog.js';
// Two individually reviewed iconic pickups from Kenney New Platformer Pack (CC0).
const common={source:'Kenney / New Platformer Pack',license:{id:'CC0-1.0',commercialUse:true,redistribution:true,reviewed:true},
  quality:{approved:true},width:64,height:64,role:'collectible',style:'arcade-icon',perspective:'icon',transparent:true,
  themes:['forest','city','space','ice','lava']};
export const previewCatalog=[
  {...common,id:'kenney-npp-heart',subject:'heart',url:'/assets/universal-preview/heart.png'},
  {...common,id:'kenney-npp-gem-green',subject:'gem',url:'/assets/universal-preview/gem-green.png'}
];
export function previewPickup(theme,mode,subject){
  return selectCatalogAsset(previewCatalog,{role:'collectible',subject,style:'arcade-icon',perspective:'icon',theme,mode,transparent:true,minWidth:32,minHeight:32});
}
