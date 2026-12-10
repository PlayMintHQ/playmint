// Original PlayMint test compositions. Synthesized approximations of plucked strings,
// breathy flute and drums; not recordings of traditional instruments.
// Render only the selected 8-bar loop, offline, using the existing audio manager.
const TAU=Math.PI*2;
const RATE=22050;
const hz=m=>440*Math.pow(2,(m-69)/12);
const themes={
 'japan-traditional':{bpm:96,root:50,urban:false,battle:false},
 'japan-urban':{bpm:108,root:50,urban:true,battle:false},
 'japan-battle':{bpm:132,root:50,urban:false,battle:true}
};
// Original eight-bar motif, pentatonic with characteristic close intervals.
const phrase=[[0,0,1],[1,1,.5],[1.5,4,.5],[2,3,1],[3.5,1,.5],
 [4,0,1],[5,3,.75],[6,4,.5],[6.5,5,.5],[7,4,1],
 [8,3,1],[9,1,.5],[9.5,0,.5],[10,1,1],[11,3,1],
 [12,4,.75],[13,5,.5],[13.5,4,.5],[14,3,1],[15,1,1],
 [16,0,1],[17,1,.5],[17.5,3,.5],[18,4,1],[19,3,1],
 [20,1,1],[21,0,.75],[22,-1,.5],[23,1,.75],
 [24,3,1],[25,4,.5],[25.5,5,.5],[26,4,1],[27,1,1],
 [28,3,.75],[29,1,.5],[29.5,0,.5],[30,-1,.75],[31,0,1]];
const scale=[0,2,3,7,9,12];
const note=(root,d)=>root+scale[((d%6)+6)%6]+Math.floor(d/6)*12;
export function renderJapanLoop(profile) {
 const p=themes[profile];if(!p)throw Error('Unknown soundtrack profile');
 const beat=60/p.bpm, n=Math.round(32*beat*RATE), mix=new Float32Array(n);
 const put=(start,dur,fn)=>{
  const at=Math.round(start*beat*RATE),len=Math.round(dur*RATE);
  for(let i=0;i<len;i++)mix[(at+i)%n]+=fn(i/RATE,dur);
 };
 const pluck=(at,m,amp,decay=6.5)=>{
  const f=hz(m);
  put(at,1.25,(t,d)=>amp*Math.min(1,t/.004)*Math.exp(-t*decay)*Math.min(1,(d-t)/.03)*
    (Math.sin(TAU*f*t)+.32*Math.sin(TAU*f*2.003*t)*Math.exp(-t*4)+.15*Math.sin(TAU*f*3.014*t)*Math.exp(-t*7)));
 };
 const flute=(at,m,beats,amp)=>{
  const f=hz(m),dur=beats*beat;
  put(at,dur,(t,d)=>amp*Math.min(1,t/.08,(d-t)/.09)*(Math.sin(TAU*f*t+.22*Math.sin(TAU*5*t))+.13*Math.sin(TAU*f*2*t)));
 };
 const drum=(at,amp,hi=false)=>{
  put(at,.42,(t,d)=>amp*Math.min(1,t/.003)*Math.exp(-t*(hi?18:11))*Math.sin(TAU*((hi?125:58)*t+(hi?5:12)*(1-Math.exp(-t*18))/18)));
 };
 for(const [at,degree,d] of phrase){
  pluck(at,note(p.root+12,degree),p.battle ? .17 : .19,p.urban?8:6.5);
  if(!p.battle && d>=.75)flute(at+.08,note(p.root+24,degree),d*.84,.055);
  if(p.battle && d>=.75)pluck(at+.5,note(p.root+12,degree+1),.065,10);
 }
 for(let bar=0;bar<8;bar++){
  const root=note(p.root, [0,3,1,4,0,3,1,0][bar]);
  for(let j=0;j<4;j++){
   const at=bar*4+j;
   if(p.urban || p.battle){drum(at,.12*(j%2 ? .72 : 1));drum(at+.5,.028,true);}
   else if(j%2===0)drum(at,.045);
   if(p.urban){pluck(at,root-12,.12,7);pluck(at+.5,root+7,.045,10);}
   else if(j===0||j===2)pluck(at,root,.105,4.5);
   if(p.battle&&j%2===1)drum(at+.75,.065,true);
  }
 }
 // Small circular echo and gentle saturation; circular processing avoids a loop click.
 for(let i=0,delay=Math.round(RATE*.135);i<n;i++) mix[i]=Math.tanh(mix[i]+.13*mix[(i-delay+n)%n]);
 const buf=new ArrayBuffer(44+n*2),v=new DataView(buf);
 const str=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
 str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,RATE,true);v.setUint32(28,RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,mix[i]))*26000),true);
 return buf;
}
