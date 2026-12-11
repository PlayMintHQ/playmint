import packs from './paintedAssets.json' with {type:'json'};

export const artFamilies = {
  pixel:{title:'Pixel Art · Advanced',description:'Detailed pixel art, layered scenery and crisp sprites.'},
  illustrated:{title:'Illustrated',description:'Hand-painted illustration, ink contours, matte gouache and grouped shadows.'},
  cinematic:{title:'Cinematic',description:'Semi-realistic materials, atmospheric depth and directional cinematic lighting.'},
};
export const paintedFamily = value => value === 'illustrated' || value === 'cinematic';
export const paintedStarts = {
  runner:{pack:'runner',theme:'lava',en:'A fox running through a volcanic canyon',fr:'Un renard court dans un canyon volcanique'},
  platformer:{pack:'quest',theme:'forest',en:'Armored guardians in woodland ruins',fr:'Des gardiens en armure dans des ruines forestières'},
  shooter:{pack:'arena',theme:'city',en:'Armored guards in an industrial foundry arena',fr:'Des gardes en armure dans une fonderie industrielle'},
};
export function paintedSlots(mode,family) {
  return packs[paintedStarts[mode]?.pack+'-'+family] || {};
}
export function matchesPaintedStart(mode,prompt) {
  const clean=s=>s.trim().replace(/[.!?]+$/u,'').normalize('NFC').toLowerCase();
  const start=paintedStarts[mode];
  return start && [start.en,start.fr].some(s=>clean(s)===clean(prompt));
}
export function paintedChoices(mode,family,slots) {
  const pack=paintedSlots(mode,family);
  return Object.fromEntries(Object.keys(slots).map(role=>[role,pack[role]?[pack[role].id]:[]]));
}
