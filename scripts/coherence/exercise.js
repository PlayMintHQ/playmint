// Executed in Chromium against the application's Vite modules.
async rows => {
  const {generateHybridCreator}=await import('/src/game/assetPipeline/hybridCreator.js');
  const {resolveQuickEdit}=await import('/src/game/advanced/editInterpreter.js');
  const {compileDirector,applyDirector,assertDirector}=await import('/src/game/gameDirector.js');
  const {actorSheetId}=await import('/src/game/advanced/actorLibrary.js');
  const {loadActorSheet}=await import('/src/game/advanced/library.js');
  const {interpretArt}=await import('/src/game/advanced/brief.js');
  const {brokerEnabled,offlineArtPreview}=await import('/src/game/advanced/environment.js');
  if(brokerEnabled || !offlineArtPreview)throw Error('Requires the offline art preview');
  const create=async(prompt,mode)=>{
    const plan=compileDirector(prompt,mode);
    const cfg=assertDirector(applyDirector({gameType:mode},plan),plan);
    return generateHybridCreator(cfg,prompt,{restoreExact:async()=>null,save:async()=>{}});
  };
  const out=[];
  for(const {id,prompt,mode,kind} of rows){
    const start=performance.now();
    let result;
    try {
      if(kind==='create'){
        const {config,assetMeta,preloadedImages}=await create(prompt,mode);
        const b=assetMeta.advancedWorld.brief;
        if(!preloadedImages.player.naturalWidth || !preloadedImages.enemy.naturalWidth || config.quickStartWorld)
          throw Error('Missing decoded actors or substituted game');
        const slots=Object.fromEntries(Object.entries(assetMeta.slots).map(([k,v])=>[k,v.id]));
        result={state:'applied', fields:{...config,...slots,world:b.environment,player:b.player,enemy:b.enemy,
          playerSheet:slots.player,enemySheet:slots.enemy,collectible:b.collectible,atmosphere:b.atmosphere}};
      }else{
        const base=interpretArt('Forest with spiders',mode);
        const cfg={gameType:mode,themeKey:'forest',sourcePrompt:base.prompt,assetMeta:{advancedWorld:{brief:base}}};
        const edit=await resolveQuickEdit(cfg,prompt,{model:null});
        if(edit.error)result={state:'blocked',reason:edit.error};
        else {
          const b=edit.world?(await create(edit.world,mode)).assetMeta.advancedWorld.brief:base;
          const fields={...edit.changes,world:b.environment,collectible:b.collectible};
          for(const role of ['player','enemy']){
            fields[role]=edit[role] || b[role];
            const sheet=actorSheetId(fields[role],b.view,b.environment,role);
            if(!(await loadActorSheet(sheet)).naturalWidth)throw Error('Missing edited texture');
            fields[role+'Sheet']=sheet;
          }
          result={state:'applied',fields};
        }
      }
    }catch(error){result={state:error.artMissing || error.directorBlocked?'blocked':'error',reason:error.message};}
    out.push({id,...result,ms:Math.round(performance.now()-start)});
  }
  return out;
}
