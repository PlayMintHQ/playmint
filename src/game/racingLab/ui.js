import {selectPrototypeAsset} from '../assetLibrary/catalog.js';
import {WIDTH,HEIGHT,LANES,PLAYER_Y,FINISH,newRace,startRace,steer,stepRace} from './model.js';
import './style.css';
const root=document.querySelector('#lab');
root.innerHTML='<header><b>PlayMint</b><span>RACING RUSH · LAB</span></header><section class="hud"><span id="hp"></span><span id="distance"></span><span id="score"></span></section><div class="game"><canvas width="360" height="540" aria-label="Racing Rush game"></canvas><div id="overlay"><h1>Racing Rush</h1><p>Change lanes, avoid traffic and reach the finish.</p><button id="start" disabled>Start race</button></div></div><div class="controls"><button id="left" aria-label="Move left">◀</button><button id="boost">BOOST</button><button id="right" aria-label="Move right">▶</button></div><p class="note">Experimental arcade prototype · Kenney CC0 vehicles · No AI generation</p>';
const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d'),overlay=root.querySelector('#overlay'),start=root.querySelector('#start');
const lookup=identity=>selectPrototypeAsset({role:'vehicle',view:'topdown',style:'kenney-arcade',identity});
let race=newRace(),boost=false,last=null;
async function sprite(identity){const rec=lookup(identity);if(!rec)throw Error('Missing sprite');const i=new Image();i.src=rec.url;await i.decode();return i;}
function car(img,x,y){ctx.drawImage(img,x-19,y-35,38,70);}
async function boot(){
 const cars=await Promise.all([sprite('blue-car'),sprite('black-car')]).catch(()=>null);
 if(!cars){overlay.querySelector('p').textContent='Vehicle assets failed to load.';return;}start.disabled=false;
 function render(){
 ctx.fillStyle='#132d27';ctx.fillRect(0,0,WIDTH,HEIGHT);ctx.fillStyle='#30373e';ctx.fillRect(45,0,270,HEIGHT);
 ctx.fillStyle='#c0cfb9';ctx.fillRect(43,0,3,HEIGHT);ctx.fillRect(314,0,3,HEIGHT);
 const offset=race.distance%72;ctx.fillStyle='#d5dbdb';for(const x of [135,225])for(let y=-72+offset;y<HEIGHT;y+=72)ctx.fillRect(x-2,y,4,36);
 for(let y=-64+(race.distance%64);y<HEIGHT;y+=64){ctx.fillStyle='#c94d48';ctx.fillRect(37,y,6,30);ctx.fillRect(317,y,6,30);}
 for(const a of race.traffic)car(cars[1],LANES[a.lane],a.y);if(race.invulnerable===0||Math.floor(race.elapsed*12)%2===0)car(cars[0],race.x,PLAYER_Y);
 root.querySelector('#hp').textContent='HEALTH '+race.health+'/3';root.querySelector('#distance').textContent=Math.floor(100*race.distance/FINISH)+'%';root.querySelector('#score').textContent='SCORE '+race.score;
 if(['won','lost'].includes(race.status)){overlay.hidden=false;overlay.querySelector('h1').textContent=race.status==='won'?'Finish!':'Race over';overlay.querySelector('p').textContent='Score '+race.score+' · '+Math.floor(race.distance/FINISH*100)+'% complete';start.textContent='Race again';}
 }
 function frame(t){if(last!==null)stepRace(race,(t-last)/1000,{boost});last=t;render();requestAnimationFrame(frame);}
 start.addEventListener('click',()=>{race=startRace(newRace());boost=false;overlay.hidden=true;last=null;});
 for(const [id,d] of [['left',-1],['right',1]])root.querySelector('#'+id).addEventListener('pointerdown',e=>{e.preventDefault();steer(race,d);});
 const boostBtn=root.querySelector('#boost');boostBtn.addEventListener('pointerdown',e=>{boostBtn.setPointerCapture(e.pointerId);boost=true;});for(const e of ['pointerup','pointercancel','lostpointercapture'])boostBtn.addEventListener(e,()=>boost=false);
 window.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp',' '].includes(e.key))e.preventDefault();if(!e.repeat&&e.key==='ArrowLeft')steer(race,-1);if(!e.repeat&&e.key==='ArrowRight')steer(race,1);if(e.key==='ArrowUp'||e.key===' ')boost=true;});
 window.addEventListener('keyup',e=>{if(e.key==='ArrowUp'||e.key===' ')boost=false;});window.addEventListener('blur',()=>{boost=false;last=null;});document.addEventListener('visibilitychange',()=>{boost=false;last=null;});requestAnimationFrame(frame);
}
boot();