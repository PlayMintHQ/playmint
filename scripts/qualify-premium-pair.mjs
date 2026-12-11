// Explicit, one-off comparison. Normal builds, the review page and tests never dispatch this job.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';
import {mkdir, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import sharp from 'sharp';
import {betaBranch,betaStorage} from '../server/artLedger.js';
import {betaCallSettings,providerBackend,providerSettings} from '../server/artProviders.js';

export const subject = [
  'One complete, wide 16:9 art-direction still of a side-scrolling 2D Action Quest game. Camera at player height, strictly side-on.',
  'A moonlit amethyst forest with dark pines, violet crystalline spires, and a large turquoise moon in the upper left.',
  'On the lower left stands a small silver-armored knight facing right. On the lower right, a crystal-legged spider approaches the knight.',
  'On the far right, place an open arch of amethyst and twisted roots on a raised stone ledge. Float one bright collectible crystal above the central gap.',
  'Frame the entire playable scene. Keep silhouettes, platforms and pickup readable at phone size. No panels, lettering, HUD, logos, border or pixel grid.',
].join(' ');
export const styles = {
  illustrated:'Premium hand-painted fantasy game illustration. Ink contours, stylized angular silhouettes, opaque gouache color blocks, carefully grouped shadows and a matte storybook finish. Unify the knight, spider, arch and scenery with the same drawing technique.',
  cinematic:'Premium cinematic fantasy game concept art. Semi-realistic forms and materials, subtle volumetric moonlight, luminous crystal refraction and atmospheric depth. Keep the subjects crisp and the same camera and staging; avoid shallow focus. Light the knight, spider, arch and scenery in the same scene.',
};
const model='gemini-3.1-flash-image';
const hash=value=>createHash('sha256').update(value).digest('hex');
const spec={width:1024,height:576};
const run='4aff445f-3b49-4c8f-a506-fdd51ead195e';

export async function makePair(storage,providers,terms) {
  const results=[];
  for(const [style,direction] of Object.entries(styles)){
    const prompt=subject+'\nArt direction: '+direction;
    const cacheId=hash(JSON.stringify(['premium-direction-comparison-v1',model,spec,prompt]));
    let sample=await storage.get(cacheId);
    if(sample){
      assert.equal(sample.sha256,hash(Buffer.from(sample.data,'base64')));
      assert.equal(sample.reuseTerms,terms);
      assert.equal(sample.prompt,prompt);
      assert.equal(sample.model,model);
    }else{
      const attempt=hash('one-paid-image:'+cacheId);
      const ceiling=providers.ceiling('gemini','image',spec);
      assert.ok(Number.isSafeInteger(ceiling) && ceiling>0 && ceiling<=560000);
      // The durable attempt ID makes redeploys, retries and concurrent builds safe.
      await storage.reserve({id:attempt,run,guest:'premium-direction-comparison',ceiling,route:'gemini:image'});
      let reply;
      try{
        reply=await providers.image('gemini',prompt,spec);
      }catch(error){
        if(error.unbilledRefusal)await storage.settle(attempt,0);
        throw error;
      }
      const known=Number.isSafeInteger(reply.cost) && reply.cost>=0 && reply.cost<=ceiling;
      const charge=known?reply.cost:ceiling;
      await storage.settle(attempt,charge);
      assert.equal(reply.model,model);
      const original=Buffer.from(reply.value,'base64');
      const img=sharp(original,{limitInputPixels:8_000_000});
      const {width,height}=await img.metadata();
      assert.ok(width>=960 && height>=500 && Math.abs(width/height-16/9)<0.06);
      // Preserve every output pixel. Only the container/encoding changes.
      const published=await img.webp({lossless:true,effort:4}).toBuffer();
      sample={kind:'art-direction-study',style,prompt,model,width,height,sourceSha256:hash(original),
        sha256:hash(published),costMicrousd:known?charge:null,accountedMicrousd:charge,
        reuseTerms:terms,data:published.toString('base64')};
      await storage.put(cacheId,sample);
    }
    results.push({...sample,cacheId});
  }
  assert.notEqual(results[0].sha256,results[1].sha256);
  return results;
}
async function qualify() {
  const env=process.env;
  assert.equal(process.argv[2],'--approved-pair-1.40-usd');
  assert.ok(betaBranch(env) && env.PM_ART_BROKER_ENABLED==='1' && env.PM_ART_PAID_APPROVED==='1');
  assert.equal(env.PM_ART_STAGING_DB_URL,'https://fcvohqfyoxdwunqdsthc.supabase.co');
  const storage=betaStorage(env);
  assert.equal(Number((await storage.readWallet()).approved_micro),1400000);
  const settings=betaCallSettings(providerSettings(env));
  assert.ok(typeof settings.gemini?.reuseTerms==='string' && settings.gemini.reuseTerms.trim().length>=4);
  const samples=await makePair(storage,providerBackend(env,settings),settings.gemini.reuseTerms);
  const out='dist/comparisons/premium-gemini';
  await mkdir(out,{recursive:true});
  for(const {data,style} of samples)await writeFile(out+'/'+style+'.webp',Buffer.from(data,'base64'));
  const receipt=samples.map(({data,reuseTerms,...info})=>info);
  await writeFile(out+'/receipt.json',JSON.stringify(receipt,null,2)+'\n');
  console.log('Verified Gemini art direction pair',JSON.stringify(receipt.map(({style,width,height,costMicrousd,sha256})=>({style,width,height,costMicrousd,sha256}))));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await qualify();}catch(error){
    const reason=error.unbilledRefusal?'Provider confirmed insufficient prepaid credit':error.capacity?'Staging reservation unavailable':'Review the staging ledger before any further dispatch';
    console.error('Premium pair stopped.',reason,error.status || error.code || error.name);
    process.exitCode=1;
  }
}
