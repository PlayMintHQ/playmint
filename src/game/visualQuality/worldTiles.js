// Tile vocabulary in world-space pixels, shared by the Creator and the private
// comparison. Material selects geometry; family selects the drawing technique.
const materials = {
  forest:['#232938','#3c4250','#58616a','#80877a','#aaa88c','#68794a','#a8bb66'],
  lava:['#2c2338','#503145','#734255','#996057','#bd8264','#cf683c','#ffc56b'],
  stone:['#47383a','#795848','#aa805d','#cea371','#ead298','#ac8456','#efc975'],
  earth:['#382b35','#694440','#96634d','#b98460','#e0af79','#877049','#c1a665'],
  timber:['#272634','#4e3540','#795448','#9e7561','#bd9982','#637755','#9baf71'],
  reef:['#142a40','#21445a','#36646f','#57918c','#94bcab','#d08279','#f2ac91'],
  alloy:['#202734','#384356','#4d5b70','#73889b','#a1b3bd','#a47a41','#e9bc67']
};
export function tileMaterial(direction) {
  const name=direction.tiles || direction.theme;
  return {space:'alloy',city:'alloy',desert:'stone'}[name] || (materials[name]?name:null);
}
function noise(x,y) {
  const n=Math.sin(12.9898*x+78.233*y)*43758.5453;
  return n-Math.floor(n);
}
export function rpgTerrain(material, body=false) {
  const pal=materials[material];
  if (!pal) return null;
  const tile=document.createElement('canvas');tile.width=256;tile.height=96;
  const c=tile.getContext('2d');
  const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const poly=(points,color)=>{
    c.fillStyle=color;c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fill();
  };
  box(0,0,256,96,pal[0]);
  const metal=material==='alloy', wood=material==='timber', width=metal?64:wood?64:32;
  const height=metal?32:wood?12:24;
  for(let row=-1;row<=96/height;row++){
    for(let i=-1;i<=256/width;i++){
      const n=(i+256/width)%(256/width), level=(row+96/height)%(96/height);
      const shift=metal?0:(row%2)*width/2;
      const x=i*width+shift,y=row*height;
      const jag=metal||wood?1:3+Math.floor(6*noise(n,level));
      const shoulder=y+jag, left=x+1, right=x+width-1;
      const surface=1+Math.floor(noise(n+15,level+9)*2);
      poly([[left+jag,y+1],[right-2,y+2],[right,shoulder+1],[right-1,y+height-4],
        [right-4,y+height-1],[left+3,y+height-2],[left,shoulder+2]],pal[surface]);
      poly([[left+jag,y+1],[right-3,y+2],[right-5,y+5],[left+jag+3,y+4],[left+1,shoulder+5],[left,shoulder+2]],pal[3]);
      poly([[right-1,shoulder+4],[right-1,y+height-3],[right-5,y+height-1],[left+5,y+height-2],
        [left+8,y+height-4],[right-7,y+height-5]],pal[1]);
      box(left+jag+1,y+2,4+Math.floor(noise(n,level+7)*8),1,pal[4]);
      for(let k=0;k<8;k++){
        const px=x+5+Math.floor(noise(n*13+k,level)*(width-12));
        const py=y+5+Math.floor(noise(level*11+k,n)*(height-10));
        box(px,py,wood?7:2+(k%4),1,k%3?pal[surface]:pal[3]);
      }
      if(metal)for(const px of [left+4,right-5]){
        box(px,y+5,3,3,pal[0]);box(px,y+5,2,1,pal[4]);
      }
      if(material==='lava' && noise(n+2,level)>.6){
        poly([[right-1,shoulder],[right-3,shoulder+6],[right,y+height-6],[right-2,y+height],
          [right+1,y+height-5],[right-1,shoulder+7]],pal[5]);
      }
    }
  }
  if(!body){
    for(let x=0;x<256;x+=4){
      const h=3+Math.round(3*Math.sin(x*Math.PI/32)+3*noise(x,3));
      box(x,0,4,h+4,pal[1]);box(x,0,4,h+1,pal[5]);box(x,0,4,2,pal[6]);
      if(material==='forest' || material==='reef'){
        box(x+1,h,2,3+Math.floor(5*noise(x,1)),pal[5]);box(x+1,h,1,2,pal[6]);
      }
    }
  }
  return tile;
}

// Render the cliff below the lip using the same stone or metal as its top.
// For painted families the material comes from their actual environment sheet.
export function bankTexture(scene,family,artwork) {
  const material=tileMaterial(scene.visualDirection||{theme:scene.artThemeKey});
  const source=scene.comparisonGround?.() || scene.textures.get(artwork.texture)?.getSourceImage();
  const key=['bank',family,material,scene.gameConfig.gameId || artwork.texture].join('-');
  if (scene.textures.exists(key)) return key;
  const tex=scene.textures.createCanvas(key,256,96), c=tex.context;
  const surface=family==='retro' && rpgTerrain(material,true);
  if(surface)c.drawImage(surface,0,0);
  else if(source){
    c.drawImage(source,0,source.height*.24,source.width,source.height*.76,0,0,256,96);
    const shade=c.createLinearGradient(0,0,0,96);
    shade.addColorStop(0,'rgba(24,16,30,.19)');shade.addColorStop(1,'rgba(24,16,30,.52)');
    c.fillStyle=shade;c.fillRect(0,0,256,96);
  }
  tex.refresh();tex.setFilter(family==='retro'?1:0);return key;
}
