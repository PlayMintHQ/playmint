// The same names drive Quick Edit, new-world briefs and both Phaser projections.
export const enemyCatalog={
  robot:{label:'robots',terms:/robots?|mechs?/,top:'rooftop-robot'},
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

export function enemySheetId(id,view) {
  if (!Object.hasOwn(enemyCatalog,id)) return null;
  return enemyCatalog[id][view] || id+'-'+view;
}
