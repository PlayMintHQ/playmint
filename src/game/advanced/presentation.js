// Two ordinary atlas images per depth plane. Wrap only horizontally: Phaser's
// repeating Canvas pattern can otherwise introduce balconies across the sky.
export function addSceneryStrip(scene, key, heightFraction, speed, depth) {
  const strip=scene.add.container(0,0).setDepth(depth).setScrollFactor(0);
  const texture=scene.textures.get(key).getSourceImage();
  const tiles=[0,1].map(()=>scene.add.image(0,0,key).setOrigin(0,1).setScrollFactor(0));
  strip.add(tiles);
  strip.fit=(width,height)=>{
    const scale=Math.max(width/texture.width,height*heightFraction/texture.height);
    strip.period=Math.ceil(texture.width*scale);
    tiles.forEach((tile,i)=>tile.setDisplaySize(strip.period,Math.ceil(texture.height*scale)).setX(i*strip.period));
  };
  strip.fit(scene.scale.width,scene.scale.height);
  strip.speed=speed;
  return strip;
}
export function addWorldAtmosphere(scene,brief) {
  const forest=brief.environment==='forest';
  const night=brief.atmosphere==='night';
  if(night) {
    // Grade only the scenery, preserving contrast on actors, pickups and hazards.
    if(scene.arenaFloor)scene.arenaFloor.setTint(0x9ca5c5);
    for(const layer of scene.bgLayers) {
      if(layer.list)layer.list.forEach(tile=>tile.setTint(0x9ba7c0));
      else layer.setTint(0x929ec8);
    }
  }
  if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const arena=brief.mode==='shooter';
  const camera=scene.cameras.main;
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
