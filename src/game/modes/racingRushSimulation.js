// Pure simulation. All quantities are game units, not real vehicle physics.
export const TRACK_LENGTH=1800;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function createRace(seed=19){
 return {seed:seed>>>0,phase:'ready',distance:0,time:0,speed:0,lane:1,x:1,health:100,boost:100,cooldown:0,traffic:[],nextSpawn:95,serial:0,passed:0,rival:0,hitCount:0};
}
function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
export function startRace(s){if(s.phase==='ready')s.phase='running';return s;}
export function stepRace(s,dt,input={}){
 if(s.phase!=='running')return s;
 dt=clamp(Number.isFinite(dt)?dt:0,0,.05);
 s.time+=dt;s.cooldown=Math.max(0,s.cooldown-dt);
 const boosting=input.boost&&s.boost>0&&!input.brake;
 const target=input.brake?30:boosting?178:112;
 s.speed+=(target-s.speed)*Math.min(1,dt*2.7);
 s.boost=clamp(s.boost+dt*(boosting?-32:11),0,100);
 s.x=clamp(s.x+(Number(!!input.right)-Number(!!input.left))*dt*2.65,0,2);
 s.lane=Math.round(s.x);
 s.distance+=s.speed*dt;s.rival=Math.min(TRACK_LENGTH,s.rival+(102+Math.sin(s.time*.65)*7)*dt);
 while(s.distance+240>=s.nextSpawn){
  s.traffic.push({id:++s.serial,lane:Math.floor(random(s)*3),distance:s.nextSpawn,speed:30+random(s)*25,hit:false,passed:false});
  s.nextSpawn+=95+random(s)*50;
 }
 for(const car of s.traffic){
  car.distance+=car.speed*dt;
  const ahead=car.distance-s.distance;
  if(!car.hit&&Math.abs(ahead)<38&&Math.abs(s.x-car.lane)<.54&&s.cooldown===0){
   car.hit=true;s.health=Math.max(0,s.health-25);s.speed*=.46;s.cooldown=.85;s.hitCount++;
  }
  if(ahead<-18&&!car.passed){car.passed=true;s.passed++;}
 }
 s.traffic=s.traffic.filter(c=>c.distance-s.distance>-90);
 if(s.health<=0)s.phase='crash';
 else if(s.distance>=TRACK_LENGTH)s.phase=s.rival<TRACK_LENGTH?'win':'finish';
 return s;
}
