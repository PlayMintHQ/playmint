// The same names drive Quick Edit, new-world briefs and both Phaser projections.
export const enemyCatalog={
  cyborg:{label:'cyborgs',terms:/cyborgs?|bionic (?:soldiers?|troopers?)|soldats? bioniques?/},
  robot:{label:'robots',terms:/robots?|mechs?|androids?|androides?|automates?/},
  'skeletal-mage':{label:'skeletal mages',terms:/skeletal mages?|skeleton mages?|mages? squelettes?/},
  'skeletal-rogue':{label:'skeletal rogues',terms:/skeletal rogues?|skeleton rogues?|voleurs? squelettes?/},
  spider:{label:'spiders',terms:/spiders?|araignees?/},
  alien:{label:'aliens',terms:/aliens?|extraterrestres?/},
  skeleton:{label:'skeletons',terms:/skeletons?|squelettes?/},
  ninja:{label:'ninjas',terms:/ninjas?|shinobis?/},
  kilnbeast:{label:'kiln beasts',terms:/kiln\s*beasts?|betes? du four/}
};

export const enemyTerms=Object.fromEntries(Object.entries(enemyCatalog)
  .map(([id,{terms}])=>[id,new RegExp('\\b(?:'+terms.source+')\\b','g')]));

export function findEnemy(name) {
  return Object.keys(enemyCatalog).find(id=>name.match(enemyTerms[id])?.includes(name));
}

const robotWorlds=new Set(['sahel','forest','ice','space','lava']);
export function enemySheetId(id,view,world) {
  if (!Object.hasOwn(enemyCatalog,id)) return null;
  if(id==='robot'){
    if(world==='rooftop' && view==='top')return 'rooftop-robot';
    if(world==='starship')return 'robot-space-'+view;
    return robotWorlds.has(world)?'robot-'+world+'-'+view:'robot-'+view;
  }
  return id+'-'+view;
}
