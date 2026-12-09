// Pure geometry and diagnostics shared by the authored-rig path and tests.
// Layout selected before requesting artwork; no retry or provider switching on refusal.
export const RIG_GRID=Object.freeze({cols:3,rows:2,canvas:{width:960,height:640},aspectRatio:'3:2'});
export const RIG_ORDER=Object.freeze(['head','torso','upperArm','foreArm','thigh','shin']);
export function gridRigPrompt(chroma,{subject='',style='',direct=false,guide=false}={}){
 const background=chroma==='green'?'solid pure green #00FF00':'solid pure magenta #FF00FF';
 return (direct?'Create original 2D game character artwork matching this description: '+JSON.stringify(subject)+'. Visual style: '+style+'. Keep the specified face, outfit, colors and proportions consistent across all parts. '+(guide?'Image 1 is only a geometry template, NOT the requested character. Follow its six disconnected single-piece silhouettes and positions exactly; replace the gray guide with the requested appearance. ':''):'Create a 2D game character construction kit from Image 1. Preserve exact identity, face, outfit, colors, lighting and pixel scale. ')+'Exactly SIX isolated components in a regular grid, three columns by two rows, read left to right. Top row: head and neck in upright right-facing side profile; torso including hips with no limbs; one upper arm hanging vertically shoulder at top. Bottom row: one forearm and hand hanging vertically elbow at top; one thigh vertically hip at top; one lower leg with foot pointing right and knee at top. One complete component per cell, same relative character scale, centered, wide empty gutters on all sides. This is a modular construction kit, not a row of character poses: head without torso; torso without head, arms or legs; upper arm stops at elbow; forearm stops at elbow and includes hand; thigh stops at knee; shin starts at knee and includes shoe. Never draw busts, paired limbs or whole legs. '+background+' background not present in the components. No cell borders, lettering, props, scenery, numbers or extra pieces.';
}
export function rigPartGeometry(parts){
 if(!parts||RIG_ORDER.some(k=>!parts[k]||!Number.isFinite(parts[k].width)||!Number.isFinite(parts[k].height)||parts[k].width<4||parts[k].height<4))return 'missing-or-empty-part';
 const {head,torso,upperArm,foreArm,thigh,shin}=parts;
 if(head.height>torso.height*1.35||head.width>torso.width*1.6||torso.width*torso.height<head.width*head.height*.8)return 'head-torso-proportions';
 if([upperArm,foreArm,thigh,shin].some(p=>p.height<p.width*1.15||p.width>torso.width*.8||p.height>torso.height*1.8))return 'limb-proportions';
 return null;
}
export function rigCellIssue({bounds,width,height,componentAreas=[],boxed=false,residue=0}){
 if(!bounds||!width||!height)return 'empty';
 if(boxed||residue>.035)return 'background';
 if(bounds.minX<2||bounds.minY<2||bounds.maxX>=width-2||bounds.maxY>=height-2)return 'clipped';
 const areas=componentAreas.filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>b-a);
 if(!areas.length)return 'empty';
 // A second significant detached shape is never silently removed.
 if(areas.slice(1).some(n=>n>=Math.max(8,areas[0]*.1)))return 'multiple-parts';
 return null;
}
export function actorLaneCount(mode,fast){return fast&&mode!=='runner'?2:1;}

// Segment on the entire matte before assigning the ordered 3x2 layout.
// A valid part may cross an imaginary grid line. A part touching the actual
// outer image edge, an overlapping part or an ambiguous order still fails.
export function locateRigComponents(rgba,width,height){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<12||height<12||width*height>4194304||rgba?.length!==width*height*4)return {issue:'grid-count'};
 const seen=new Uint8Array(width*height),queue=new Int32Array(width*height),parts=[];
 for(let k=0;k<seen.length;k++){
  if(seen[k]||rgba[k*4+3]<16)continue;
  let read=0,end=1,minX=width,minY=height,maxX=-1,maxY=-1;queue[0]=k;seen[k]=1;
  while(read<end){
   const j=queue[read++],x=j%width,y=(j/width)|0;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const nx=x+dx,ny=y+dy;if(nx<0||nx>=width||ny<0||ny>=height)continue;
    const n=ny*width+nx;if(!seen[n]&&rgba[n*4+3]>=16){seen[n]=1;queue[end++]=n;}
   }
  }
  if(end>2)parts.push({minX,minY,maxX,maxY,area:end});
  if(parts.length>6)return {issue:'grid-count'};
 }
 if(parts.length!==6)return {issue:'grid-count'};
 if(parts.some(b=>b.minX<2||b.minY<2||b.maxX>=width-2||b.maxY>=height-2))return {issue:'outer-edge-clipped'};
 const cx=b=>(b.minX+b.maxX)/2,cy=b=>(b.minY+b.maxY)/2;
 parts.sort((a,b)=>cy(a)-cy(b));
 const top=parts.slice(0,3),bottom=parts.slice(3);
 // Both rows must have distinct vertical spans; do not guess the anatomy
 // when the artwork has ignored the requested layout.
 if(Math.max(...top.map(b=>b.maxY))>=Math.min(...bottom.map(b=>b.minY)))return {issue:'ambiguous-layout'};
 for(const row of [top,bottom]){
  row.sort((a,b)=>cx(a)-cx(b));
  if(row.some((b,i)=>i>0&&row[i-1].maxX>=b.minX))return {issue:'ambiguous-layout'};
 }
 const ordered=[...top,...bottom];
 const geometry=Object.fromEntries(RIG_ORDER.map((k,i)=>[k,{width:ordered[i].maxX-ordered[i].minX+1,height:ordered[i].maxY-ordered[i].minY+1}]));
 const issue=rigPartGeometry(geometry);
 return issue?{issue}:{parts:ordered,issue:null};
}

// Narrow geometric guard for the guide-driven, adult-proportioned rig.
// It deliberately rejects oversized full busts/whole limbs, including the
// observed six-part image which was not actually an anatomical kit.
export function guidedRigGeometry(parts){
 const issue=rigPartGeometry(parts);if(issue)return issue;
 const {head,torso,upperArm,foreArm,thigh,shin}=parts;
 if(head.height>torso.height*.9||head.width>torso.width*.85)return 'guide-proportions';
 if([upperArm,foreArm].some(p=>p.height>torso.height*.85||p.width>torso.width*.55))return 'guide-proportions';
 if([thigh,shin].some(p=>p.height>torso.height*1.12||p.width>torso.width*.75))return 'guide-proportions';
 return null;
}
