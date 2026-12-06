import { useEffect,useState } from 'react';
import App from '../App';
import { applyNewGameSettings } from '../game/gameplaySettings';
import { makeArtDirection } from '../game/visualQuality/direction.js';
import { NATIVE_WORLD_KEY,loadCatalogWorld } from '../game/assetPipeline/catalogWorldPreview.js';
const modes={
 quest:{label:'Action Quest',gameType:'platformer',worldWidth:3400,sourcePrompt:'A samurai crosses a misty forest. The final boss is a dragon.',bossDesign:{label:'dragon',name:'Mistwood Dragon'},tags:['medieval','forest'],settings:{actionEnemyCount:6,actionWalkSpeed:420,actionGravity:1500,actionJumpHeight:650,actionProjectileEnabled:true}},
 runner:{label:'Runner',gameType:'runner',worldWidth:3400,sourcePrompt:'A finite runner across mossy forest ruins and river gaps.',tags:['forest'],settings:{runnerFormat:'finite',runSpeed:350,jumpForce:750,gravity:1800,obstacleDelay:1600}},
 arena:{label:'Shooter Arena',gameType:'shooter',worldWidth:1000,worldHeight:790,sourcePrompt:'A forest adventurer battles monsters with magical projectiles. The final boss is an ancient tree guardian.',bossDesign:{label:'treant',name:'Ancient Treant'},tags:['fantasy','forest'],settings:{shooterWaveCount:3,shooterEnemiesPerWave:4,shooterHazard:'none',shooterEdge:'wall'}}
};
export default function CatalogWorldReview(){
 const mode=new URLSearchParams(location.search).get('mode'),entry=Object.hasOwn(modes,mode)?modes[mode]:null;
 const [config,setConfig]=useState(null),[error,setError]=useState('');
 useEffect(()=>{if(!entry)return;let cancelled=false;loadCatalogWorld(entry.gameType).then(art=>{
  const {settings,label,bossDesign,tags,...game}=entry;
  const base={...game,...art,loot:{version:1,chests:true},themeKey:'forest',artFamily:'retro',artFamilyChoice:'retro',dynamicAssetUrls:true,catalogWorldPreview:NATIVE_WORLD_KEY,layoutSeed:'native-mistwood-'+mode,gameName:'Mistwood — Native 2D — '+label};
  base.assetMeta={...art.assetMeta,tags,...(bossDesign?{bossDesign}:{}),visualQuality:{version:1,direction:makeArtDirection(base,{})}};
  const next=applyNewGameSettings(base,{...settings,difficulty:5,levelCount:3});
  if(!cancelled)setConfig(next);
 }).catch(err=>{if(!cancelled)setError(err.message)});return()=>{cancelled=true};},[entry,mode]);
 if(config)return <App storedReview={config} reviewInstructions="Mistwood — Native 2D — library-based retro candidate. Existing game rules. Visual and device approval pending."/>;
 return <main style={{background:'#0a171c',color:'#e4eee6',minHeight:'100dvh',padding:24,overflowY:'auto'}}><div style={{maxWidth:650,margin:'auto'}}><a href="/catalog-world-review" style={{color:'#a9e3b2'}}>PlayMint · Library lab</a><h1>Mistwood — Native 2D</h1><p>Native NES/SNES pixel-art candidate — original 2D artwork, new forest and actors. Some source hurt/death/attack animations are not supplied; visual and gameplay approval pending.</p>{entry?<p role="status">{error?'Preview stopped: '+error:'Loading and verifying the library art…'}</p>:Object.entries(modes).map(([key,v])=><section key={key} style={{padding:18,margin:'12px 0',border:'1px solid #47705d',borderRadius:12}}><h2>{v.label}</h2><a href={'?mode='+key} className="pm-btn pm-btn-primary">Play native 2D candidate</a></section>)}</div></main>;
}
