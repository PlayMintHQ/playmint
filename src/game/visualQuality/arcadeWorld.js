import { paintArcadeArchitecture } from './arcadeArchitecture.js';
import { renderFamily } from './families.js';

// These textures occupy the native fallback frames exactly. Generated props
// retain their own prompt-specific artwork, dimensions and physics bodies.
function propTexture(scene, role, phase) {
  const key = 'arcade-' + role + '-' + phase;
  if (scene.textures.exists(key)) return key;
  const bolt = role === 'laser';
  const tex = scene.textures.createCanvas(key, bolt ? 48 : 32, bolt ? 16 : 32);
  const c = tex.context;
  function rect(color,x,y,w,h) {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  }
  if (bolt) {
    rect('#27426e',1,6,40,4);
    rect('#437da8',7,5,36,6);
    rect('#63deed',14,6,31,4);
    rect('#e0ffff',25,7,22,2);
  } else {
    const radius = [11,9,5,2,5,9][phase];
    for (let y=-12;y<=12;y++) {
      const w = Math.max(1,Math.round(radius*Math.sqrt(1-(y/13)**2)));
      rect('#593640',16-w,16+y,2*w+2,1);
      rect(y<-6?'#ffe9a4':y<5?'#edb34e':'#c47e3d',16-w,15+y,2*w,1);
      if (w>4) rect('#a46539',17-w,16+y,1,1);
    }
    if (radius>5) {
      rect('#9f653a',15,10,3,12);
      rect('#fff4ab',14,10,2,10);
      rect('#fff4ab',13,14,5,2);
      rect('#fff3bc',16-radius,9,4,2);
    }
  }
  tex.refresh();
  tex.setFilter(1);
  return key;
}

function skinGroup(scene, group, role, enabled) {
  for (const actor of group?.getChildren() || []) {
    if (!actor.active) continue;
    const texture = actor.texture.key;
    if (texture !== role && !texture.startsWith('arcade-' + role + '-')) continue;
    const frame = role === 'coin' ? Math.abs(Math.floor((scene.time.now+actor.x*.5)/100))%6 : 0;
    const key = enabled ? propTexture(scene,role,frame) : role;
    if (key !== texture) actor.setTexture(key);
  }
}

// A repeating strip of basalt columns or branching woodland sits between
// the panorama and the collidable foreground. Only add it in matching worlds.
function makeDepthStrip(scene, forest) {
  const key = 'arcade-depth-' + (forest ? 'forest' : 'basalt');
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key,512,128);
  const c = tex.context;
  function polygon(fill, points) {
    c.fillStyle = fill;
    c.beginPath();
    for (const [i,[x,y]] of points.entries()) {
      if (i) c.lineTo(x,y); else c.moveTo(x,y);
    }
    c.closePath();
    c.fill();
  }
  for (let i=0;i<18;i++) {
    const x = (i*97)%512;
    const top = 14+(i*31)%82;
    if (forest) {
      polygon('#323741',[[x,128],[x+2,top+37],[x-11,top+16],[x+4,top+28],[x+8,top],[x+9,top+32],[x+28,top+18],[x+12,top+40],[x+10,128]]);
      for (let j=0;j<5;j++) {
        const bx=x-12+j*8, by=top+Math.abs(2-j)*6;
        polygon(j%2?'#434858':'#48515a',[[bx-8,by+9],[bx-5,by],[bx+4,by-5],[bx+12,by],[bx+16,by+7],[bx+7,by+12]]);
      }
    } else {
      polygon('#453742',[[x-5,128],[x,top+8],[x+9,top],[x+23,top+3],[x+19,128]]);
      polygon('#685052',[[x,top+8],[x+9,top],[x+12,top+7],[x+8,124],[x+5,128]]);
      polygon('#97745f',[[x,top+8],[x+9,top],[x+23,top+3],[x+12,top+7]]);
    }
  }
  paintArcadeArchitecture(c,forest);
  tex.refresh();
  tex.setFilter(1);
  return key;
}

// Keep the generated animation frame and its native tint, pipeline and lights.
// Only the render transform is enlarged. Arcade sees the original sprite.
const magnified = new WeakSet();
function magnifyActor(actor, overhead) {
  if (!actor?.body || magnified.has(actor)) return;
  magnified.add(actor);
  const view = Object.create(actor);
  for (const method of ['renderCanvas','renderWebGL']) {
    const draw = actor[method];
    actor[method] = function(renderer, sprite, camera, parent) {
      const factor = renderFamily(sprite.scene) === 'retro' ? 1.28 : 1;
      if (factor === 1) return draw.call(this,renderer,sprite,camera,parent);
      const anchor = sprite.body;
      const y = overhead ? anchor.center.y : anchor.bottom;
      view.x = anchor.center.x + (sprite.x - anchor.center.x) * factor;
      view.y = y + (sprite.y - y) * factor;
      view.scaleX = sprite.scaleX * factor;
      view.scaleY = sprite.scaleY * factor;
      return draw.call(this,renderer,view,camera,parent);
    };
  }
}

export function updateArcadeWorld(scene, scrollX) {
  const enabled = renderFamily(scene) === 'retro';
  if (!enabled && !scene.arcadeWasVisible) return;
  scene.arcadeWasVisible = enabled;
  const mode = scene.gameModeManager.activeMode;
  if (enabled && !scene.activeArtFamily && scene.gameConfig.dynamicAssetUrls) {
    const overhead = scene.gameConfig.gameType === 'shooter';
    magnifyActor(scene.player,overhead);
    for (const enemy of mode?.enemies?.getChildren() || []) magnifyActor(enemy,overhead);
  }
  skinGroup(scene,mode?.coins,'coin',enabled);
  skinGroup(scene,mode?.collectibles,'coin',enabled);
  if (scene.gameConfig.gameType === 'shooter') {
    skinGroup(scene,mode?.projectiles,'laser',enabled);
    return;
  }
  const theme = scene.artThemeKey || scene.gameConfig.themeKey;
  const show = enabled && ['forest','lava'].includes(theme);
  if (show) {
    const camera = scene.cameras.main;
    const texture = makeDepthStrip(scene,theme === 'forest');
    if (!scene.arcadeDepth?.scene) {
      scene.arcadeDepth = scene.add.tileSprite(0,0,512,128,texture)
        .setOrigin(0,1).setScrollFactor(0).setDepth(-1.5).setAlpha(.72);
    }
    const layer = scene.arcadeDepth;
    if (layer.texture.key !== texture) layer.setTexture(texture);
    layer.setSize(Math.ceil(camera.width / Math.min(1,camera.zoomX))+4,128)
      .setPosition(0,scene.LOGICAL_FLOOR_Y-camera.scrollY);
    layer.tilePositionX = Math.round(scrollX*.32);
  }
  scene.arcadeDepth?.setVisible(show);
}
