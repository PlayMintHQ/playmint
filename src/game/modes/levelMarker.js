import { visibleBounds } from './platformerPlacement.js';
import { heroHeight } from '../visualQuality/worldScale.js';
const styles = {
  japan: { stone: 0x7d302e, edge: 0xf1a982, light: 0xffdfad, crown: [[-60,-78],[-66,-99],[-46,-95],[0,-91],[46,-95],[66,-99],[60,-78]] },
  fantasy: { stone: 0x46355f, edge: 0xc79ff3, light: 0xf9d991, crown: [[-52, -76], [-33, -99], [0, -112], [33, -99], [52, -76]] },
  forest: { stone: 0x243f3c, edge: 0x78bf89, light: 0xd1ed88, crown: [[-52, -71], [-34, -99], [-11, -90], [7, -112], [33, -101], [52, -71]] },
  future: { stone: 0x26334e, edge: 0x72b8ff, light: 0x75f2ff, crown: [[-52, -77], [-42, -100], [42, -100], [52, -77]] },
  ice: { stone: 0x274263, edge: 0xa1d4fe, light: 0xd5f9ff, crown: [[-52, -66], [-44, -94], [-24, -87], [0, -117], [21, -89], [39, -100], [52, -66]] },
  desert: { stone: 0x594438, edge: 0xe5ac66, light: 0xffe3a0, crown: [[-52, -80], [-39, -80], [-39, -99], [39, -99], [39, -80], [52, -80]] },
  lava: { stone: 0x4f2835, edge: 0xe98567, light: 0xffbe73, crown: [[-52, -65], [-37, -104], [-25, -87], [7, -109], [33, -93], [52, -65]] },
  neutral: { stone: 0x29394b, edge: 0x82abbc, light: 0x9bf5d8, crown: [[-52, -75], [-32, -99], [32, -99], [52, -75]] },
};

const tagTheme = new Map(Object.entries({
  fantasy: 'fantasy', medieval: 'fantasy', 'medieval fantasy': 'fantasy', 'dark fantasy': 'fantasy', amethyst: 'fantasy',
  forest: 'forest', jungle: 'forest', rainforest: 'forest', woodland: 'forest',
  cyberpunk: 'future', futuristic: 'future', neon: 'future', 'neon city': 'future', 'space station': 'future',
  snow: 'ice', winter: 'ice', ice: 'ice', arctic: 'ice',
  desert: 'desert', dunes: 'desert', 'sandy desert': 'desert',
  lava: 'lava', volcanic: 'lava', volcano: 'lava',
}));

const quickStartThemes = new Map(Object.entries({ 'desert-giants': 'desert', 'desert-outpost': 'desert', 'sky-castle': 'fantasy', 'sky-ruins': 'fantasy' }));
const builtInThemes = new Map(Object.entries({ forest: 'forest', ice: 'ice', lava: 'lava', city: 'future', space: 'future' }));

export function markerTheme(config, hasGeneratedArt) {
  if (!hasGeneratedArt) return builtInThemes.get(config.themeKey) || 'neutral';
  const tags = Array.isArray(config.assetMeta?.tags) ? config.assetMeta.tags : [];
  if(/\b(japan(?:ese)?|japon(?:ais(?:e)?)?|kyoto|tokyo|edo|torii|samurai|samourai|sakura)\b/i.test([config.sourcePrompt,...tags].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'')))return 'japan';
  const matches = new Set(tags.map((tag) => tagTheme.get(String(tag).toLowerCase().trim())).filter(Boolean));
  if (matches.size > 1) matches.delete('fantasy');
  if (matches.size === 1) return matches.values().next().value;
  if (matches.size > 1) return 'neutral';
  return quickStartThemes.get(config.quickStartWorld) || (config.themeKey !== 'city' && builtInThemes.get(config.themeKey)) || 'neutral';
}

const points = (pairs) => pairs.map(([x, y]) => ({ x, y }));

