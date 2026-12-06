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
 const world=exact.length===1?exact[0]:exact.length>1?null:matches.find(w=>w.id==='desert')||matches[0]||null;
 const mixed=exact.length>1||!!(world&&extraWorld.test(p))||!!(world?.id==='rural-village'&&/\b(?:afric\w*|asia\w*|japon\w*|chinois\w*|china|indian|indien\w*)\b/.test(p));
 const namedCast=actors.filter(([,re])=>re.test(p)).map(([id])=>id);
 const monsters=/\b(?:monsters?|monstres?|creatures?|ennemis?|enemies|enemy)\b/.test(p)&&!/\b(?:no|without|sans)\s+(?:de\s+)?(?:monsters?|monstres?|creatures?|ennemis?|enemies|enemy)\b/.test(p);
 const requests=universalWorldSlots(mode,family).map(slot=>({slot,role:profile?.roles[slot]||slot.startsWith('enemy_')?'animated':slot.startsWith('loot_')?'reward':'visual',family,view:profile?.view,subject:slot==='background_far'?world?.scenery||[String(prompt).slice(0,200)]:slot==='floor'&&world?[world.material]:[],required:true}));
 return {version:1,prompt:String(prompt),mode,family,view:profile?.view,world:world?.id||null,recipe:world,mixed,namedCast,monsters,requests,qualityUpgrade:explicitQuality.test(p),supported:!!profile?.playable};
}
export function canComposePrompt(plan){
 // Source atlas is 16px side/neutral art; never scale it into painted premium
 // or claim a front-facing hut is a top-down building.
 return !!(plan.supported&&plan.family==='retro'&&plan.view==='side'&&plan.recipe&&!plan.mixed&&!plan.namedCast.length&&!plan.qualityUpgrade);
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
