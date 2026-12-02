import { gearArt } from '../loot/gearArt';
import { equipmentRewards } from '../loot/questGear';
export function containers(mode) {
  const {scene} = mode;
  const group = scene.physics.add.staticGroup();
  const floor = mode.floorBodies[0];
  const start = scene.player.x;
  for (const [index,offset] of [115,260].entries()) {
    const x = start + offset;
    if (x + 25 >= floor.right) continue;
    const box = group.create(x,floor.top-17,'crate').setDisplaySize(36,34);
    box.refreshBody();
    box.chest = Boolean(index);
    gearArt(box,()=>box.chest ? "chest" : "crate","container");
    if (box.chest) box.setTint(0xffcc66);
  }
  function open(box) {
    if (!box.active) return;
    box.disableBody(true,true);
    const loot = scene.loot, pool = equipmentRewards(scene.gameConfig);
    const reward = pool[Math.floor(loot.roll()()*pool.length)];
    loot.spawn(reward,box.x,box.y-10);
    scene.audio?.play('projectileImpact');
    scene.fx?.projectileImpact(box.x,box.y);
  }
  scene.physics.add.overlap(scene.player,group,(_p,b)=>{if(b.chest)open(b)});
  scene.physics.add.overlap(mode.meleeAttacks,group,(a,b)=>{if(a.active)open(b)});
  scene.physics.add.overlap(mode.projectiles,group,(p,b)=>{if(p.active){open(b);p.deactivate()}});
  return group;
}

export function hitWithShot(mode, shot, enemy) {
  if (!shot.active || !enemy.active || shot.questHits?.has(enemy)) return;
  shot.questHits?.add(enemy);
  const effect = shot.questPower;
  mode.scene.fx?.projectileImpact(shot.x,shot.y);
  mode.damageEnemy(enemy,effect==='fire'?2:1);
  if(effect==='ice' && enemy.active) {
    enemy.setTint(0x9fe5ff);
    enemy.questFrozenUntil=mode.scene.time.now+650;
    mode.scene.time.delayedCall(650,()=>{if(enemy.active)enemy.clearTint()});
  }
  if(effect==='lightning'||effect==='explosive') {
    for(const other of mode.enemies.getChildren().slice()) {
      if(other===enemy || !other.active || Math.hypot(other.x-enemy.x,other.y-enemy.y)>115)continue;
      mode.scene.fx?.projectileImpact(other.x,other.y);
      mode.damageEnemy(other);
      if(effect==='lightning')break;
    }
  }
  if(effect!=='pierce' && effect!=='boomerang')shot.deactivate();
}
