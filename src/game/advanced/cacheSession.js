// Opaque browser-local capability; never persisted in game snapshots or URLs.
let memory;
export function artworkCacheSession(){
  if(memory)return memory;
  try{
    const key='pm-art-cache-session-v1',old=localStorage.getItem(key);
    if(old && /^[a-f0-9-]{36}$/i.test(old))return memory=old;
    memory=crypto.randomUUID();localStorage.setItem(key,memory);
  }catch{memory=crypto.randomUUID();}
  return memory;
}
