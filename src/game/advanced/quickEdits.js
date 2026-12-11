import {healthPreset} from '../progression.js';
import {paintedFamily} from './artFamilyStyles.js';
import {exitDesignFor,exitDesigns} from './exitDesigns.js';
import {availableWorlds} from './creatorIntent.js';
import { actorSheetId } from './actorLibrary.js';
import { readCastInstruction } from './castIntent.js';
import { findEnemy, enemyTerms } from './enemyCatalog.js';
import { catalogBossClause,planBoss } from '../bosses/profile.js';
import { compileDirector,localRequests } from '../gameDirector.js';
import { NUMBER_SOURCE,numberFromText } from '../promptLanguage.js';
import { MECHANICS_TUNING_TABLE } from '../promptUtils.js';
import { EDITABLE_FIELDS } from '../editorFields.js';
import { interpretArt } from './brief.js';
import {bossUpgradeRequest} from './bossRecoveryContract.js';

// Closed phrases make edits atomic: an unknown qualifier cannot silently disappear.
const normal = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/œ/g,'oe').replace(/[’]/g,"'").trim().replace(/[.!?]+$/,'').replace(/^(?:(?:please|can you|could you|i want(?: you to)?|j'aimerais(?: que)?|je (?:veux|voudrais)(?: que)?|s'il te plait|peux[- ]tu|pourrais[- ]tu)[ ,]+)+/,'').trim();
const worlds = {
  'fire':'Volcanic world','lava':'Volcanic world','volcanique':'Volcanic world','feu':'Volcanic world',
  forest:'Forest',foret:'Forest',space:'Space',spatial:'Space',ice:'Glacier',glace:'Glacier',
  'african city':'African city','ville africaine':'African city','cyberpunk rooftop':'Cyberpunk rooftop'
};
const speeds = {shooter:['shooterMoveSpeed',260,100,500],platformer:['actionWalkSpeed',420,200,600],runner:['runSpeed',350,150,800]};

function artOrSpeed(config, instruction, geminiOnly=false) {
  const text=normal(instruction);
  if (/^(?:(?:make|turn|set) (?:it |the game )?(?:to )?|(?:mets?|passe|mettre) (?:le jeu )?(?:a |en |de )?(?:la |le )?)?(night(?:time)?|nuit|jour|day(?:time)?)$/.test(text))
    return {changes:{quickLighting:/night|nuit/.test(text)?'night':'day'}};
  if (config.gameType==='platformer') {
    const ranged=/^(enable|disable|add|remove|active|desactive|ajoute|retire) (?:les |le |des |the )?(?:projectiles?|tir a distance|ranged attack)$/.exec(text);
    if (ranged) return {changes:{actionProjectileEnabled:!['disable','remove','desactive','retire'].includes(ranged[1])}};
  }
  const speed=/^(?:(?:make (?:the |my )?(?:player |hero |game )?(?:move )?)|(?:rends? |rendre )?(?:le |mon )?(?:joueur |heros |personnage )?(?:plus )?)?(faster|slower|rapide|lent)$/.exec(text);
  if (speed && Object.hasOwn(speeds,config.gameType)) {
    const [field,base,min,max]=speeds[config.gameType];
    const current=config[field]??base;
    const value=Math.min(max,Math.max(min,Math.round(current*(/faster|rapide/.test(speed[1])?1.3:.7))));
    return current===value?{error:'This speed limit has already been reached.'}:{changes:{[field]:value}};
  }
  if(geminiOnly)return null;
  const enemy=/^(?:(?:replace|change|swap) (?:the )?enem(?:y|ies) (?:with|to|for)|(?:remplace[rz]?|change[rz]?) (?:les )?ennemis (?:par|en)) (?:des |les |some )?(.+)$/.exec(text);
  if (enemy) {
    const species=findEnemy(enemy[1].trim());
    return species ? {enemy:species} : {unrecognized:true,error:'The library has no matching enemy for “'+enemy[1]+'” in this view.'};
  }
  const world=/^(?:(?:change|turn|transform) (?:this|it|the world) (?:into|to) (?:a |an )?|(?:change[rz]?|transforme[rz]?|passe[rz]?) (?:le |ce )?(?:monde |jeu )?(?:en |dans )?(?:un monde |un |une )?(?:de )?)(.+?)(?: world)?$/.exec(text);
  if (world && Object.hasOwn(worlds,world[1])) return {world:worlds[world[1]]};
  // Keep the whole subject when the user describes a world and its cast.
  const subject=(world?.[1] || text).replace(/\bfire world\b/,'volcanic world');
  if (Object.hasOwn(speeds,config.gameType)) {
    const brief=interpretArt(subject,config.gameType);
    if (brief.environment && !brief.missing.length) {
      const plan=compileDirector(subject,config.gameType);
      if(plan.unsupported.length)return {error:plan.unsupported.join(', ')+'.'};
      return {world:subject, changes:{...plan.changes,...(brief.atmosphere==='night'?{quickLighting:'night'}:{})}, explicitCast:Object.values(enemyTerms).some(term=>subject.search(term)>=0) || /\b(?:drones?|tanks?|monsters?|monstres?)\b/.test(subject)};
    }
    if (world && /\b(?:world|monde|biome|into)\b/.test(text)) return {error:'Available worlds include forest, space, glacier, volcanic and African city. Use a matching cast from the library.'};
  }
  return null;
}

