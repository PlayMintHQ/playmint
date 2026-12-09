// RPG-specific gameplay plan; no provider dispatch. The existing theme parser
// and Phaser engine own visual routing. Names and quest state are data, not code.
import { stageRandom } from '../progression.js';
export function planRpg(prompt, theme, secondary) {
 const raw=String(prompt||'').slice(0,2000);
 const named=(keys,fallback)=>{const m=raw.match(new RegExp('(?:'+keys+')\\s*:\\s*(?:"([^"]{1,60})"|«([^»]{1,60})»|([^;,.\\n]{1,60}))','i'));return m?(m[1]||m[2]||m[3]).trim():fallback};
 const text=raw.replace(/(?:title|titre|hero|héros|npc|pnj|boss|enemy|ennemi|item|objet)\s*:\s*(?:"[^"]*"|«[^»]*»|[^;,\n]+)/gi,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const themes=[['forest',/\b(forest|foret|jungle|savane|savannah|woodland)\b/],['ice',/\b(ice|glace|snow|neige|frozen|winter|hiver)\b/],['city',/\b(city|ville|tokyo|cyberpunk|neon|paris)\b/],['space',/\b(space|espace|lune|moon|galaxy|galaxie|station spatiale)\b/],['lava',/\b(lava|lave|volcan|volcano|magma)\b/],['desert',/\b(desert|dunes|sahara|sand|sable)\b/],['water',/\b(island|ile|ocean|mer|archipel|pirate)\b/],['ruins',/\b(ruins|ruines|castle|chateau|dungeon|donjon|medieval)\b/]];
 const hits=themes.map(([k,re])=>({k,i:text.search(re)})).filter(a=>a.i>=0).sort((a,b)=>a.i-b.i).map(a=>a.k);
 const first=hits[0]||theme||'forest', second=hits[1]||secondary||first, third=hits[2]||second;
 const role=/mage|magic|magie|wizard|sorcier|shaman|chaman/.test(text)?'mage':/archer|ranger|bow/.test(text)?'archer':/assassin|rogue|voleur|ninja/.test(text)?'rogue':/gardien|guardian|tank|knight|chevalier/.test(text)?'guardian':'warrior';
 const quest=/sans combat|no combat|pacif|peaceful/.test(text)?'peace':/enquete|investig|mystere|mystery|indice/.test(text)?'investigate':/sauv|rescue|liber|save\b/.test(text)?'rescue':/livr|deliver|escort/.test(text)?'delivery':/vaincre|defeat|hunt|chasser/.test(text)?'hunt':'collect';
 const goal=Math.min(8,Math.max(1,Number(text.match(/\b([1-8])\s*(?:cristaux|crystals?|reliques?|relics?|indices?|clues?|ennemis|enemies|objets?|items?|keys?|cles?)\b/)?.[1]||3)));
 const difficulty=/hardcore|expert|difficile|hard\b/.test(text)?8:/facile|easy|relax/.test(text)?3:5;
 const roleNames={mage:'Mage',archer:'Archer',rogue:'Rogue',guardian:'Guardian',warrior:'Warrior'};
 const bossKind=/dragon/.test(raw.toLowerCase())?'dragon':/robot|titan|drone|cyber/.test(raw.toLowerCase())?'robot':/sorcier|sorcerer|wizard|witch/.test(raw.toLowerCase())?'sorcerer':'champion';
 const item=named('objet|item|relique|artifact',/cristal|cristaux|crystal/.test(text)?'Crystal':quest==='investigate'?'Clue':quest==='rescue'?'Key':quest==='delivery'?'Parcel':'Relic');
 return {version:1,seed:raw,role,quest,goal,difficulty,hero:named('h[eé]ros|hero|personnage|character',raw.match(/(?:nomm[ée]e?|appel[ée]e?|named|called)\s+([\p{L}][\p{L}'’-]{0,30})/iu)?.[1]||roleNames[role]),npc:named('pnj|npc|guide',/\b(avec|dans|puis|sauver|recuperer|foret|jouer|enquete)\b/.test(text)?'L’Oracle':'The Oracle'),boss:named('boss|antagonist',bossKind==='dragon'?'Dragon':bossKind==='robot'?'Titan':bossKind==='sorcerer'?'Sorcerer':'Ancient Guardian'),enemy:named('ennemi|enemy',/robot|drone/.test(text)?'Drone':/loup|wolf/.test(text)?'Wolf':/zombie|undead/.test(text)?'Revenant':'Sentinel'),title:named('titre|title',null),item,bossKind,regions:[first,second,third],language:/\b(avec|dans|puis|sauver|recuperer|foret|jouer|heros|titre|enquete)\b/.test(text)?'fr':'en'};
}
export function roomPoints(plan,stage,count) {
 const r=stageRandom(plan.seed,stage), cells=[];
 for(let y=1;y<=4;y++)for(let x=1;x<=6;x++)cells.push({x:260+x*180,y:140+y*190});
 for(let i=cells.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[cells[i],cells[j]]=[cells[j],cells[i]];}
 return cells.slice(0,count);
}
