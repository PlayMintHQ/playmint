import assert from 'node:assert/strict';
import {stripForShare,encodeShareConfig,decodeShareConfig} from '../src/game/shareLink.js';
import {openArtKey} from '../src/game/advanced/generatedArt.js';
import {normalizedSpec} from '../src/game/advanced/artContract.js';

const identity='a'.repeat(64),privatePrompt='Private document text not intended for the shared game';
const transient={gameType:'platformer',sourcePrompt:privatePrompt,referenceOriginalPrompt:'My samurai game',
  referenceIdentity:identity,referenceToken:'private-signed-authorization',referenceFiles:[{data:'PRIVATE_FILE_BYTES'}],
  referenceCalls:[{operation:'reference-analysis'}],referenceHasImages:true,directorCalls:[{operation:'gameplay'}]};
for(const config of [stripForShare(transient),stripForShare(transient,{forRow:true}),decodeShareConfig(encodeShareConfig(transient))]){
  assert.equal(config.sourcePrompt,'My samurai game');assert.equal(config.referenceIdentity,identity);
  const encoded=JSON.stringify(config);
  for(const secret of ['private-signed-authorization','PRIVATE_FILE_BYTES',privatePrompt,'referenceCalls','directorCalls','referenceOriginalPrompt'])
    assert.equal(encoded.includes(secret),false,secret+' leaked into a save/share payload');
}
const first=openArtKey('platformer',privatePrompt,'cinematic',false,identity);
const second=openArtKey('platformer',privatePrompt,'cinematic',false,'b'.repeat(64));
assert.notEqual(first,second);assert.equal(first.includes(privatePrompt),false);
assert.notEqual(openArtKey('runner','world one','pixel'),openArtKey('runner','world two','pixel'));
const art={mode:'platformer',slot:'player',world:'city',style:'pixel',subject:'samurai'};
assert.notDeepEqual(normalizedSpec({...art,referenceIdentity:identity}),normalizedSpec({...art,referenceIdentity:'b'.repeat(64)}));

// Load the actual cache module through Vite's resolver (it has browser-style
// directory imports), without a listening HTTP server or any external request.
const previousFetch=globalThis.fetch;
globalThis.fetch=async()=>{throw Error('Network disabled for reference privacy tests');};
const {createServer}=await import('vite');
const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom',logLevel:'silent'});
try{
  const {protectReferencePresentation}=await server.ssrLoadModule('/src/game/assetCache/index.js');
  const {generateAssetDirections}=await server.ssrLoadModule('/src/game/assetPipeline/promptDesigner.js');
  const {generateTitle}=await server.ssrLoadModule('/src/game/promptUtils.js');
  const marker='PRIVATE_REFERENCE_SENTINEL_5274';
  for(const publicPrompt of ['My samurai game','']){
    const enriched=[publicPrompt,marker+' '+privatePrompt].filter(Boolean).join('\n\n');
    const renderConfig={gameType:'platformer',referenceIdentity:identity,sourcePrompt:enriched,
      gameName:generateTitle(enriched,'action_quest',null),
      assetDesignDirections:generateAssetDirections(null,null,enriched,'platformer')};
    assert.ok(JSON.stringify(renderConfig.assetDesignDirections).includes(marker),
      'The test must reproduce private text in the pre-render legacy directions');
    const images={background_far:{fixture:'already generated artwork'}};
    const game={config:renderConfig,preloadedImages:images,
      assetMeta:{advancedWorld:{brief:{prompt:enriched,missing:[]}}}};
    protectReferencePresentation(game,publicPrompt);
    assert.equal(game.config.sourcePrompt,publicPrompt);
    assert.equal(game.assetMeta.advancedWorld.brief.prompt,publicPrompt);
    assert.equal(game.config.referenceIdentity,identity);
    assert.equal(game.preloadedImages,images,'Cleaning presentation must not redraw or discard the rendered artwork');
    assert.ok(JSON.stringify(renderConfig.assetDesignDirections).includes(marker),
      'The original rendering configuration remains intact until its rendered result is protected');
    if(publicPrompt)assert.equal(game.config.gameName,'My Samurai Game');
    else assert.match(game.config.gameName,/^(Prime|Core|Nova|Omega|Apex|Flux) (Quest|Runes|Raid|Path|Chronicle|Saga)$/,
      'A reference-only request needs a neutral public title, not a document excerpt');
    for(const payload of [game,stripForShare(game.config),stripForShare(game.config,{forRow:true}),decodeShareConfig(encodeShareConfig(game.config))]){
      const encoded=JSON.stringify(payload);
      assert.equal(encoded.includes(marker),false,'Private document text survived into a cache/save/share payload');
      assert.equal(encoded.includes(privatePrompt),false,'Private document phrase survived into public presentation');
    }
  }
  const ordinary={config:{gameType:'runner',gameName:'User chosen title',sourcePrompt:'forest'}};
  const before=JSON.stringify(ordinary);
  assert.equal(protectReferencePresentation(ordinary,undefined),ordinary);
  assert.equal(JSON.stringify(ordinary),before,'Games without references keep their existing presentation');
}finally{
  await server.close();
  globalThis.fetch=previousFetch;
}
console.log('PASS reference privacy: saved/public titles and asset directions use only the original prompt; rendering inputs stay intact; authorizations are stripped and private cache keys remain opaque.');
