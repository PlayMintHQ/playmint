import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { preview } from 'vite';

const captures=new URL('../docs/integration/playtests/',import.meta.url);
const names=(await readdir(captures)).filter(name=>name.endsWith('.png'));
assert.ok(names.length);
const app=await preview({preview:{host:'127.0.0.1',port:4410,strictPort:true}});
try{
  for(const name of names){
    const res=await fetch('http://127.0.0.1:4410/comparisons/gemini-preview/captures/'+encodeURIComponent(name));
    assert.equal(res.status,200);
    assert.equal(res.headers.get('content-type')?.split(';')[0],'image/png');
    const png=Buffer.from(await res.arrayBuffer());
    assert.deepEqual(png,await readFile(new URL(name,captures)));
    console.log('MOBILE CAPTURE VERIFIED',name,res.status,'image/png',png.readUInt32BE(16),png.readUInt32BE(20));
  }
}finally{
  await app.close();
}
