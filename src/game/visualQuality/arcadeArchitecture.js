// The skyline is non-collidable. Its values stay below the foreground lip.
// Geometry is authored in tile coordinates and repeats every 512 world pixels.
export function paintArcadeArchitecture(c, forest) {
  function block(x,y,w,h,top,face) {
    c.fillStyle=face;c.fillRect(x,y,w,h);
    c.fillStyle=top;c.fillRect(x,y,w,2);
    c.fillStyle='rgba(20,20,37,.55)';c.fillRect(x+w-2,y+2,2,h-2);
  }
  if (forest) {
    for(let i=0;i<5;i++){
      const x=24+i*75,y=[37,41,46,49,53][i];
      // Truncated aqueduct, with separate voussoirs around the opening.
      for(let j=0;j<7;j++)block(x,y+j*12,18,12,'#8e8995','#606777');
      for(let j=0;j<11;j++){
        const angle=Math.PI*j/10;
        const bx=Math.round(x+44+35*Math.cos(angle)),by=Math.round(y+27-35*Math.sin(angle));
        block(bx-5,by-5,11,11,'#92909c','#626977');
      }
      for(let j=0;j<4;j++)block(x+j*18,y-12,18,8,'#929c91','#616f72');
      c.fillStyle='#445d5b';
      for(let j=0;j<4;j++)c.fillRect(x+4*j,y-12,3,7+(i*9+j*11)%25);
    }
  } else {
    for(const [x,y] of [[15,38],[221,50],[408,29]]){
      block(x,y,62,100,'#a58177','#67515a');
      block(x-4,y-4,70,7,'#ad8d83','#4b4050');
      for(let j=0;j<3;j++){
        const top=y-29-(j%2)*18;
        block(x+4+j*19,top,10,y-top,'#8e746e','#4c414e');
        block(x+2+j*19,top-3,14,4,'#a98370','#64525b');
        block(x+7+j*19,y+16,7,10,'#edac68','#b97456');
      }
      block(x+54,y+10,100,8,'#a7857b','#4f414d');
      for(let j=0;j<5;j++)block(x+60+j*20,y+9,4,10,'#bf9b84','#6c5761');
      c.strokeStyle='#5e4d59';c.lineWidth=3;c.beginPath();
      c.moveTo(x+62,y+19);c.lineTo(x+113,y+47);c.lineTo(x+150,y+19);c.stroke();
    }
  }
}

export function paintArenaCover(c) {
  c.fillStyle='#252839';c.fillRect(22,39,145,27);
  c.fillStyle='#59626c';c.fillRect(24,40,141,3);
  for(let i=0;i<13;i++){
    const x=27+i*10;
    c.fillStyle='#434953';c.fillRect(x,46,7,16);
    c.fillStyle='#69717b';c.fillRect(x,46,2,12);
  }
  c.fillStyle='#152a3a';c.fillRect(45,28,102,5);
  c.fillStyle='#64cada';c.fillRect(47,29,55,2);c.fillRect(110,29,33,2);
}
