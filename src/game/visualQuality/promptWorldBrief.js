// Specific environment/era cues take precedence over broad legacy theme names.
// This is an art brief, not a gameplay parser. Unrecognized or intentionally
// mixed worlds retain their original free-text request.
import {requestedAtmosphere,ATMOSPHERES} from './worldAtmosphere.js';
import {isSemanticDesign,preserveSemanticSubject} from '../assetPipeline/openPromptPolicy.js';
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const WORLD_BRIEF_REV=2;
function basePromptWorldBrief(prompt){
 const p=normalize(prompt);
 const modern=/\b(cyberpunk|futuristic|sci[- ]fi|neon|modern|futuriste|moderne|science[- ]fiction|skyscrapers?|gratte[- ]ciel)\b/.test(p);
 const urban=/\b(city|town|village|settlement|ville|cite|bourg)\b/.test(p);
 const desert=/\b(desert|sahara|sand dunes?|dunes? de sable|arid|aride)\b/.test(p);
 const old=/\b(ancient|antique|ancienne?|medieval|medievale|historic|historique|old)\b/.test(p);
 if(modern)return null;
 if(/\b(?:coastal path|beach|seaside|shoreline|coastline|oceanfront|bord de mer|plage|sentier cotier|littoral)\b/.test(p)&&!urban&&!/\b(?:rocky|cliff|paved|asphalt|boardwalk|rocailleux|falaise|bitume|pave)\b/.test(p))return {id:'coastal-path',scene:'Sunny coastal path beside turquoise sea, pale sandy beach and distant natural shoreline',material:'dry pale golden sand, compact sandy walking path',platform:'compact sandy ledge',obstacle:'solid driftwood log or low weathered coastal rock',palette:'sand gold, turquoise, pale blue and warm natural tones',accent:'contrasting saturated accents',lighting:'natural coastal daylight',era:'as requested',exclusions:'no asphalt, water as walkable ground, people or scene fragments in terrain'};
 if(/\b(?:ancient egypt|egypt antique|egypte antique|pharaohs?|pharaons?)\b/.test(p))return {id:'ancient-egypt',scene:'Ancient Egyptian landscape with pyramids, golden sandstone temples, desert dunes and dry paths',material:'compact golden desert sand and weathered sandstone',platform:'sandstone ledge',obstacle:'solid fallen sandstone block or low stone barrier',palette:'sand gold, warm ochre, limestone and muted blue',accent:'lapis and turquoise accents',lighting:'warm natural desert sunlight',era:'ancient, preindustrial',exclusions:'no modern infrastructure or collectible gems as obstacles'};
 if(desert){
  const scene=urban?'An arid settlement of sun-baked sandstone buildings, sand-covered streets, weathered stone walls and arches, distant dunes':'An arid landscape of sandy dunes, exposed sandstone formations and dry paths';
  return {id:urban?'desert-settlement':'desert',scene,material:'warm ochre sandstone and compact dry sand',platform:'weathered sandstone ledge',obstacle:'compact fallen sandstone block or pile of desert rocks',palette:'sand gold, warm ochre, terracotta, muted umber and pale sky',accent:'deep indigo and turquoise accents',lighting:'warm natural desert sunlight',era:old?'ancient, preindustrial':'as requested',exclusions:'no unrelated neon skyline, asphalt, or modern infrastructure'};
 }
 if(urban&&old)return {id:'historic-settlement',scene:'Historically inspired settlement, architecture and landmarks appropriate to the exact place and period requested',material:'period-appropriate stone, timber and earth',platform:'period-appropriate raised stone or timber ledge',obstacle:'fallen masonry or period-appropriate solid obstruction',palette:'natural earth tones, warm stone, muted timber and restrained period-appropriate colors',accent:'saturated contrasting textile colors',lighting:'natural daylight appropriate to the request',era:'historical period as requested',exclusions:'no modern infrastructure, neon signs, asphalt, or skyscrapers'};
 if(/\b(city|town|settlement|ville|cite|bourg)\b/.test(p))return {id:'prompt-settlement',scene:'A settlement whose geography, architecture, period and culture match the user request',material:'ground and construction materials appropriate to the requested settlement',platform:'raised ledge built from local construction materials',obstacle:'one solid obstruction belonging to the requested settlement',palette:'a coherent natural palette appropriate to the specific place and period',accent:'contrasting local colors',lighting:'lighting appropriate to the requested place and time',era:'as requested, do not assume future or modern',exclusions:'no invented futuristic setting or neon skyline'};
 return null;
}
export function promptWorldBrief(prompt){
 const brief=basePromptWorldBrief(prompt),time=requestedAtmosphere(prompt);
 if(!brief||!time)return brief;
 const a=ATMOSPHERES[time];return {...brief,lighting:a.lighting,palette:a.palette||brief.palette,scene:brief.scene+'; '+a.lighting};
}
export function explicitPickup(prompt,noun){
 const p=normalize(prompt);
 if(/\b(?:gold(?:en)? coins?|pieces? d.or)\b/.test(p))return 'a single solid golden coin';
 if(/\b(?:silver coins?|pieces? d.argent)\b/.test(p))return 'a single silver coin';
 if(/\b(?:crystals?|cristaux?|cristal)\b/.test(p))return 'a single crystal pickup';
 if(/\b(?:diamonds?|diamants?)\b/.test(p))return 'a single faceted diamond';
 if(/\b(?:gems?|gemstones?|gemmes?|pierres? precieuses?)\b/.test(p))return 'a single gemstone';
 if(/\b(?:treasures?|tresors?)\b/.test(p)&&!noun)return 'a single small treasure relic';
 return noun?'a single '+noun+' pickup':null;
}
export function applyPromptWorldBrief(design,prompt){
 const brief=promptWorldBrief(prompt), pickup=isSemanticDesign(design)?null:explicitPickup(prompt,design.entities?.collectible);
 if(brief){
  const scope='; world as requested: '+String(prompt).slice(0,240)+'; '+brief.era+'; '+brief.exclusions;
  if(isSemanticDesign(design)){
   design.subjects.background_far=preserveSemanticSubject(design,'background_far',brief.scene,'Preserve the exact requested place and period');
   design.subjects.floor=['coastal-path','ancient-egypt'].includes(brief.id)?brief.material:preserveSemanticSubject(design,'floor',brief.material);
   design.subjects.platform=preserveSemanticSubject(design,'platform',brief.platform);
   design.subjects.obstacle=design.entities?.hazard?preserveSemanticSubject(design,'obstacle',brief.obstacle):['coastal-path','ancient-egypt'].includes(brief.id)?brief.obstacle:preserveSemanticSubject(design,'obstacle',brief.obstacle);
  }else{
   Object.assign(design.subjects,{background_far:brief.scene+scope,floor:brief.material,platform:brief.platform,obstacle:(design.entities?.hazard?design.subjects.obstacle:brief.obstacle)});
   design.styleGuide={...design.styleGuide,colorPalette:brief.palette,accentPalette:brief.accent,styleSummary:'cohesive game artwork matching the requested era and setting'};
  }
 }
 if(pickup)design.subjects.collectible=pickup+'; isolated readable silhouette, no frame, panel, card, border, letters or scene';
 return brief;
}
export function currentPromptWorldPack(entry){
 const brief=promptWorldBrief(entry?.sourcePrompt||entry?.config?.sourcePrompt);
 const direction=entry?.assetMeta?.visualQuality?.direction,time=requestedAtmosphere(entry?.sourcePrompt||entry?.config?.sourcePrompt);
 return (!time||direction?.lighting===ATMOSPHERES[time].lighting)&&(!brief||((direction?.worldBriefRevision===WORLD_BRIEF_REV||direction?.worldBriefRevision===1&&!['coastal-path','ancient-egypt'].includes(brief.id))&&direction.world===brief.id));
}

// A world name is art direction, not a request for a tiny icon. Preserve the
// exact user request and semantic scene; don't invent a replacement setting.
export function fullSceneSubject(subject,prompt){
 const request=String(prompt||'').trim();
 return [String(subject||'').trim(),request?'Exact requested world: '+request.slice(0,600):'', 'Show the requested location and distinctive landmarks as a continuous, grounded environment at architectural or landscape scale; no floating icons, isolated objects, sprite collage, players, enemies, people, animals, or foreground actors. Depict only the landscape and architecture, never the character described in the request.'].filter(Boolean).join('; ');
}
