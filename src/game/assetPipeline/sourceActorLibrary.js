// Role binding retained from the contextual source-actor resolver.
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases={
 samurai:['samurai','samourai'],lizard:['lizard','lezard'],snake:['snake','serpent'],
 dragon:['dragon'],adventurer:['gothic adventurer','aventurier gothique'],
 hound:['hell hound','hellhound','chien infernal'],ghost:['ghost','fantome'],
 demon:['demon'],cat:['cat','chat'],alien:['alien','extraterrestrial','extraterrestre'],
 cyborg:['cyborg','bionic soldier','soldat bionique'],robot:['robot','android','androide'],knight:['knight','chevalier'],mage:['mage','wizard','sorcier'],
 spider:['spider','araignee'],ninja:['ninja'],wolf:['wolf','loup'],pirate:['pirate']
};
const identify=text=>Object.keys(aliases).filter(k=>aliases[k].some(a=>new RegExp('(?:^| )'+a+'s?(?: |$)').test(norm(text))));
export function explicitActorSubjects(prompt,mode='platformer'){
 const p=norm(prompt),out={};
 // The leading cast member is the hero; a named enemy/boss must have a role
 // cue. Do not turn an animal in the scenery into the player's character.
 const hero=p.match(/^(?:(?:play as|joue avec|jouer comme|a|an|the|un|une|le|la) )?([a-z ]{1,100}?)(?= (?:in|dans|inside|explores?|traverse|crosses|runs?|court|fights?|combat|with|avec|against|contre) |$)/)?.[1];
 const found=identify(hero);
 if(found.length===1&&aliases[found[0]].some(a=>norm(hero)===a||norm(hero)===a+'s'))out.player=found[0];
 for(const [role,cue] of [['enemy','enemies|enemy|ennemis?|against|contre|fight|fighting|combat'],['boss','boss']]){
  const m=p.match(new RegExp('(?:^| )(?:'+cue+') (?:a |an |the |un |une |des |le |la )?([a-z ]{1,65}?)(?= (?:and|et|with|avec|in|dans|boss) |$)'));
  if(m){const f=identify(m[1]);if(f.length===1&&aliases[f[0]].some(a=>norm(m[1])===a||norm(m[1])===a+'s'))out[role]=f[0];}
 }
 // A short world-first prompt delegates the encounter role to the chosen
 // mode. Keep named heroes and explicit roles authoritative. Never treat
 // "hero with companion" or a negated creature as a hostile encounter.
 const worldFirst=/^(?:the |la |le |une? )?(?:space|espace|forest|foret|jungle|desert|cyberpunk|city|ville|ocean|oceanic|underwater|castle|chateau|japan|japon|ice|glace)(?: (?:world|monde|city|ville|worlds|environment))?(?: (?:with|avec))? ([a-z ]{1,65})$/.exec(p);
 if(!out.player&&!out.enemy&&worldFirst){
  const phrase=worldFirst[1],f=identify(phrase);
  if(f.length===1&&aliases[f[0]].some(a=>phrase===a||phrase===a+'s'))out[mode==='runner'?'obstacle':'enemy']=f[0];
 }
 if(mode==='runner'&&out.enemy){out.obstacle=out.enemy;delete out.enemy;}
 return out;
}
