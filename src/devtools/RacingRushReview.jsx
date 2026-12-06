import React,{useEffect,useRef,useState} from 'react';
import {planLibraryPack} from '../game/assetLibrary/resolve.js';
import {racingSeed} from '../game/assetLibrary/racingSeed.js';
import {createRace,startRace,stepRace,TRACK_LENGTH} from '../game/modes/racingRushSimulation.js';
const need={mode:'racing-rush',kind:'vehicle',family:'arcade-flat',styleKey:'kenney-racing-flat-v1',geometry:'car-topdown-upright',states:['drive','turn']};
const plan=planLibraryPack({player:{...need,role:'vehicle',query:'blue car'},opponent:{...need,role:'opponent',query:'black car'}},racingSeed,{scope:'prototype'});
const initial=()=>({phase:'ready',distance:0,speed:0,health:100,boost:100,rival:0,passed:0});
export default function RacingRushReview(){
 const canvas=useRef(null),state=useRef(createRace()),input=useRef({}),[hud,setHud]=useState(initial),[ready,setReady]=useState(false),[error,setError]=useState('');
 function restart(){state.current=startRace(createRace());input.current={};setHud({...state.current});}
 useEffect(()=>{
  let dead=false,raf=0,last=0,display=0,lastPhase='ready';
  const images={};
  if(plan.missing.length){setError('Missing approved prototype assets');return;}
  const keys={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowDown:'brake',s:'brake',ArrowUp:'boost',' ':'boost'};
  const key=(e,v)=>{if(keys[e.key]){e.preventDefault();input.current[keys[e.key]]=v;}};
  const down=e=>key(e,true),up=e=>key(e,false),clear=()=>{input.current={};};
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',clear);
  Promise.all(Object.entries(plan.resolved).map(([k,a])=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{images[k]=im;resolve();};im.onerror=()=>reject(Error('Asset unavailable'));im.src=a.url;}))).then(()=>{
   if(dead)return;setReady(true);
   const draw=t=>{
    if(dead)return;
    const c=canvas.current,ctx=c?.getContext('2d');if(!ctx)return;
    const dt=last&&!document.hidden?Math.min(.05,(t-last)/1000):0;last=t;
    const s=stepRace(state.current,dt,input.current);
    const W=c.width,H=c.height,roadX=45,roadW=W-90,laneW=roadW/3,playerY=H*.75;
    ctx.fillStyle='#153c37';ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#223137';ctx.fillRect(roadX,0,roadW,H);
    for(let i=0;i<2;i++){ctx.fillStyle='#e2d9be';ctx.fillRect(i?W-roadX:roadX-4,0,4,H);}
    const offset=(s.distance*2.4)%66;
    for(let lane=1;lane<3;lane++){ctx.fillStyle='#9daab3';for(let y=-66+offset;y<H;y+=66)ctx.fillRect(roadX+lane*laneW-1.5,y,3,33);}
    for(let y=-48+((s.distance*2.4)%48);y<H;y+=48){ctx.fillStyle='#c37a56';ctx.fillRect(roadX-12,y,8,24);ctx.fillRect(W-roadX+4,y,8,24);}
    const position=lane=>roadX+laneW*(lane+.5);
    const car=(im,x,y)=>{const w=laneW*.57,h=w*im.naturalHeight/im.naturalWidth;ctx.drawImage(im,x-w/2,y-h/2,w,h);};
    for(const enemy of s.traffic){const y=playerY-(enemy.distance-s.distance)*2.4;if(y>-100&&y<H+100)car(images.opponent,position(enemy.lane),y);}
    if(s.cooldown<=0||Math.floor(t/90)%2===0)car(images.player,position(s.x),playerY);
    const finishY=playerY-(TRACK_LENGTH-s.distance)*2.4;
    if(finishY>-20&&finishY<H){for(let i=0;i<15;i++){ctx.fillStyle=i%2?'#ffffff':'#10141c';ctx.fillRect(roadX+i*roadW/15,finishY,roadW/15+1,12);}}
    if(t-display>80||s.phase!==lastPhase){setHud({...s});display=t;lastPhase=s.phase;}
    raf=requestAnimationFrame(draw);
   };raf=requestAnimationFrame(draw);
  }).catch(e=>{if(!dead)setError(e.message)});
  return()=>{dead=true;cancelAnimationFrame(raf);window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',clear);};
 },[]);
 const ctrl=(k,label)=><button type="button" onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);input.current[k]=true;}} onPointerUp={()=>{input.current[k]=false;}} onPointerCancel={()=>{input.current[k]=false;}} onLostPointerCapture={()=>{input.current[k]=false;}} style={{flex:1,minHeight:54,touchAction:'none',background:'#243b43',color:'#fff',border:'1px solid #73d5be',borderRadius:12,fontSize:18}}>{label}</button>;
 return <main style={{maxWidth:480,margin:'0 auto',padding:12,color:'#f7f5eb',fontFamily:'system-ui',minHeight:'100dvh',background:'#111820'}}>
 <header style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong style={{fontSize:20}}>PlayMint · Racing Rush</strong><small>Lab V0.1</small></header>
 <p style={{fontSize:13,color:'#a2c6c1'}}>Prototype autonome · 0 appel IA · assets CC0</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:5,fontSize:13,marginBottom:8}}><span>Course {Math.min(100,Math.floor(hud.distance/TRACK_LENGTH*100))}%</span><span>Vitesse {Math.round(hud.speed)}</span><span>Dépassés {hud.passed}</span><span>Vie {Math.round(hud.health)}%</span><span>Boost {Math.round(hud.boost)}%</span><span>{hud.distance>=hud.rival?'En tête':'Poursuite'}</span></div>
 <div style={{display:'grid',gap:4,marginBottom:8,fontSize:11}}>{[['Vous',hud.distance,'#6ad3da'],['Rival',hud.rival,'#d7a271']].map(([label,distance,color])=><div key={label} style={{display:'flex',alignItems:'center',gap:6}}><span style={{width:30}}>{label}</span><div style={{flex:1,height:5,background:'#34454d',borderRadius:5}}><div style={{width:Math.min(100,distance/TRACK_LENGTH*100)+'%',height:5,background:color,borderRadius:5}}/></div></div>)}</div>
 <div style={{position:'relative'}}><canvas ref={canvas} width={360} height={480} style={{width:'100%',maxHeight:'56dvh',objectFit:'contain',display:'block',borderRadius:12,background:'#223137'}}/>
 {hud.phase!=='running'&&<div style={{position:'absolute',inset:0,display:'grid',placeContent:'center',textAlign:'center',background:'#10141caa',borderRadius:12,padding:12}}><h2>{error||({ready:'Prêt à courir ?',win:'Victoire !',finish:'Arrivée !',crash:'Voiture accidentée'})[hud.phase]}</h2><button disabled={!ready} onClick={restart} style={{padding:14,border:0,borderRadius:12,background:'#86e0ba',color:'#12201d',fontWeight:700}}>{hud.phase==='ready'?'Démarrer':'Rejouer'}</button></div>}</div>
 <div style={{display:'flex',gap:6,marginTop:10}}>{ctrl('left','←')}{ctrl('right','→')}{ctrl('brake','Frein')}{ctrl('boost','Boost')}</div>
 <p style={{fontSize:12,color:'#a2c6c1'}}>Maintiens les commandes. Clavier : flèches gauche/droite, bas pour freiner, haut ou espace pour accélérer. Graphismes de prototype, pas un rendu Premium.</p><small>Sprites : Kenney Racing Pack (CC0).</small></main>;
}
