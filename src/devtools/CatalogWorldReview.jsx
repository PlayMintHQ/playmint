import {useEffect,useState} from 'react';
import App from '../App';
import {generateCatalogCreator,NATIVE_CREATOR_EXAMPLES} from '../game/assetPipeline/catalogCreator.js';
import {generateOfflinePremium,OFFLINE_PREMIUM_EXAMPLES} from '../game/assetPipeline/offlinePremiumCreator.js';
const all=[...NATIVE_CREATOR_EXAMPLES.map(x=>({...x,family:'retro'})),...OFFLINE_PREMIUM_EXAMPLES];
const keys={platformer:'quest',runner:'runner',shooter:'arena'};
const labels={retro:'Retro Enhanced · Mistwood',illustrated:'Illustrated candidate · Emerald Ruins',cinematic:'Cinematic candidate · Orbital Outpost'};
const modes={quest:{actionEnemyCount:6,actionWalkSpeed:420,actionGravity:1500,actionJumpHeight:650,actionProjectileEnabled:true},runner:{runnerFormat:'finite',runSpeed:350,jumpForce:750,gravity:1800,obstacleDelay:1600},arena:{shooterWaveCount:3,shooterEnemiesPerWave:4,shooterHazard:'none',shooterEdge:'wall'}};
export default function CatalogWorldReview(){
 const params=new URLSearchParams(location.search),mode=params.get('mode'),family=params.get('style')||'retro';
 const entry=all.find(e=>keys[e.gameType]===mode&&e.family===family);
 const [config,setConfig]=useState(null),[error,setError]=useState('');
 useEffect(()=>{if(!entry)return;let cancelled=false;const base={gameType:entry.gameType,artFamilyChoice:entry.family,worldWidth:mode==='arena'?1000:3400,worldHeight:mode==='arena'?790:1500};const fn=family==='retro'?generateCatalogCreator:generateOfflinePremium;
 fn(base,entry.prompt,{overrides:{...modes[mode],difficulty:5,levelCount:3}}).then(c=>{if(!cancelled)setConfig(c)}).catch(e=>{if(!cancelled)setError(e.message)});return()=>{cancelled=true};},[entry,mode,family]);
 if(config)return <App storedReview={config} reviewInstructions={labels[family]+' — library-only candidate. No Gemini. Art and full device gameplay approval pending.'}/>;
 return <main style={{background:'#0a171c',color:'#e4eee6',minHeight:'100dvh',padding:24,overflowY:'auto'}}><div style={{maxWidth:650,margin:'auto'}}><a href="/catalog-world-review" style={{color:'#a9e3b2'}}>PlayMint · Library lab</a><h1>Library-only worlds</h1><p>Three art directions, three game modes. Source-backed candidates, not certified final premium art. No Gemini.</p>{entry?<p role="status">{error?'Preview stopped: '+error:'Loading and verifying the library art…'}</p>:Object.entries(labels).map(([style,label])=><section key={style} style={{padding:18,margin:'12px 0',border:'1px solid #47705d',borderRadius:12}}><h2>{label}</h2>{all.filter(e=>e.family===style).map(e=><p key={e.mode}><a href={'?style='+style+'&mode='+keys[e.gameType]} className="pm-btn pm-btn-primary">{e.gameType==='platformer'?'Action Quest':e.gameType==='runner'?'Runner':'Shooter Arena'}</a></p>)}</section>)}</div></main>;
}
