import { GEMINI_ART_POLICY } from '../advanced/geminiArt.js';
import { visibleBounds } from '../modes/platformerPlacement.js';
import { shotLength } from './worldScale.js';

// Use the drawn shape, including on pooled shots. Arcade bodies do not rotate;
// aimed projectiles use a centred circle inside the drawing.
export function fitGeminiShot(shot, owner) {
  const cfg = shot.scene.gameConfig;
  if (cfg.artPolicy !== GEMINI_ART_POLICY) return;
  if (owner !== 'player') {
    shot.setTexture('dyn_projectile');
    shot.setTint(0xffb7a3);
  }
  const b = visibleBounds(shot.frame);
  const w = Math.max(1, b.right - b.left), h = Math.max(1, b.bottom - b.top);
  const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2;
  shot.setScale(shotLength(cfg.gameType, owner) / Math.max(w, h)).setDisplayOrigin(cx, cy);
  if (shot._rotationLocked) {
    const radius = Math.min(w, h) / 2;
    shot.body.setCircle(radius, cx - radius, cy - radius);
  } else {
    shot.body.setSize(w, h, false).setOffset(b.left, b.top);
  }
  shot.body.updateFromGameObject();
  for (const previous of [shot.body.prev, shot.body.prevFrame, shot.body.autoFrame]) previous.copy(shot.body.position);
}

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