const restartFields=new Set(['levelCount','bossEnabled','quickBoss','runnerFormat','heartPickups','shieldPickups','weaponBoost','scoreBonus','worldWidth','difficulty','shooterManualAim']);
const modeFields={
  platformer:{speed:'actionWalkSpeed',jump:'actionJumpHeight',gravity:'actionGravity',enemies:'actionEnemyCount'},
  runner:{speed:'runSpeed',jump:'jumpForce',gravity:'gravity',delay:'obstacleDelay'},
  shooter:{speed:'shooterMoveSpeed',fire:'shooterFireRate',range:'shooterFireRange',shot:'shooterProjectileSpeed',foe:'shooterEnemySpeed',waves:'shooterWaveCount',enemies:'shooterEnemiesPerWave'}
};
const settings={
  speed:'(?:player speed|move speed|walk speed|walking speed|run speed|vitesse (?:de marche|du joueur)|vitesse)',
  jump:'(?:jump height|jump force|jump impulse|hauteur (?:de |du )?saut|saut)',
  gravity:'(?:gravity|gravite)',delay:'(?:obstacle delay|delai des obstacles)',
  fire:'(?:fire rate|shot interval|intervalle de tir)',range:'(?:fire range|portee de tir)',
  shot:'(?:projectile speed|vitesse des projectiles)',foe:'(?:enemy speed|vitesse des ennemis)',
  waves:'(?:waves|wave count|vagues)',enemies:'(?:enemies per wave|ennemis par vague|enemy count|nombre d.ennemis)',
  difficulty:'(?:overall difficulty|difficulty|difficulte)',
  coinValue:'(?:coin value|(?:each|every|a) coin|(?:valeur des|chaque) piece[s]?)',
  worldWidth:'(?:level length|length of (?:the |my )?level|longueur (?:des niveaux|du niveau))',
  playerHearts:'(?:player health|player hearts|hero health|vie du joueur|points de vie du joueur)',
  enemyHearts:'(?:enemy health|enemy hearts|vie des ennemis|points de vie des ennemis)',
  shooterHazardCount:'(?:hazard count|number of hazard pools|nombre de bassins)',
};
const commonFields=new Set(['coinValue','difficulty']);
const modeExtras={platformer:['worldWidth','playerHearts','enemyHearts'],shooter:['shooterHazardCount','playerHearts']};
const settingPatterns=Object.entries(settings).map(([type,pattern])=>[type,new RegExp('\\b'+pattern+'\\b')]);
const note=subject=>({unrecognized:true,error:'PlayMint could not match the whole edit “'+subject+'” to the art and controls of this game. Your game and description are kept.'});

