// Calculate prospective holds locally. This command never reads credentials or invokes a provider.
import process from 'node:process';
import {interpretArt} from '../src/game/advanced/brief.js';
import {candidateSlots} from '../src/game/advanced/libraryCandidates.js';
import {slotContract} from '../src/game/advanced/artContract.js';
import {providerRoutes,providerBackend} from '../server/artProviders.js';

const [mode,...words]=process.argv.slice(2);
if(!words.length)throw Error('Usage: node scripts/quote-advanced-art.mjs platformer "world description"');
const prompt=words.join(' '),brief=interpretArt(prompt,mode),slots=candidateSlots(brief);
const missing=Object.entries(slots).filter(([,id])=>!id).map(([slot])=>slot);
const settings={gemma:{},flux:{reuseTerms:'quote only'},gemini:{reuseTerms:'quote only'}};
const pricing=providerBackend({},settings);
const usd=(provider,operation,spec)=>pricing.ceiling(provider,operation,spec)/1e6;
const needsPlan=missing.length>0 || brief.missing.length>0;
const routes=missing.map(slot=>{
  const job={mode,slot,subject:prompt,style:'pixel art',body:'other'},spec=slotContract(slot,mode);
  return {slot,alternatives:providerRoutes(settings,job,spec).map(({steps:[generator,review]})=>({
    generator,review,benefit:'Generate and visually check '+slot,reservationCeilingUsd:usd(generator,'image',spec)+usd(review,'review')
  }))};
});
console.log(JSON.stringify({prompt,mode,librarySlots:slots,unresolved:brief.missing,provisionalRoutes:routes,
  interpretation:needsPlan?{provider:'gemma',benefit:'Search and compose the missing roles in context',reservationCeilingUsd:usd('gemma','plan')}:null,
  notes:['The semantic plan can reuse components, add replacements or reject incompatible requests.',
    'PixelLab requires a verified monetary ceiling covering skeleton estimation and animation. It is not priced here.'],
  spentUsd:0},null,2));
