import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {applyDirector,compileDirector} from '../src/game/gameDirector.js';
import {createRunProgress} from '../src/game/progression.js';

// Import the real mode and Phaser math. Only the renderer-dependent Sprite base
// and scene services are doubles; spawnWave, update and onConfigUpdate run intact.
const server=await createServer({
  configFile:false,envFile:false,root:fileURLToPath(new URL('../',import.meta.url)),logLevel:'silent',
  server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},
  resolve:{alias:[{find:/^phaser$/,replacement:'virtual:shooter-test-phaser'}]},
  plugins:[{
    name:'shooter-test-phaser',
    resolveId(id){if(id==='virtual:shooter-test-phaser')return '\0shooter-test-phaser';},
    load(id){if(id==='\0shooter-test-phaser')return "import Math from 'phaser/src/math/index.js'; export default {Math,Physics:{Arcade:{Sprite:class {}}}};";}
  }]
});

function body(){
  return {
    velocity:{x:0,y:0},
    setAllowGravity(){return this;},setSize(){return this;},setOffset(){return this;},
    setVelocity(x,y){this.velocity={x,y};return this;}
  };
}

function fixture(ShooterMode,config){
  const actors=[],transitions=[],published=[];
  let resume=null;
  const scene={
    gameConfig:config,progress:createRunProgress(config),keyStates:{},
    input:{activePointer:{wasTouch:false}},
    player:{x:1000,y:750,rotation:0,body:body()},
    textures:{exists:key=>key==='topdown_enemy'},
    playActorMotion(){},
    publishCampaign(){published.push({stage:this.progress.stage,...this.stageWave});},
    completeStage(next,options={}){
      assert.equal(resume,null,'A cleared stage must wait for its existing transition.');
      transitions.push({stage:this.progress.stage,...options});
      this.stageComplete=true;this.isGamePaused=true;
      resume=()=>{this.progress.stage++;this.stageComplete=false;this.isGamePaused=false;next();};
    },
    winGame(){this.hasWon=true;this.isGameOver=true;}
  };
  const mode=new ShooterMode(scene);
  mode.init();
  mode.enemies={
    create(x,y,key){
      const enemy={x,y,scene,active:true,texture:{key},width:44,height:44,body:body()};
      actors.push(enemy);return enemy;
    },
    getChildren:()=>actors,
    countActive:()=>actors.filter(enemy=>enemy.active).length,
    children:{iterate:visit=>actors.forEach(visit)}
  };
  return {mode,scene,actors,transitions,published,resume(){assert.ok(resume);const next=resume;resume=null;next();}};
}

const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>assert.fail('Wave verification must not call a network service.');
try{
  const {default:ShooterMode}=await server.ssrLoadModule('/src/game/modes/ShooterMode.js');
  const plan=compileDirector('quatre ennemis par vague, nombre de vagues : trois, trois niveaux et sans boss','shooter');
  assert.deepEqual(plan.unsupported,[]);
  const config=applyDirector({gameType:'shooter',shooterManualAim:true,shooterEnemySpeed:118,shooterFireRate:460,playerHearts:5},plan);
  assert.equal(config.shooterEnemiesPerWave,4);
  assert.equal(config.shooterWaveCount,3);
  const campaign=fixture(ShooterMode,config),counts=[];
  const {mode,scene}=campaign;
  mode.spawnWave();
  for(let wave=1;wave<=3;wave++){
    const active=campaign.actors.filter(enemy=>enemy.active);
    counts.push(active.length);
    assert.equal(active.length,4,'The requested four enemies must be spawned in wave '+wave);
    assert.equal(mode.currentWave,wave);
    assert.equal(scene.progress.stage,wave);
    assert.deepEqual(scene.stageWave,{number:1,total:1});
    assert.equal(scene.hasWon,undefined);
    assert.equal(mode.enemySpeed,118);assert.equal(mode.fireRate,460);assert.equal(scene.progress.hearts,5);
    // One surviving enemy must keep the same wave and level active.
    active.slice(1).forEach(enemy=>{enemy.active=false;});
    mode.update(wave*100,16);
    assert.equal(mode.currentWave,wave);assert.ok(!scene.stageComplete);
    active[0].active=false;
    mode.update(wave*100+16,16);
    if(wave<3){
      assert.equal(scene.stageComplete,true);assert.equal(mode.currentWave,wave);
      mode.update(wave*100+32,16);
      assert.equal(mode.currentWave,wave,'A paused stage must not spawn its next wave early.');
      campaign.resume();
    }
  }
  assert.deepEqual(counts,[4,4,4]);
  assert.deepEqual(campaign.transitions,[{stage:1},{stage:2}]);
  assert.deepEqual(campaign.published,[{stage:1,number:1,total:1},{stage:2,number:1,total:1},{stage:3,number:1,total:1}]);
  assert.ok(scene.hasWon && scene.isGameOver);
  mode.update(500,16);assert.equal(campaign.actors.length,12);

  // Live edits keep the current encounter intact and take effect on each later
  // wave, including multiple waves that share one level.
  const edited=fixture(ShooterMode,{...config,progression:{levels:1}});
  edited.mode.spawnWave();
  edited.scene.gameConfig={...edited.scene.gameConfig,shooterEnemiesPerWave:2};
  edited.mode.onConfigUpdate(edited.scene.gameConfig);
  assert.equal(edited.mode.enemies.countActive(true),4);
  for(let wave=2;wave<=3;wave++){
    edited.actors.forEach(enemy=>{enemy.active=false;});
    edited.mode.update(wave*100,16);
    assert.equal(edited.mode.currentWave,wave);
    assert.equal(edited.mode.enemies.countActive(true),2);
    assert.deepEqual(edited.scene.stageWave,{number:wave,total:3});
  }
  edited.actors.forEach(enemy=>{enemy.active=false;});
  edited.mode.update(400,16);
  assert.ok(edited.scene.hasWon);assert.deepEqual(edited.transitions,[]);
}finally{
  globalThis.fetch=originalFetch;
  await server.close();
}
console.log('PASS real ShooterMode: four enemies in each of three waves, stage transitions, final victory and next-wave live edits.');
