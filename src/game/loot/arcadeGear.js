// Pixel-scale silhouettes, laminated materials and six individually drawn
// effects. Frames share an origin so powers never move the actual projectile.
const sparks=['#8659b4','#ca95ff','#efe3ff'];
export function shotTexture(scene,id,power) {
  const phase=Math.floor(scene.time.now/55)%6;
  const key=['arcade-shot',id,power||'base',phase].join('-');
  if (scene.textures.exists(key)) return key;
  const tex=scene.textures.createCanvas(key,64,40),c=tex.context;
  const poly=(color,points)=>{
    c.fillStyle=color;c.beginPath();
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.closePath();c.fill();
  };
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const jitter=[0,2,-1,3,1,-2][phase];
  if (['fire','arcane','explosive'].includes(id)) {
    const ramp=id==='arcane'?sparks:id==='fire'?['#c84539','#ff8c35','#ffeb98']:['#ae453e','#ff984e','#ffe6ab'];
    for(let i=0;i<3;i++){
      const y=20+(i-1)*5;
      poly(ramp[i%2],[[6+i*3+jitter,y+jitter],[26,y-3],[37,y-6],[48,y],[32,y+4]]);
    }
    poly(ramp[1],[[31,17],[38,12],[48,13],[55,19],[52,25],[42,28],[33,24]]);
    poly(ramp[2],[[36,19],[43,15],[50,17],[52,21],[46,24],[39,23]]);
    if(id==='explosive'){rect('#5d3544',42,17,7,7);rect('#fff4c1',46,15,3,3);}
  } else if(id==='ice') {
    poly('#408abe',[[8,23],[29,14+jitter],[56,16],[42,26],[25,28]]);
    poly('#adfaff',[[18,22],[36,15],[55,16],[34,21]]);
    poly('#e7ffff',[[34,21],[55,16],[44,23]]);
    rect('#b9edff',9+jitter,15,5,2);
  } else if(id==='lightning'){
    const a=18+jitter;
    poly('#cd83fb',[[2,23],[24,a-6],[26,a],[47,11+jitter],[44,17],[61,16],[34,26],[38,20],[18,26],[19,22]]);
    poly('#fff1ad',[[10,22],[25,a-3],[24,21],[48,14+jitter],[40,20],[55,17],[38,23],[41,18],[21,24],[22,20]]);
  } else if(id==='boomerang'||id==='thrower'){
    c.translate(36,20);c.rotate(phase*Math.PI/3);
    const blades=id==='thrower'?4:2;
    for(let i=0;i<blades;i++){
      poly('#553848',[[0,4],[-7,-1],[-12,-14],[-9,-17],[1,-7],[6,-3]]);
      poly('#eab364',[[0,2],[-5,-2],[-10,-14],[-4,-9],[4,-4]]);
      rect('#fff1a7',-9,-13,4,2);
      c.rotate(id==='thrower'?Math.PI/2:2.1);
    }
    c.resetTransform();
  } else {
    rect('#573f3b',10,19,37,4);rect('#ecba78',10,19,35,1);
    poly('#f0d7b7',[[5,13],[13,13],[23,19],[15,19]]);
    poly('#c07853',[[5,27],[14,21],[22,21],[14,27]]);
    poly('#b4cddd',[[43,14],[58,20],[43,26],[46,21]]);
    poly('#f8ebcc',[[43,14],[58,20],[45,19]]);
  }
  if(['pierce','rapid','triple'].includes(power)) {
    const color=power==='pierce'?'#d4adff':power==='triple'?'#85d5ff':'#ffe99b';
    for(let i=0;i<3;i++)rect(color,2+i*5+jitter,15+i*4,5+i,1);
  }
  tex.refresh();tex.setFilter(1);return key;
}

export function paintFittings(c,id) {
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  if(id==='chest'||id==='crate'){
    for(let i=0;i<5;i++){
      rect('#6b4236',10,18+6*i,45,2);rect('#cf9760',12+i,18+6*i,22-i,1);
    }
    for(const x of [10,48]){
      rect('#3f3647',x,13,7,41);rect(id==='chest'?'#bd8547':'#6e7680',x+1,14,4,38);
      for(const y of [16,30,48])rect('#f5d399',x+2,y,2,2);
    }
    if(id==='chest'){
      rect('#3b2b35',7,31,49,5);rect('#edba5e',8,31,48,2);
      rect('#af8244',26,28,12,12);rect('#f6d580',27,28,10,3);rect('#513743',30,33,3,5);
    }
  } else if(['axe','spear','sword','wand','bow'].includes(id)) {
    c.save();c.clip(new Path2D(id==='bow'?'M12 5Q64 19 46 58Q51 26 12 5Z':'M6 57L48 7L58 5L24 48L14 61Z'));
    for(let i=0;i<6;i++)rect('#a56a45',10+i*2,53-i*2,10,2);
    rect('#fff2c4',35,21,15,2);rect('#f3c06b',22,37,12,2);c.restore();
  } else if(id==='heart'){
    rect('#fcabb1',11,15,8,2);rect('#fff2c9',10,17,4,4);
    rect('#c93e61',27,47,8,2);
  }
}
