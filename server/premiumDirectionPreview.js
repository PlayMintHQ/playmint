import {readFile} from 'node:fs/promises';
import {createDecipheriv,createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import packs from '../src/game/advanced/paintedAssets.json' with {type:'json'};
import {Buffer} from 'node:buffer';

const route='/comparisons/gemini-preview/directions/';
const images={
  illustrated:'e698b0b34de26972bece1cffa40d2b21233cf018622cf5d99325dd5d2e385daa',
  cinematic:'7a021b722c9bcc74b442446c181c2c1d7dee30155883a3034a330c1e3ad2ea34',
};

// The protected preview serves the reviewed, losslessly encoded pixels. The
// branch-scoped build credential never enters either browser bundle.
export function premiumDirectionPreview(key) {
  async function decrypt(relative,name) {
    const file=await readFile(new URL('../comparisons/gemini-preview/'+relative,import.meta.url));
    const cipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),file.subarray(0,12));
    cipher.setAAD(Buffer.from(name));
    cipher.setAuthTag(file.subarray(-16));
    return Buffer.concat([cipher.update(file.subarray(12,-16)),cipher.final()]);
  }
  async function loadFiles() {
    const files=new Map();
    function add(path,bytes,hash){
      if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Premium artwork hash mismatch');
      files.set(path,bytes);
    }
    for(const [style,hash] of Object.entries(images))
      add(route+style+'.webp',await decrypt('directions/'+style+'.webp.aes',style),hash);
    for(const [pack,roles] of Object.entries(packs)){
      const assets=JSON.parse(inflateSync(await decrypt('library/'+pack+'.pack',pack)));
      for(const [role,{hash}] of Object.entries(roles))
        add('/comparisons/gemini-preview/library/'+hash+'.webp',Buffer.from(assets[role].data,'base64'),hash);
    }
    return files;
  }
  return {
    name:'premium-direction-preview',
    async generateBundle() {
      for(const [path,source] of await loadFiles())this.emitFile({type:'asset',fileName:path.slice(1),source});
    },
    configureServer(server) {
      let loaded;
      server.middlewares.use(async(req,res,next)=>{
        const path=req.url?.split('?')[0];
        if(!path?.startsWith('/comparisons/gemini-preview/') || !path.endsWith('.webp'))return next();
        try{
          const bytes=(await (loaded ||= loadFiles())).get(path);
          if(!bytes)return next();
          res.setHeader('Content-Type','image/webp');res.end(bytes);
        }
        catch(error){next(error);}
      });
    }
  };
}
