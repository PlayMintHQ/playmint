import {execFileSync,spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {brotliDecompressSync} from 'node:zlib';
import {join} from 'node:path';

// Launch a disposable browser with an environment that contains no provider credentials.
export async function launchStagingBrowser(work){
  const cleanEnv={PATH:process.env.PATH,HOME:work,TMPDIR:work};
  execFileSync('npm',['install','--prefix',work,'--no-save','--ignore-scripts','--no-fund','--no-audit','@sparticuz/chromium@131.0.1','playwright-core@1.49.1'],{env:cleanEnv});
  const {default:binary}=await import(join(work,'node_modules/@sparticuz/chromium/build/index.js'));
  const {chromium}=await import(join(work,'node_modules/playwright-core/index.mjs'));
  // Vercel builds run outside Lambda, where the headless package normally
  // extracts its Linux shared libraries automatically.
  const libs=join(work,'linux-libs');
  await mkdir(libs);
  const tar=join(work,'libraries.tar');
  await writeFile(tar,brotliDecompressSync(await readFile(join(work,'node_modules/@sparticuz/chromium/bin/al2023.tar.br'))));
  execFileSync('tar',['xf',tar,'-C',libs]);
  const entries=await readdir(libs,{recursive:true});
  const directories=entries.filter(n=>n.endsWith('/lib') || n==='lib').map(n=>join(libs,n));
  const executablePath=await binary.executablePath();
  const browserEnv={...cleanEnv,LD_LIBRARY_PATH:[...directories,'/tmp',process.env.LD_LIBRARY_PATH].filter(Boolean).join(':'),FONTCONFIG_PATH:'/tmp/fonts'};
  const deps=spawnSync('ldd',[executablePath],{env:browserEnv,encoding:'utf8'}).stdout || '';
  if(deps.includes('not found'))throw Error('Missing Chromium libraries: '+deps.split('\n').filter(l=>l.includes('not found')).join(' '));
  return chromium.launch({executablePath,args:[...binary.args.filter(a=>a!=='--single-process'),'--disable-webgl'],headless:true,env:browserEnv});
}
