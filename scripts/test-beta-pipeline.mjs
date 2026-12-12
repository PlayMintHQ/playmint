import {execFileSync} from 'node:child_process';
for(const name of ['art-review-recovery','shooter-ground-direction','arena-three-quarter','gemini-semantic-cache','boss-recovery','provider-empty-recovery','review-reservation'])execFileSync(process.execPath,['scripts/test-'+name+'.mjs'],{stdio:'inherit'});
