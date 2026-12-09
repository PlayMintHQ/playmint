// Reuse the generated projectile's material/shape at the original hostile-shot
// geometry. This is a local texture adaptation, not a new image-provider call.
export function installHostileProjectile(scene,key,width,height){
 if(!scene.coherentWorld||!scene.textures.exists('dyn_projectile'))return false;
 if(scene.textures.exists(key))scene.textures.remove(key);
 const source=scene.textures.get('dyn_projectile').getSourceImage();
 const w=source?.naturalWidth||source?.width,h=source?.naturalHeight||source?.height;
 if(!w||!h)return false;
 const tex=scene.textures.createCanvas(key,width,height),ctx=tex.context;
 ctx.imageSmoothingEnabled=scene.visualDirection?.family!=='retro';
 const k=Math.min(width/w,height/h),dw=Math.max(1,Math.round(w*k)),dh=Math.max(1,Math.round(h*k));
 ctx.drawImage(source,Math.floor((width-dw)/2),Math.floor((height-dh)/2),dw,dh);
 // Warm outline is an allegiance cue, never a new landscape/material.
 ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(255,118,102,0.28)';ctx.fillRect(0,0,width,height);ctx.globalCompositeOperation='source-over';
 tex.refresh();return true;
}
