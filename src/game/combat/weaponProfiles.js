// Shared weapon semantics. Explicit asset-backed assignment only: a prompt
// mentioning a bow cannot turn a sword animation into a shooting animation.
const profiles={
 sword:{kind:'melee',sound:'swordSlash',reach:46},
 axe:{kind:'melee',sound:'swordSlash',reach:44},
 spear:{kind:'melee',sound:'swordSlash',reach:68},
 bite:{kind:'melee',sound:'biteAttack',reach:34},
 bow:{kind:'ranged',projectile:'arrow',sound:'bowRelease',width:34,height:8,release:0.60,speed:520},
 crossbow:{kind:'ranged',projectile:'bolt',sound:'bowRelease',width:28,height:8,release:0.55,speed:600},
 staff:{kind:'ranged',projectile:'magic',sound:'magicCast',width:28,height:18,release:0.60,speed:360},
 spectral:{kind:'ranged',projectile:'spectral',sound:'spectralCast',width:30,height:20,release:0.60,speed:220},
 fire:{kind:'ranged',projectile:'fireball',sound:'fireCast',width:40,height:26,release:0.65,speed:240},
 firearm:{kind:'ranged',projectile:'bullet',sound:'arenaShot',width:26,height:8,release:0.40,speed:620},
 tankCannon:{kind:'ranged',projectile:'cannon-shell',sound:'tankShot',width:36,height:15,release:.65,speed:240},
 dronePulse:{kind:'ranged',projectile:'drone-pulse',sound:'energyCast',width:29,height:13,release:.45,speed:250},
 bladeWave:{kind:'ranged',projectile:'blade-wave',sound:'swordSlash',width:24,height:26,release:.60,speed:460},
 ice:{kind:'ranged',projectile:'ice-shard',sound:'iceCast',width:30,height:14,release:.60,speed:410},
 lightning:{kind:'ranged',projectile:'lightning',sound:'lightningCast',width:32,height:18,release:.50,speed:560},
 poison:{kind:'ranged',projectile:'poison',sound:'poisonCast',width:30,height:20,release:.60,speed:350},
 wind:{kind:'ranged',projectile:'wind',sound:'windCast',width:34,height:22,release:.60,speed:440},
 energy:{kind:'ranged',projectile:'energy',sound:'energyCast',width:34,height:16,release:.55,speed:490}
};
const elementalIds=new Set(['fire','ice','lightning','poison','wind','energy','staff']);
export function weaponProfile(id){if(!Object.hasOwn(profiles,id))return null;const p=profiles[id];return elementalIds.has(id)?{id,...p,speed:Math.round(p.speed*1.30),release:p.release*.60,animated:true}:{id,...p};}
// Mode tuning is independent of the selected visual family.
export function modeProjectileProfile(profile,mode){if(!profile)return null;if(mode==='shooter')return {...profile,speed:Math.max(500,profile.speed),release:0};if(mode==='runner')return {...profile,speed:Math.max(600,profile.speed),release:0};return profile;}
export function actorWeapon(config,slot='player'){
 const meta=config?.assetMeta;
 if(meta?.combatProfiles?.version!==1||meta?.sourcePreviewOnly!==true)return null;
 const id=meta.combatProfiles.slots?.[slot];
 const profile=weaponProfile(id);
 if(!profile||!meta.slots?.[slot]?.frames?.clips?.attack?.length)return null;
 return profile;
}
// Secondary projectile powers never overwrite the actor's primary weapon.
export const projectilePowerItems=Object.freeze({power_fire:'fire',power_ice:'ice',power_lightning:'lightning',power_poison:'poison',power_wind:'wind',power_energy:'energy'});
export function withProjectilePowers(config){
 if(config?.gameType==='runner')return {...config,projectilePowersEnabled:false,loot:{...config.loot,version:1}};
 return ['platformer','shooter'].includes(config?.gameType)?{...config,projectilePowersEnabled:true,...(config.gameType==='platformer'?{actionProjectileEnabled:true}:{}),loot:{...config.loot,version:1}}:config;
}
export function activeProjectilePower(config,state){
 if(!['platformer','shooter'].includes(config?.gameType)||config.projectilePowersEnabled!==true)return null;
 const effect=state?.effects?.projectile;
 const bonus=effect?.ms>0&&Object.hasOwn(projectilePowerItems,effect.type)?projectilePowerItems[effect.type]:null;
 const primary=actorWeapon(config);
 const fallback=primary?.kind==='ranged'?primary.id:primary?.kind==='melee'?'bladeWave':({ice:'ice',lava:'fire',space:'staff',city:'staff'}[config.themeKey]||'staff');
 if(config.gameType!=='platformer'&&!bonus)return null;
 return modeProjectileProfile(weaponProfile(bonus||fallback),config.gameType);
}
const effects={fire:{color:0xff8238,status:'burn',duration:1800,tick:600},ice:{color:0x79dcff,status:'slow',duration:1800},lightning:{color:0xffe36e,chain:2},poison:{color:0x91df5a,status:'poison',duration:3000,tick:1000},wind:{color:0xb8e6e2,status:'push',duration:180},energy:{color:0xd9a6ff,pierce:3},bladeWave:{color:0x9fe5fa},spectral:{color:0x74d8fa},firearm:{color:0xffe6a3},tankCannon:{color:0xffa66c},dronePulse:{color:0x68e4ed}};
export function powerEffect(id){return effects[id]||{color:0xd5c8ff};}
export function projectileHud(config,loot=[]){
 const effect=loot.find(x=>Object.hasOwn(projectilePowerItems,x.type)&&x.seconds>0);
 const profile=activeProjectilePower(config,effect?{effects:{projectile:{type:effect.type,ms:effect.seconds*1000}}}:null);
 if(!profile)return null;
 const symbols={fire:'🔥',ice:'❄',lightning:'ϟ',poison:'☠',wind:'≋',energy:'✦',bladeWave:'◔',bow:'➶',crossbow:'➶',staff:'✧',firearm:'•'};
 return {id:profile.id,symbol:symbols[profile.id]||'✧',seconds:effect?.seconds??null,color:'#'+powerEffect(profile.id).color.toString(16).padStart(6,'0')};
}
export function applyPowerStatus(enemy,id,now,direction=1){
 const effect=powerEffect(id);if(!effect.status||!enemy?.active||enemy._dying)return;
 enemy._powerStatus??={};
 const old=enemy._powerStatus[effect.status];
 enemy._powerStatus[effect.status]={until:now+effect.duration,next:old?.next??now+(effect.tick||0),tick:effect.tick,direction:Math.sign(direction)||1};
}
export function advancePowerStatus(enemy,now){
 const result={damage:0,slow:1,push:0};
 for(const [key,state] of Object.entries(enemy._powerStatus||{})){
  if(state.tick&&now>=state.next&&state.next<=state.until){result.damage++;state.next=now+state.tick;}
  if(now>=state.until){delete enemy._powerStatus[key];continue;}
  if(key==='slow')result.slow=.55;
  if(key==='push')result.push=state.direction*190;
 }
 return result;
}
export function chainTargets(origin,enemies,excluded,canReach=()=>true){
 return enemies.filter(e=>e!==excluded&&e.active&&!e._dying&&e.body?.enable&&Math.hypot(e.body.center.x-origin.x,e.body.center.y-origin.y)<=150&&canReach(origin,e.body.center)).sort((a,b)=>Math.hypot(a.body.center.x-origin.x,a.body.center.y-origin.y)-Math.hypot(b.body.center.x-origin.x,b.body.center.y-origin.y)).slice(0,2);
}
export function projectileImpactFx(scene,bolt){
 const id=bolt._weaponPower;if(!id){scene.fx?.projectileImpact(bolt.x,bolt.y);return;}
 scene.fx?.burst(bolt.x,bolt.y,{color:powerEffect(id).color,count:9,speed:145,lifespan:240,gravityY:0,scale:.65});
 scene.audio?.play('projectileImpact');
}
export function releaseDelay(profile,duration=300){return Math.round(duration*(profile?.release??0));}
export function weaponMuzzle(body,aim,profile){
 const from=body.center,dx=aim.x-from.x,dy=aim.y-from.y,d=Math.hypot(dx,dy)||1;
 const ux=Math.abs(dx/d),uy=Math.abs(dy/d);
 const extent=ux||uy?Math.min(ux>0?(body.halfWidth||0)/ux:Infinity,uy>0?(body.halfHeight||0)/uy:Infinity):0;
 const offset=extent+(profile.width||0)/2+3;
 return {x:from.x+dx/d*offset,y:from.y+dy/d*offset};
}
// Original procedural preview art, not a generic rescaled collectible.
// Full logical resolution with crisp silhouettes; no provider requests.
export function installWeaponProjectile(scene,profile,frame=0){
 const id=profile?.projectile;if(!id)return null;
 const family=scene.visualDirection?.family||'retro';
 const key='pm-weapon-'+id+(family==='retro'?'':'-'+family)+(frame?'-f'+frame:'');
 if(scene.textures.exists(key))return key;
 const w=profile.width,h=profile.height,tex=scene.textures.createCanvas(key,w,h),c=tex.context;
 const rect=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b);};
 const phase=frame*Math.PI/2;
 // Smooth illustrated/cinematic silhouettes at the same gameplay dimensions.
 // A different medium never changes the collision, speed or effect profile.
 if(family!=='retro'&&profile.animated&&c.createRadialGradient){
  const color='#'+powerEffect(profile.id).color.toString(16).padStart(6,'0');
  const cy=h/2,beat=Math.sin(phase),cx=w*.65;
  const core=c.createRadialGradient(cx,cy,1,cx,cy,Math.max(w,h)*.43);
  core.addColorStop(0,'#ffffff');core.addColorStop(.38,color);core.addColorStop(1,color+'44');
  const line=(points)=>{c.beginPath();c.moveTo(...points[0]);for(const pt of points.slice(1))c.lineTo(...pt);};
  if(family==='cinematic'){
   const glow=c.createRadialGradient(cx,cy,1,cx,cy,h*.49);glow.addColorStop(0,color+'aa');glow.addColorStop(1,color+'00');
   c.fillStyle=glow;c.fillRect(0,0,w,h);
  }
  c.fillStyle=core;c.strokeStyle=color;c.lineWidth=family==='cinematic'?1:1.5;
  if(id==='ice-shard'){
   line([[2,cy],[w*.32,1],[w-1,cy],[w*.38,h-1],[w*.18,cy+beat]]);c.closePath();c.fill();c.stroke();
   line([[w*.32,1],[w*.43,cy],[w-1,cy]]);c.strokeStyle='#e7fbff';c.stroke();
  }else if(id==='lightning'){
   const pts=[[1,cy],[w*.23,cy-4+beat],[w*.38,cy+4],[w*.60,cy-5-beat],[w*.76,cy+2],[w-1,cy]];
   c.lineWidth=4;line(pts);c.stroke();c.strokeStyle='#fff9d4';c.lineWidth=1.6;line(pts);c.stroke();
  }else if(id==='wind'||id==='energy'){
   c.lineCap='round';for(let i=0;i<2;i++){c.beginPath();c.moveTo(2,cy+(i?3:-3));c.quadraticCurveTo(w*.37,cy+(i?1:-1)*(h*.42+beat),w-2,cy+(i?-2:2));c.lineWidth=i?2:4;c.strokeStyle=i?'#f5faff':color;c.stroke();}
  }else{
   // Fire, poison and magical energy remain recognisable by contour, not only colour.
   c.beginPath();c.moveTo(2,cy+beat);
   c.quadraticCurveTo(w*.26,cy-h*.40-beat,w*.54,cy-h*.37);
   c.bezierCurveTo(w*.94,cy-h*.52,w-1,cy+h*.32,w*.64,cy+h*.36);
   c.quadraticCurveTo(w*.29,cy+h*.40+beat,2,cy+beat);c.closePath();c.fill();c.stroke();
   if(id==='poison'){
    for(let i=0;i<3;i++){c.beginPath();c.arc(w*(.31+i*.16),cy+Math.sin(phase+i)*h*.2,1.3,0,Math.PI*2);c.fillStyle='#edffbf';c.fill();}
   }else if(id==='fireball'){
    c.beginPath();c.moveTo(2,cy-2);c.quadraticCurveTo(w*.31,cy+beat*3,w*.54,cy-3);c.strokeStyle='#ffcf73';c.stroke();
   }else{
    c.beginPath();c.ellipse(cx,cy,h*.18,h*.26,0,0,Math.PI*2);c.fillStyle='#fff5ff';c.fill();
   }
  }
  tex.refresh();tex.setFilter?.(0);return key;
 }
 if(id==='arrow'||id==='bolt'||id==='bullet'){
  rect(3,h/2-1,w-9,2,id==='arrow'?'#bc9463':id==='bolt'?'#9aaab7':'#ffce65');rect(w-10,h/2-2,6,4,'#e1e8ec');
  rect(w-4,h/2-1,4,2,'#fff8dd');rect(0,1,6,2,'#f1d9a1');rect(0,h-3,6,2,'#b58659');
 }else if(id==='cannon-shell'){
  rect(0,6,16,3,'#ea8550');rect(8,3,21,9,'#667d90');rect(10,4,19,3,'#d7e3eb');rect(29,5,5,5,'#ffb860');rect(34,6,2,3,'#fff5ce');
 }else if(id==='drone-pulse'){
  for(let x=0;x<w;x++){const q=Math.max(1,Math.floor(h*.44*Math.sin(Math.PI*x/w)));rect(x,Math.floor(h/2)-q,1,q*2,'#3693bd');rect(x,Math.floor(h/2)-Math.max(1,q-2),1,Math.max(2,q*2-4),'#b6faff');}
 }else if(id==='blade-wave'){
  for(let y=1;y<h-1;y++){const x=Math.round(w-4-(Math.abs(y-h/2)/ (h/2))**1.7*(w-8));rect(x-3,y,4,1,'#83c8d3');rect(x,y,2,1,'#e5ffff');}
 }else if(id==='ice-shard'){
  for(let x=1;x<w-1;x++){const half=Math.max(1,Math.floor((h*.42+.5*Math.sin(phase))*Math.min(x/(w*.34),(w-x)/(w*.66))));rect(x,h/2-half,1,half*2,'#4e8fbe');rect(x,h/2-Math.max(1,half-2),1,Math.max(2,half*2-4),'#c4f6ff');}
 }else if(id==='lightning'){
  for(let x=0;x<w;x++){const y=Math.round(h/2+(((x+frame*2)%10)-5)*.8);rect(x,y-2,2,5,'#c89b32');rect(x,y-1,2,2,'#fff6b8');}
 }else if(id==='wind'||id==='energy'){
  const edge=id==='wind'?'#78b9be':'#8556ca',core=id==='wind'?'#e4fffa':'#f9dfff';
  for(let x=0;x<w;x++){const y=Math.round(h/2+Math.sin(x*.32+phase)*h*.24);rect(x,y-2,2,5,edge);rect(x,y,1,2,core);if(id==='wind')rect(x,h-y,2,2,core);}
 }else{
  const colors=id==='poison'?['#365e36','#8ad345','#e2ffad']:id==='spectral'?['#365e8d','#60b6de','#c9fbff']:id==='fireball'?['#9b302f','#fa7b39','#fff1a1']:['#584487','#ae79ed','#fff0ff'];
  // Directional tail and a bright, bounded core.
  for(let x=0;x<w;x+=2){
   const t=x/w,half=Math.max(1,Math.round((h*.43+Math.cos(phase))*Math.sin(Math.PI*Math.pow(t,1.35))));
   rect(x,Math.floor(h/2)-half,2,half*2,colors[0]);
   if(x>w*.18&&x<w-2)rect(x,Math.floor(h/2)-Math.max(1,half-3),2,Math.max(2,(half-3)*2),colors[1]);
   if(x>w*.48&&x<w*.90)rect(x,Math.floor(h/2)-Math.max(1,half-6),2,Math.max(2,(half-6)*2),colors[2]);
  }
 }
 if(profile.animated&&frame){const x=3+frame*3;rect(x,Math.max(0,Math.floor(h*.25+Math.sin(phase)*2)),2,1,'#ffffff');}
 tex.refresh();tex.setFilter?.(family==='retro'?1:0);return key;
}
export function launchWeaponProjectile(scene,bolt,profile,muzzle,aim,speed=profile.speed){
 if(!bolt)return false;
 const key=installWeaponProjectile(scene,profile);if(!key)return false;
 const animation=profile.animated&&scene.textures.get?Array.from({length:4},(_,i)=>installWeaponProjectile(scene,profile,i)):null;
 bolt.setTexture(key).setScale(1).setFlipX(false).setDepth(5);
 bolt.fireAt(muzzle.x,muzzle.y,aim.x,aim.y,speed);
 bolt.body.setSize(Math.max(8,profile.width*.68),Math.max(5,profile.height*.65),true);
 bolt.body.updateFromGameObject();
 bolt._weaponPower=profile.id;bolt._powerAnimation=animation;bolt._powerAnimationStart=scene.time?.now??0;bolt._powerFrame=0;bolt._powerTrailAt=0;bolt._powerHits=new Set();bolt._powerRemaining=powerEffect(profile.id).pierce||1;
 for(const k of ['prev','prevFrame','autoFrame'])bolt.body[k]?.copy(bolt.body.position);
 scene.audio?.play(profile.sound);return true;
}