export function createLevelMarker(scene, x, floorY, kind) {
  if(scene.gameConfig.artPolicy==='gemini-exact-v1'){
    const art=scene.add.image(0,0,'exit_exit').setOrigin(.5,1);
    const b = visibleBounds(art.frame), hero = heroHeight(scene.gameConfig.gameType);
    const h = Math.max(1, b.bottom - b.top), w = Math.max(1, b.right - b.left);
    art.setScale(Math.min(hero * 1.65 / w, hero * 1.45 / h)).setDisplayOrigin((b.left + b.right) / 2, b.bottom);
    const label=scene.add.text(0,-h*art.scaleY-8,kind==='boss'?'BOSS ARENA':kind==='finish'?'FINISH':'EXIT',
      {fontFamily:'sans-serif',fontSize:'11px',color:'#fff8ed',stroke:'#201b31',strokeThickness:3}).setOrigin(.5);
    return scene.add.container(x,floorY,[art,label]).setDepth(-.25).setName(kind+'-gemini-marker');
  }
  const theme = markerTheme(scene.gameConfig, scene.usesGeneratedArt);
  const { stone, edge, light, crown } = styles[theme];
  const entrance = kind === 'boss';
  const trim = entrance ? 0xffbe70 : light;
  const graphics = scene.add.graphics();
  const outline = points([[-52, 0], ...crown, [52, 0]]);
  const opening = points([[-33, -1], [-33, -67], [-18, -85], [18, -85], [33, -67], [33, -1]]);

  // Bold silhouette and bright walk-through opening read against pixel art at
  // the Runner's normal scroll speed. The whole marker is presentation only.
  graphics.fillStyle(0x100c1d, 0.85).fillEllipse(0, 0, 122, 11);
  graphics.fillStyle(stone, 0.98).fillPoints(outline, true);
  graphics.lineStyle(3, edge, 0.96).strokePoints(outline, true);
  graphics.fillStyle(0x100d22, 0.94).fillPoints(opening, true);
  graphics.lineStyle(3, trim, 0.95).strokePoints(opening, false);
  graphics.fillStyle(trim, 0.16).fillRect(-29, -62, 58, 60);
  for (const side of [-1, 1]) {
    graphics.fillStyle(edge, 0.65).fillRect(side * 43 - 3, -58, 6, 40);
    graphics.fillStyle(trim, 1).fillRect(side * 43 - 4, -63, 8, 8);
    graphics.fillStyle(trim, 0.8).fillRect(side * 22, -20, 3, 5);
  }
  graphics.fillStyle(trim, 0.85).fillRect(-32, -2, 64, 3);
  graphics.lineStyle(3, trim, 0.98);
  const symbol = entrance ? [[-7, -35], [0, -49], [7, -35], [-7, -35]] : [[-7, -44], [1, -38], [-7, -32]];
  graphics.strokePoints(points(symbol), false);

  if(theme==='japan'){
    graphics.fillStyle(0x9f3c35).fillRect(-50,-76,12,76).fillRect(38,-76,12,76).fillRect(-58,-78,116,8);
    graphics.fillStyle(0x30252d).fillPoints(points([[-65,-99],[-46,-94],[0,-90],[46,-94],[65,-99],[59,-88],[0,-81],[-59,-88]]),true);
  }
  const cfg=scene.gameConfig;
  const custom=cfg.visualProfile==='advanced' && cfg.quickExit && 'exit-design-'+cfg.quickExit;
  const key=custom && scene.textures.exists(custom) ? custom : 'exit_exit';
  const advancedQuest=cfg.visualProfile==='advanced' && cfg.gameType==='platformer';
  let artwork=graphics;
  if((advancedQuest || !entrance) && (key===custom || cfg.assetMeta?.slots?.exit_exit) && scene.textures.exists(key)){
    const source=scene.add.image(0,0,key).setOrigin(.5,1);
    source.setScale(Math.min(112/source.width,105/source.height));
    graphics.destroy();
    artwork=source;
  }
  const label = scene.add.text(0, advancedQuest ? -(artwork.displayHeight || 110)-8 : -68,
    entrance ? 'BOSS ARENA' : kind === 'finish' ? 'FINISH' : 'EXIT', {
    fontFamily:'sans-serif', fontStyle:'bold', fontSize:advancedQuest?'11px':'13px', color:'#fff8ed',
    ...(advancedQuest ? {stroke:'#201b31',strokeThickness:3} : {backgroundColor:'#171120',padding:{x:6,y:4}}),
  }).setOrigin(.5);
  return scene.add.container(x, floorY, [artwork, label]).setDepth(-0.25).setName(`${kind}-${theme}-marker`);
}
