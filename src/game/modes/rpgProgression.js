// Optional RPG Lite progression, entirely local. Prompt fields name supported
// equipment and powers; names do not inject executable or unsupported mechanics.
import {storyField} from './rpgStory.js';
const ROLES={mage:['Bâton ancestral','Ancestral staff'],archer:['Arc ancestral','Ancestral bow'],rogue:['Dague ancienne','Ancient dagger'],guardian:['Lame du gardien','Guardian blade'],warrior:['Épée ancestrale','Ancestral sword']};
export function buildRpgProgression(plan,raw=plan.seed){
 const fr=plan.language==='fr',t=(a,b)=>fr?a:b,role=ROLES[plan.role]||ROLES.warrior;
 if(plan.quest==='peace')return {enabled:false};
 const field=k=>storyField(raw,k,55);
 return {enabled:true,weapon:field('arme|weapon')||role[fr?0:1],quest:field('quête secondaire|quete secondaire|side quest')||t('Les deux sceaux anciens','The two ancient seals'),powers:{
  fire:{name:field('pouvoir de feu|fire power')||t('Flamme ancestrale','Ancestral flame'),description:t('+2 dégâts avec SKILL','+2 SKILL damage')},
  frost:{name:field('pouvoir de glace|ice power|frost power')||t('Givre spirituel','Spirit frost'),description:t('SKILL ralentit la cible 3 s','SKILL slows target for 3 s')}
 }};
}
export function equipmentState(spec){return {weapon:false,power:null,seals:0,sideComplete:false};}
export function equipWeapon(spec,state){if(!spec.enabled||state.weapon)return false;state.weapon=true;return true;}
export function collectSeal(spec,state){if(!spec.enabled||state.seals>=2)return false;state.seals++;return true;}
export function unlockPower(spec,state,id){if(!spec.enabled||state.seals!==2||state.sideComplete||!Object.hasOwn(spec.powers,id))return false;state.power=id;state.sideComplete=true;return true;}
export function combatStats(plan,state,level,skill){
 return {damage:(skill?4:2)+level-1+(plan.role==='rogue'&&!skill?1:0)+(state.weapon&&!skill?1:0)+(skill&&state.power==='fire'?2:0),range:skill?340:['mage','archer'].includes(plan.role)?255:115,slowMs:skill&&state.power==='frost'?3000:0};
}
// Seal locations are deliberately separate from required objective pickups,
// and reachable inside the standard 1600x1100 room without obstacle changes.
export function sealPositions(width,height){return [{x:width*.25,y:height*.76},{x:width*.73,y:height*.23}];}
