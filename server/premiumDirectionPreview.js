import {readFile} from 'node:fs/promises';
import {createDecipheriv,createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';

const route='/comparisons/gemini-preview/directions/';
const images={
  illustrated:'e698b0b34de26972bece1cffa40d2b21233cf018622cf5d99325dd5d2e385daa',
  cinematic:'7a021b722c9bcc74b442446c181c2c1d7dee30155883a3034a330c1e3ad2ea34',
};

// The protected preview serves the reviewed, losslessly encoded pixels. The
// branch-scoped build credential never enters either browser bundle.
export function premiumDirectionPreview(key) {
  async function open(style) {
    const file=await readFile(new URL('../comparisons/gemini-preview/directions/'+style+'.webp.aes',import.meta.url));
    const cipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),file.subarray(0,12));
    cipher.setAAD(Buffer.from(style));
    cipher.setAuthTag(file.subarray(-16));
    const bytes=Buffer.concat([cipher.update(file.subarray(12,-16)),cipher.final()]);
    if(createHash('sha256').update(bytes).digest('hex')!==images[style])throw Error('Premium preview image hash mismatch');
    return bytes;
  }
  return {
    name:'premium-direction-preview',
    async generateBundle() {
      for(const style of Object.keys(images))this.emitFile({type:'asset',fileName:route.slice(1)+style+'.webp',source:await open(style)});
    },
    configureServer(server) {
      server.middlewares.use(async(req,res,next)=>{
        const style=Object.keys(images).find(id=>req.url?.split('?')[0]===route+id+'.webp');
        if(!style)return next();
        try{res.setHeader('Content-Type','image/webp');res.end(await open(style));}
        catch(error){next(error);}
      });
    }
  };
}
