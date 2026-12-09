// Structural movement contract for new prompt-generated side-view games.
export const requiresMotion=cfg=>cfg?.animationRequired===true && ['platformer','runner'].includes(cfg.gameType);
export function hasRunSheet(meta,img=null){
 const f=meta?.frames;if(!f||meta.animationFailed||meta.dropped)return false;
 const n=f.runFrameCount??f.cols*f.rows;
 if(![f.cols,f.rows,f.frameWidth,f.frameHeight,n].every(x=>Number.isInteger(x)&&x>0)||n<4||n>f.cols*f.rows)return false;
 if(img){const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;if(w!==f.cols*f.frameWidth||h!==f.rows*f.frameHeight)return false;}
 return true;
}
export function assertMotion(config,images,meta){
 if(!requiresMotion(config))return;
 if(images?.player&&hasRunSheet(meta?.slots?.player,images.player)&&!meta?.audit?.needsRepair)return;
 const e=new Error('Character animation could not be completed. No frozen character was accepted.');e.animationBlocked=true;throw e;
}
// Find isolated height outliers without scaling away actual anatomical or pose errors.
export function heightOutliers(heights,allowed){
 const xs=heights.filter(x=>Number.isFinite(x)&&x>0).sort((a,b)=>a-b);
 if(!xs.length)return [];
 let best=[];
 for(const min of xs){const cluster=heights.map((h,i)=>h>=min&&h<=min*1.35?i:-1).filter(i=>i>=0);if(cluster.length>best.length)best=cluster;}
 const rejected=heights.map((_,i)=>i).filter(i=>!best.includes(i));
 return rejected.length<=allowed?rejected:[];
}
