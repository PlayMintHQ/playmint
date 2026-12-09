// The semantic director describes a scene, but the actor endpoint needs one
// independently movable sprite. Keep character identity and equipment, not
// a roof/ledge/background physically attached to the actor.
const scene=/\b(?:roof(?:top)?s?|skyscrapers?|buildings?|streets?|city|cities|forest|jungles?|landscapes?|floors?|platforms?|ground|arenas?|walls?|bridges?|terrain|deserts?|villages?|mountains?|castles?|rivers?|caves?|rooms?|temples?|horizons?|scenery|backgrounds?|paths?|beaches?|coasts?|shorelines?|sand|sidewalks?|roads?|tiles?|pedestals?|ledges?)\b/i;
const located=/\b(?:emerging|rising|leaping|jumping|climbing|standing|sitting|perched|running|runs|jogging|jogs|walking|walks|prowling|fighting|charging|moving)\s+(?:from|out of|on|onto|off|across|through|in|over|at|along|within|around)\s+([^;,]+)/ig;
export function isolatedActorSubject(subject){
 const s=String(subject||'').trim();
 const context=s.match(/;\s*world and requested roles:/i);
 const identity=context?s.slice(0,context.index).trim():s;
 const matches=[...identity.matchAll(located)];
 const clause=matches.find(m=>scene.test(m[1]));
 if(!clause&&!context)return identity;
 const suffix=clause?identity.slice(clause.index+clause[0].length).trim():'';
 const extra=clause?.[1].match(/\b(?:wearing|holding|carrying|armed with|equipped with|with)\s+.+$/i)?.[0]||'';
 const base=(clause?[identity.slice(0,clause.index),extra,suffix.replace(/^[,;\s]+/,'')].filter(s=>s.trim()).join(', '):identity).replace(/[\s,;:.]+$/,'').replace(/\s+,/g,',').trim();
 if(!base)return identity;
 return base+'; keep the exact character design and held equipment, only the movable character silhouette. No scenery, buildings, rooftops, platforms, floor, ground, pedestal, or attached backdrop.';
}
export function pixelActorDescription(subject,view){
 return isolatedActorSubject(subject).slice(0,3600)+'; original full-body 16-bit pixel art game sprite, isolated on transparent background. Draw only the moving character and explicitly held equipment. Feet must be unsupported: no attached ground tile, floor strip, pedestal, platform, base, shadow, scenery or second character. Empty transparent pixels around and below both feet. '+(view==='topdown'?'direct overhead camera facing east':'upright side view facing right, head above feet, face or snout points to the right, no back view or rotated body')+'.';
}
