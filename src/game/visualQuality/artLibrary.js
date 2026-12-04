// Family rules describe mark-making and staging only. World materials never
// select a hero, anatomy, weapon, game camera or movement mechanic.
export const familyRules = {
  retro: {
    medium: '16-bit action RPG pixel illustration. Design tiles and sprites on a common pixel grid.',
    cast: 'Build expressive silhouettes around 4 to 5 head units. Give ordinary cast members equal standing height; reserve larger silhouettes for named monsters and bosses.',
    world: 'Build contiguous top, side, corner and bank tiles. Shade in three to five hue-shifted clusters per material. Echo foreground geology in low-contrast distant landforms and structures.',
    props: 'One-pixel selective outlines, distinct grips and blades, a readable reward silhouette, and two-tone specular clusters on metal.',
    motion: 'Draw contact, passing, opposite contact and recovery poses. Alternate arms and legs, keep equipment attached, preserve the foot baseline.',
    effects: 'Use brief stepped highlights, animated liquid crests and luminous cores on energy shots.'
  },
  illustrated: {
    medium: 'Detailed non-pixelated painted illustration with clear contour and clean groups of brush marks.',
    cast: 'Keep natural proportions and the same face and costume across key poses; separate the limbs at contact.',
    world: 'Carry one painted material from distant outcrops into foreground ledges. Layer atmospheric washes, contact shadows and softer distant edges.',
    props: 'Paint reward highlights with a controlled brush edge. Match weapons, housings and containers to the world materials.',
    motion: 'Use expressive hand-painted anticipation, extension and follow-through with a stable foot baseline.',
    effects: 'Overlapping painted foam ribbons, broad glowing lava folds and tapered brush-like energy trails.'
  },
  cinematic: {
    medium: 'Stylized cinematic 2D with sculpted volume, directional key light and reflected fill.',
    cast: 'Use consistent anatomy and head-to-body proportions under every light. Preserve equipment, readable joint motion and grounded contact.',
    world: 'Use atmospheric depth, cast shadows, material roughness and shared reflected light on scenery, platforms and obstacles.',
    props: 'Separate metal, wood, glass and cloth by their response to light. Keep silhouettes readable during action.',
    motion: 'Weight transfer, recoil through the shoulders and secondary cloth motion with consistent camera pitch.',
    effects: 'Travelling specular reflections, hot fissures under cooling lava crust and restrained bloom around laser cores.'
  },
};

// Local material vocabulary supports keyless composition. The designer may
// supply a more specific material, palette or architecture for any prompt.
const worlds = [
  ['japan',/feudal japan|japon f[eé]odal|sengoku/i,'weathered timber, tiled eaves and stone foundations','indigo, cedar, muted vermilion','timber'],
  ['sahel',/medieval africa|afrique m[eé]di[eé]vale|sahel|mand[ée] empire/i,'earth plaster, woven screens and carved timber','warm clay, deep indigo, sunlit ochre','earth'],
  ['egypt',/ancient egypt|[ée]gypte antique|pharao/i,'cut sandstone, fluted columns and painted plaster','limestone, lapis, copper','stone'],
  ['ocean',/underwater|submarine world|sous[- ]marin/i,'marine rock, coral shelves and suspended sediment','deep teal, coral, pearlescent highlights','reef'],
  ['future',/science[- ]fiction|sci[- ]fi|cyberpunk|space station/i,'alloy plates, conduits and ceramic housings','gunmetal, cool cyan, signal amber','alloy'],
];
export function worldMaterials(request) {
  const match=worlds.find(([,pattern])=>pattern.test(request));
  return match && {id:match[0],material:match[2],palette:match[3],tiles:match[4]};
}
export function familyBrief(family) {
  const rules=familyRules[family];
  return rules ? Object.values(rules).join(' ') : '';
}
export function animationBrief(family,identity) {
  const rules=familyRules[family];
  return [identity,rules?.motion,rules?.medium].filter(Boolean).join('. ').slice(0,280);
}
