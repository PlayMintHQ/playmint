import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {catalogSlotSpecs,NATIVE_WORLD_KEY,actorAim,setActorAim} from '../src/game/assetPipeline/catalogWorldPreview.js';
const get=n=>JSON.parse(readFileSync(new URL('../public/assets/catalog-native-forest/'+n,import.meta.url)));
const m=get('manifest.json'),world=get('world-assets.json'),side=get('side-assets.json'),arena=get('arena-assets.json');
for(const mode of ['platformer','runner','shooter'])test('native art integrity and source coverage: '+mode,()=>{
 assert.equal(m.worldKey,NATIVE_WORLD_KEY);const specs=catalogSlotSpecs(m,mode);
 for(const [slot,rec] of Object.entries(specs)){const data=Buffer.from((rec.actor?(mode==='shooter'?arena:side):world)[rec.path],'base64');assert.equal(rec.medium,'native-pixel-2d');assert.equal(data.readUInt32BE(16),rec.width);assert.equal(data.readUInt32BE(20),rec.height);assert.equal(createHash('sha256').update(data).digest('hex'),rec.sha256);}
});
test('directional aim does not rotate sprites and normal aiming stays intact',()=>{let a={rotation:0,_nativeDirectional:true,setRotation(v){this.rotation=v}};setActorAim(a,1.5);assert.equal(actorAim(a),1.5);assert.equal(a.rotation,0);let b={rotation:0};setActorAim(b,-1);assert.equal(actorAim(b),-1)});
