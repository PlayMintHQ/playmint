// Some generated sheets have a one-pixel printed grid inside the frame bounds.
// Inspect each cell independently so dark outlines on the actor are preserved.
export function cleanSpriteGrid(pixels,frames){
  const {data,width,height}=pixels;
  if(!frames || frames.rects || width!==frames.cols*frames.frameWidth || height!==frames.rows*frames.frameHeight)return false;
  const w=frames.frameWidth,h=frames.frameHeight;
  const dark=i=>data[i+3]>16 && Math.max(data[i],data[i+1],data[i+2])<104;
  let changed=false;
  for(let y=0;y<height;y+=h)for(let x=0;x<width;x+=w){
    const lines=[];
    function inspect(start,step,length){
      let hits=0;
      for(let j=0;j<length;j++)if(dark(start+j*step))hits++;
      if(hits>=length*.9)lines.push({start,step,length});
    }
    for(const edge of [0,1]){
      for(const col of [edge,w-1-edge])inspect(4*(y*width+x+col),4*width,h);
      for(const row of [edge,h-1-edge])inspect(4*((y+row)*width+x),4,w);
    }
    for(const {start,step,length} of lines){
      for(let j=0;j<length;j++){const i=start+j*step;if(dark(i))data[i+3]=0;}
      // Antialiasing can leave isolated dots one pixel inside the ruled margin.
      // Keep any edge pixel that connects to visible artwork further into the cell.
      for(let j=0;j<length;j++){
        const i=start+j*step;
        const inward=step===4 ? (start<4*((y+h/2)*width+x)?4*width:-4*width) : ((start/4)%width<x+w/2?4:-4);
        if(data[i+2*inward+3]<=16 && data[i+3*inward+3]<=16){
          data[i+3]=0;data[i+inward+3]=0;
        }
      }
      changed=true;
    }
  }
  return changed;
}

// Grounded strides share a contact line; airborne and special poses retain
// their authored offsets. Skip large offsets which may be intentional poses.
export function alignStrideFeet(pixels,frames){
  if(!frames?.clips?.run || frames.rects || pixels.width!==frames.cols*frames.frameWidth || pixels.height!==frames.rows*frames.frameHeight)return false;
  const {data,width}=pixels,w=frames.frameWidth,h=frames.frameHeight;
  const cells=frames.clips.run.map(index=>{
    const x=(index%frames.cols)*w,y=Math.floor(index/frames.cols)*h;
    let foot=-1;
    for(let row=h-1;row>=0&&foot<0;row--){
      let solid=0;
      for(let col=0;col<w;col++)if(data[((y+row)*width+x+col)*4+3]>100)solid++;
      if(solid>=2)foot=row;
    }
    return {x,y,foot};
  });
  const feet=cells.map(c=>c.foot).sort((a,b)=>a-b);
  if(!feet.length || feet[0]<0 || feet.at(-1)-feet[0]>h*.12)return false;
  const baseline=feet[Math.floor(feet.length/2)];
  for(const {x,y,foot} of cells){
    const shift=baseline-foot;
    if(!shift)continue;
    for(let k=0;k<h;k++){
      const row=shift>0?h-1-k:k,src=row-shift,start=((y+row)*width+x)*4;
      if(src<0||src>=h)data.fill(0,start,start+w*4);
      else data.copyWithin(start,start-shift*width*4,start-shift*width*4+w*4);
    }
  }
  return feet[0]!==feet.at(-1);
}

// A grounded stride and its first passing pose sometimes repeat the same legs.
// Use the character's own bent-knee takeoff drawing between those contacts.
export function recoverPassingPose(pixels,frames){
  const run=frames?.clips?.run,jump=frames?.clips?.jump;
  if(run?.length!==4 || !jump?.length || frames.rects || run.includes(jump[0]))return false;
  const {width,height,data}=pixels,w=frames.frameWidth,h=frames.frameHeight;
  if(width!==w*frames.cols || height!==h*frames.rows)return false;
  const offset=index=>4*((index%frames.cols)*w+Math.floor(index/frames.cols)*h*width);
  const fraction=(a,b)=>{
    let union=0,different=0;
    for(let y=Math.floor(h*.57);y<h;y++)for(let x=0;x<w;x++){
      const i=4*(y*width+x)+3,left=data[a+i]>100,right=data[b+i]>100;
      if(left||right)union++;
      if(left!==right)different++;
    }
    return union?different/union:0;
  };
  const [contact,passing,extension]=run.map(offset),takeoff=offset(jump[0]);
  if(fraction(contact,passing)>.16 || fraction(contact,takeoff)<.25 || fraction(takeoff,extension)<.25)return false;
  for(let y=0;y<h;y++)data.copyWithin(passing+4*y*width,takeoff+4*y*width,takeoff+4*(y*width+w));
  return true;
}
