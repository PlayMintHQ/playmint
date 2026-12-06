import App from '../App';
import { applyNewGameSettings } from '../game/gameplaySettings';
import { families } from '../game/visualQuality/families.js';
import { makeArtDirection } from '../game/visualQuality/direction.js';
import { localDesign } from '../game/assetPipeline/promptDesigner';
import { premiumCoreSlots } from '../game/visualQuality/coherence.js';

const games = {
  quest:{ gameType:'platformer',themeKey:'forest',worldWidth:3400,sourcePrompt:'A knight exploring a medieval forest with rivers, mossy stone platforms, and an ancient gate.',
    encounterRoster:{version:1,artworkId:'medieval-quest'},visualFixture:'medieval-quest-v1' },
  runner:{gameType:'runner',themeKey:'forest',sourcePrompt:'A finite runner across a green forest with river gaps.',worldWidth:3400}
};
const settings={
  quest:{actionEnemyCount:6,actionWalkSpeed:420,actionGravity:1500,actionJumpHeight:650,actionProjectileEnabled:true},
  runner:{runnerFormat:'finite',runSpeed:350,jumpForce:750,gravity:1800,obstacleDelay:1600}
};
const css = {padding:'20px',maxWidth:'880px',margin:'0 auto',display:'grid',gap:'18px',color:'#f5f7fb'};
const section = {background:'#151e29',border:'1px solid #354354',padding:'18px',borderRadius:'14px',display:'grid',gap:'12px'};
const buttons={display:'flex',flexWrap:'wrap',gap:'8px'};
export default function CatalogStyleReview(){
  const q = new URLSearchParams(location.search);
  const mode=q.get('mode'), variant=q.get('variant');
  if(Object.hasOwn(games,mode)&&['reference','library'].includes(variant)){
    const game={...games[mode],artFamily:'retro',artFamilyChoice:'retro'};
    const direction=makeArtDirection(game,localDesign({...game,userPrompt:game.sourcePrompt}));
    const config=applyNewGameSettings({...game,assetMeta:{visualQuality:{version:1,direction}},
      layoutSeed:'catalog-style-review-'+mode,gameName:mode==='quest'?'Forest Quest — terrain test':'Forest Runner — terrain test',
      ...(variant==='library'?{catalogStylePreview:'retro-forest'}:{})},{...settings[mode],difficulty:5,levelCount:3});
    return <App storedReview={config} reviewInstructions={variant==='library'
      ?'Library terrain candidate (Kenney). Existing actors, background, physics, audio, Creator and campaign are unchanged.'
      :'Reference: current built-in terrain. Same mechanics and level seed as the library candidate.'}/>;
  }
  return <main style={{height:'100dvh',overflowY:'auto',background:'#0a1018'}}>
    <div style={css}>
      <a href="/" style={{color:'#78e5be'}}>PlayMint home</a>
      <h1>Universal Library · Style Review</h1>
      <p>Isolated A/B review. No image-provider calls, no production data, no new mode. These samples are not complete premium packs.</p>
      <section style={section}>
        <h2>{families.retro}</h2><strong style={{color:'#87e5b3'}}>Playable terrain candidate</strong>
        <div style={{display:'flex',gap:24,alignItems:'center',flexWrap:'wrap'}}>
          <figure style={{margin:0}}><img src="/assets/catalog-style/retro-floor.png" alt="Kenney grass and soil texture" style={{width:84,height:168,imageRendering:'pixelated'}}/><figcaption>Ground</figcaption></figure>
          <figure style={{margin:0}}><img src="/assets/catalog-style/retro-platform.png" alt="Kenney grass ledge" style={{width:126,height:66,imageRendering:'pixelated'}}/><figcaption>Platform</figcaption></figure>
        </div>
        <p>Kenney · Platformer Assets Pixel. Compare the same seed and gameplay with and without two library terrain textures. Native 21px art: not yet the high-detail 16-bit quality target.</p>
        {Object.keys(games).map(id=><div key={id}><strong>{id==='quest'?'Action Quest':'Runner'}</strong><div style={buttons}>
          <a className="pm-btn pm-btn-outline" href={'?mode='+id+'&variant=reference'}>Current reference</a>
          <a className="pm-btn pm-btn-primary" href={'?mode='+id+'&variant=library'}>Play library terrain</a>
        </div></div>)}
        <small>Bosses, enemies and animation sheets are not replaced. Full pack requires {premiumCoreSlots('platformer').length} core slots in Action Quest.</small>
      </section>
      <section style={section}>
        <h2>{families.illustrated}</h2><strong style={{color:'#ffd28d'}}>Reference only · not qualified for a full game</strong>
        <div style={{display:'flex',gap:18,alignItems:'center'}}><img src="/assets/catalog-style/kitbitz-tree.webp" alt="Illustrated Kitbitz pine candidate" style={{width:66,height:160,objectFit:'contain'}}/><img src="/assets/catalog-style/kitbitz-grass.png" alt="Kitbitz grass texture" style={{width:112,height:112,objectFit:'contain'}}/></div>
        <p>Kitbitz Nature Kit: stylized props and flat material samples. The angled tree and simple material do not yet meet the hand-painted world and animated actor requirements. Do not mix these into a certified pack.</p>
      </section>
      <section style={section}>
        <h2>{families.cinematic}</h2><strong style={{color:'#ffd28d'}}>No matching pack qualified</strong>
        <p>No semi-realistic, consistent, animated 2D world kit has been identified in the samples inspected. Low-poly assets are not cinematic sprites. Keep this style on the existing generation and QA path.</p>
      </section>
    </div>
  </main>;
}