// Bind a quantity to a capability of the selected mode. Both word orders work,
// and every remaining word must express assignment, units or polite framing.
const quantityWords=new Set(('the a an my your this game should be is are of to at on for and i d like want would could can you please put make give set change use have has equal exactly worth each per points point units px ms pixels '+
  'le la l les des de du un une mon ma ce jeu je j aimerais souhaite voudrais veux tu peux vous que soit sois soit a sur pour en regle regler fixe fixer mets mettre vaut vaille valent valoir donne donner points point pixels exactement').split(/\s+/));
function readQuantity(config,text,source){
  const values=[...text.matchAll(new RegExp('\\b('+NUMBER_SOURCE+')\\b','g'))];
  if(values.length!==1)return null;
  const quantity=values[0];
  if(/[-−%/]/.test(text.replace(quantity[0],'').replace(/px\/s/gi,'px')))return null;
  const options=settingPatterns.map(([type,pattern])=>[type,pattern.exec(text)]).filter(([,m])=>m)
    .sort((a,b)=>b[1][0].length-a[1][0].length);
  if(!options.length)return null;
  const [type,mention]=options[0];
  const other=text.slice(0,mention.index)+' '+text.slice(mention.index+mention[0].length);
  const rest=other.replace(quantity[0],' ').replace(/px\/s/g,'px').replace(/[’'=:?,]/g,' ').trim();
  if(rest && rest.split(/\s+/).some(word=>!quantityWords.has(word)))return null;
  const key=modeFields[config.gameType]?.[type] || (commonFields.has(type) || modeExtras[config.gameType]?.includes(type)?type:null);
  if(!key)return note(source);
  const spec=EDITABLE_FIELDS[key],value=numberFromText(quantity[0]);
  if(value<spec.min || value>spec.max || spec.int && !Number.isInteger(value))
    return {error:mention[0]+' supports '+(spec.int?'whole numbers from ':'')+spec.min+'–'+spec.max+'.'};
  return {changes:{[key]:value}};
}

function parsePart(config, phrase, geminiOnly=false) {
  const text=normal(phrase);
  const rename=/^(?:rename (?:the game )?(?:to )?|renomme (?:le jeu )?(?:en )?)(.+)$/i.exec(phrase.trim());
  if (rename) return rename[1].trim().length<=60 ? {changes:{gameName:rename[1].trim()}} : {error:'Use a title of 60 characters or fewer.'};
  if(!geminiOnly){
    const exit=/^(?:change|replace|swap|remplace[rz]?|changez?) (?:the |my |la |le )?(?:exit(?: door| gate)?|porte de sortie|sortie|portail de sortie) (?:with|to|for|par|en) (?:a |an |the |un |une |le |la )?(.+)$/.exec(text);
    if(exit && config.gameType==='platformer' && config.visualProfile==='advanced'){
      const id=exitDesignFor(exit[1]);
      return id ? {changes:{quickExit:id}} : note(phrase);
    }
    const cast=readCastInstruction(text,config);
    if(cast)return cast;
    const role=/^(?:replace|change|swap|remplace|changez?) (?:the |my |mon |le |la |les )?(player|hero|joueur|heros|personnage|coins|gems|pieces|gemmes|collectibles|objets) (?:with|to|for|par|en) (?:a |an |un |une |des |les )?(.+)$/.exec(text);
    if(role){
      const player=/^(?:player|hero|joueur|heros|personnage)$/.test(role[1]);
      if(player)return {error:'Missing compatible player artwork: '+role[2]+'.'};
      return {role:'collectible',subject:role[2]};
    }
    const named=catalogBossClause(text.replace(/^(?:(?:change|replace|set) (?:the )?boss (?:to|with)|(?:remplace|change) le boss (?:par|en)) /,'final boss: '));
    if(named && /^(?:(?:change|replace|set|remplace) .+|(?:final boss|boss)\b.*)$/.test(text)) {
      const cleaned=text.replace(/^(?:(?:change|replace|set) (?:the )?boss (?:to|with)|(?:remplace|change) le boss (?:par|en)) /,'final boss: ');
      if(cleaned===named.evidence) return {changes:{quickBoss:named.label,bossEnabled:true}};
    }
  }
  const normalized=text
    .replace(/^(?:mets?|mettre|ajoute|ajouter) (?:moi )?(?:des |les )?(.+) (?:comme|a la place des) ennemis$/,'remplace les ennemis par $1')
    .replace(/^(?:les ennemis (?:soient|deviennent)|(?:je veux )?affronter) (?:des |les )?(.+)$/,'remplace les ennemis par $1')
    .replace(/^(?:make (?:the )?enemies (?:into )?|use (.+) as enemies$)/,(_,species)=>species?'replace enemies with '+species:'replace enemies with ')
    .replace(/^(?:le personnage|le joueur|mon personnage) (?:aille|va|se deplace|court) plus (vite|lentement)$/,'rends le joueur plus $1')
    .replace(/plus vite$/,'plus rapide').replace(/plus lentement$/,'plus lent')
    .replace(/^(?:switch to|passer a|passe a) (?:la |le )?(nuit|jour|night|day)$/,'$1');
  const daylight=/^(?:(?:qu.il )?(?:fasse|fait) |(?:passe[rz]?|change[rz]?) (?:en |la |le )?|(?:set|switch) (?:it |lighting )?(?:to )?)?(?:mode )?(nuit|jour|daylight|nighttime)$/.exec(normalized);
  if(daylight)return {changes:{quickLighting:/nuit|nighttime/.test(daylight[1])?'night':'day'}};
  const travel=/^(?:jouer|emmene.moi|transporte.moi|play|take me) (?:dans |en |in |to )(?:un |une |la |le |l'|a |an |the )?(.+)$/.exec(normalized);
  const first=artOrSpeed(config,travel?.[1] || normalized,geminiOnly);
  if (first && !first.error) return first;

  const numeric=readQuantity(config,text,phrase);
  if(numeric)return numeric;
  if (/^(?:jump higher|higher jump|(?:make (?:the |my )?(?:player |hero )?jump higher)|(?:saute[rz]?|sauter) plus haut|augmente (?:la hauteur (?:du |de )?)?du saut)$/.test(text)) {
    const field=modeFields[config.gameType]?.jump;
    return field ? {changes:{[field]:Math.min(EDITABLE_FIELDS[field].max,Math.round((config[field] || 600)*1.25))}} : note(phrase);
  }
  const count=/^(?:(?:add|give me) )?(more|fewer|less|plus d'|moins d')\s*(enemies|ennemis|obstacles)$/.exec(text);
  if(count){
    const more=/more|plus/.test(count[1]);
    if(config.gameType==='runner' && count[2]==='obstacles')return {changes:{obstacleDelay:Math.max(400,Math.min(3000,Math.round((config.obstacleDelay || 1200)*(more ? 0.8 : 1.25))))}};
    const field=modeFields[config.gameType]?.enemies;
    if(field && count[2]!=='obstacles')return {changes:{[field]:Math.max(EDITABLE_FIELDS[field].min,Math.min(20,(config[field] ?? 4)+(more?2:-2)))}};
    return note(phrase);
  }
  const toggle=/^(?:(?:enable|activate|turn on|active|ajoute)|(?:disable|deactivate|turn off|desactive|retire)) (?:the |les |le |la )?(enemy attacks|attaques (?:des )?ennemis|aim assist|visee automatique|manual aim|visee manuelle)$/.exec(text);
  if (toggle) {
    const on=/^(?:enable|activate|turn on|active|ajoute)\b/.test(text);
    if (/enemy|ennemis/.test(toggle[1]) && config.gameType!=='runner') return {changes:{enemyAttacks:on}};
    if(config.gameType==='shooter' && !/enemy|ennemis/.test(toggle[1])) return {changes:{shooterManualAim:/assist|automatique/.test(toggle[1])?!on:on}};
    return note(phrase);
  }
  const actor=/^(?:add|ajoute|ajouter|use|utilise|mets) (?:some |des |les )?(.+)$/.exec(text);
  if(!geminiOnly && actor && findEnemy(actor[1]))return {enemy:findEnemy(actor[1])};
  if(config.gameType==='shooter') {
    const hazard=/^(?:add|put|ajoute|mets|remove|retire) (?:des |les |the |some )?(?:(lava|acid|water|fire|pit) (?:pools?|pits?)|(?:bassins?|flaques?) (?:de |d')?(lave|acide|eau|feu)|hazards?|dangers?)$/.exec(text);
    if(hazard){
      const kind=hazard[1]||({lave:'lava',acide:'acid',eau:'water',feu:'fire'})[hazard[2]];
      if (/^(?:remove|retire)/.test(text))return {changes:{shooterHazard:'none',shooterHazardCount:0}};
      if(kind)return {changes:{shooterHazard:kind,shooterHazardCount:config.shooterHazardCount || 3}};
    }
  }
  const presetName=text.replace(/^(?:make (?:it|the game) |rends le jeu )/,'');
  if(Object.hasOwn(MECHANICS_TUNING_TABLE,presetName)){
    const allowed=new Set([...Object.values(modeFields[config.gameType] || {}),'difficulty',...(config.gameType==='platformer'?['worldWidth','actionProjectileEnabled']:[])]);
    const changes=Object.fromEntries(Object.entries(MECHANICS_TUNING_TABLE[presetName]).filter(([k])=>allowed.has(k)).map(([k,v])=>[k,Math.max(EDITABLE_FIELDS[k].min,Math.min(EDITABLE_FIELDS[k].max,v))]));
    if(Object.keys(changes).length)return {changes};
  }
  const directed=text.replace(/^(?:give me|give the player|set|add|donne[- ]moi|donne au joueur|mets?|ajoute|passer a|passe a) (?:les |des )?/,'');
  const plan=compileDirector(directed,config.gameType);
  // Only succeed when the director accounted for the complete clause.
  const rest=localRequests(directed).reduce((s,r)=>s.replace(r.evidence,''),directed);
  if(!rest.replace(/[ ,;:.!?]/g,'').trim() || /^(?:sans boss|pas de boss|without a boss|no boss|sans ennemis|aucun ennemi|without enemies)$/.test(directed)){
    if(plan.unsupported.length)return {error:plan.unsupported.join(', ')+'.'};
    if(Object.keys(plan.changes).length)return {changes:plan.changes};
  }
  return first || note(phrase);
}

function editParts(config,instruction){
  const whole=artOrSpeed(config,instruction);
  const rename=/^(?:rename|renomme)\b/i.test(instruction.trim());
  return whole?.world || rename ? [instruction] : instruction.split(/\s*(?:[,;\n]+|\b(?:and then|and|et puis|puis|et|also)\b)\s*/i).filter(Boolean);
}
export function previewQuickEdit(config, instruction) {
  const parts=editParts(config,instruction);
  if (!parts.length) return note(instruction);
  const changes={};
  let world, explicitCast, enemy, player;
  const roles={};
  for (const part of parts) {
    const step=parsePart({...config,...changes},part);
    if(step.error){
      const suggestions=[...(step.suggestions || []),...parts.filter(p=>p!==part && !parsePart(config,p).error)].slice(0,3);
      return {...step,suggestions};
    }
    if((world && step.world && world!==step.world) || (enemy && step.enemy && enemy!==step.enemy))
      return {error:'Choose one world and one enemy type for this edit.'};
    for(const [key,value] of Object.entries(step.changes || {})) {
      if(Object.hasOwn(changes,key) && changes[key]!==value) return {error:'Two different values were requested for '+key+'.'};
      changes[key]=value;
    }
    if(step.world){world=step.world;explicitCast=step.explicitCast;}
    if(step.enemy)enemy=step.enemy;
    if(step.player && player && player!==step.player)return {error:'Choose one player character for this edit.'};
    if(step.player)player=step.player;
    if(step.role){
      if(roles[step.role] && roles[step.role]!==step.subject)return {error:'Choose one '+step.role+' per edit.'};
      roles[step.role]=step.subject;
    }
  }
  if(Object.keys(roles).length){
    const b=world?interpretArt(world,config.gameType):config.assetMeta?.advancedWorld?.brief;
    if(!b || !availableWorlds[b.environment])return {error:'Choose a library world for this character or collectible.'};
    const foe=enemy || config.quickEnemy || b.enemy;
    const item=roles.collectible || b.collectible;
    const actor=player || config.quickPlayer || b.player;
    const castName=id=>id.replaceAll('-',' ');
    const activeExit=!world && Object.keys(exitDesigns).find(name=>exitDesigns[name].id===config.quickExit);
    const exit=activeExit || b.exit;
    const components=[item,...(b.scenery || []),...(exit?[exit]:[])];
    if(b.terrainOverride)components.push(b.terrainOverride.world+' '+b.terrainOverride.slot);
    const prompt=availableWorlds[b.environment]+' play as '+castName(actor)+' with '+castName(foe)+' and '+components.join(' and ')+(b.atmosphere==='night'?' at night':'');
    const proposed=interpretArt(prompt,config.gameType);
    if(proposed.missing.length)return {error:'Missing compatible art: '+proposed.missing.map(m=>m.subject).join(', ')+'.'};
    world=prompt;
    explicitCast=true;
    if(!changes.quickBoss && config.assetMeta?.advancedWorld?.brief?.environment===b.environment){
      const inherited=catalogBossClause(normal(config.sourcePrompt || ''));
      if(inherited)changes.quickBoss=inherited.label;
    }
  }
  if(world && explicitCast && enemy && interpretArt(world,config.gameType).enemy!==enemy)
    return {error:'The world description and the replacement specify different enemies.'};
  if(world && (enemy || player)){
    const target=interpretArt(world,config.gameType);
    for(const [role,id] of Object.entries({enemy,player})){
      if(id && !actorSheetId(id,target.view,target.environment,role))
        return {error:'The library needs '+target.view+'-view artwork for '+id+' in '+target.environment+'.'};
    }
  }
  if(changes.quickBoss){
    const theme=world?interpretArt(world,config.gameType).environment:config.themeKey;
    const profile=planBoss({...config,assetMeta:world?undefined:config.assetMeta,themeKey:theme,sourcePrompt:world || availableWorlds[theme] || config.sourcePrompt,
      ...changes,bossEnabled:true,progression:{levels:1}});
    if(!profile?.verified) return {error:'This boss needs a compatible world and game mode.'};
  }
  return {changes,world,explicitCast,enemy,player,restart:!!world || Object.keys(changes).some(k=>restartFields.has(k))};
}


// Keep verified gameplay settings as data. Only the unresolved visual clauses
// need the artwork planner; the caller commits everything after the assets load.
export function planOpenEdit(config,instruction,local){
  const mayNeedArt=result=>result.unrecognized || /missing compatible|the library|available worlds|library world|compatible world/i.test(result.error || '');
  const painted=paintedFamily(config.artFamily);
  if(local.proposal || (local.error ? !mayNeedArt(local) : !painted))return local;
  const recognized=[],art=[];
  for(const part of editParts(config,instruction)){
    const step=previewQuickEdit(config,part);
    if(step.error && !mayNeedArt(step))return step;
    if(!step.error)recognized.push(part);
    if(step.error || step.world || step.player || step.enemy || (painted && step.changes?.quickExit))art.push(part);
  }
  if(!art.length)return local;
  const known=recognized.length?previewQuickEdit(config,recognized.join(' and ')):{changes:{}};
  if(known.error)return known;
  const changes={...known.changes};
  if(painted)for(const key of ['quickExit','quickPlayer','quickEnemy'])delete changes[key];
  return {artEdit:art.join(' and '),world:config.sourcePrompt+'\nEdit: '+instruction,changes,restart:true};
}

const speedChange=/^(augmente|reduis|diminue|increase|decrease) (?:la vitesse (?:du joueur|du personnage)|(?:the )?player speed)$/;
function engineEdit(config,part) {
  const text=normal(part);
  const plan=compileDirector(text,config.gameType);
  if(plan.unsupported.length)return {error:'Quick Edit cannot apply: '+plan.unsupported.join(', ')+'. Your game is kept.'};
  if (/^(?:rends? (?:le|ce) jeu plus facile|make (?:it|the game) easier)$/.test(text)) return {changes:easierSettings(config)};
  const speed=speedChange.exec(text);
  if(speed) return artOrSpeed(config,/^(augmente|increase)$/.test(speed[1])?'faster':'slower',true);
  const step=parsePart(config,part,true);
  if(step.unrecognized && /\b(?:camera|vitesse|speed|difficulty|difficulte|multijoueur|multiplayer|gravite|gravity|health|points de vie)\b/.test(text))
    return {error:'Quick Edit could not apply this gameplay setting. Try a supported numeric value. Your game is kept.'};
  return step;
}

function easierSettings(config) {
  const difficulty=Math.max(1,Math.min(3,(config.difficulty || 5)-2));
  if (config.gameType==='runner') return {difficulty,obstacleDelay:Math.min(3000,Math.round((config.obstacleDelay || 1200)*1.25))};
  return {difficulty,playerHearts:Math.max(config.playerHearts || 0,healthPreset(difficulty).hearts)};
}

// Gameplay settings stay local. The staging visual editor has no catalog lookup.
export function geminiQuickEdit(config,instruction){
  const text=normal(instruction);
  if(bossUpgradeRequest(text)){
    if(config.gameType==='runner' || !config.assetMeta?.slots?.boss)return {error:'This game has no boss to improve. Your game is kept.'};
    return {changes:{},artEdit:text,world:(config.sourcePrompt || '')+'\nEdit: '+instruction,restart:true};
  }
  if (/\b(?:camera|zoom|agrandi[rs]?|rapetiss\w*|resize|enlarge)\b/.test(text) ||
      /\b(?:player|hero|character|personnage|joueur|heros)\b.{0,30}\b(?:bigger|smaller|taller|larger|grand|petit)\b/.test(text))
    return {error:'Quick Edit cannot change character size or camera framing. Your game is kept.'};
  const keepArt=/\s*(?:,?\s*(?:mais|et|but|and)\s+|,\s*)(?:conserve|garde|keep) (?:les personnages et le decor|le decor et les personnages|the characters and (?:the )?(?:background|scenery))$/;
  const settingsOnly=keepArt.test(text);
  const edit=settingsOnly?text.replace(keepArt,''):instruction;
  const parts=/^(?:rename|renomme)\b/i.test(edit.trim())?[edit]:edit.split(/\s*(?:[,;\n]+|\b(?:and then|and|et puis|puis|et|also)\b)\s*/i).filter(Boolean);
  const changes={},art=[];
  for(const part of parts){
    const step=engineEdit({...config,...changes},part);
    if(step.error && !step.unrecognized)return step;
    if(!step.changes || step.changes.quickBoss){art.push(part);continue;}
    for(const [key,value] of Object.entries(step.changes)){
      if(Object.hasOwn(changes,key) && changes[key]!==value)return {error:'Two different values were requested for '+key+'.'};
      changes[key]=value;
    }
  }
  if(art.length && settingsOnly)return {error:'This edit cannot keep the artwork and apply every change. Your game is kept.'};
  if(art.length)return {changes,artEdit:art.join(' and '),world:(config.sourcePrompt || '')+'\nEdit: '+instruction,restart:true};
  return {changes,restart:Object.keys(changes).some(k=>restartFields.has(k))};
}
