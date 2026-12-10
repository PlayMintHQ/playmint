// Original PlayMint mechanical cast from Library First commit 6b65f41.
function vehicleFrames(){
 return {view:'topdown',frameWidth:192,frameHeight:192,cols:4,rows:4,runFrameCount:4,idleFrameIndex:4,idleBox:{left:24,top:34,right:174,bottom:158},attackFrameIndex:6,hurtFrameIndex:10,clips:{run:[0,1,2,3],walk:[0,1,2,3],move:[0,1,2,3],idle:[4,5],fire:[6,7,8,9],attack:[6,7,8,9],hurt:[10,11],death:[12,13,14,15]}};
}
// Paint a hard-surface bevel that survives minification on a phone.
function armor(ctx, points, light, shade, edge) {
  const gradient=ctx.createLinearGradient(22,20,71,74);
  gradient.addColorStop(0,light);gradient.addColorStop(.51,light);
  gradient.addColorStop(.54,shade);gradient.addColorStop(1,shade);
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();ctx.fillStyle=gradient;ctx.fill();ctx.strokeStyle=edge;ctx.lineWidth=1.2;ctx.stroke();
}
function lamp(ctx,x,y,r,color) {
  const glow=ctx.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,'#ffffe5');glow.addColorStop(.2,color+'ed');
  glow.addColorStop(.48,color+'84');glow.addColorStop(1,color+'00');
  ctx.fillStyle=glow;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function machine(x,kind,i){
 const tank=kind==='tank'||kind==='boss',drone=kind==='drone',friendly=kind==='player';
 const accent=friendly?'#6cdeff':tank?'#ff9b55':'#f573c7';
 const boss=kind==='boss';
 const box=(a,b,w,h,r,fill,stroke='#182536')=>{x.beginPath();x.roundRect(a,b,w,h,r);x.fillStyle=fill;x.fill();x.strokeStyle=stroke;x.lineWidth=1.5;x.stroke();};
 const metal=x.createLinearGradient(20,20,65,75);metal.addColorStop(0,friendly?'#e1f4ff':'#b8c9d5');metal.addColorStop(.22,'#859cab');metal.addColorStop(.48,'#465f73');metal.addColorStop(.7,'#344b60');metal.addColorStop(1,'#1c2a39');
 x.save();x.globalAlpha=i>=12?Math.max(.12,1-(i-11)*.23):1;
 x.fillStyle='#09142066';x.beginPath();x.ellipse(47,51,38,28,0,0,Math.PI*2);x.fill();
 if(tank){
  for(const yy of [18,62]){box(12,yy,58,16,5,'#202b39');for(let j=0;j<7;j++){const xx=15+j*8;box(xx,yy+2+(i%2),5,11,1,'#536675');}}
  box(20,27,51,42,8,metal);box(25,31,40,34,8,'#354e64');box(40,34,25,28,7,metal);
  box(55-(i>=6&&i<=9?2:0),42,32,12,2,'#536d83');box(80,40,7,16,2,'#182c40');
  box(23,35,5,5,1,accent);box(23,56,5,5,1,accent);
  for(const yy of [26,67]){box(26,yy,27,3,1,'#829bab');for(let n=0;n<3;n++)box(33+n*7,yy,2,3,0,'#283746');}
  for(const yy of [35,55]){box(30,yy,8,6,1,'#203346');box(31,yy+1,6,1,0,'#a9c2ce');}
  box(43,38,14,20,4,'#293d50');box(45,40,9,16,2,metal);box(48,43,3,10,1,accent);
  if(boss){for(const yy of [29,61]){box(32,yy,39,7,2,metal);box(67,yy-1,15,9,1,'#24394d');box(78,yy+1,4,5,1,accent);}box(31,41,9,14,2,'#ffb466');box(33,43,5,10,1,'#f9e6aa');}
 }else if(drone){
  for(const yy of [24,62]){box(15,yy-5,25,18,8,'#344e64');x.fillStyle=accent;x.beginPath();x.arc(24,yy+4,5+i%2,0,Math.PI*2);x.fill();}
  x.beginPath();x.moveTo(27,48);x.lineTo(44,23);x.lineTo(75,35);x.lineTo(85,48);x.lineTo(75,61);x.lineTo(44,73);x.closePath();x.fillStyle=metal;x.fill();x.strokeStyle='#192b3b';x.stroke();
  box(49,39,22,18,8,'#203c55');box(65,44,21,8,2,'#7898ab');box(56,44,8,6,2,accent);
  for(const yy of [30,66]){box(36,yy-3,24,7,3,metal);box(38,yy-1,15,2,1,'#b1c8d6');box(57,yy-1,5,3,1,accent);}
  for(const yy of [28,66]){x.strokeStyle='#94bbca';x.lineWidth=1.4;x.beginPath();x.arc(24,yy,7,0,Math.PI*2);x.stroke();}
  box(74,42,11,12,2,'#1a2c3b');box(83,46,5,4,1,accent);
 }else{
  const leg=i<4?(i%2?4:-4):0;box(19+leg,28,21,16,5,metal);box(19-leg,52,21,16,5,metal);
  box(29,30,30,36,9,metal);box(44,35,23,26,8,'#354d65');box(59,38,5,20,2,accent);
  box(31,20,23,13,5,'#667d90');box(31,63,23,13,5,'#667d90');
  box(52,26,22,12,3,metal);box(68,28,19,8,2,'#263b4b');box(81,27,5,10,1,accent);
  // Distinct armored humanoid silhouette: helmet, visor, articulated joints,
  // chest plating and a rifle attached to the right arm.
  box(42,38,19,20,6,metal);box(54,41,7,14,3,'#182c42');box(58,43,3,10,1,accent);
  for(const yy of [22,65]){box(33,yy,13,9,3,metal);box(37,yy+2,7,2,1,accent);}
  for(const yy of [31,57]){box(23,yy,7,7,2,'#263a4d');box(24,yy+1,5,2,1,'#92a9ba');}
  box(63,27,19,11,2,'#25384b');box(66,29,12,2,1,'#a4bac8');box(78,30,9,5,1,accent);
 }
 if(friendly){
  for(const yy of [18,62]){
   armor(x,[[27,yy+11],[31,yy+1],[47,yy],[56,yy+5],[50,yy+13],[34,yy+14]],'#e3ded0','#69849a','#233845');
   x.fillStyle='#efa758';x.fillRect(32,yy+3,10,3);
  }
  armor(x,[[36,37],[44,31],[56,33],[64,42],[61,57],[50,63],[38,58]],'#e4dfc9','#839ba9','#253845');
  armor(x,[[49,39],[58,39],[63,45],[60,54],[51,55]],'#1c8592','#195567','#1a3945');
  x.fillStyle='#b8fff6';x.fillRect(58,43,3,9);
  for(const yy of [34,59])lamp(x,19,yy,i%3+7,'#3be5ef');
  for(const yy of [21,65]){
   x.fillStyle='#31dfe5';x.fillRect(33,yy+1,15,4);
   x.fillStyle='#d5fff9';x.fillRect(33,yy+1,10,1.5);
  }
  x.fillStyle='#8cffff';x.fillRect(56,41,4,13);
 }else if(drone){
  for(const sy of [-1,1]){
   const wing=[[25,48+sy*18],[38,48+sy*32],[61,48+sy*26],[66,48+sy*18],[44,48+sy*20]];
   armor(x,wing,'#e294ae','#8a4066','#482e4b');lamp(x,25,48+sy*21,8+i%2,'#ff77bf');
  }
  armor(x,[[43,39],[54,33],[71,42],[75,48],[58,52],[46,49]],'#edd6bd','#ad6384','#462e45');
  for(const sy of [-1,1]){
   x.strokeStyle='#ffacdc';x.lineWidth=3;x.beginPath();
   x.moveTo(32,48+sy*23);x.lineTo(41,48+sy*29);x.lineTo(54,48+sy*25);x.stroke();
  }
 }else if(tank){
  for(const yy of [23,62]){
   armor(x,[[21,yy+2],[36,yy],[62,yy],[68,yy+4],[61,yy+9],[24,yy+8]],'#dbab75','#936047','#423844');
   x.fillStyle='#343849';for(const bx of [30,39,48])x.fillRect(bx,yy+2,3,5);
  }
  armor(x,[[38,41],[43,34],[54,36],[62,42],[59,54],[45,58],[38,52]],'#d5afa1','#966952','#4c4145');
  x.fillStyle='#ffe0a2';x.fillRect(48,38,5,10);
  for(const yy of [25,63]){
   x.fillStyle='#ffc170';x.fillRect(27,yy,23,3);
   x.fillStyle='#ffe5ad';x.fillRect(27,yy,12,1.5);
  }
  lamp(x,69,46,6,'#ffab62');
 }
 if(i>=6&&i<=8){const y=tank||drone?48:32;x.fillStyle=accent+'88';x.beginPath();x.arc(87,y,5+i%2,0,Math.PI*2);x.fill();x.fillStyle=i===6?'#fffad4':accent;x.beginPath();x.moveTo(87,y-5);x.lineTo(95,y);x.lineTo(87,y+5);x.closePath();x.fill();}
 if(i===10||i===11){x.strokeStyle='#ffae91';x.lineWidth=2;x.strokeRect(16,18,65,58);}
 x.restore();
}

function bakeVehicle(kind) {
  const frames = vehicleFrames();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 4 * frames.frameWidth;
  const ctx = canvas.getContext('2d');
  for (let frame=0; frame<16; frame++) {
    ctx.save();
    ctx.translate(frame%4*frames.frameWidth, Math.floor(frame/4)*frames.frameHeight);
    ctx.scale(2,2);
    machine(ctx,kind,frame);
    ctx.restore();
  }
  return canvas.toDataURL();
}
