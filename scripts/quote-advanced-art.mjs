// Offline preflight. Prepares request shapes and applies repository pricing;
// there is deliberately no network transport or credential lookup here.
import {interpretArt,missingArtJobs} from '../src/game/advanced/brief.js';
import {prepareCloudflareRequest} from '../server/cloudflareArtPreparation.js';
import {geminiBudgetProfile,PRICED_TEXT_MODEL} from '../server/geminiBudgetPricing.js';

const [mode,...words]=process.argv.slice(2);
if(!words.length)throw Error('Usage: node scripts/quote-advanced-art.mjs runner "world description"');
const prompt=words.join(' ');
const brief=interpretArt(prompt,mode);
const jobs=missingArtJobs(brief).map(job=>{
  const instruction=[job.task,job.role,job.subject,job.view+' view',prompt].join('. ');
  if(job.provider==='Cloudflare FLUX'){
    const request=prepareCloudflareRequest({...job,prompt:instruction});
    return {...job,width:request.diagnostic.width,height:request.diagnostic.height,
      estimatedUsd:request.estimate/1e6,reservationCeilingUsd:request.ceiling/1e6};
  }
  if(job.provider==='Gemini'){
    return {...job,model:PRICED_TEXT_MODEL,estimatedUsd:null,reservationCeilingUsd:geminiBudgetProfile(PRICED_TEXT_MODEL).ceiling/1e6};
  }
  return {...job,estimatedUsd:null,requiresProviderQuote:true};
});
console.log(JSON.stringify({prompt,mode,jobs,approvedUsd:0,spentUsd:0,
  estimatedTotalUsd:jobs.every(j=>Number.isFinite(j.estimatedUsd))?jobs.reduce((sum,j)=>sum+j.estimatedUsd,0):null},null,2));
