// Two ordinary atlas images per depth plane. Wrap only horizontally: Phaser's
// repeating Canvas pattern can otherwise introduce balconies across the sky.
export function addSceneryStrip(scene, key, heightFraction, speed, depth) {
  const strip=scene.add.container(0,0).setDepth(depth).setScrollFactor(0);
  const texture=scene.textures.get(key).getSourceImage();
  const tiles=[0,1].map(()=>scene.add.image(0,0,key).setOrigin(0,1).setScrollFactor(0));
  strip.add(tiles);
  strip.fit=(width,height)=>{
    // The market strips share a 480px street grid. Keep buildings, stalls
    // and palms at the same scale on tall screens.
    const market=scene.gameConfig?.assetMeta?.advancedWorld?.brief?.environment==='sahel';
    const heightScale=market?height/380:height*heightFraction/texture.height;
    const scale=Math.max(width/texture.width,heightScale);
    strip.period=Math.ceil(texture.width*scale);
    tiles.forEach((tile,i)=>tile.setDisplaySize(strip.period,Math.ceil(texture.height*scale)).setX(i*strip.period));
  };
  strip.fit(scene.scale.width,scene.scale.height);
  strip.speed=speed;
  return strip;
}
export function addWorldAtmosphere(scene,brief) {
  const forest=brief.environment==='forest';
  if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const arena=brief.mode==='shooter';
  const camera=scene.cameras.main;
  if (brief.environment==='rooftop') {
    // Short, windblown streaks at ground level leave combat and HUD unobscured.
    const key='rooftop-rain';
    if (!scene.textures.exists(key)) {
      const streak=scene.textures.createCanvas(key,5,14),ctx=streak.getContext();
      const fade=ctx.createLinearGradient(0,0,0,14);
      fade.addColorStop(0,'#a5cad900');fade.addColorStop(1,'#daeffa');
      ctx.strokeStyle=fade;ctx.lineWidth=1.3;
      ctx.beginPath();ctx.moveTo(4,0);ctx.lineTo(1,13);ctx.stroke();streak.refresh();
    }
    const rain=scene.add.particles(0,0,key,{lifespan:680,frequency:54,maxParticles:18,
      speedX:-66,speedY:280,alpha:{start:.39,end:0},scale:{min:.75,max:1.15}}).setDepth(-.3);
    rain.onParticleEmit(p=>{
      const v=camera.worldView;
      p.x=v.x+Math.random()*v.width;p.y=v.y+Math.random()*v.height-40;
    });
    camera.fadeIn(200,20,28,47);
    return;
  }
  if(!scene.textures.exists('mote'))return;
  const emitter=scene.add.particles(0,0,'mote',{
    x:{min:0,max:1},y:{min:0,max:1},
    lifespan:forest?3800:2800,frequency:forest?260:380,quantity:1,maxParticles:22,
    speedX:forest?{min:-12,max:9}:{min:-20,max:-7},speedY:{min:-17,max:-5},
    scale:{start:forest?.65:.40,end:.08},alpha:{start:.64,end:0},
    tint:forest?0xa9f4b7:0xf2c4ac
  }).setDepth(arena?-.3:-1.6);
  emitter.onParticleEmit(p=>{
    const v=camera.worldView;
    p.x=v.x+Math.random()*v.width;
    p.y=v.y+v.height*(.18+Math.random()*.70);
  });
  camera.fadeIn(240,15,18,33);
}


// One scenery grade per scene. HUD, enemies and pickups stay above it.
export function setWorldLighting(scene, lighting) {
  const night=lighting==='night';
  if (!night && !scene.nightShade?.scene) return;
  if (!scene.nightShade?.scene) {
    const arena=scene.gameConfig.gameType==='shooter';
    const shade=scene.add.rectangle(0,0,1,1,0x151d47,arena?.33:.38)
      .setOrigin(0).setDepth(arena?-.99:-1.9);
    scene.nightShade=shade;
    if (arena) shade.setSize(scene.gameConfig.worldWidth||2200,scene.gameConfig.worldHeight||1600);
    else {
      shade.setScrollFactor(0);
      const fit=()=>shade.setSize(scene.scale.width,scene.scale.height);
      fit();scene.scale.on('resize',fit);
      shade.once('destroy',()=>scene.scale.off('resize',fit));
    }
  }
  scene.nightShade.setVisible(night);
}
