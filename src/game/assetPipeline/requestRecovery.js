// Short-lived exact-request recovery. Only paid responses that actually arrived
// are retained; all existing image/animation QA still runs on replay.
// Scoped to the current browser tab + auth session, not a global raw-prompt cache.
export const RECOVERY_TTL=24*60*60*1000;
// Exact successful review responses can be replayed in the preview only.
export function recoverJsonRequest(label,imageDataUrl,preview=false){
 return (label==='design'&&!imageDataUrl)||!!(preview&&((label==='cache-match'&&!imageDataUrl)||(imageDataUrl&&typeof label==='string'&&label.startsWith('qa:'))));
}
const MAX_BYTES=48*1024*1024, MAX_ENTRIES=40, MAX_VALUE=8*1024*1024;
export function recoveryEligible(row,run,now=Date.now()){
 return !!row&&row.run!==run&&row.expires>now&&row.uses<2&&row.value!=null;
}
export const recoveryKeyInput=(scope,payload)=>JSON.stringify(['playmint-recovery-v1',scope,payload]);
export async function recoveryFingerprint(scope,payload){
 if(!scope||!globalThis.crypto?.subtle)return null;
 const bytes=new TextEncoder().encode(recoveryKeyInput(scope,payload));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
let openPromise;
function open(){
 if(!globalThis.indexedDB)return Promise.resolve(null);
 return openPromise??=new Promise(resolve=>{
  try{const req=indexedDB.open('playmint-request-recovery',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('results',{keyPath:'key'});
   req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>resolve(null);
  }catch{resolve(null);}
 });
}
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
// Keep only small metadata in memory while walking the potentially large image store.
const listMetadata=store=>new Promise((resolve,reject)=>{const rows=[],r=store.openCursor();r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c)return resolve(rows);const {key,expires,created,size}=c.value;rows.push({key,expires,created,size});c.continue();};});
async function txn(mode,work){
 try{const db=await open();if(!db)return null;
  const tx=db.transaction('results',mode),store=tx.objectStore('results');
  const done=new Promise(resolve=>{tx.oncomplete=()=>resolve(true);tx.onabort=tx.onerror=()=>resolve(false);});
  const result=await work(store);return await done?result:null;
 }catch{return null;}
}
export async function recoveryContext(auth,run,enabled=true){
 if(!enabled||!run||typeof run!=='object')return null;
 try{
  if(['PM_FORCE_FRESH','PM_DEMO_MODE','PM_QUALITY_MODE'].some(k=>localStorage.getItem(k)==='1'))return null;
  let tab=sessionStorage.getItem('PM_RECOVERY_TAB');
  if(!tab){tab=crypto.randomUUID();sessionStorage.setItem('PM_RECOVERY_TAB',tab);}
  run.recoveryRun??=crypto.randomUUID();
  // Token never persisted. A changed sign-in/token intentionally causes a miss.
  const scope=await recoveryFingerprint(tab,auth||'guest');
  return scope?{scope,run:run.recoveryRun}:null;
 }catch{return null;}
}
export async function readRecovery(context,payload){
 if(!context)return null;
 try{const key=await recoveryFingerprint(context.scope,payload);
  return await txn('readwrite',async store=>{
   const row=await request(store.get(key));
   if(!recoveryEligible(row,context.run))return null;
   await request(store.put({...row,run:context.run,uses:row.uses+1}));
   return row.value;
  });
 }catch{return null;}
}
export async function writeRecovery(context,payload,value){
 if(!context||value==null)return;
 try{const key=await recoveryFingerprint(context.scope,payload),size=new TextEncoder().encode(JSON.stringify(value)).length;
  if(!key||size>MAX_VALUE)return;
  await txn('readwrite',async store=>{
   const now=Date.now(),rows=await listMetadata(store);
   const kept=rows.filter(r=>r.key!==key&&r.expires>now).sort((a,b)=>a.created-b.created);
   for(const r of rows)if(r.expires<=now||r.key===key)await request(store.delete(r.key));
   let bytes=kept.reduce((n,r)=>n+r.size,0)+size;
   while(kept.length>=MAX_ENTRIES||bytes>MAX_BYTES){const r=kept.shift();if(!r)break;bytes-=r.size;await request(store.delete(r.key));}
   await request(store.put({key,run:context.run,value,uses:0,created:now,expires:now+RECOVERY_TTL,size}));
   return true;
  });
 }catch{/* cache failure is a cache miss, not a paid retry */}
}
