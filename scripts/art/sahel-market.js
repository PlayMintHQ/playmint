// Original PlayMint market scenery from Library First commit 2022b8f.
// Bake these canvas surfaces offline with bake-market.py.
const W=480;
function seeded(seed){let s=seed>>>0;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);}
function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');if(!x)throw Error('Canvas unavailable');x.imageSmoothingEnabled=false;return {c,x};}
function rect(x,c,a,b,w,h){x.fillStyle=c;x.fillRect(Math.round(a),Math.round(b),Math.round(w),Math.round(h));}
function poly(x,c,points){x.fillStyle=c;x.beginPath();points.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();}
function arch(x,a,b,w,h,c){rect(x,c,a+3,b,w-6,h);rect(x,c,a+1,b+3,w-2,h-3);rect(x,c,a,b+6,w,h-6);}
function building(x,a,base,w,h,p,r,detail=true){
 const top=base-h,side=Math.max(6,Math.floor(w*.18));
 rect(x,p[3],a+2,top+3,w, h-3);rect(x,p[1],a,top,w-side,h);rect(x,p[2],a+w-side,top,side,h);
 rect(x,p[0],a,top+1,3,h-2);rect(x,p[0],a-2,top-3,w+4,4);rect(x,p[3],a-1,top+4,w+2,2);
 for(let i=0;i<w-3;i+=10){if(r()>.3)rect(x,p[1],a+i,top-7,5,4);}
 if(!detail)return;
 for(let yy=top+10;yy<base-4;yy+=9)for(let xx=a+4;xx<a+w-side-2;xx+=8){if(r()>.63)rect(x,r()>.5?p[0]:p[2],xx,yy,2+Math.floor(r()*3),1);}
 for(let yy=top+13;yy<base-25;yy+=23){
  for(let xx=a+8;xx+10<a+w-side;xx+=20){
   arch(x,xx-2,yy-2,12,16,p[0]);arch(x,xx,yy,8,12,p[3]);rect(x,'#a8926a',xx+3,yy+3,1,7);rect(x,p[2],xx-2,yy+13,12,2);
  }
  rect(x,p[2],a+2,yy+18,w-side-3,1);
 }
 const door=a+Math.max(4,Math.floor((w-side-15)/2));arch(x,door-3,base-25,21,25,p[0]);arch(x,door,base-22,15,22,p[3]);rect(x,p[2],door+7,base-19,1,19);rect(x,p[0],door-4,base-2,23,2);
 // Exposed beam ends and small roof parapets.
 for(let xx=a+4;xx<a+w-side-4;xx+=12){rect(x,p[3],xx,top+8,4,2);rect(x,p[0],xx,top+7,4,1);}
}
function palm(x,a,base,h){
 rect(x,'#634337',a-2,base-h,4,h);rect(x,'#a77b51',a-2,base-h,1,h);
 for(let k=base-h+5;k<base;k+=6)rect(x,'#50372f',a-2,k,4,1);
 const y=base-h;poly(x,'#384b3f',[[a,y],[a-28,y+4],[a-37,y+17],[a-17,y+8],[a,y+4],[a+22,y+9],[a+34,y+19],[a+31,y+8],[a+13,y]]);
 poly(x,'#63795a',[[a,y],[a-22,y-12],[a-35,y-9],[a-18,y-5],[a,y+2],[a+17,y-14],[a+32,y-8],[a+18,y-6],[a,y+4]]);
 rect(x,'#a17b50',a-3,y+1,6,5);
}
function market(x,a,base,w,color,trim){
 rect(x,'#69473c',a+3,base-36,3,36);rect(x,'#69473c',a+w-5,base-36,3,36);
 rect(x,'#af8054',a+2,base-16,w-4,14);rect(x,'#654738',a+2,base-7,w-4,3);
 poly(x,color,[[a-4,base-29],[a+4,base-47],[a+w-3,base-47],[a+w+5,base-29]]);
 for(let j=0;j<w;j+=10)poly(x,trim,[[a+j,base-47],[a+j+4,base-47],[a+j+5,base-29],[a+j-3,base-29]]);
 rect(x,trim,a-4,base-29,w+9,3);for(let j=4;j<w-3;j+=12){rect(x,'#5b463c',a+j,base-21,8,5);rect(x,'#e3ac60',a+j+1,base-24,6,4);}
}
function farLayer(){const {c,x}=surface(W,300),r=seeded(71);
 const colors=['#746b90','#8d7994','#ab8998','#c89c95','#e1b09a','#f0c49d','#f6d2a7'];
 const horizon=x.createLinearGradient(0,0,0,246);
 colors.forEach((v,i)=>horizon.addColorStop(i/(colors.length-1),v));
 x.fillStyle=horizon;x.fillRect(0,0,W,300);
 // stepped sun disc and distant haze
 for(let y=-24;y<=24;y++){const dx=Math.floor(Math.sqrt(24*24-y*y));rect(x,'#f9dfa5',292-dx,100+y,dx*2,1);}
 for(let j=0;j<14;j++){const a=Math.floor(r()*W),y=56+Math.floor(r()*65);rect(x,'#ebc8ad',a,y,12+Math.floor(r()*24),2);}
 for(let a=-12;a<W;a+=12){let h=26+Math.round(9*Math.sin(a/32)+9*Math.cos(a/18));rect(x,'#b89994',a,196-h,12,h+104);}
 let a=-10;while(a<W){const w=15+Math.floor(r()*20),h=19+Math.floor(r()*39);building(x,a,228,w,h,['#c3a099','#ac8b8b','#957a80','#866f77'],r,false);a+=w+2;}
 rect(x,'#c29b84',0,228,W,72);return c;
}
function midLayer(){const {c,x}=surface(W,188),r=seeded(84),p=[['#e3b478','#bf855d','#98634c','#5e423c'],['#e9c090','#ce986f','#a3735b','#77534a'],['#d5a176','#b77958','#925a49','#5c413a']];
 let a=-15,i=0;while(a<W){const w=38+Math.floor(r()*27),h=54+Math.floor(r()*53);building(x,a,174,w,h,p[i++%p.length],r);a+=w+3;}
 // taller central civic tower with stepped buttresses, not a generic castle.
 building(x,211,172,49,139,p[1],r);rect(x,p[1][0],219,21,29,6);rect(x,p[1][1],224,10,19,12);rect(x,p[1][2],230,4,7,8);
 for(let k=0;k<4;k++){rect(x,p[1][3],205,43+k*21,8,3);rect(x,p[1][3],258,43+k*21,8,3);}
 rect(x,'#a97b5e',0,174,W,14);palm(x,56,176,81);palm(x,404,176,66);return c;
}
function nearLayer(){const {c,x}=surface(W,112),r=seeded(111);
 rect(x,'#a87b58',0,91,W,21);rect(x,'#d7ad79',0,91,W,2);
 for(let a=0;a<W;a+=3)if(r()>.56)rect(x,'#886045',a,96+Math.floor(r()*15),2,1);
 market(x,23,90,54,'#2e7975','#c1cc9a');market(x,116,90,64,'#a34e49','#e2b573');market(x,312,90,60,'#597b9b','#d4c38f');market(x,403,90,51,'#aa7243','#e5bd71');
 // Indigo textile hems, stitched diamonds and fabric hanging from the stalls.
 for(const a of [26,119,315,406]){
   rect(x,'#433c4d',a,75,18,14);rect(x,'#348780',a+1,75,15,12);
   for(let j=0;j<3;j++)poly(x,'#edc586',[[a+2+j*4,80],[a+4+j*4,78],[a+6+j*4,80],[a+4+j*4,82]]);
   rect(x,'#e1aa6a',a+1,85,15,1);
 }
 for(const a of [87,197,293,386]){rect(x,'#694b39',a,73,3,17);rect(x,'#e6bb68',a-2,69,7,5);rect(x,'#6a4936',a-1,67,5,2);}
 // Terracotta jars, bundles, and shadow at street level.
 for(const a of [8,83,205,269,382,469]){rect(x,'#8e4f42',a,79,10,9);rect(x,'#ba7455',a-2,81,14,7);rect(x,'#d69a6b',a,80,2,6);rect(x,'#60483b',a+2,77,6,2);}
 return c;
}
function terrain(h){const {c,x}=surface(128,h),r=seeded(99);rect(x,'#68483c',0,0,128,h);
 rect(x,'#d7b078',0,0,128,4);rect(x,'#ae8057',0,4,128,3);
 for(let y=8,row=0;y<h;y+=12,row++){for(let a=-16+(row%2)*8;a<128;a+=16){const colors=['#a77a57','#986b50','#ba895e','#b0815a'];rect(x,colors[Math.floor(r()*4)],a+1,y,14,10);rect(x,'#d3a474',a+1,y,14,1);rect(x,'#81563f',a+2,y+9,13,1);}}
 return c;
}
function crate(){const {c,x}=surface(48,48);rect(x,'#513a30',4,8,40,36);rect(x,'#99714a',6,10,36,32);rect(x,'#c69a62',6,10,36,5);for(let y=17;y<41;y+=8)rect(x,'#6c4a34',8,y,32,1);poly(x,'#d1a569',[[7,11],[11,11],[41,37],[41,41],[37,41],[7,15]]);rect(x,'#634735',6,10,4,32);rect(x,'#634735',38,10,4,32);return c;}
function courtyard() {
  const size=768, {c,x}=surface(size,size), random=seeded(407);
  const clay=['#a78268','#a57c64','#ac8167','#aa826b','#a37d64'];
  rect(x,'#916e5e',0,0,size,size);
  for(let y=0;y<size;y+=16) {
    for(let a=(y%32?-20:0);a<size;a+=40) {
      rect(x,clay[Math.floor(random()*clay.length)],a,y,39,15);
      rect(x,'#b28b70',a+1,y,37,1);
      const grain=a+Math.floor(random()*34);
      rect(x,'#aa856d',grain,y+5,3,1);
    }
  }
  // Inlaid geometric borders lie flush with the paving. Walls and cover
  // are separate physics objects owned by the mode.
  for(const inset of [37,51]) {
    x.strokeStyle='#866859';x.lineWidth=3;
    x.strokeRect(inset,inset,size-2*inset,size-2*inset);
  }
  function diamond(cx,cy,r,ink) {
    poly(x,ink,[[cx,cy-r],[cx+r,cy],[cx,cy+r],[cx-r,cy]]);
  }
  for(let i=64;i<size-50;i+=22) {
    for(const [a,b] of [[i,44],[44,i],[i,size-44],[size-44,i]]) diamond(a,b,4,'#c29a78');
  }
  for(const [a,b] of [[169,169],[599,169],[169,599],[599,599],[384,384]]) {
    const radius=a===384?73:29;
    for(const [scale,ink] of [[1,'#977261'],[.89,'#ba9274'],[.82,'#977668'],[.7,'#ad8870']]) diamond(a,b,radius*scale,ink);
    for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]) diamond(a+dx*radius*.35,b+dy*radius*.35,radius*.14,'#968071');
    diamond(a,b,radius*.16,'#c49b78');
  }
  // Indigo and ochre fragments form a sunburst mosaic in the plaza.
  // Light and shadow are baked once; nothing here suggests a solid wall.
  const center=384;
  for(let i=0;i<16;i++) {
    const angle=i*Math.PI/8, cs=Math.cos(angle), sn=Math.sin(angle);
    const point=(r,w)=>[center+r*cs-w*sn,center+r*sn+w*cs];
    const radius=i%2?54:69;
    poly(x,i%2?'#a46756':'#557679',[point(17,0),point(radius*.66,-5),point(radius,0),point(radius*.66,5)]);
    poly(x,'#c29b70',[point(27,0),point(radius*.66,-2),point(radius-4,0)]);
  }
  for(const [r,ink] of [[15,'#847365'],[11,'#cc9b68'],[6,'#688482']])diamond(center,center,r,ink);
  for(const [cx,cy] of [[164,384],[604,384],[384,164],[384,604]]) {
    for(let i=-5;i<=5;i++) {
      const px=cx+i*7;
      diamond(px,cy,5,i%2?'#af886b':'#897b71');
    }
  }
  const light=x.createLinearGradient(0,0,size,size);
  for(const [position,color] of [[0,'#4c465b30'],[.32,'#edc58621'],[.59,'#ffdea500'],[1,'#674d6133']])light.addColorStop(position,color);
  x.fillStyle=light;x.fillRect(0,0,size,size);
  // Translucent frond shadows enter only at the rim of the courtyard.
  for(const [a,b,rotation] of [[-14,126,-.5],[size+8,511,2.4],[80,size+11,-1.7]]) {
    x.save();x.translate(a,b);x.rotate(rotation);x.fillStyle='#534a5930';
    for(let j=0;j<7;j++){
      x.save();x.rotate(-.8+j*.25);x.beginPath();x.moveTo(0,0);
      x.quadraticCurveTo(55,-16,100,16);x.quadraticCurveTo(53,-7,0,3);x.fill();
      for(let k=1;k<=8;k++) {
        const xx=k*10,yy=k*k*.22-4;
        poly(x,'#534a5929',[[xx,yy],[xx+12,yy-14],[xx+5,yy+1],[xx+9,yy+13]]);
      }
      x.restore();
    }
    x.restore();
  }
  return c;
}
function coverTile() {
  const {c,x}=surface(64,64);
  // Straight-down striped awning. The engine clips this material to
  // each collidable cover block and supplies its outline and contact shadow.
  rect(x,'#316e70',0,0,64,64);
  for(let a=0;a<64;a+=16) {
    rect(x,'#d7ad75',a,0,7,64);
    rect(x,'#ad7557',a+6,0,2,64);
    rect(x,'#498982',a+9,0,2,64);
  }
  for(const y of [16,45]) {
    rect(x,'#394e54',0,y,64,3);
    for(let a=0;a<64;a+=8)poly(x,'#e3bf8a',[[a,y+1],[a+3,y-2],[a+6,y+1],[a+3,y+4]]);
  }
  return c;
}
function marketSurfaces() {
  return {sky:farLayer(),mid:midLayer(),near:nearLayer(),floor:terrain(64),
    ledge:terrain(24),obstacle:crate(),arena:courtyard(),cover:coverTile()};
}
