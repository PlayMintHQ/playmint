// Original, deterministic PCM synthesis. Local-only; no speech, music model,
// network request, or provider credits. Designed as a last-resort game-audio bank.
const RATE=22050;
const TAU=2*Math.PI;
const profiles={
 jump:[.25,220,650,.05],landing:[.15,105,42,.65],collision:[.30,180,50,.68],
 pickup:[.23,540,990,.02],melee:[.24,240,90,.52],punch:[.14,155,48,.65],
 questShot:[.24,560,170,.15],arenaShot:[.18,720,160,.27],projectileImpact:[.17,260,65,.56],
 enemyDamage:[.15,260,100,.32],enemyDefeat:[.30,340,65,.25],playerDamage:[.30,220,75,.35],
 waveComplete:[.58,440,880,.02],gameOver:[.75,300,65,.08],victory:[.85,392,784,.01],
 footstep:[.11,130,48,.72],heal:[.40,360,760,.01],ward:[.35,170,440,.08],
 upgrade:[.50,330,880,.04],water:[.35,260,90,.65],fire:[.28,150,60,.75],
 swordSlash:[.24,620,130,.72],biteAttack:[.16,180,55,.77],bowRelease:[.20,420,115,.34],magicCast:[.36,360,950,.08],spectralCast:[.38,730,180,.14],fireCast:[.32,210,65,.60],tankShot:[.31,160,40,.72],iceCast:[.27,940,380,.16],lightningCast:[.18,1200,240,.48],poisonCast:[.31,310,140,.22],windCast:[.26,180,750,.62],energyCast:[.25,560,1250,.12],
 explosion:[.55,120,35,.84],door:[.36,180,60,.47],chest:[.32,230,620,.15]
};
export const canSynthesizeCue=cue=>Object.hasOwn(profiles,cue);
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function rng(seed){let s=seed||1;return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return (s>>>0)/4294967296*2-1;};}
function toneStyle(context){
 const theme=context?.theme||'default',family=context?.family||'retro';
 return {pitch:({ice:1.28,lava:.72,forest:.88,space:1.15,city:1.12,desert:.82})[theme]||1,retro:family==='retro',tech:theme==='space'||theme==='city',theme};
}
export function generateSoundSamples(kind,cue='',context={},iteration=0){
 const style=toneStyle(context);const random=rng(hash([kind,cue,style.theme,context.family,context.mode,context.seed,iteration].join('|')));
 if(kind==='effect'){
  if(!canSynthesizeCue(cue))return null;
  const [seconds,f0,f1,noise]=profiles[cue],samples=new Float32Array(Math.round(seconds*RATE));let phase=0,filtered=0;
  const variance=1+(random()*.045);
  for(let i=0;i<samples.length;i++){
   const x=i/samples.length;
   const freq=(f0+(f1-f0)*x)*style.pitch*variance;
   phase+=TAU*freq/RATE;filtered=filtered*.77+random()*.23;
   let wave=Math.sin(phase);
   if(style.retro)wave=.65*wave+.2*Math.sin(phase*3)+.08*Math.sin(phase*5);
   if(style.tech)wave=.7*Math.sin(phase+.5*Math.sin(phase*2))+.2*Math.sin(phase*1.5);
   const env=Math.min(1,x/.035)*Math.pow(1-x,1.7);
   samples[i]=.32*env*((1-noise)*wave+noise*filtered*2);
  }
  return {samples,sampleRate:RATE,loop:false};
 }
 if(kind==='ambience'){
  const seconds=4,samples=new Float32Array(seconds*RATE);let low=0;
  for(let i=0;i<samples.length;i++){
   const x=i/samples.length;low=.982*low+.018*random();
   const gust=.65+.35*Math.sin(TAU*x*2);
   const hum=style.tech?.025*Math.sin(TAU*48*style.pitch*i/RATE):0;
   // Fade the edges so the repeated ambient bed has no audible discontinuity.
   const fade=Math.min(1,i/900,(samples.length-1-i)/900);
   samples[i]=fade*(low*gust*.34+hum);
  }
  return {samples,sampleRate:RATE,loop:true};
 }
 if(kind==='music'){
  // Small original arpeggiated fallback when both library and legacy track fail.
  const seconds=8,samples=new Float32Array(seconds*RATE);const roots=style.tech?[130.81,155.56,116.54,174.61]:[130.81,110,146.83,98];
  const pattern=[1,1.5,2,1.25,1.5,2,1.25,1.5];
  for(let i=0;i<samples.length;i++){
   const t=i/RATE,beat=Math.floor(t*4),x=t*4-beat,root=roots[Math.floor(t/2)%4]*style.pitch;
   const note=root*pattern[beat%8],env=Math.min(1,x/.06)*Math.pow(1-x,2);
   const fade=Math.min(1,i/400,(samples.length-1-i)/400);
   samples[i]=fade*(.085*env*(Math.sin(TAU*note*t)+.25*Math.sin(TAU*note*2*t))+.025*Math.sin(TAU*root*t));
  }
  return {samples,sampleRate:RATE,loop:true};
 }
 return null;
}
export function renderGeneratedAudio(audioContext,kind,cue,context,iteration){
 const data=generateSoundSamples(kind,cue,context,iteration);if(!data||!audioContext?.createBuffer)return null;
 try{const b=audioContext.createBuffer(1,data.samples.length,data.sampleRate);b.getChannelData(0).set(data.samples);return b;}catch{return null;}
}
