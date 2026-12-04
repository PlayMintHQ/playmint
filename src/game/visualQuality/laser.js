import { renderFamily } from './families.js';

// All finishes occupy the same frame; a live style switch preserves the bolt's
// origin, velocity and collision rectangle.
export function laserTexture(scene) {
  const family=renderFamily(scene);
  const key='enemy-laser-'+family;
  if (scene.textures.exists(key)) return key;
  const tex=scene.textures.createCanvas(key,36,10), c=tex.context;
  if (family==='retro' || family==='historical') {
    c.fillStyle='#b42250'; c.fillRect(2,3,31,4);
    c.fillStyle='#ff4a64'; c.fillRect(5,2,27,6);
    c.fillStyle='#fff4d8'; c.fillRect(8,4,25,2);
  } else {
    const glow=c.createLinearGradient(0,0,36,0);
    glow.addColorStop(0,'rgba(246,46,99,0)');glow.addColorStop(.52,'#ee325b');glow.addColorStop(1,'#ffb0ac');
    c.strokeStyle=glow;c.lineCap='round';c.lineWidth=6;
    if(family==='cinematic'){c.shadowBlur=4;c.shadowColor='#fb3566';}
    c.beginPath();c.moveTo(2,5);c.lineTo(32,5);c.stroke();
    c.shadowBlur=0;c.lineWidth=2;c.strokeStyle='#fff1d2';
    c.beginPath();c.moveTo(12,5);c.lineTo(32,5);c.stroke();
  }
  tex.refresh();tex.setFilter(family==='retro'?1:0);
  return key;
}

export function refreshLaser(scene,shot) {
  if (!shot.active || !shot.isArenaLaser) return;
  const key=laserTexture(scene);
  if (shot.texture.key!==key) shot.setTexture(key);
}
