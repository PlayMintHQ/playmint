import { artTrial } from '../artTrial/session';
import { items } from './rules';

// Vector silhouettes share the same logical frame across the three finishes.
const paths = {
  arcane:'M4 35Q20 14 43 23Q59 26 59 32Q53 44 31 39L14 47L24 36Z',
  sword:'M11 53l7-12-5-5 3-3 6 4L47 9l8-5-3 12-27 26 4 5-3 3-5-5-7 12z',
  axe:'M14 56l25-42 5 3-25 43z M35 13l16-7-2 12 9 10-18 4-6-9z',
  spear:'M9 55l31-35 3 3-31 35z M36 22L57 5l-9 24z',
  bow:'M16 8Q58 22 45 55Q48 28 16 8z M16 9l9 33 20 13-21-10z',
  arrow:'M4 29h42v-6l15 9-15 9v-6H4z', thrower:'M32 4l5 18 21-4-15 17 9 20-20-10-19 10 5-22L5 20l22 4z',
  wand:'M13 57l24-36 4 3-23 36z M32 17l7-14 10 12-7 12z',
  chest:'M4 24q0-12 12-12h32q12 0 12 12v30H4z', crate:'M6 8h52v48H6z',
  fire:'M31 4q6 16 15 19l3-9q17 32-7 42-32 10-27-15 2-9 10-16-3 12 3 12 8-11 3-33z',
  ice:'M32 4l18 26-18 29L15 30z',lightning:'M33 4h16L36 24h15L18 60l9-27H14z',
  boomerang:'M8 12l18 17 29-8-4 9-28 15L5 18z',explosive:'M31 3l8 18 17-8-8 17 13 9-20 1-8 19-9-18-20 2 11-14-6-15 15 8z',
};
const colors={arcane:'#ad84ff',fire:'#ff824a',ice:'#a1eeff',lightning:'#ffe16a',chest:'#daa759',crate:'#b77e56',wand:'#bc9bff'};
function texture(scene,id,style) {
  const container = id === 'chest' || id === 'crate';
  const material = container && (style === 'premium' ? artTrial?.styles.premium.ground?.files[0].image :
    scene.textures.exists('dyn_floor') ? scene.textures.get('dyn_floor').getSourceImage() : null);
  const key='gear-'+style+'-'+id;
  if(scene.textures.exists(key))return key;
  const tex=scene.textures.createCanvas(key,128,128),c=tex.context;c.scale(2,2);
  const color=colors[id] || '#e6d5aa';
  const grad=c.createLinearGradient(9,8,52,55);
  grad.addColorStop(0,'#fff2cd');grad.addColorStop(.4,color);grad.addColorStop(.55,'#8e8879');grad.addColorStop(1,'#514650');
  c.fillStyle=style==='realistic'?grad:color;c.strokeStyle='#322e40';c.lineWidth=style==='illustrated'?3:1.6;
  if(paths[id]){
    const path=new Path2D(paths[id]);c.fill(path);
    if (material) {
      c.save();c.clip(path);c.globalAlpha=.72;c.drawImage(material,5,7,54,49);c.restore();
    }
    c.stroke(path);
    if(id==='chest'||id==='crate'){
      c.strokeStyle='#583b35';c.lineWidth=4;c.strokeRect(9,16,46,34);
      c.beginPath();c.moveTo(10,id==='crate'?50:31);c.lineTo(54,id==='crate'?16:31);c.stroke();
      if(id==='chest'){c.fillStyle='#ffde80';c.fillRect(28,27,9,10);}
    }
  }else{
    c.fillStyle='#403749';c.beginPath();c.arc(32,32,25,0,Math.PI*2);c.fill();c.strokeStyle=color;c.stroke();
    c.font='bold 34px sans-serif';c.fillStyle=color;c.textAlign='center';c.fillText(items[id]?.glyph || '✦',32,44);
  }
  tex.refresh();tex.setFilter(0);return key;
}
export function gearArt(sprite, identify, kind) {
  if(sprite.questArtBound)return;
  sprite.questArtBound=true;
  const proxy=sprite.scene.make.image({add:false});
  sprite.once('destroy',()=>proxy.destroy());
  for(const method of ['renderCanvas','renderWebGL']){
    const draw=sprite[method];
    sprite[method]=function(renderer,actor,camera,parent){
      const id=identify();
      if(!id)draw.call(this,renderer,actor,camera,parent);
      if(!id)return;
      const key=texture(actor.scene,id,artTrial?.selected || 'current');
      if(proxy.texture.key!==key)proxy.setTexture(key);
      const size=kind==='shot'?39:Math.min(42,Math.abs(actor.displayWidth));
      proxy.setDisplaySize(size,size).setPosition(actor.x,actor.y).setFlipX(actor.flipX).setAlpha(actor.alpha);
      proxy.rotation=actor.rotation;
      proxy[method](renderer,proxy,camera,parent);
    };
  }
}
