import {makeStyleSession,resolveStyleVariant} from '../game/assetPipeline/styleVariants.js';
import {generateHybridCreator} from '../game/assetPipeline/hybridCreator.js';
import {generateExpandedWorld,EXPANDED_WORLD_EXAMPLES} from '../game/assetPipeline/expandedWorlds.js';
import {useEffect,useState} from 'react';
import App from '../App';
import {generateCatalogCreator,NATIVE_CREATOR_EXAMPLES} from '../game/assetPipeline/catalogCreator.js';
import {generateOfflinePremium,OFFLINE_PREMIUM_EXAMPLES} from '../game/assetPipeline/offlinePremiumCreator.js';
const variants=[
 {family:'retro',world:'variant-open-castle',gameType:'platformer',mode:'action_quest',label:'Action Quest · Château (recherche dans tout l’atlas)',prompt:'Un château avec monstres'},
 {family:'retro',world:'variant-african-village',gameType:'platformer',mode:'action_quest',label:'Action Quest · Village africain avec monstres',prompt:'Village africain avec monstres'},
 {family:'retro',world:'variant-savanna',gameType:'runner',mode:'standard',label:'Runner · Savane',prompt:'Savane avec baobabs'},
 {family:'retro',world:'variant-egypt',gameType:'platformer',mode:'action_quest',label:'Action Quest · Pyramides en Egypte',prompt:'Pyramides en Egypte avec monstres'},
 {family:'retro',world:'variant-quest-crates',gameType:'platformer',mode:'action_quest',label:'Action Quest · Retro contextual obstacles',prompt:'A samurai crosses a forest trail, jumps over crates and fights lizards.'},
 {family:'illustrated',world:'variant-quest-barrel',gameType:'platformer',mode:'action_quest',label:'Action Quest · Illustrated barrels',prompt:'A knight crosses ancient forest ruins, jumps over barrels and fights enemies.'},
 {family:'illustrated',world:'variant-arena-mage',gameType:'shooter',mode:'shooter_arena',label:'Shooter Arena · Directional mage and wooden cover',prompt:'A mage battles enemies in ancient forest ruins with magic projectiles and hides behind crates.'},
 {family:'cinematic',world:'variant-ual-robot-runner',gameType:'runner',mode:'standard',label:'Runner · Universal Animation Library robot',prompt:'A robot runs through a space outpost, jumps over crates and collects energy cells.'},
 {family:'cinematic',world:'variant-ual-robot-quest',gameType:'platformer',mode:'action_quest',label:'Action Quest · Universal Animation Library robot',prompt:'A robot explores a space outpost, jumps over crates and fights enemy robots.'},
 {family:'cinematic',world:'variant-ual-robot-arena',gameType:'shooter',mode:'shooter_arena',label:'Shooter Arena · Directional robot and space cargo cover',prompt:'A robot battles enemy robots in a space outpost and hides behind crates.'},
 {family:'retro',world:'variant-retro-cover',gameType:'shooter',mode:'shooter_arena',label:'Shooter Arena · Retro overhead crate',prompt:'A forest adventurer battles moles in a clearing and hides behind crates.'},
 {family:'retro',world:'variant-atlas',gameType:'runner',mode:'standard',label:'Runner · Atlas obstacles and collectibles',prompt:'A samurai runs through a forest trail, jumps over barrels and collects purple crystals.'},
 {family:'illustrated',world:'variant-barbarian',gameType:'runner',mode:'standard',label:'Runner · KayKit barbarian and barrels',prompt:'A barbarian runs through ancient forest ruins, jumps over barrels and collects coins.'},
 {family:'illustrated',world:'variant-mage',gameType:'runner',mode:'standard',label:'Runner · KayKit mage and dungeon crystals',prompt:'A mage runs through a dungeon, jumps over rocks and collects crystals.'},
 {family:'illustrated',world:'variant-ranged',gameType:'platformer',mode:'action_quest',label:'Action Quest · Ranged mage',prompt:'A knight crosses ancient forest ruins, fights mage ranged enemies and collects coins.'},
 {family:'cinematic',world:'variant-space',gameType:'runner',mode:'standard',label:'Runner · Space crates and energy cells',prompt:'A robot runs through a space outpost, jumps over crates and collects energy cells.'},
 {family:'cinematic',world:'variant-arena',gameType:'shooter',mode:'shooter_arena',label:'Shooter Arena · Space crystal rewards',prompt:'A robot battles enemy robots in a space outpost and collects purple crystals.'}
];
const all=[...NATIVE_CREATOR_EXAMPLES.map(x=>({...x,family:'retro'})),...OFFLINE_PREMIUM_EXAMPLES,...EXPANDED_WORLD_EXAMPLES,...variants];
const keys={platformer:'quest',runner:'runner',shooter:'arena'};
const labels={retro:'Retro Enhanced · Mistwood',illustrated:'Illustrated candidate · Emerald Ruins',cinematic:'Cinematic candidate · Orbital Outpost'};
const modes={quest:{actionEnemyCount:6,actionWalkSpeed:420,actionGravity:1500,actionJumpHeight:650,actionProjectileEnabled:true},runner:{runnerFormat:'finite',runSpeed:350,jumpForce:750,gravity:1800,obstacleDelay:1600},arena:{shooterWaveCount:3,shooterEnemiesPerWave:4,shooterHazard:'none',shooterEdge:'wall'}};
export default function CatalogWorldReview(){
 const params=new URLSearchParams(location.search),mode=params.get('mode'),family=params.get('style')||'retro',world=params.get('world');
 const compare=world==='variant-african-village'&&['illustrated','cinematic'].includes(family)&&mode==='quest';
 const entry=all.find(e=>keys[e.gameType]===mode&&e.family===(compare?'retro':family)&&(e.world||null)===world);
 const [config,setConfig]=useState(null),[error,setError]=useState('');
 useEffect(()=>{if(!entry)return;let cancelled=false;const base={gameType:entry.gameType,artFamilyChoice:entry.family,worldWidth:mode==='arena'?1000:3400,worldHeight:mode==='arena'?790:1500};const fn=entry.world?.startsWith('variant-')?generateHybridCreator:entry.world?generateExpandedWorld:family==='retro'?generateCatalogCreator:generateOfflinePremium;
 fn(base,entry.prompt,{offlinePremium:true,universal:true,aiEnabled:false,overrides:{...modes[mode],difficulty:5,levelCount:3}}).then(async c=>{
  if(cancelled)return;
  if(compare)c=await resolveStyleVariant(c,family,{session:makeStyleSession(c),strictQuality:true,generate:(input,raw)=>generateHybridCreator(input,raw,{qualifiedOnly:true,offlinePremium:true,universal:true,aiEnabled:false})});
  if(!cancelled)setConfig(c);
 }).catch(e=>{if(!cancelled)setError(e.message)});return()=>{cancelled=true};},[entry,mode,family]);
 if(config)return <App storedReview={config} reviewInstructions={entry.label+(compare?' — '+family+' qualified artwork required.':' — library-only candidate.')+' No Gemini. Art and full device gameplay approval pending.'}/>;
 return <main style={{background:'#0a171c',color:'#e4eee6',minHeight:'100dvh',padding:24,overflowY:'auto'}}><div style={{maxWidth:650,margin:'auto'}}><a href="/catalog-world-review" style={{color:'#a9e3b2'}}>PlayMint · Library lab</a><h1>Library-only worlds</h1><p>Same-game style comparison: African village.</p><p>{['retro','illustrated','cinematic'].map(f=><a key={f} style={{display:'inline-block',margin:'4px'}} className="pm-btn pm-btn-outline" href={'?style='+f+'&mode=quest&world=variant-african-village'}>{f}</a>)}</p><p>Three art directions, three game modes. Source-backed candidates, not certified final premium art. No Gemini.</p>{entry?<p role="status">{error?'Preview stopped: '+error:'Loading and verifying the library art…'}</p>:Object.entries(labels).map(([style,label])=><section key={style} style={{padding:18,margin:'12px 0',border:'1px solid #47705d',borderRadius:12}}><h2>{label}</h2>{all.filter(e=>e.family===style).map(e=><p key={(e.world||'base')+'-'+e.mode}><a href={'?style='+style+'&mode='+keys[e.gameType]+(e.world?'&world='+e.world:'')} className="pm-btn pm-btn-primary">{e.label}</a></p>)}</section>)}</div></main>;
}
