import {resolveFamily} from '../visualQuality/families.js';
import {worldQualityProfile} from '../visualQuality/worldQuality.js';
import {universalWorldSlots} from './universalWorldContract.js';

// The selected mode/style are authoritative. The parser is deterministic,
// bilingual and deliberately reports uncertainty instead of inventing a match.
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const themes=[
 {id:'sahel-village',theme:'desert',match:/\b(?:african village|village africain|village africaine|village d afrique|village du sahel|sahelian village|village sahelien)\b/,scenery:['stone hut','baobab tree','acacia tree'],material:'mud brick',obstacle:'termite mound',gate:'fence gate',palette:['#e4b979','#c9a46c','#a97b46','#714b33'],name:'Village du Sahel'},
 {id:'savanna',theme:'desert',match:/\b(?:savanna|savannah|savane|sahel)\b/,scenery:['baobab tree','acacia tree','grass tuft'],material:'mud brick',obstacle:'termite mound',gate:'fence gate',palette:['#e8c986','#c9ae6b','#a97b46','#78523a'],name:'Savanna'},
 {id:'egypt',theme:'desert',match:/\b(?:egypt|egyptian|egypte|egyptien|egyptienne|pyramids|pyramides)\b/,scenery:['pyramid','palm tree','sand pile'],material:'sandstone block',obstacle:'sandstone block',gate:'castle gate',palette:['#f3d9a1','#d9b477','#bc925a','#8e683f'],name:'Egypt'},
 {id:'desert',theme:'desert',match:/\b(?:desert|sahara|sand dunes|dunes de sable)\b/,scenery:['sand pile','palm tree','rock pile'],material:'sandstone block',obstacle:'rock pile',gate:'fence gate',palette:['#efd6a4','#d4b481','#b68c60','#89603e'],name:'Desert'},
 {id:'rural-village',theme:'forest',match:/\b(?:village|cottage|hamlet|hameau)\b/,scenery:['cottage','log cabin','grass tuft'],material:'mud brick',obstacle:'rock pile',gate:'fence gate',palette:['#a9c5a4','#7e9c6d','#718653','#5a4833'],name:'Village'}
];
const actors=[
 ['samurai',/\b(?:samurai|samourai|ninja)\b/],['knight',/\b(?:knight|chevalier)\b/],['mage',/\b(?:mage|wizard|magicien|sorcier)\b/],['robot',/\b(?:robots?|androi\w*)\b/],['astronaut',/\b(?:astronaut\w*|astronaute\w*)\b/],['pirate',/\b(?:pirat\w*)\b/],['skeleton',/\b(?:skeleton\w*|squelette\w*)\b/],['zombie',/\b(?:zombie\w*)\b/],['dragon',/\b(?:dragon\w*)\b/],['lion',/\b(?:lion\w*)\b/],['dinosaur',/\b(?:dinosaur\w*|dinosaure\w*)\b/],['goblin',/\b(?:goblin\w*|gobelin\w*|orc\w*)\b/],['alien',/\b(?:alien\w*|extraterrestre\w*)\b/],['barbarian',/\b(?:barbarian|barbare)\b/],['warrior',/\b(?:warrior|guerrier|guerriere)\b/]
];
const extraWorld=/\b(?:japan|japon|tokyo|cyberpunk|space|espace|underwater|subaquatique|ocean|volcan\w*|snow\w*|neige\w*|winter|hiver|ice|glace|medieval|medievale|haunted|hante\w*|city|ville|castle|chateau|jungle|tropical|tropicale)\b/;
const explicitQuality=/\b(?:higher quality|more detailed|ultra detailed|photorealistic|photor[eé]aliste|qualite superieure|plus detaille|plus realiste|4k)\b/;
export function analyzeUniversalPrompt(config,prompt){
 const p=norm(prompt),family=resolveFamily(config.artFamilyChoice||config.artFamily,prompt),mode=config.gameType;
 const profile=worldQualityProfile(mode,family);
 const matches=themes.filter(w=>w.match.test(p));
 // Specific geographic or architecture cues outrank generic "village" and desert.
 const exact=matches.filter(w=>w.id!=='rural-village'&&w.id!=='desert'&&!(w.id==='savanna'&&matches.some(m=>m.id==='sahel-village')));
 const explicitWorld=exact.length===1?exact[0]:exact.length>1?null:matches.find(w=>w.id==='desert')||matches[0]||null;
 // A geographic adjective on a character is not an explicit setting. For
 // a short unlocated request we may prepare a suggested landscape, never
 // silently override an explicit location or imply cultural authenticity.
 const regional=/\b(?:african|africain|africaine|africa|afrique)\b/.test(p);
 const inferredWorld=!explicitWorld&&!matches.length&&regional&&!extraWorld.test(p)&&!/\b(?:forest|foret|woodland|bois|beach|plage|mountain|montagne|swamp|marais|cave|grotte|dungeon|donjon|island|ile|desert|sahara|village|town|city|ville)\b/.test(p);
 const world=explicitWorld||(inferredWorld?themes.find(w=>w.id==='savanna'):null);
 const mixed=exact.length>1||!!(world&&extraWorld.test(p))||!!(world?.id==='rural-village'&&/\b(?:afric\w*|asia\w*|japon\w*|chinois\w*|china|indian|indien\w*)\b/.test(p));
 const namedCast=actors.filter(([,re])=>re.test(p)).map(([id])=>id);
 const monsters=/\b(?:monsters?|monstres?|creatures?|ennemis?|enemies|enemy)\b/.test(p)&&!/\b(?:no|without|sans)\s+(?:de\s+)?(?:monsters?|monstres?|creatures?|ennemis?|enemies|enemy)\b/.test(p);
 const action=/\b(?:chase|chases|chasing|pursue|pursues|pursuing|chasse|chasser|poursuit|poursuivre)\b/.test(p)?'pursuit':null;
 const requests=universalWorldSlots(mode,family).map(slot=>({slot,role:profile?.roles[slot]||slot.startsWith('enemy_')?'animated':slot.startsWith('loot_')?'reward':'visual',family,view:profile?.view,subject:slot==='background_far'?world?.scenery||[String(prompt).slice(0,200)]:slot==='floor'&&world?[world.material]:[],required:true}));
 return {version:1,prompt:String(prompt),mode,family,view:profile?.view,world:world?.id||null,recipe:world,environmentInferred:!!inferredWorld,regionalHero:regional&&namedCast.includes('warrior'),action,mixed,namedCast,monsters,requests,qualityUpgrade:explicitQuality.test(p),supported:!!profile?.playable};
}
export function canPreparePrompt(plan){
 return !!(plan?.supported&&plan.family==='retro'&&plan.view==='side'&&plan.recipe&&!plan.mixed&&!plan.qualityUpgrade);
}
export function canComposePrompt(plan){
 // Source atlas is 16px side/neutral art; never scale it into painted premium
 // or claim a front-facing hut is a top-down building.
 return canPreparePrompt(plan)&&!plan.namedCast.length;
}
export function chooseEnvironmentComponent(records,subject,seed,ordinal=0){
 const eligible=(records||[]).filter(r=>r.subject===subject&&Number.isInteger(r.id)&&r.id>=0&&r.id<1409404&&/^[a-f0-9]{64}$/.test(r.sha256)&&/^[a-f0-9]{64}$/.test(r.tokenSha256)&&typeof r.png==='string').sort((a,b)=>a.id-b.id);
 let h=2166136261;for(const c of String(seed)+'|'+subject){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
 return eligible.length?eligible[((h>>>0)+ordinal)%eligible.length]:null;
}
export function environmentRequests(plan){
 const w=plan.recipe;if(!w)return [];
 return [...new Set([...w.scenery,w.material,w.obstacle,w.gate])];
}


// Open-vocabulary matching against the real atlas subject index. Only scenery
// categories with a recognizable landscape/architecture role are eligible.
const sceneryRole=s=>/^(?:castle|cottage|lighthouse|igloo|windmill|obelisk|fountain|pyramid|haunted house|log cabin|stone hut|tiny house|camping tent|circus tent|water mill|water tower|wizard tower|castle tower|castle keep|memorial monument|rune obelisk|rock arch)$/.test(s)||/^[a-z ]+ tree$/.test(s)&&!/\b(?:cat|gold coin|decorated holiday|starlight|lantern|bonsai|spirit)\b/.test(s);
const translatedScenery=[
 [/\b(?:chateaux?|forteresses?)\b/g,'castle'],[/\b(?:phares?)\b/g,'lighthouse'],[/\b(?:moulins? a vent)\b/g,'windmill'],[/\b(?:maisons? hantees?)\b/g,'haunted house'],[/\b(?:igloos?)\b/g,'igloo'],[/\b(?:obelisques?)\b/g,'obelisk'],[/\b(?:fontaines?)\b/g,'fountain'],[/\b(?:cabanes? en bois|chalets?)\b/g,'log cabin'],[/\b(?:tentes? de camping)\b/g,'camping tent'],[/\b(?:baobabs?)\b/g,'baobab tree'],[/\b(?:acacias?)\b/g,'acacia tree'],[/\b(?:palmiers?)\b/g,'palm tree'],[/\b(?:cerisiers?)\b/g,'cherry tree'],[/\b(?:sapins?)\b/g,'fir tree'],[/\b(?:chenes?)\b/g,'oak tree']
];
export function openAtlasSceneryPlan(plan,index,{allowNamedCast=false}={}){
 if(!plan?.supported||plan.family!=='retro'||plan.view!=='side'||plan.recipe||(!allowNamedCast&&plan.namedCast.length)||plan.qualityUpgrade)return null;
 let text=norm(plan.prompt);for(const [re,sub] of translatedScenery)text=text.replace(re,sub);
 // Do not claim a specific unsupported geography, futuristic/underwater world,
 // or physics mechanic can be satisfied by a generic foreground sprite.
 if(/\b(?:afric\w*|japan|japon\w*|tokyo|china|chinois\w*|india|indien\w*|cyberpunk|space|espace|underwater|subaquatique|ocean|volcan\w*|lava|lave|flying|volant|floating|flottant|snowstorm|tempete|rain|pluie|red|rouge|blue|bleu|purple|violet)\b/.test(text))return null;
 const matches=Object.keys(index||{}).filter(s=>sceneryRole(s)&&new RegExp('\\b'+s.replace(/[^a-z ]/g,'')+'s?\\b').test(text)).sort((a,b)=>b.length-a.length||a.localeCompare(b));
 const subjects=matches.filter((s,i)=>!matches.slice(0,i).some(other=>other.includes(s))).slice(0,4);
 if(!subjects.length)return null;
 const cold=subjects.includes('igloo')||/\b(?:snow|neige|winter|hiver|ice|glace)\b/.test(text);
 const dark=/\b(?:night|nuit|haunted|hante\w*|dark|sombre)\b/.test(text);
 const scenery=[...subjects];if(!scenery.some(s=>s.endsWith(' tree')))scenery.push(cold?'fir tree':'oak tree');scenery.push('grass tuft');
 const recipe={id:'atlas-open:'+subjects.join('+'),theme:cold?'ice':'forest',scenery:[...new Set(scenery)],material:'sandstone block',obstacle:'rock pile',gate:'fence gate',palette:dark?['#29334b','#46506b','#5b5960','#37373b']:cold?['#c8dce6','#a4bbcb','#8babb8','#6a8495']:['#b6c8b3','#9eac89','#828f68','#554839'],name:subjects[0].replace(/^./,x=>x.toUpperCase()),dynamic:true};
 if(![...recipe.scenery,recipe.material,recipe.obstacle,recipe.gate].every(s=>Object.hasOwn(index,s)))return null;
 return {...plan,world:recipe.id,recipe,mixed:false};
}
