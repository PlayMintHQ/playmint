import {resolvePack} from './library.mjs';
import {createRace,stepRace,roadAt,WIDTH,HEIGHT,DISTANCE} from './race.mjs';
const manifest=await fetch('./manifest.json').then(r=>{if(!r.ok)throw Error('Manifest unavailable');return r.json();});
const need={mode:'racing-rush',family:'arcade-flat',view:'topdown',geometry:'car-topdown-71x131',states:['idle'],theme:'road'};
const pack=resolvePack(manifest,[{...need,role:'vehicle',slot:'player'},{...need,role:'opponent',slot:'opponent',distinct:true}],'kenney-racing');
if(!pack.complete)throw Error('Missing compatible assets');
const load=async a=>{const im=new Image();im.src='./'+a.file;await im.decode();return im;};
const [player,rival]=await Promise.all([load(pack.assets.player),load(pack.assets.opponent)]);
const canvas=document.querySelector('#race'),ctx=canvas.getContext('2d'),keys=new Set(),held=new Map(),$=s=>document.querySelector(s);
let s=createRace(),last=performance.now(),started=false;
const map={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'gas',ArrowDown:'brake',' ':'boost'};
addEventListener('keydown',e=>{if(map[e.key]){e.preventDefault();keys.add(map[e.key]);if(map[e.key]==='gas')started=true;}});
addEventListener('keyup',e=>keys.delete(map[e.key]));
for(const b of document.querySelectorAll('[data-key]')){b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.set(e.pointerId,b.dataset.key);if(b.dataset.key==='gas')started=true;});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>held.delete(e.pointerId));}
function clear(){held.clear();keys.clear();}addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{clear();last=performance.now();});
$('#restart').onclick=()=>{clear();s=createRace();started=false;$('#message').textContent='Maintiens Gaz pour démarrer.';};
function draw(){
 ctx.fillStyle='#254b3b';ctx.fillRect(0,0,WIDTH,HEIGHT);
 // Road scrolls through world coordinates. Track and markings are procedural.
 for(let y=0;y<HEIGHT;y+=4){const z=s.distance+(450-y)*1.8,c=roadAt(z);ctx.fillStyle='#686f76';ctx.fillRect(c-121,y,242,4);ctx.fillStyle='#303940';ctx.fillRect(c-113,y,226,4);ctx.fillStyle='#e2e4de';ctx.fillRect(c-110,y,2,4);ctx.fillRect(c+108,y,2,4);if(Math.floor(z/42)%2===0){ctx.fillStyle='#d8dfe2';ctx.fillRect(c-37,y,2,4);ctx.fillRect(c+37,y,2,4);}}
 const finish=450-(DISTANCE-s.distance)/1.8;if(finish>0&&finish<HEIGHT)for(let i=0;i<12;i++){ctx.fillStyle=i%2?'#141c22':'#f3f5ef';ctx.fillRect(roadAt(DISTANCE)-108+i*18,finish,18,14);}
 const car=(im,x,y)=>{ctx.drawImage(im,x-15,y-28,30,56);};
 for(const r of s.rivals){const y=450-(r.distance-s.distance)/1.8;if(y>-60&&y<HEIGHT+60)car(rival,roadAt(r.distance)+r.x,y);}
 if(s.hit===0||Math.floor(s.time*14)%2===0)car(player,s.x,450);
 ctx.fillStyle='#0f1725';ctx.fillRect(9,9,142,36);ctx.fillStyle='#f4f7ff';ctx.font='bold 12px system-ui';ctx.fillText(Math.round(s.speed*1.1)+' km/h',16,23);ctx.fillStyle='#3bd8b1';ctx.fillRect(16,30,127*s.boost/100,6);
 $('#rank').textContent=s.place+' / 4';$('#dist').textContent=Math.min(DISTANCE,Math.floor(s.distance))+' m';$('#health').textContent=Math.ceil(s.health)+' %';
 if(s.finished)$('#message').textContent=s.reason==='crash'?'Véhicule hors course.':'Arrivée ! Position : '+s.place+'/4 — '+s.time.toFixed(1)+' s';else if(started)$('#message').textContent='Évite les rivaux et les bas-côtés. Boost disponible : '+Math.floor(s.boost)+' %';
}
function tick(now){const dt=(now-last)/1000;last=now;const on=k=>keys.has(k)||[...held.values()].includes(k);if(started&&!document.hidden)stepRace(s,{gas:on('gas'),brake:on('brake'),boost:on('boost'),steer:Number(on('right'))-Number(on('left'))},dt);draw();requestAnimationFrame(tick);}requestAnimationFrame(tick);
