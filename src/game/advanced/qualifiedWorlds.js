// Explicit protected-preview playtests. Display names for recovered worlds are
// descriptive labels, not claims about the original prompt text.
export const qualifiedWorlds=[
  {slug:'castle',mode:'platformer',artFamily:'pixel',prompt:'Castle adventure night'},
  {slug:'cyborg',mode:'platformer',artFamily:'pixel',prompt:'Cyborg war'},
  {slug:'shooter-three-quarter',mode:'shooter',artFamily:'pixel',prompt:'Deep sea research station',arenaPerspective:'arena-three-quarter-v1'},
  {slug:'runner-volcano',mode:'runner',artFamily:'pixel',prompt:'Volcanic cavern escape'},
  {slug:'runner-city',mode:'runner',artFamily:'pixel',prompt:'Cyborg city runner'},
  {slug:'',mode:'platformer',artFamily:'cinematic',prompt:'Samurai in modern city with monsters',bossEnabled:false}
];
export function findQualifiedWorld(selection){
  return qualifiedWorlds.find(w=>w.mode===selection?.mode && w.artFamily===selection.artFamily &&
    w.prompt===selection.prompt && w.bossEnabled===selection.bossEnabled);
}
