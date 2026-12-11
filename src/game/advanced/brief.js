import {withoutGenreWords} from './creatorIntent.js';
import {regionalCities,regionalCityTerms} from './regionalCities.js';
import {sourceRequest,sourceSettings} from '../assetPipeline/unifiedSourceLibrary.js';
import {explicitActorSubjects} from '../assetPipeline/sourceActorLibrary.js';
import { catalogBossClause, planBoss } from '../bosses/profile.js';
import { actorTerms as actors } from './actorLibrary.js';
import { enemyTerms } from './enemyCatalog.js';
import { localRequests, normalize } from '../gameDirector.js';

// Role-bound library search. Unknown words remain missing work, including
// qualifiers of otherwise supported worlds. Never discard an explicit subject.
const worlds = {
  rooftop: /\b(?:cyberpunk\s+(?:rooftops?|roofs?)|toits?(?:-terrasses?)?\s+cyberpunk)\b/g,
  ...regionalCityTerms,
  space: /\b(?:space|outer space|espace|spatial\w*|cosmic|cosmique|orbital\w*|lunar|lunaire)\b/g,
  ice: /\b(?:ice|icy|arctic|glaciers?|glace|glaciaire|arctique|snow|neige|winter|hiver)\b/g,
  lava: /\b(?:volcanic|volcaniqu\w*|volcano(?:es)?|volcans?|lava|lave)\b/g,
  forest: /\b(?:forest[s]?|foret[s]?|woodland[s]?|wooded)\b/g
};
// A generic creature asks for an enemy role. Its species comes from the
// resolved setting, while explicitly named species keep priority.
const genericCreature = /\b(?:monsters?|monstres?|creatures?)\b/g;
const defaultFoes = {rooftop:'drone', sahel:'kilnbeast', japan:'skeleton', forest:'spider', space:'alien', ice:'spider', lava:'skeleton'};
const unknownEnemy = /\b(?:dragons?|robots?|zombies?|goblins?|wolf|wolves|loups?|slimes?)\b/;
const unknownPlace = /\b(?:castle|temple|pyramid|chateau|city|cities|ville|village|desert|ocean|underwater)\b/;
const unknownTerrain = /\b(?:bridge|cliff|pont|platform|ledge)\b/;
const rooftopActors = {
  ...actors,
  drone: /\bdrones?\b/g,
  tank: /\b(?:tanks?|chars?)\b/g
};
const objects = {
  gem: /\b(?:gems?|gemmes?|crystals?|cristaux|cristal)\b/g,
  coin: /\b(?:coins?|pieces?)\b/g
};
const modes = {
  platformer: {view:'side', layers:['background_far','background_mid','background_near'], terrain:['floor','platform']},
  runner: {view:'side', layers:['background_far','background_mid','background_near'], terrain:['floor','platform']},
  shooter: {view:'top', layers:['background_far'], terrain:['cover']}
};
// Only framing words and engine mechanics with their own parser are removable.
const grammar = /\b(?:a|an|the|of|and|in|on|with|as|at|through|my|create|make|game|worlds?|explores?|exploring|crosses|crossing|fights?|fighting|against|collects?|traverse|affronte|combattre|contre|ramasse|un|une|le|la|les|des|de|du|d|l|en|sur|dans|avec|et|au|aux|monde[s]?|jeu|hero|heroes|heros|player|joueur|enemies|enemy|ennemi[s]?|encounter|collect|collecter|ramasser|incarner|incarne|comme|collecting|play|jouer|action quest|shooter arena|runner|platformer|levels?|niveaux?|hearts?|coeurs?|finite|endless|fast|slow|rapide|lent|two|three|one|deux|trois|\d+)\b/g;
// A cast-led prompt leaves the venue to the director. Use only a compatible
// camera and retain every additional, unbound word for the generative route.
const castingWorlds={
  cyborg:['neoncity','rooftop'],robot:['neoncity','rooftop'],ninja:['neoncity','rooftop'],
  alien:['space','space'],astronaut:['space','space'],knight:['ruins','ruins'],
  skeleton:['ruins','ruins'],'skeletal-mage':['dungeon',null],'skeletal-rogue':['dungeon',null],
  spider:['forest','forest'],ranger:['forest','forest'],traveler:['sahel','sahel'],kilnbeast:['sahel','sahel'],
  drone:[null,'rooftop'],tank:[null,'rooftop']
};
const conflictWords=/\b(?:wars?|battles?|invasions?|uprisings?|guerres?|batailles?|soulevements?)\b/g;
const night=/\b(?:night|nighttime|nuit|nocturne)\b/g;
function settingForCast(text,mode){
  const names=extract(text,rooftopActors);
  if(!names.length)return null;
  let remainder=text;
  for(const pattern of [...Object.values(rooftopActors),...Object.values(objects),night,grammar,conflictWords,genericCreature])
    remainder=remainder.replace(pattern,' ');
  if(/[\p{L}\p{N}]/u.test(remainder))return null;
  const settings=new Set(names.map(name=>castingWorlds[name]?.[mode==='shooter'?1:0]));
  return settings.size===1?[...settings][0]:null;
}
function extract(text, terms) {
  return Object.entries(terms).filter(([,pattern]) => text.search(pattern) >= 0).map(([key]) => key);
}
// Remove complete speech frames only. Subjects, negations and modifiers still
// have to bind to a role or remain on the missing-art route.
const requestFrame=/\b(?:i(?: would|['’]d) like(?: to)?|i want(?: to)?|let me|je (?:voudrais|veux|souhaite)|j['’]aimerais|(?:can|could) you|s['’]il (?:te|vous) plait|please)\b/g;
const narrator=/\b(?:j['’](?=incarne)|i (?=(?:play|fight|face|control)\b)|je (?=(?:joue|combats|controle)\b))/g;
const opponentCue=/\b(?:against|facing|face(?:s)?(?: a)?|fighting|fights?|contre|affront(?:e|er|ant)|combattre)\s+(?:(?:the|a|an|other|les|des|un|une|d.autres)\s+)?/g;
const artMechanics=new Set(['enemyAttacks','enemyCount','enemyHearts','playerHearts','levels','boss',
  'finiteRunner','heartPickups','shieldPickups','weaponBoost','scoreBonus']);
function artDescription(text) {
  let art=withoutGenreWords(text).replace(requestFrame,' ').replace(narrator,' ');
  // The director independently validates mode support and bounds. Remove its
  // exact evidence, leaving adjacent visual requests available to the catalog.
  art=art.replace(/\b(?:before (?:the |a )?(?:final )?boss|avant (?:(?:l.)?affrontement (?:du |avec le )?|le |un )?boss(?: final)?)\b/g,' ');
  for(const request of localRequests(text)){
    if(!artMechanics.has(request.kind))continue;
    const named=Object.values(rooftopActors).flatMap(pattern=>request.evidence.match(pattern) || []);
    art=art.replace(request.evidence,' '+named.join(' ')+' ');
  }
  return art;
}
function explicitOpponents(text,terms) {
  const found=new Set();
  for(const cue of text.matchAll(opponentCue)){
    const target=text.slice(cue.index+cue[0].length);
    for(const [id,pattern] of Object.entries(terms)){
      if(target.search(pattern)===0)found.add(id);
    }
  }
  return found;
}
export function interpretArt(prompt, mode) {
  if (!Object.hasOwn(modes, mode)) throw Error('Select a playable mode.');
  const text = normalize(prompt);
  const boss = catalogBossClause(text);
  const castText = boss ? text.replace(boss.evidence,' ') : text;
  const source=sourceRequest(artDescription(castText));
  const environments=[...source.settings,...extract(source.remainder,worlds)];
  const items=extract(castText,objects);
  const explicit=explicitActorSubjects(castText,mode);
  const inferredWorld=environments.length===0?settingForCast(source.remainder,mode):null;
  const world = environments.length === 1 ? environments[0] : inferredWorld;
  const actorTerms = world === 'rooftop' ? rooftopActors : actors;
  const compound=/\b(?:skeletal (mage|rogue)s?|skeleton (mage|rogue)s?|mages? squelettes?|voleurs? squelettes?)\b/g;
  const cast=extract(castText,actorTerms).filter(id=>id!=='skeleton'||castText.replace(compound,' ').search(actorTerms.skeleton)>=0);
  const format=modes[mode];
  const hero = cast.filter(x => ['astronaut','knight','ranger','traveler'].includes(x));
  const creatures = cast.filter(x => Object.hasOwn(enemyTerms,x) || x==='drone' || x==='tank');
  const conflict=cast.length>0 && castText.search(conflictWords)>=0;
  const cyborgFactions=conflict && cast.length===1 && cast[0]==='cyborg' &&
    !/\b(?:enemy|enemies|against|contre|with|avec|ennemis?|as|comme|incarn(?:e|er))\b/.test(castText);
  const missing = [];
  if(source.scenery.length && format.view!=='side')missing.push({role:'scenery',subject:'pine trees from above'});
  if(source.exitConflict || source.exit && mode!=='platformer')missing.push({role:'exit',subject:'requested exit for '+mode});
  if(source.conflict || source.terrain && (format.view==='top' || world==='rooftop'))
    missing.push({role:'terrain',subject:'incompatible terrain request for this view'});
  if(sourceSettings[world] && !sourceSettings[world].modes.includes(mode))
    missing.push({role:'environment',subject:sourceSettings[world].label+' in '+format.view+' view'});
  if (world==='rooftop' && format.view!=='top') missing.push({role:'environment',subject:'cyberpunk rooftop in side view'});
  if (environments.length>1) missing.push({role:'environment',subject:environments.join(' + ')});
  const playerCue=/\b(?:play as|jouer|hero|heros|player|joueur)\s+(?:(?:an?|un|une)\s+)?([a-z]+)/.exec(text)?.[1];
  const beforeHero=/\b([a-z]+)\s+(?:hero|heros|player|joueur)\b/.exec(text)?.[1];
  const roleWords=[playerCue,beforeHero].filter(Boolean).join(' ');
  const castAs=Object.entries(actorTerms).find(([,pattern])=>
    new RegExp('\\b(?:play as|jouer comme|incarner|incarne) (?:a |an |un |une |le |la )?(?:'+pattern.source+')').test(castText))?.[0];
  // A singular protagonist followed by their location or action can use any
  // registered sheet, including compound names from the animation library.
  const lead=/^\s*(?:an?|un|une)\s+(.+?)\s+(?:in|dans|with|avec|against|contre|explores?|traverse|crosses|fights?|affronte)\b/.exec(castText);
  const leadActor=lead && Object.entries(actorTerms).find(([,pattern])=>new RegExp('^(?:'+pattern.source+')$').test(lead[1]))?.[0];
  const controlled=castAs || leadActor || (Object.hasOwn(actorTerms,explicit.player)?explicit.player:null) || extract(roleWords,actorTerms)[0] || (roleWords.search(genericCreature)>=0 ? defaultFoes[world] : null);
  const opponentName=/\b(?:enemy|enemies|ennemi[s]?)\s+([a-z]+)|\b([a-z]+)\s+(?:enemy|enemies|ennemi[s]?)\b/.exec(text);
  const namedOpponent=opponentName && extract(opponentName[1]||opponentName[2],actorTerms)[0];
  if(namedOpponent && hero.includes(namedOpponent)) missing.push({role:'enemy',subject:namedOpponent});
  const opponents=explicitOpponents(castText,actorTerms);
  const rivals=creatures.filter(c=>c!==controlled || opponents.has(c));
  const defaultPlayer={ruins:format.view==='top'?'ranger':'knight',dungeon:'knight',neoncity:'robot',frostwood:'knight',rooftop:'robot',forest:format.view==='top'?'ranger':'knight'};
  const player=controlled || hero[0] || (cyborgFactions?'cyborg':null) || regionalCities[world]?.player || sourceSettings[world]?.player || defaultPlayer[world] || 'astronaut';
  if(hero.length>1 || (controlled && hero.some(h=>h!==controlled)) || (player==='knight'&&format.view==='top') || (player==='ranger'&&format.view==='side')) missing.push({role:'player',subject:hero.join(' + ')||player});
  if (rivals.length > 1) missing.push({role:'enemy',subject:rivals.join(' + ')});
  if (items.length > 1) missing.push({role:'collectible',subject:items.join(' + ')});
  if (boss) {
    const verified=planBoss({gameType:mode,themeKey:world,sourcePrompt:text,progression:{levels:3}})?.verified;
    if (verified?.id!==boss.id) missing.push({role:'boss',subject:boss.label});
  }
  let rest = conflict ? source.remainder.replace(conflictWords,' ') : source.remainder;
  rest=rest.replace(opponentCue,' ');
  for (const pattern of [...Object.values(worlds),...Object.values(actorTerms),...Object.values(objects),genericCreature,night]) {
    rest=rest.replace(pattern,' ');
  }
  // Keep the relationship between an unknown qualifier and its noun.
  // Separate clauses can request a missing location and a missing opponent.
  const unknown=rest.split(/\b(?:with|and|avec|et|encounter)\b|[,;]/)
    .map(clause=>(clause.replace(grammar,' ').match(/[\p{L}\p{N}]+/gu)||[]).join(' ')).filter(Boolean);
  for (const subject of new Set(unknown)) {
    const role=unknownPlace.test(subject)?'environment':unknownEnemy.test(subject)?'enemy'
      :unknownTerrain.test(subject)?'terrain':'art-direction';
    missing.push({role,subject});
  }
  if (!world && !environments.length && !missing.some(m=>m.role==='environment')) {
    const direction=missing.find(m=>m.role==='art-direction');
    if(direction)direction.role='environment';
    else missing.unshift({role:'environment',subject:'unspecified'});
  }
  const genericFoe=text.search(genericCreature)>=0 && defaultFoes[world];
  const enemy=rivals[0] || (cyborgFactions?'cyborg':null) || genericFoe || regionalCities[world]?.enemy || sourceSettings[world]?.enemy || defaultFoes[world];
  if(format.view==='top' && [player,enemy].some(id=>id==='skeletal-mage'||id==='skeletal-rogue'))
    missing.push({role:'actor',subject:'skeletal mage and rogue are available in side view'});
  return {version:1, prompt, mode, view:format.view, environment:world, player, enemy,
    namedCast:{player:!!(controlled || hero[0] || cyborgFactions),enemy:!!(rivals[0] || cyborgFactions)},
    ...(source.scenery.length?{scenery:source.scenery}:{}),...(source.exit?{exit:source.exit}:{}),
    terrain:format.terrain,...(source.terrain?{terrainOverride:source.terrain}:{}), layers:format.layers, obstacle:mode==='runner'?enemy:world+'-obstacle',
    collectible:items[0] || 'coin', animations:['idle','run','walk','attack','jump','hurt'],
    atmosphere:text.search(night)>=0?'night':'ambient', missing};
}

// Provider choice is server-owned. Library consumers can report unresolved roles offline.
export function missingArtJobs(brief) {
  return brief.missing.map(({role,subject})=>({role,subject,mode:brief.mode,view:brief.view,authorization:'required'}));
}
