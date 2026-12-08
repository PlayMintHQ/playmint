// Separate a technically complete pack from the experimental art studies.
// A generation contract is not a human art-review certificate.
import {premiumCoreSlots,canReusePremiumPack} from '../visualQuality/coherence.js';
import {acceptedArtProvider} from './catalogQualification.js';
import {analyzeUniversalPrompt} from './universalPrompt.js';
import {contextualWorld} from '../visualQuality/contextualWorld.js';
import {qualityStyle} from '../visualQuality/worldQuality.js';
import {isSemanticDesign,preserveSemanticSubject} from './openPromptPolicy.js';
export const CONTEXT_ART_REV=1;
const norm=s=>String(s||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const actorSlots=['player','enemy','boss'];
export function contextualArtBrief(config,prompt=config.sourcePrompt){
 const p=analyzeUniversalPrompt(config,prompt),world=contextualWorld({...config,sourcePrompt:prompt}).world;
 const sahel=p.world==='sahel-village'||p.world==='savanna'||world==='sahel';
 const source=String(prompt||'').trim();
 const subject=source.slice(0,600);
 // Explicit cast requests always override defaults. Defaults here are fictional
 // design choices, not claims about the cultures named in the prompt.
 const genericHero=sahel?'a fictional local adventurer in practical woven clothing and leather travel gear, with West African-inspired textile details, no unrelated samurai or East Asian conical hat':'a hero belonging to this specific world, not a generic imported character';
 const genericEnemy=sahel?'a fictional hostile sand-and-stone creature with a clear quadruped silhouette, organic ochre and stone materials':'a hostile fictional creature native to this specific world';
 const genericBoss=sahel?'a larger armored stone-and-sand guardian of the same creature family':'a distinctive large guardian native to the same world';
 const plain=source.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const roles={samurai:'samurai|samourai|ninja',knight:'knight|chevalier',mage:'mage|wizard|magicien|sorcier',robot:'robots?|androi\\w*',astronaut:'astronaut\\w*|astronaute\\w*',pirate:'pirat\\w*',skeleton:'skeleton\\w*|squelette\\w*',zombie:'zombie\\w*',dragon:'dragon\\w*',lion:'lion\\w*',dinosaur:'dinosaur\\w*|dinosaure\\w*',goblin:'goblin\\w*|gobelin\\w*|orc\\w*',alien:'alien\\w*|extraterrestre\\w*',barbarian:'barbarian|barbare',warrior:'warrior|guerrier|guerriere'};
 const namesIn=text=>p.namedCast.filter(n=>new RegExp('\\b(?:'+roles[n]+')\\b').test(text));
 const heroPhrase=plain.match(/^(?:play as|joue en tant que|incarne|a|an|un|une|le|la)\s+([^,.!?]{1,60})/)?.[1]?.split(/\b(?:with|avec|fight|fights|combat|affronte|dans|in|through|traverse)\b/)[0]||'';
 const hero=namesIn(heroPhrase)[0];
 const enemyPhrase=plain.match(/\b(?:with|avec|against|contre|fight(?:s|ing)?|combat(?:s|tre)?|affront(?:e|er))\b(.{1,100})/)?.[1]||'';
 const enemy=namesIn(enemyPhrase).find(n=>n!==hero)||namesIn(plain.match(/(?:^|[,;])\s*(.{1,36})\s+(?:enemies|monsters|ennemis|monstres)\b/)?.[1]||'')[0];
 const boss=namesIn(plain.match(/\b(?:boss|final guardian|gardien final)\b(.{1,50})/)?.[1]||'')[0];
 const cast={
  player:hero?(p.regionalHero?'the requested African warrior, fictional West African-inspired practical armor and textiles, preserve the exact named appearance and equipment; no unrelated samurai':'the requested '+hero+' hero, preserve the exact named appearance and equipment'):genericHero,
  enemy:enemy?'the requested '+enemy+' enemy creature, do not substitute another species':genericEnemy,
  boss:boss?'the requested '+boss+' final boss':enemy?'a larger distinct guardian of the requested '+enemy+' enemy family':genericBoss
 };
 const subjects={};
 for(const [slot,desc] of Object.entries(cast))subjects[slot]=desc+'; world and requested roles: '+subject;
 if(sahel){
  subjects.background_far=(p.environmentInferred?'A ground-level fictional savanna landscape with acacia and baobab trees, ochre paths and layered nearby vegetation; sky at most upper third; ':'A ground-level West African Sahel-inspired fictional village with earthen homes, thatched roofs, baobab and acacia trees, pathways and layered nearby architecture; inhabited landscape fills most of the picture, sky at most upper third; ')+subject;
  subjects.floor='Continuous walkable ochre laterite soil cross-section with compressed earthen surface, layered clay and fine stones; '+subject;
  subjects.platform='A raised earthen or sandstone ledge of the same village material, clear walkable lip; '+subject;
  subjects.obstacle='One compact earthen rock or termite mound with a clear collision-readable silhouette; '+subject;
 }else{
  subjects.background_far='Immersive ground-level environment, recognizable landmarks close to the play area and layered natural depth, no excessive empty sky; '+subject;
 }
 if(config.gameType==='runner')subjects.player+='; readable species-appropriate running motion, preserving the requested body shape, outfit and equipment';
 if(config.gameType==='shooter')subjects.player+='; overhead combat character, equipment consistent with the requested world';
 return {revision:CONTEXT_ART_REV,prompt:norm(source),mode:config.gameType,world,cast,subjects,style:qualityStyle(p.family),family:p.family};
}
export function applyContextualArtBrief(design,config,prompt){
 const brief=contextualArtBrief(config,prompt);
 // Preserve specific entity descriptors extracted by the existing prompt designer.
 for(const [slot,subject] of Object.entries(brief.subjects)){
  if(isSemanticDesign(design))design.subjects[slot]=preserveSemanticSubject(design,slot,subject,slot==='background_far'?(config.gameType==='shooter'?'Directly overhead orthographic arena; preserve the requested setting, flat playable ground and no horizon':'Immersive, readable environment with layered natural depth'):slot==='player'&&config.gameType==='runner'?'Readable species-appropriate running motion; preserve the requested body shape, outfit and equipment':null);
  else if(slot==='obstacle'&&design.entities?.hazard)design.subjects[slot]=design.subjects[slot]+'; match this world';
  else design.subjects[slot]=subject;
 }
 design.styleGuide={...design.styleGuide,styleSummary:brief.style};
 if(brief.world==='sahel'&&!isSemanticDesign(design))design.styleGuide.colorPalette='warm ochre, laterite reds, straw gold, earthy browns and restrained acacia greens';
 return brief;
}
export function qualifiedStyleIssues(config,family=config.artFamily){
 const issues=[],meta=config?.assetMeta||{},d=meta.visualQuality?.direction;
 if(meta.styleStudy||meta.procedural)issues.push('experimental-art');
 if(d?.family!==family)issues.push('direction');
 const core=premiumCoreSlots(config.gameType);
 if(!core.length)issues.push('mode');
 if(!canReusePremiumPack({config,assetMeta:meta},family,config.gameType))issues.push('pack-contract');
 for(const slot of core){
  const m=meta.slots?.[slot],img=config.preloadedImages?.[slot];
  const medium=String(m?.medium||'');
  if(!img||!m||m.dropped||m.procedural||m.visualQuality?.status==='invalid'||m.groundSource==='procedural'||m.fallback==='procedural'||m.styleDerivation||/source-vector-redraw|atlas-composite|native-pixel/.test(medium)||!acceptedArtProvider(m)){
   issues.push(slot);continue;
  }
  if(actorSlots.includes(slot)&&(!m.frames||!m.motionVerified||(config.gameType!=='runner'&&!m.actionMotionVerified)))issues.push(slot+':motion');
 }
 const expected=contextualArtBrief(config,config.sourcePrompt);
 if(meta.contextArt?.revision!==CONTEXT_ART_REV||meta.contextArt.prompt!==expected.prompt||meta.contextArt.mode!==expected.mode||meta.contextArt.family!==family||meta.contextArt.world!==expected.world||JSON.stringify(meta.contextArt.cast)!==JSON.stringify(expected.cast))issues.push('context-brief');
 return [...new Set(issues)];
}
export function requireQualifiedStyle(config,family=config.artFamily){
 const issues=qualifiedStyleIssues(config,family);
 if(issues.length)throw Object.assign(Error('Artwork not qualified for '+family+': '+issues.join(', ')+'. Original game kept.'),{kind:'style-unavailable',missingSlots:issues});
 return config;
}
