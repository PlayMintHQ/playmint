// The catalog bounds this persistent store. A new compilation prunes obsolete
// content keys without touching saved games or other previews on the origin.
let storePromise;
function openStore(records) {
  if (!storePromise) storePromise=(async()=>{
    if(!globalThis.caches) return null;
    const cache=await caches.open('playmint-advanced-components-v1');
    const keep=new Set(Object.values(records).map(r=>'/assets/advanced/'+r.file+'?v='+r.hash));
    for(const request of await cache.keys()) {
      const url=new URL(request.url);
      if(!keep.has(url.pathname+url.search))await cache.delete(request);
    }
    return cache;
  })().catch(()=>null);
  return storePromise;
}
async function verified(response,expected) {
  if(!response?.ok) return null;
  const blob=await response.blob();
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
  const hash=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  return hash===expected?blob:null;
}
export async function readComponent(record,records) {
  const url='/assets/advanced/'+record.file+'?v='+record.hash;
  const store=await openStore(records);
  const cached=await store?.match(url).catch(()=>null);
  let blob=await verified(cached,record.hash);
  let source='cache';
  if(!blob) {
    source='library';
    blob=await verified(await fetch(url),record.hash);
    if(!blob)throw Error('Missing or damaged library texture: '+record.file);
    await store?.put(url,new Response(blob)).catch(()=>{});
  }
  // Existing save/share code reads image.src after the decode cache evicts it.
  // A data URL keeps the image self-contained for those callers.
  const src=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
  });
  return {src,source};
}
