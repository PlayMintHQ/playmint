// Shared weapon semantics. Explicit asset-backed assignment only: a prompt
// mentioning a bow cannot turn a sword animation into a shooting animation.
const profiles={
 sword:{kind:'melee',sound:'swordSlash',reach:46},
 axe:{kind:'melee',sound:'swordSlash',reach:44},
 spear:{kind:'melee',sound:'swordSlash',reach:68},
 bite:{kind:'melee',sound:'biteAttack',reach:34},
 bow:{kind:'ranged',projectile:'arrow',sound:'bowRelease',width:34,height:8,release:0.60,speed:520},
 crossbow:{kind:'ranged',projectile:'arrow',sound:'bowRelease',width:28,height:8,release:0.55,speed:600},
 staff:{kind:'ranged',projectile:'magic',sound:'magicCast',width:28,height:18,release:0.60,speed:360},
 spectral:{kind:'ranged',projectile:'spectral',sound:'spectralCast',width:30,height:20,release:0.60,speed:220},
 fire:{kind:'ranged',projectile:'fireball',sound:'fireCast',width:40,height:26,release:0.65,speed:240},
 firearm:{kind:'ranged',projectile:'bullet',sound:'arenaShot',width:20,height:6,release:0.40,speed:620}
};
export function weaponProfile(id){return Object.hasOwn(profiles,id)?{id,...profiles[id]}:null;}
export function actorWeapon(config,slot='player'){
 const meta=config?.assetMeta;
 if(meta?.combatProfiles?.version!==1||meta?.sourcePreviewOnly!==true)return null;
 const id=meta.combatProfiles.slots?.[slot];
 const profile=weaponProfile(id);
 if(!profile||!meta.slots?.[slot]?.frames?.clips?.attack?.length)return null;
 return profile;
}
export function releaseDelay(profile,duration=300){return Math.round(duration*(profile?.release??0));}
export function weaponMuzzle(body,aim,profile){
 const from=body.center,dx=aim.x-from.x,dy=aim.y-from.y,d=Math.hypot(dx,dy)||1;
 const extent=Math.max(body.halfWidth||0,body.halfHeight||0);
 const offset=extent+(profile.width||0)/2+3;
 return {x:from.x+dx/d*offset,y:from.y+dy/d*offset};
}
// Original procedural preview art, not a generic rescaled collectible.
// Full logical resolution with crisp silhouettes; no provider requests.
export function installWeaponProjectile(scene,profile){
 const id=profile?.projectile;if(!id)return null;
 const key='pm-weapon-'+id;
 if(scene.textures.exists(key))return key;
 const w=profile.width,h=profile.height,tex=scene.textures.createCanvas(key,w,h),c=tex.context;
 const rect=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b);};
 if(id==='arrow'||id==='bullet'){
  rect(3,h/2-1,w-9,2,id==='arrow'?'#bc9463':'#ffce65');rect(w-10,h/2-2,6,4,'#e1e8ec');
  rect(w-4,h/2-1,4,2,'#fff8dd');rect(0,1,6,2,'#f1d9a1');rect(0,h-3,6,2,'#b58659');
 }else{
  const colors=id==='spectral'?['#365e8d','#60b6de','#c9fbff']:id==='fireball'?['#9b302f','#fa7b39','#fff1a1']:['#584487','#ae79ed','#fff0ff'];
  // Directional tail and a bright, bounded core.
  for(let x=0;x<w;x+=2){
   const t=x/w,half=Math.max(1,Math.round(h*.46*Math.sin(Math.PI*Math.pow(t,1.35))));
   rect(x,Math.floor(h/2)-half,2,half*2,colors[0]);
   if(x>w*.18&&x<w-2)rect(x,Math.floor(h/2)-Math.max(1,half-3),2,Math.max(2,(half-3)*2),colors[1]);
   if(x>w*.48&&x<w*.90)rect(x,Math.floor(h/2)-Math.max(1,half-6),2,Math.max(2,(half-6)*2),colors[2]);
  }
 }
 tex.refresh();tex.setFilter?.(1);return key;
}
export function launchWeaponProjectile(scene,bolt,profile,muzzle,aim,speed=profile.speed){
 const key=installWeaponProjectile(scene,profile);if(!key||!bolt)return false;
 bolt.setTexture(key).setScale(1).setFlipX(false).setDepth(5);
 bolt.fireAt(muzzle.x,muzzle.y,aim.x,aim.y,speed);
 bolt.body.setSize(Math.max(8,profile.width*.68),Math.max(5,profile.height*.65),true);
 bolt.body.updateFromGameObject();
 for(const k of ['prev','prevFrame','autoFrame'])bolt.body[k]?.copy(bolt.body.position);
 scene.audio?.play(profile.sound);return true;
}
