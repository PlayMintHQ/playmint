// Local material vocabulary supports keyless composition. The designer may
// supply a more specific material, palette or architecture for any prompt.
const worlds = [
  ['japan',/feudal japan|japon f[eé]odal|sengoku/i,'weathered timber, tiled eaves and stone foundations','indigo, cedar, muted vermilion','timber'],
  ['sahel',/medieval africa|afrique m[eé]di[eé]vale|african village|village africain|village d.afrique|sahel|mand[ée] empire/i,'earth plaster, woven screens and carved timber','warm clay, deep indigo, sunlit ochre','earth'],
  ['egypt',/ancient egypt|[ée]gypte antique|pharao/i,'cut sandstone, fluted columns and painted plaster','limestone, lapis, copper','stone'],
  ['ocean',/underwater|submarine world|sous[- ]marin/i,'marine rock, coral shelves and suspended sediment','deep teal, coral, pearlescent highlights','reef'],
  ['future',/science[- ]fiction|sci[- ]fi|cyberpunk|space station/i,'alloy plates, conduits and ceramic housings','gunmetal, cool cyan, signal amber','alloy'],
];
export function worldMaterials(request) {
  const match=worlds.find(([,pattern])=>pattern.test(request));
  return match && {id:match[0],material:match[2],palette:match[3],tiles:match[4]};
}
