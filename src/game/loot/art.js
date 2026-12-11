import { combatItems } from './combatDrops.js';
import { approvedGeminiArt } from '../advanced/geminiArt.js';
import { visibleBounds } from '../modes/platformerPlacement.js';

const pickupSources=new WeakMap();
let pickupSourceSerial=0;

const icons = {
  energy: ['..3333..','..2223..','.23332..','.233333.','...233..','..233...','..23....','..3.....'],
  ember: ['....3...','...32...','..322.3.','.322232.','.223322.','.223322.','..2332..','...22...'],
  arc: ['.....33.','....33..','...32...','..32333.','....32..','...32...','..32....','.3......'],
  heart: ['.22..22.', '23322332', '23333332', '.233332.', '..2332..', '...22...'],
  shield: ['..2222..', '.233332.', '.231132.', '.231132.', '..2332..', '...22...'],
  melee: ['.....32.', '....332.', '...332..', '.2332...', '..321...', '.32.2...', '22......'],
  triple: ['.....3..', '...333..', '.22223..', '........', '..33333.', '.222222.', '.....3..'],
  rapid: ['..2..2..', '...2..2.', '....2..2', '....3..3', '...3..3.', '..3..3..'],
  pierce: ['....3...', '.....3..', '.223333.', '.3333333', '.....3..', '....3...'],
  gem: ['..2222..', '.233332.', '23311332', '.231132.', '..2332..', '...22...'],
  magnet: ['.22..22.', '.33..33.', '.33..33.', '.33..33.', '.233332.', '..2222..'],
  double: ['.323.3..', '...3.3..', '..3...3.', '.3.....3', '.323..3.', '.....3..'],
};

const skins = {
  neutral: { ward: '#64e4ff', boost: '#cc9cff', gem: '#ffcb65' },
  forest: { ward: '#95e3ae', boost: '#efe191', gem: '#62e6c6' },
  embers: { ward: '#ffd0a8', boost: '#ff865d', gem: '#ffda64' },
  future: { ward: '#5ae2ff', boost: '#d88fff', gem: '#aef3ff' },
  relic: { ward: '#ffc376', boost: '#ffd783', gem: '#9de0c2' },
};

export function lootSkin(config) {
  const tags = new Set([config.themeKey,...(config.assetMeta?.tags || [])]);
  if (['city', 'space', 'cyberpunk', 'futuristic', 'space station'].some((key) => tags.has(key))) return 'future';
  if (['lava', 'volcanic', 'volcano'].some((key) => tags.has(key))) return 'embers';
  if (['forest', 'jungle', 'rainforest'].some((key) => tags.has(key))) return 'forest';
  if (['medieval', 'fantasy', 'feudal japan', 'desert'].some((key) => tags.has(key))) return 'relic';
  return 'neutral';
}

export function combatPickupTexture(scene, skin, type) {
  if(scene.gameConfig.artPolicy==='gemini-exact-v1')return geminiPickupTexture(scene,skin,type);
  const key = `drop-${skin}-${type}`;
  if (scene.textures.exists(key)) return key;
  const texture=scene.textures.createCanvas(key,64,64), ctx=texture.context;
  const color='#'+combatItems[type].color.toString(16).padStart(6,'0');
  const glow=ctx.createRadialGradient(32,32,14,32,32,32);
  glow.addColorStop(0,color+'a0'); glow.addColorStop(1,color+'00');
  ctx.fillStyle=glow; ctx.fillRect(0,0,64,64);
  const cell=type==='energy';
  const points=cell ? [[22,6],[42,6],[50,15],[50,48],[42,57],[22,57],[14,48],[14,15]]
    : [[32,4],[53,15],[57,36],[44,54],[21,56],[8,40],[9,17]];
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  const enamel=ctx.createLinearGradient(10,8,50,59);
  enamel.addColorStop(0,skins[skin].ward);enamel.addColorStop(.15,'#2c4156');enamel.addColorStop(.7,'#102031');enamel.addColorStop(1,'#36516b');
  ctx.fillStyle=enamel;ctx.fill();ctx.strokeStyle='#101626';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='#edfff5';ctx.fillRect(25,8,12,2);
  const rows=icons[type];
  rows.forEach((row,y)=>[...row].forEach((value,x)=>{
    if(value==='.')return;
    ctx.fillStyle=value==='3'?'#fffae7':color;
    ctx.fillRect(16+x*4,32-rows.length*2+y*4,4,4);
  }));
  texture.refresh();return key;
}

