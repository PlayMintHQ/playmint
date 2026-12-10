import { actorTerms, actorSheetId, sceneWorld } from './actorLibrary.js';

const roles={
  player:/\b(?:heroes|hero|heroine|heros|protagonist|protagoniste|avatar|main character|personnage(?: principal)?|perso|player|joueur|joueuse)\b/g,
  enemy:/\b(?:enemies|enemy|foes?|opponents?|adversaires?|ennemis?|ennemies?|rivals?)\b/g,
};
const playerActions=/\b(?:play as|play|control|pilot|embody|incarner|incarne|jouer|joue|controler|piloter|diriger|interpreter)\b/g;
const enemyActions=/\b(?:face|fight|affronter|combattre)\b/g;
const extraActors={drone:/\bdrones?\b/g,tank:/\b(?:tanks?|chars?)\b/g};
const vocabulary={...actorTerms,...extraActors};
// These words connect a role to an entity. Never discard unknown visual or
// gameplay qualifiers ("flying", "except", "invisible", etc.).
const connectors=new Set((
  'a an the my your our me i we you this in for from of into to as with like instead rather than be is are would could can want wish prefer should become have use using put change switch swap replace turn transform make please let give set get take role main playable controlled new now current original '+
  'un une le la les des du de d mon ma mes notre ce cet cette je j tu il ils que qu qui comme pour en dans par avec a et au aux lieu place voudrais veux aimerais prefere prefererais souhaiterais puisse soit soient devient devienne deviennent avoir etre faire utiliser utilise mets mettre prends prendre change changer transforme transformer remplace remplacer incarner bien stp svp actuel actuelle'
).split(/\s+/));
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,' ').replace(/[^a-z0-9\s-]/g,' ').replace(/-/g,' ').replace(/\s+/g,' ').trim();
const matches=(text,table)=>Object.entries(table).flatMap(([id,pattern])=>
  Array.from(text.matchAll(pattern),match=>({id,start:match.index,end:match.index+match[0].length}))).sort((a,b)=>a.start-b.start);
const same=xs=>[...new Set(xs)];
function sourceRole(config,species){
  const brief=config.assetMeta?.advancedWorld?.brief;
  const roles=[];
  if((config.quickPlayer || brief?.player)===species)roles.push('player');
  if((config.quickEnemy || brief?.enemy)===species)roles.push('enemy');
  return roles.length===1 ? roles[0] : null;
}

// Order-independent role/entity binding, with the original cast available for
// "replace the traveler with a knight". One recognized noun cannot consume the
// remainder of a request or select another world.
export function readCastInstruction(instruction,config){
  const text=normalize(instruction);
  const mentions=matches(text,vocabulary);
  const entities=mentions.filter(m=>!mentions.some(long=>long!==m && long.start<=m.start && long.end>=m.end && (long.start<m.start || long.end>m.end)));
  if(!entities.length || /\b(?:boss|world|monde|no|not|never|without|ne|pas|sans|sauf|except|instead of all)\b/.test(text))return null;
  const labels=matches(text,roles);
  const verbs=matches(text,{player:playerActions,enemy:enemyActions});
  const targets=same([...labels,...verbs].map(x=>x.id));
  const mask=Array.from(text);
  for(const {start,end} of [...entities,...labels,...verbs])mask.fill(' ',start,end);
  const extra=mask.join('').trim().split(/\s+/).filter(word=>word && !connectors.has(word));
  let role=targets[0],entry=entities[0];
  if(targets.length>1)return null;
  if(entities.length===2){
    const between=text.slice(entities[0].end,entities[1].start);
    const reverse=/\b(?:instead of|rather than|a la place|au lieu)\b/.test(between);
    if(!reverse && !/\b(?:with|to|par|en|into|for)\b/.test(between))return null;
    const source=entities[reverse?1:0];
    entry=entities[reverse?0:1];
    role=role || sourceRole(config,source.id);
    const current=role==='player'?config.quickPlayer:config.quickEnemy;
    const known=current || config.assetMeta?.advancedWorld?.brief?.[role];
    if(known && known!==source.id)return {error:'The current '+role+' is '+known+'.'};
  } else if(entities.length!==1)return null;
  if(!role)return null;
  const id=actorSheetId(entry.id,config.gameType==='shooter'?'top':'side',sceneWorld(config),role);
  if(!id)return {error:'The library needs '+(config.gameType==='shooter'?'overhead':'side-view')+' artwork for '+entry.id+' in this world.'};
  if(extra.length){
    const command='Replace the '+(role==='player'?'player':'enemies')+' with '+entry.id;
    return {unrecognized:true,error:'The library can use '+entry.id+' for this role. It could not apply “'+extra.join(' ')+'”.',
      suggestions:[command]};
  }
  return {[role]:entry.id};
}
