import {genreContract} from '../modes/genreQuality.js';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export const ATMOSPHERES=Object.freeze({
 night:{color:0x101b58,alpha:.52,lighting:'cool moonlight and dark night sky; readable silhouettes and local warm light sources',palette:'deep indigo, subdued local material colors, cool blue shadows and warm local lights'},
 sunset:{color:0xb65023,alpha:.24,lighting:'warm low-angle sunset illumination and amber sky; long soft shadows',palette:'amber, rose, muted violet and the original local material colors'},
 day:{color:0xffffff,alpha:0,lighting:'natural daylight appropriate to the exact requested setting',palette:null}
});
export function requestedAtmosphere(prompt){
 const p=norm(prompt);
 if(/\b(?:no night|not at night|without night|pas de nuit|sans nuit)\b/.test(p))return null;
 if(/\b(?:night(?:-?time)?|midnight|moonlit|moonlight|nuit|nocturne)\b/.test(p))return 'night';
 if(/\b(?:sunset|dusk|twilight|crepuscule|coucher du soleil)\b/.test(p))return 'sunset';
 if(/\b(?:daytime|daylight|during the day|in daylight|en journee|plein jour|de jour)\b/.test(p))return 'day';
 return null;
}
export function localAtmosphereEdit(config,instruction){
 const p=norm(instruction).replace(/[.!?]+$/,'').trim();
 const m=p.match(/^(?:(?:please )?(?:make it|make this|make the world|set it to|switch to|change to|turn it to|passer en|passe en|mets|mettre|fais|fait|passe|transforme en) )?(night(?:-?time)?|day(?:-?time)?|sunset|dusk|nuit|jour|crepuscule|coucher du soleil)$/);
 if(!m)return null;
 const value=/night|nuit/.test(m[1])?'night':/day|jour/.test(m[1])?'day':'sunset';
 const native=requestedAtmosphere(config?.sourcePrompt)||'day';
 if(native!=='day'&&value!==native&&value==='day')return null;
 const atmosphere=value===native?'day':value;
 return {intent:'tweak',changes:{worldAtmosphere:atmosphere},summary:atmosphere==='day'?'Original artwork lighting restored.':'Local '+value+' lighting applied; original artwork, layout and score preserved.',source:'local'};
}
export function quickEditSuggestions(config){
 const c=genreContract(config?.gameType),roles=c?.roles||[],slots=c?.slots||[];
 return ['Make it night','Make it day',
 ...(roles.includes('enemy')?['Replace the enemies with robots']:slots.includes('obstacle')?['Replace the obstacles with rocks']:[]),
 ...(slots.includes('collectible')?['Replace the collectibles with crystals']:[]),
 ...(['runner','action-quest','shooter-arena'].includes(c?.id)?['Make the player faster']:[])];
}
export function incompatibleCombatEdit(config,instruction){
 const c=genreContract(config?.gameType);
 return c?.id==='runner'&&/\b(?:enemy|enemies|monsters?|ennemis?|monstres?|shooting|tir|attacks?|attaques?)\b/.test(norm(instruction))&&/\b(?:add|replace|change|more|fewer|enable|ajoute|ajouter|remplace|remplacer|active|plus|moins)\b/.test(norm(instruction));
}
export function atmospherePaint(value){return ATMOSPHERES[value]||ATMOSPHERES.day;}
export function panoramaDrift(scrollX,displayWidth,viewportWidth){
 const margin=Math.max(0,(displayWidth-viewportWidth)/2);
 return Math.sin(Math.max(0,scrollX)/1600)*Math.min(48,margin*.85);
}
