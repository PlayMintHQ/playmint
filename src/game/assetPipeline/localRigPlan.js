// Selection is made BEFORE any motion provider request. Never switch to a rig
// after a provider safety refusal. The original source identity must survive.
export function localRigEligible({mode,family,role,subject,worldPrompt=''}) {
 if(!['runner','platformer'].includes(mode)||!['retro','illustrated','cinematic'].includes(family))return false;
 const s=String(subject||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const p=String(worldPrompt||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 // Explicit unarmed two-legged humanoids only. Reject incompatible morphology,
 // accessories and held items the six-piece renderer cannot faithfully preserve.
 const humanoid=/\b(?:human|humanoid|person|man|woman|adult|runner|athlete|robot|adventurer|explorer|fighter|guard|martial artist|humain|humanoide|personne|homme|femme|adulte|coureur|athlete|aventurier|explorateur|combattant)\b/;
 const unarmed=/\b(?:unarmed|empty hands|bare handed|bare-handed|no weapons|sans arme|mains nues)\b/;
 const unsupported=/\b(?:sword|blade|dagger|spear|staff|bow|gun|rifle|pistol|shield|weapon|wand|axe|hammer|scythe|cape|cloak|wings?|tail|tentacles?|quadruped|animal|wolf|fox|dog|cat|horse|dragon|snake|spider|vehicle|tank|spaceship|wheels?|wheeled|rolling|tracks|drone|beetle|hovering|four.legged|epee|lance|bouclier|pistolet|fusil|hache|ailes?|queue|cape|loup|renard|chien|chat|cheval|serpent|araignee)\b/;
 // "no weapons" is an allowed phrase, not permission to ignore named equipment.
 const removeNegation=t=>t.replace(/\b(?:no weapons|sans arme)\b/g,'');
 const explicitPlayer=role==='player'&&humanoid.test(p)&&unarmed.test(p);
 return (humanoid.test(s)||explicitPlayer)&& (unarmed.test(s)||explicitPlayer)&&!unsupported.test(removeNegation(s))&&!unsupported.test(removeNegation(p));
}

const idle={nearThigh:3,nearFlex:5,farThigh:-3,farFlex:5,nearArm:4,nearElbow:16,farArm:-4,farElbow:16,lean:0,dy:0};
const jump={...idle,nearThigh:64,nearFlex:87,farThigh:45,farFlex:80,nearArm:-35,nearElbow:45,farArm:55,farElbow:40,lean:5,dy:-4};
export function localRigGait(i,count,walking){
 const phase=Math.PI/2+i*2*Math.PI/count,s=Math.sin(phase),c=Math.cos(phase);
 const stride=walking?30:42,swing=walking?40:58;
 return {...idle,nearThigh:6+stride*s,farThigh:6-stride*s,nearFlex:10+(walking?48:72)*Math.max(0,c),farFlex:10+(walking?48:72)*Math.max(0,-c),nearArm:-swing*s,farArm:swing*s,nearElbow:walking?20:48,farElbow:walking?20:48,lean:walking?3:8,dy:2*(1+Math.cos(2*phase))};
}
export function localRigPoses(mode,plan){
 if(!plan||plan.overhead||!['runner','platformer'].includes(mode))return null;
 const n=plan.frames.runFrameCount,run=Array.from({length:n},(_,i)=>localRigGait(i,n,mode==='platformer'));
 if(mode==='runner')return [...run,idle,jump];
 // Distinct anticipation, forward contact, recovery; no invented equipment.
 const ready={...idle,nearThigh:12,farThigh:-11,nearFlex:17,farFlex:14,nearArm:23,farArm:-18,nearElbow:55,farElbow:42,lean:3};
 return [...run,idle,plan.frames.jumpFrameIndex===n+1?jump:ready,
  {...idle,nearArm:-52,nearElbow:100,farArm:15,farElbow:65,nearThigh:-13,farThigh:15,lean:-8},
  {...idle,nearArm:88,nearElbow:3,farArm:-34,farElbow:65,nearThigh:25,nearFlex:18,farThigh:-25,lean:14},
  {...idle,nearArm:27,nearElbow:70,farArm:12,farElbow:45,nearThigh:12,farThigh:-10,lean:4},
  {...idle,nearArm:28,nearElbow:55,farArm:40,farElbow:60,nearThigh:22,nearFlex:25,farThigh:-18,lean:-18,dy:4},
  {...idle,nearArm:12,nearElbow:32,farArm:-12,farElbow:28,nearThigh:8,farThigh:-8,lean:-4,dy:1}];
}
export function rigPoseContract(poses,plan){
 if(!Array.isArray(poses)||poses.length!==plan?.frames?.cols*plan?.frames?.rows)return false;
 const n=plan.frames.runFrameCount,run=poses.slice(0,n),fields=Object.keys(idle);
 return poses.every(p=>fields.every(k=>Number.isFinite(p[k]))&&Math.abs(p.lean)<=20&&Math.abs(p.dy)<=8)&&
 new Set(poses.map(p=>JSON.stringify(p))).size===poses.length&&
 run.some(p=>p.nearArm>5)&&run.some(p=>p.nearArm< -5)&&run.every(p=>Math.abs(p.nearArm+p.farArm)<.01&&Math.abs(p.nearThigh+p.farThigh-12)<.01);
}

// A fresh eligible actor has no prior identity image to preserve. Select the
// direct component authoring route before dispatching any provider request.
export function directRigActor(options,existingImage){return !existingImage&&localRigEligible(options);}

 // Choose once before any motion request. A rejected request never triggers
 // a different route. The source rig is only for explicit unarmed humanoids.
 export function fastActorMotionRoute(options,{native=false}={}){
  if(native)return 'native-runner-v1';
  return localRigEligible(options)?'source-rig-v1':'split-atlas-v2';
 }

// The articulated renderer already computes exact gait angles. Its visual
// review should check the actual action order and identity, not ask the
// reviewer to match a separate, approximate text-generated pose sequence.
export function rigReviewPoses(plan){
 const f=plan?.frames;if(!f)return null;
 const n=f.runFrameCount;
 const poses=Array.from({length:n},(_,i)=>'locomotion phase '+(i+1)+' of '+n+', natural alternating leg and arm movement');
 poses.push('relaxed idle stance');
 poses.push(f.jumpFrameIndex===n+1?'airborne jump with feet lifted':'ready stance with feet planted');
 if(f.clips?.attack)poses.push('attack anticipation / wind-up','attack contact','attack recovery','recoil from impact','recovery from recoil');
 return poses.length===f.cols*f.rows?poses:null;
}
