// Local narrative compiler. Explicit story fields are prose only; game rules
// remain the bounded three-stage RPG plan, never arbitrary executable text.
const clean=(v,n=240)=>String(v||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const NAMES={fr:{forest:'la forêt',desert:'le désert',ruins:'les ruines',ice:'les terres gelées',city:'la ville',space:'la station spatiale',lava:'les terres volcaniques',water:'les îles'},en:{forest:'the forest',desert:'the desert',ruins:'the ruins',ice:'the frozen lands',city:'the city',space:'the space station',lava:'the volcanic lands',water:'the islands'}};
const ITEM={fr:{Crystal:['cristal','cristaux'],Clue:['indice','indices'],Key:['clé','clés'],Parcel:['colis','colis'],Relic:['relique','reliques']},en:{Crystal:['crystal','crystals'],Clue:['clue','clues'],Key:['key','keys'],Parcel:['parcel','parcels'],Relic:['relic','relics']}};
export function storyField(raw,keys,max=240){
 const expr=new RegExp('(?:^|[;\\n])\\s*(?:'+keys+')\\s*:\\s*(?:"([^"]{1,1000})"|«([^»]{1,1000})»|([^;\\n]{1,1000}))','i');
 const m=String(raw||'').match(expr);return m?clean(m[1]||m[2]||m[3],max):'';
}
export function storyItem(plan,amount=plan.goal){
 const lang=plan.language==='fr'?'fr':'en',pair=ITEM[lang][plan.item];
 return pair?pair[amount===1?0:1]:clean(plan.item,60);
}
export function compileRpgStory(plan,raw=plan.seed){
 const fr=plan.language==='fr',t=(a,b)=>fr?a:b,language=fr?'fr':'en',field=(k,n)=>storyField(raw,k,n),hero=clean(plan.hero,60),boss=clean(plan.boss,60),npc=clean(plan.npc,60),enemy=clean(plan.enemy,60),names=NAMES[language],region=i=>names[plan.regions?.[i]]||t('la région inconnue','the unknown region');
 const rawText=String(raw||''),norm=normalize(rawText);
 const village=rawText.match(/(?:sauver|protéger|libérer|save|protect|rescue)\s+(?:le |la |un |une |the |a )?(?:village|ville|royaume|kingdom|town)(?:\s+(?:de|d[’']|of)\s*([\p{L}][\p{L}'’ -]{0,40}?)(?=\s+(?:et|puis|en|and|by|from)\b|[;,.!\n]|$))?/iu);
 const stakes=field('enjeu|mission|mission principale|stakes|main quest|objective')||(village?t('Sauver '+(village[1]?'le village de '+clean(village[1],40):'le village'),'Save '+(village[1]?'the village of '+clean(village[1],40):'the village')):plan.quest==='peace'?t('Retrouver le voyageur sans combat','Find the traveler without combat'):plan.quest==='investigate'?t('Résoudre le mystère','Solve the mystery'):plan.quest==='delivery'?t('Achever la livraison','Complete the delivery'):plan.quest==='hunt'?t('Vaincre les adversaires','Defeat the opponents'):plan.quest==='rescue'?t('Mener le sauvetage à bien','Complete the rescue'):t('Achever la quête','Complete the quest'));
 const item=storyItem(plan),goal=plan.goal,peace=plan.quest==='peace',hunt=plan.quest==='hunt';
 const task=hunt?t('Vaincre '+goal+' adversaires ('+enemy+').','Defeat '+goal+' opponents ('+enemy+').'):t('Retrouver '+goal+' '+item+'.','Find '+goal+' '+item+'.');
 const intro=field('prologue|introduction|intro')||t(hero+' arrive dans '+region(0)+'. '+stakes+' : le guide connaît le chemin.',hero+' arrives in '+region(0)+'. '+stakes+': the guide knows the way.');
 const briefing=field('dialogue|dialogue du guide|guide dialogue|briefing')||t(hero+', '+stakes.toLowerCase()+'. Traverse '+region(1)+' et '+(hunt?'affronte les adversaires':'retrouve '+goal+' '+item)+'. '+(peace?'Évite tout combat.':'Le dernier passage mène à '+boss+'.'),hero+', '+stakes.toLowerCase()+'. Cross '+region(1)+' and '+(hunt?'defeat the opponents':'find '+goal+' '+item)+'. '+(peace?'Avoid all combat.':'The final gate leads to '+boss+'.'));
 const final=field('final|finale|epilogue|épilogue|conclusion')||(peace?t(hero+' retrouve le voyageur. La mission est accomplie sans violence.',hero+' finds the traveler. The mission is complete without violence.'):t(hero+' a vaincu '+boss+'. '+(village?'Le village est sauvé.':'La quête est accomplie.'),hero+' has defeated '+boss+'. '+(village?'The village is safe.':'The quest is complete.')));
 const chapters=[
  {title:field('chapitre\\s*1|chapter\\s*1',65)||t('L’appel de l’aventure','The call to adventure'),intro,goal:t('Parler à '+npc,'Speak to '+npc)},
  {title:field('chapitre\\s*2|chapter\\s*2',65)||t('À la recherche des '+(hunt?'adversaires':item),'The search for '+(hunt?'the opponents':item)),intro:field('scene\\s*2|scène\\s*2|chapter\\s*2\\s*intro')||t('Direction '+region(1)+'. '+task, 'Onward to '+region(1)+'. '+task),goal:task},
  {title:field('chapitre\\s*3|chapter\\s*3',65)||t(peace?'Le dernier voyage':'La confrontation finale',peace?'The last journey':'The final confrontation'),intro:field('scene\\s*3|scène\\s*3|chapter\\s*3\\s*intro')||t(peace?'Retrouve le voyageur dans '+region(2)+'.':boss+' attend dans '+region(2)+'. Prépare-toi à l’affronter.',peace?'Find the traveler in '+region(2)+'.':boss+' waits in '+region(2)+'. Prepare for the encounter.'),goal:peace?t('Retrouver le voyageur','Find the traveler'):t('Vaincre '+boss,'Defeat '+boss)}
 ];
 return {version:1,title:field('titre|title',65)||clean(plan.title,65)||t('Les aventures de '+hero,'The adventures of '+hero),stakes:clean(stakes),briefing:clean(briefing,420),chapters,final:clean(final,420),language,peace};
}
export function rpgObjective(plan,story,stage,state){
 const fr=story.language==='fr',t=(a,b)=>fr?a:b;
 if(stage===1)return state.boon?t('Rejoindre le passage à l’est','Reach the gate to the east'):story.chapters[0].goal;
 if(stage===3)return story.chapters[2].goal;
 const hunt=plan.quest==='hunt',count=hunt?state.kills:state.items,goal=plan.goal;
 return count>=goal?t('Objectif atteint · rejoindre le passage à l’est','Objective complete · reach the east gate'):t(hunt?'Vaincre ':'Récupérer ',hunt?'Defeat ':'Collect ')+goal+' '+(hunt?clean(plan.enemy,60):storyItem(plan))+' · '+count+'/'+goal;
}
export function bossStrike(time,enemy,player){
 // Lock the attack target when the danger zone first appears.
 // Return data only: collision / graphics remain inside the Phaser mode.
 if(enemy.strike&&time>=enemy.strike.until)return {type:'resolve',hit:Math.hypot(player.x-enemy.strike.x,player.y-enemy.strike.y)<enemy.strike.radius,strike:enemy.strike};
 if(enemy.strike)return {type:'warning',strike:enemy.strike};
 if(time<(enemy.nextStrike||0)||Math.hypot(player.x-enemy.sprite.x,player.y-enemy.sprite.y)>235)return {type:'idle'};
 const enraged=enemy.hp<=enemy.max/2;
 return {type:'begin',strike:{x:player.x,y:player.y,radius:enraged?105:82,until:time+(enraged?780:1100)}};
}
