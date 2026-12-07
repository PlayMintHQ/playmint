// Shared screen-space composition policy for source-backed side-scrollers.
// Scale the architecture by the viewport WIDTH as well as height so a
// portrait screen never zooms a landscape landmark into a cropped icon.
// One image height only. Explicit horizontal copies never use TileSprite's
// power-of-two texture wrapping, so mobile cannot repeat a panorama vertically.
export function nativeBackdropLayout(width,height,groundY,textureWidth,textureHeight,role,winter=false){
 const w=Math.max(1,width),h=Math.max(1,height),tw=Math.max(1,textureWidth),th=Math.max(1,textureHeight);
 const far=role==='far',mid=role==='mid';
 const scale=winter?(far?Math.max(.5,h/th,w/tw):Math.max(.5,Math.min(h/(mid?345:540),w/(mid?230:300),2.1))):far?Math.max(.5,Math.min(h*.86/th,w/125,3)):Math.max(.5,Math.min(w/(mid?275:400),h/(mid?290:500),2));
 const displayHeight=th*scale,period=tw*scale;
 const offset=(tw-w/scale)/2;
 return {width:w,displayHeight,scale,offset,y:groundY,speed:far?.025:mid?.13:.31,period,copies:Math.ceil(w/period)+2};
}
export function nativeBackdropX(layout,scrollX,ordinal){
 const phase=((layout.offset*layout.scale+scrollX*layout.speed)%layout.period+layout.period)%layout.period;
 return ordinal*layout.period-phase;
}
export function nativeBackdropEnabled(config,catalogPreview){
 const meta=config?.assetMeta;
 return !!(catalogPreview&&['platformer','runner'].includes(config?.gameType)&&config?.artFamily==='retro'&&meta?.sourcePreviewOnly===true&&meta?.nativeScenery?.version===1&&meta.nativeScenery.layers===3&&meta.nativeScenery.commerciallyApproved===false&&['background_far','background_mid','background_near'].every(s=>config.preloadedImages?.[s]&&meta.slots?.[s]?.medium==='native-layer-composite-preview'));
}
