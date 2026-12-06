export const WIDTH=360;
export const HEIGHT=540;
export const LANES=[90,180,270];
export const PLAYER_Y=440;
export const FINISH=2200;
export function newRace(seed=42){return {seed:seed>>>0,x:180,target:1,distance:0,speed:180,health:3,score:0,traffic:[],spawnIn:0.65,elapsed:0,invulnerable:0,status:'ready'};}
function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
export function startRace(s){if(s.status==='ready')s.status='running';return s;}
export function steer(s,d){if(s.status==='running')s.target=Math.max(0,Math.min(2,s.target+Math.sign(d)));return s;}
export function stepRace(s,dt,{boost=false}={}){
 if(s.status!=='running'||!Number.isFinite(dt)||dt<=0)return s;
 dt=Math.min(.05,dt);s.elapsed+=dt;s.invulnerable=Math.max(0,s.invulnerable-dt);
 const goal=boost?320:Math.min(240,180+s.distance/25);
 s.speed+=(goal-s.speed)*Math.min(1,dt*4);s.distance+=s.speed*dt;
 const target=LANES[s.target];s.x+=Math.sign(target-s.x)*Math.min(Math.abs(target-s.x),420*dt);
 s.spawnIn-=dt;
 if(s.spawnIn<=0){const lane=Math.floor(random(s)*3);s.traffic.push({lane,y:-75,speed:75+random(s)*35,passed:false});s.spawnIn=0.85+random(s)*0.45;}
 for(const a of s.traffic){const prev=a.y;a.y+=(s.speed-a.speed)*dt;
  if(!a.passed&&prev<=PLAYER_Y+40&&a.y>PLAYER_Y+40){s.score+=100;a.passed=true;}
  if(s.invulnerable===0&&!a.hit&&Math.abs(LANES[a.lane]-s.x)<35&&Math.abs(a.y-PLAYER_Y)<64){a.hit=true;s.health--;s.invulnerable=1.2;s.speed=110;}
 }
 s.traffic=s.traffic.filter(a=>a.y<HEIGHT+85);
 if(s.health<=0)s.status='lost';else if(s.distance>=FINISH){s.distance=FINISH;s.status='won';}
 return s;
}