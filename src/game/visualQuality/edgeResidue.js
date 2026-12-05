// Detect a high-frequency, light/dark two-tone pattern surrounding a cutout.
export function patternedBorderResidue({width,height,data}) {
  if(width<12||height<12)return false;
  const lum=i=>(data[i*4]*.299+data[i*4+1]*.587+data[i*4+2]*.114);
  let edge=0,flips=0,light=0,dark=0;
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
    const i=y*width+x;
    if(data[i*4+3]<160)continue;
    const around=[i-1,i+1,i-width,i+width,i-width-1,i-width+1,i+width-1,i+width+1];
    if(!around.some(j=>data[j*4+3]<32))continue;
    edge++;
    const l=lum(i);if(l>175)light++;if(l<75)dark++;
    if(around.some(j=>data[j*4+3]>=160&&Math.abs(l-lum(j))>110))flips++;
  }
  return edge>=40 && light>=edge*.16 && dark>=edge*.16 && flips>=edge*.48;
}
