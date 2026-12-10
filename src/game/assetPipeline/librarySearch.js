const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const words=s=>new Set(norm(s).split(' ').filter(x=>x.length>2));
const synonyms={desert:['arid','sand','sandstone','dune','sahara'],ancient:['historic','antique','preindustrial'],sandstone:['stone','rock','sand'],night:['moonlight','nighttime','nocturnal'],nuit:['night','moonlight'],medieval:['historic','castle'],antique:['ancient','historic'],village:['hut','cottage'],africain:['baobab','acacia','sahel'],african:['baobab','acacia','sahel'],monstres:['monster','creature'],monstre:['monster','creature'],rocher:['rock','stone'],rochers:['rock','stone'],caisse:['crate'],caisses:['crate'],tonneau:['barrel'],cristaux:['crystal','gem'],chevalier:['knight'],sorcier:['mage'],magicien:['mage'],foret:['forest'],neige:['snow','winter'],espace:['space'],musique:['music'],bruitages:['effect'],saut:['jump'],course:['run'],attaque:['attack']};
// One relevance model for the global index and verified runtime candidates.
const stop=new Set(['the','and','with','from','into','through','dans','avec','des','les','une','pour','sur','this','that','game','pixel','art','sprite','collect','collects','collecting','ramasse','collecte','explores','explore','joue']);
const tokens=x=>[...words(x)].filter(w=>!stop.has(w));
const stem=w=>w.length>3&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>3&&w.endsWith('s')&&!w.endsWith('ss')?w.slice(0,-1):w;
const flatten=x=>Array.isArray(x)?x.flatMap(flatten):typeof x==='string'?[x]:[];
const expandedTerms=prompt=>new Set(tokens(prompt).flatMap(w=>[stem(w),...(synonyms[w]||[]).map(stem)]));
export function scoreLibraryRecord(record,prompt){
 const terms=expandedTerms(prompt);
 const subject=flatten([record.label,record.subject,record.name,record.id,record.aliases,record.subjectTerms]).join(' ');
 const context=flatten([record.keywords,record.worlds,record.themes,record.sourceMember,record.source?.member,record.caption,record.kind,record.slot,record.role]).join(' ');
 const primary=new Set(tokens(subject).map(stem)),secondary=new Set(tokens(context).map(stem));
 let score=0;for(const term of terms)score+=primary.has(term)?3:secondary.has(term)?1:0;
 return score;
}
// This is an ordering function, not a qualification function. Call only
// after role/style/view/animation/licence/integrity eligibility is checked.
export function bestLibraryCandidates(records,prompt,searchReport=null){
 const evidence=new Map();
 for(const source of searchReport?.sources||[]){
  if(!source.source.startsWith('contextual-variants/'))continue;
  for(const candidate of source.candidates||[]){
   if(candidate.referenceOnly||!candidate.id)continue;
   evidence.set(candidate.id,Math.max(evidence.get(candidate.id)||0,candidate.score||0));
  }
 }
 const scored=(records||[]).map(record=>({record,score:scoreLibraryRecord(record,prompt)+(evidence.get(record.id)||0)}));
 if(!scored.length)return [];
 const best=Math.max(...scored.map(x=>x.score));
 return scored.filter(x=>x.score===best).map(x=>x.record);
}
