// Shared screen-space composition policy for source-backed side-scrollers.
// Scale the architecture by the viewport WIDTH as well as height so a
// portrait screen never zooms a landscape landmark into a cropped icon.
export function nativeBackdropLayout(width,height,groundY,textureWidth,textureHeight,role){
 const w=Math.max(1,width),h=Math.max(1,height),tw=Math.max(1,textureWidth),th=Math.max(1,textureHeight);
 const far=role==='far',mid=role==='mid';
 const scale=far?Math.max(h,groundY)/th:Math.max(.5,Math.min(w/(mid?320:360),h/(mid?290:420),2.1));
 const displayHeight=th*scale;
 const offset=far?0:Math.max(0,(tw-w/scale)/2);
 return {width:w,displayHeight,scale,offset,y:groundY,speed:far?.025:mid?.13:.31};
}
export function nativeBackdropEnabled(config,catalogPreview){
 const meta=config?.assetMeta;
 return !!(catalogPreview&&['platformer','runner'].includes(config?.gameType)&&config?.artFamily==='retro'&&meta?.sourcePreviewOnly===true&&meta?.nativeScenery?.version===1&&meta.nativeScenery.layers===3&&meta.nativeScenery.commerciallyApproved===false&&['background_far','background_mid','background_near'].every(s=>config.preloadedImages?.[s]&&meta.slots?.[s]?.medium==='native-layer-composite-preview'));
}
