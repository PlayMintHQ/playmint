import { selectCatalogAsset } from './universalCatalog.js';

const common = {
  source: 'Kenney / Platformer Assets Pixel', license: { id: 'CC0-1.0', commercialUse: true, redistribution: true, reviewed: true },
  quality: { approved: true }, style: 'retro-terrain-candidate', perspective: 'side', themes: ['forest'],
  modes: ['runner','platformer'], transparent: false, tileable: true
};
export const terrainCandidates = [
  {...common,id:'kenney-pixel-forest-ground',role:'floor',subject:'grass and earth',width:21,height:42,url:'/assets/catalog-style/retro-floor.png'},
  {...common,id:'kenney-pixel-forest-ledge',role:'platform',subject:'grass ledge',width:21,height:11,url:'/assets/catalog-style/retro-platform.png'}
];
// "approved" here is for isolated terrain geometry only. It is not approval
// of a Retro Enhanced pack, its actors, or the premium coherence contract.
export function previewTerrain(config) {
  if (config?.catalogStylePreview !== 'retro-forest' || config.themeKey !== 'forest' ||
      config.dynamicAssetUrls || config.preloadedImages?.player || config.secondaryThemeKey ||
      !['runner','platformer'].includes(config.gameType) || (config.artFamily && config.artFamily !== 'retro')) return null;
  const need = {theme:'forest',mode:config.gameType,style:'retro-terrain-candidate',perspective:'side',tileable:true};
  const floor = selectCatalogAsset(terrainCandidates,{...need,role:'floor',subject:'grass and earth'});
  const platform = selectCatalogAsset(terrainCandidates,{...need,role:'platform',subject:'grass ledge'});
  return floor && platform ? {floor,platform} : null;
}
const key = role => 'catalog-style-' + role;
export function preloadStyleTerrain(scene) {
  const assets=previewTerrain(scene.gameConfig);
  if (!assets) return;
  for (const [role,asset] of Object.entries(assets)) if(!scene.textures.exists(key(role))) scene.load.image(key(role),asset.url.slice(1));
}
export function catalogTerrainTheme(scene,theme) {
  const assets=previewTerrain(scene.gameConfig);
  if(!assets) return theme;
  for (const [role,asset] of Object.entries(assets)) {
    if(!scene.textures.exists(key(role))) return theme;
    const frame=scene.textures.getFrame(key(role));
    if(frame?.width!==asset.width||frame?.height!==asset.height) return theme;
  }
  // Existing floor/platform collision and movement settings remain authoritative.
  return {...theme,catalogTerrainOwnLip:true,floorTexture:key('floor'),floorFrame:0,platformTexture:key('platform'),
    floorTileScale:(theme.floorHeight||48)/assets.floor.height};
}
