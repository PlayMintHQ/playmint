export const WIDTH=360,HEIGHT=560,DISTANCE=2600;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function roadAt(z){return 180+30*Math.sin(z/210)+18*Math.sin(z/89);}
export function createRace(){return {time:0,distance:0,speed:0,x:180,health:100,boost:100,finished:false,reason:null,place:4,hit:0,rivals:[{id:1,x:-66,distance:45,speed:103},{id:2,x:0,distance:100,speed:112},{id:3,x:66,distance:155,speed:119}]};}
export function stepRace(s,controls,dt){
 if(s.finished)return s;
 dt=clamp(Number.isFinite(dt)?dt:0,0,.05);
 s.time+=dt;s.hit=Math.max(0,s.hit-dt);
 const boosting=!!controls.boost&&s.boost>0&&controls.gas;
 const max=boosting?195:150;
 s.speed=clamp(s.speed+(controls.brake?-180:controls.gas?95:-34)*dt,0,max);
 s.boost=clamp(s.boost+(boosting?-32:8)*dt,0,100);
 s.x=clamp(s.x+clamp(controls.steer||0,-1,1)*(80+s.speed*.65)*dt,25,335);
 s.distance+=s.speed*dt;
 const center=roadAt(s.distance);
 if(Math.abs(s.x-center)>110){s.speed=Math.max(0,s.speed-75*dt);s.health=Math.max(0,s.health-9*dt);}
 for(const r of s.rivals){r.distance=Math.min(DISTANCE+100,r.distance+r.speed*dt);const rx=roadAt(r.distance)+r.x;if(Math.abs(r.distance-s.distance)<23&&Math.abs(rx-s.x)<25&&s.hit===0){s.speed*=.65;s.health=Math.max(0,s.health-14);s.hit=.8;}}
 s.place=1+s.rivals.filter(r=>r.distance>s.distance).length;
 if(s.health<=0||s.distance>=DISTANCE){s.finished=true;s.reason=s.health<=0?'crash':'finish';}
 return s;
}
