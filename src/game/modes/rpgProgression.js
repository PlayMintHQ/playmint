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
export function equipmentState(spec){return {weapon:false,power:null,seals:0,sideComplete:false,legendary:false,equipped:'common',talents:{might:0,focus:0,agility:0},ally:false,path:null,secret:0};}
export function equipWeapon(spec,state){if(!spec.enabled||state.weapon)return false;state.weapon=true;state.equipped='rare';return true;}
export function collectSeal(spec,state){if(!spec.enabled||state.seals>=2)return false;state.seals++;return true;}
export function unlockPower(spec,state,id){if(!spec.enabled||state.seals!==2||state.sideComplete||!Object.hasOwn(spec.powers,id))return false;state.power=id;state.sideComplete=true;return true;}
export function combatStats(plan,state,level,skill){
 return {damage:(skill?4:2)+level-1+(plan.role==='rogue'&&!skill?1:0)+(!skill?(state.equipped==='legendary'?3:state.equipped==='rare'||state.equipped==null&&state.weapon?1:0)+(state.talents?.might||0):0)+(skill&&state.power==='fire'?2:0)+(skill&&state.path==='power'?1:0),range:skill?340:['mage','archer'].includes(plan.role)?255:115,slowMs:skill&&state.power==='frost'?3000:0};
}
// Seal locations are deliberately separate from required objective pickups,
// and reachable inside the standard 1600x1100 room without obstacle changes.
export function sealPositions(width,height){return [{x:width*.25,y:height*.76},{x:width*.73,y:height*.23}];}

export function ownedWeapons(state){return ['common',...(state.weapon?['rare']:[]),...(state.legendary?['legendary']:[])];}
export function selectWeapon(state,id){if(!ownedWeapons(state).includes(id))return false;state.equipped=id;return true;}
export function talentPoints(state,level){return Math.max(0,level-1-Object.values(state.talents).reduce((a,b)=>a+b,0));}
export function learnTalent(state,level,id){if(!Object.hasOwn(state.talents,id)||state.talents[id]>=2||talentPoints(state,level)<1)return false;state.talents[id]++;return true;}
export function choosePath(state,id){if(state.path||!['protect','power'].includes(id))return false;state.path=id;return true;}
export function buyItem(state,wallet,id){const cost=id==='potion'?5:id==='ally'?12:Infinity;if(!Number.isFinite(cost)||wallet.gold<cost||id==='ally'&&state.ally||id==='potion'&&wallet.potions>=12)return false;wallet.gold-=cost;if(id==='potion')wallet.potions++;else state.ally=true;return true;}
export function activateRune(state,id){if(state.legendary||!Number.isInteger(id)||id<1||id>3)return 'ignored';if(id!==state.secret+1){state.secret=0;return 'reset';}state.secret++;if(state.secret===3){state.legendary=true;state.equipped='legendary';return 'complete';}return 'progress';}
export function moveSpeed(state){return 240+18*(state.talents.agility||0);}
export function manaInterval(state){return 5000-1000*(state.talents.focus||0);}
export function finalPathText(state,fr){return state.path==='protect'?(fr?' Le héros confie la relique aux habitants pour protéger leur avenir.':' The hero entrusts the relic to the villagers to protect their future.'):state.path==='power'?(fr?' Le héros conserve la relique et poursuit sa route vers de nouvelles aventures.':' The hero keeps the relic and journeys onward.'):'';}
