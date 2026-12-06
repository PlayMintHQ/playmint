import { useEffect,useState } from 'react';
import App from '../App';
import { applyNewGameSettings } from '../game/gameplaySettings';
import { makeArtDirection } from '../game/visualQuality/direction.js';
import { WORLD_KEY,loadCatalogWorld } from '../game/assetPipeline/catalogWorldPreview.js';
const modes={
 quest:{label:'Action Quest',gameType:'platformer',worldWidth:3400,sourcePrompt:'A knight crosses ancient forest ruins. The final boss is a sorcerer.',bossDesign:{label:'sorcerer',name:'The Hollow Magus'},tags:['medieval','forest'],settings:{actionEnemyCount:6,actionWalkSpeed:420,actionGravity:1500,actionJumpHeight:650,actionProjectileEnabled:true}},
 runner:{label:'Runner',gameType:'runner',worldWidth:3400,sourcePrompt:'A finite runner across mossy forest ruins and river gaps.',tags:['forest'],settings:{runnerFormat:'finite',runSpeed:350,jumpForce:750,gravity:1800,obstacleDelay:1600}},
 arena:{label:'Shooter Arena',gameType:'shooter',worldWidth:1000,worldHeight:790,sourcePrompt:'A combat robot guards ancient forest ruins. The final boss is a combat robot.',bossDesign:{label:'combat robot',name:'Siege Automaton'},tags:['cyberpunk','forest'],settings:{shooterWaveCount:3,shooterEnemiesPerWave:4,shooterHazard:'none',shooterEdge:'wall'}}
};
export default function CatalogWorldReview(){
 const mode=new URLSearchParams(location.search).get('mode'),entry=Object.hasOwn(modes,mode)?modes[mode]:null;
 const [config,setConfig]=useState(null),[error,setError]=useState('');
 useEffect(()=>{if(!entry)return;let cancelled=false;loadCatalogWorld(entry.gameType).then(art=>{
  const {settings,label,bossDesign,tags,...game}=entry;
  const base={...game,...art,themeKey:'forest',artFamily:'retro',artFamilyChoice:'retro',dynamicAssetUrls:true,catalogWorldPreview:WORLD_KEY,layoutSeed:'verdant-ruins-'+mode,gameName:'Verdant Ruins — '+label};
  base.assetMeta={...art.assetMeta,tags,...(bossDesign?{bossDesign}:{}),visualQuality:{version:1,direction:makeArtDirection(base,{})}};
  const next=applyNewGameSettings(base,{...settings,difficulty:5,levelCount:3});
  if(!cancelled)setConfig(next);
 }).catch(err=>{if(!cancelled)setError(err.message)});return()=>{cancelled=true};},[entry,mode]);
 if(config)return <App storedReview={config} reviewInstructions="Verdant Ruins — library-based retro candidate. Existing game rules. Visual and device approval pending."/>;
 return <main style={{background:'#0a171c',color:'#e4eee6',minHeight:'100dvh',padding:24,overflowY:'auto'}}><div style={{maxWidth:650,margin:'auto'}}><a href="/catalog-world-review" style={{color:'#a9e3b2'}}>PlayMint · Library lab</a><h1>Verdant Ruins</h1><p>Retro candidate — new environment, source-based animation sheets, enemies, boss and loot. Not yet a certified Retro Enhanced pack.</p>{entry?<p role="status">{error?'Preview stopped: '+error:'Loading and verifying the library art…'}</p>:Object.entries(modes).map(([key,v])=><section key={key} style={{padding:18,margin:'12px 0',border:'1px solid #47705d',borderRadius:12}}><h2>{v.label}</h2><a href={'?mode='+key} className="pm-btn pm-btn-primary">Play candidate</a></section>)}</div></main>;
}
