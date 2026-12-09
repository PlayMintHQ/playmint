// Pure geometry and diagnostics shared by the authored-rig path and tests.
// Layout selected before requesting artwork; no retry or provider switching on refusal.
export const RIG_GRID=Object.freeze({cols:3,rows:2,canvas:{width:960,height:640},aspectRatio:'3:2'});
export const RIG_ORDER=Object.freeze(['head','torso','upperArm','foreArm','thigh','shin']);
export function gridRigPrompt(chroma,{subject='',style='',direct=false}={}){
 const background=chroma==='green'?'solid pure green #00FF00':'solid pure magenta #FF00FF';
 return (direct?'Create original 2D game character artwork matching this description: '+JSON.stringify(subject)+'. Visual style: '+style+'. Keep the specified face, outfit, colors and proportions consistent across all parts. ':'Create a 2D game character construction kit from Image 1. Preserve exact identity, face, outfit, colors, lighting and pixel scale. ')+'Exactly SIX isolated components in a regular grid, three columns by two rows, read left to right. Top row: head and neck in upright right-facing side profile; torso including hips with no limbs; one upper arm hanging vertically shoulder at top. Bottom row: one forearm and hand hanging vertically elbow at top; one thigh vertically hip at top; one lower leg with foot pointing right and knee at top. One complete component per cell, same relative character scale, centered, wide empty gutters on all sides. '+background+' background not present in the components. No cell borders, lettering, props, scenery, numbers or extra pieces.';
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