// Small pixel masters keep a distinct silhouette when bonuses are drawn at phone size.
// Rows use outline, shadow, main colour, lit face and glint, in that order.
const bonusPixels = {
  heart: [
    '   0000    0000   ', '  011220  012220  ', ' 0123332001233320 ',
    '012344332223433320', '012443332233333320', '012333322233333320',
    '012333222222233210', ' 0122222222222210 ', '  01222222222210  ',
    '   012222222210   ', '    0112222210    ', '     01122210     ',
    '      011210      ', '       0110       ', '        00        ',
  ],
  gem: [
    '     00000000     ', '    0343333320    ', '   034233332120   ',
    '  03222333211220  ', ' 0342222332112220 ', '044444433332222220',
    ' 0322232222221110 ', '  03223222221110  ', '   032322221110   ',
    '    0322221110    ', '     03221110     ', '      032110      ',
    '       0210       ', '        00        ',
  ],
  shield: [
    '        00        ', '     00033000     ', '  00033344333000  ',
    ' 0344433222233330 ', ' 0322222331111120 ', ' 0322222331111120 ',
    ' 0322222331111120 ', ' 0322333443311120 ', ' 0322222331111120 ',
    '  03222233111120  ', '  03222233111120  ', '   032223311120   ',
    '    0322331120    ', '     03233120     ', '      032320      ',
    '       0320       ', '        00        ',
  ],
  melee: [
    '              000 ', '             0340 ', '            03420 ',
    '           034210 ', '          034210  ', '         034210   ',
    '        034210    ', '   00  034210     ', '   032034210      ',
    '    0324210       ', '     03210        ', '     012320       ',
    '    01200320      ', '   0120  000      ', '  0130            ',
    ' 0330             ', '  00              ',
  ],
};

function drawBonus(ctx,rows,color) {
  const palette=['#191524','#433451',color,'#e1f4ef','#ffffff'];
  if(rows===bonusPixels.heart){
    palette[1]='#8e2d51';palette[3]='#ffa2b0';palette[4]='#fff1dc';
  }
  const left=Math.floor((28-rows[0].length)/2), top=Math.floor((28-rows.length)/2);
  for(const [y,row] of rows.entries())for(let x=0;x<row.length;x++){
    if(row[x]===' ')continue;
    ctx.fillStyle=palette[Number(row[x])];ctx.fillRect(left+x,top+y,1,1);
  }
}

// Functional signs sit on the reviewed world object. They are engine UI, not
// replacement artwork; missing or unverified Gemini art still blocks play.
function geminiPickupTexture(scene,skin,type){
  const cfg=scene.gameConfig,meta=cfg.assetMeta?.slots?.collectible;
  if(!Object.hasOwn(icons,type) || !approvedGeminiArt(meta,'collectible',cfg.gameType,cfg.artFamily || 'pixel') ||
    !scene.textures.exists('dyn_collectible'))throw Error('Missing verified Gemini collectible artwork.');
  const frame=scene.textures.get('dyn_collectible').get(0),source=frame?.source?.image;
  if(!source || !(frame.cutWidth>0 && frame.cutHeight>0))throw Error('The Gemini collectible texture is unavailable.');
  if(!pickupSources.has(source))pickupSources.set(source,++pickupSourceSerial);
  const key=`pickup-sign-v1-${cfg.gameType}-${cfg.artFamily || 'pixel'}-${skin}-${type}-${meta.hash}-${pickupSources.get(source)}`;
  if(scene.textures.exists(key))return key;
  const bounds=visibleBounds(frame),w=bounds.right-bounds.left,h=bounds.bottom-bounds.top;
  if(!(w>0 && h>0))throw Error('The Gemini collectible silhouette is unavailable.');
  const texture=scene.textures.createCanvas(key,frame.realWidth || frame.cutWidth,frame.realHeight || frame.cutHeight);
  try{
    const ctx=texture.context;
    ctx.drawImage(source,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,frame.x || 0,frame.y || 0,frame.cutWidth,frame.cutHeight);
    const palette=skins[skin] || skins.neutral;
    const color=type==='heart'?'#ff688e':type==='shield'?palette.ward:type==='gem'?palette.gem:
      '#'+combatItems[type].color.toString(16).padStart(6,'0');
    const blade=['melee','ember','arc'].includes(type),modifier=['ember','arc'].includes(type);
    const size=Math.min(w,h)*.90,cx=(bounds.left+bounds.right)/2,cy=(bounds.top+bounds.bottom)/2;
    // Clip signs to the source rectangle so the visible pickup bounds stay put.
    ctx.save();ctx.beginPath();ctx.rect(bounds.left,bounds.top,w,h);ctx.clip();
    const disk=(x,y,r)=>{
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle='rgba(8,15,25,.92)';ctx.fill();
      ctx.strokeStyle='#e7f2f6';ctx.lineWidth=Math.max(1,size*.035);ctx.stroke();
    };
    const glyph=(rows,x,y,extent,bonus=false)=>{
      const cols=Math.max(...rows.map(row=>row.length)),unit=extent/Math.max(cols,rows.length);
      const left=x-cols*unit/2,top=y-rows.length*unit/2;
      const colors=bonus?['#17202b','#594361',color,'#f1f5f2','#ffffff']:['#17202b','#405161',color,'#ffffff'];
      rows.forEach((row,iy)=>[...row].forEach((value,ix)=>{
        if(value==='.' || value===' ')return;
        ctx.fillStyle=colors[Number(value)];
        const x0=Math.round(left+ix*unit),y0=Math.round(top+iy*unit);
        ctx.fillRect(x0,y0,Math.max(1,Math.round(left+(ix+1)*unit)-x0),Math.max(1,Math.round(top+(iy+1)*unit)-y0));
      }));
    };
    const mainX=cx-(modifier?size*.15:0);
    disk(mainX,cy,size*.49);
    if(type==='energy'){
      // An energy cell may heal, shield or award score; do not label it a heart.
      ctx.fillStyle=color;ctx.fillRect(mainX-size*.12,cy-size*.34,size*.24,size*.06);
      ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,size*.055);
      ctx.strokeRect(mainX-size*.24,cy-size*.27,size*.48,size*.58);
      glyph(icons.energy,mainX,cy+size*.02,size*.40);
    }else{
      const rows=bonusPixels[blade?'melee':type] || icons[type];
      glyph(rows,mainX,cy,size*.82,!!bonusPixels[blade?'melee':type]);
    }
    if(modifier){
      const mx=cx+size*.34,my=cy+size*.20;
      disk(mx,my,size*.25);glyph(icons[type],mx,my,size*.40);
    }
    ctx.restore();
    // Fit and collision geometry use the original Gemini silhouette, never UI.
    texture.pmPickupSourceBounds={...bounds};
    texture.pmPickupSourceHash=meta.hash;
    texture.refresh();return key;
  }catch(error){scene.textures.remove(key);throw error;}
}

export function pickupTexture(scene, skin, type) {
  if(scene.gameConfig.artPolicy==='gemini-exact-v1')return geminiPickupTexture(scene,skin,type);
  const slot='loot_'+type;
  const advanced=scene.gameConfig.visualProfile==='advanced';
  if((scene.coherentWorld || advanced) && scene.gameConfig.assetMeta?.slots?.[slot] && scene.textures.exists(slot))return slot;
  const key = `loot-${skin}-${type}${advanced?'-advanced':''}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 28, 28);
  const ctx = tex.context;
  const palette = skins[skin];
  const color = { heart: '#ff688e', shield: palette.ward, gem: palette.gem }[type] || palette.boost;
  if(advanced && bonusPixels[type]){
    drawBonus(ctx,bonusPixels[type],color);
    tex.refresh();return key;
  }
  // Transparent silhouette, no opaque collectible card. Shared pixel outline.
  ctx.fillStyle = '#181528';
  const outline=icons[type];
  outline.forEach((row,y)=>[...row].forEach((pixel,x)=>{if(pixel!=='.')ctx.fillRect(5+x*2,13-outline.length+y*2,4,4);}));
  const rows = icons[type];
  ctx.globalAlpha = 1;
  rows.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    ctx.fillStyle = pixel === '3' ? '#fff3d4' : pixel === '2' ? color : '#70567e';
    ctx.fillRect(6 + x * 2, 14 - rows.length + y * 2, 2, 2);
  }));
  tex.refresh();
  return key;
}
