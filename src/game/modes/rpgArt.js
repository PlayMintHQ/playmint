export const RPG_ARTS=[
 {id:'retro',label:'Retro Rich',family:'Retro Enhanced',description:'Crisp pixel art · lush terrain · warm daylight'},
 {id:'illustrated',label:'Illustrated Adventure',family:'Illustrated Premium',description:'Painterly terrain · detailed characters · golden light'},
 {id:'cinematic',label:'Desert Identity',family:'Cinematic Premium',description:'Graphic silhouettes · sunlit colors · monumental terrain'},
 {id:'dark',label:'Dark Lush',family:'Illustrated Premium',description:'Twilight · lantern light · deep forest and dungeon atmosphere'}
];
export const rpgArt=id=>RPG_ARTS.find(x=>x.id===id)||RPG_ARTS[0];
export function resolveRpgArt(prompt,selected){
 if(RPG_ARTS.some(x=>x.id===selected))return selected;
 const t=String(prompt||'').toLowerCase();
 return /dark lush|dark fantasy|sombre|nocturne|gothic/.test(t)?'dark':/desert identity|cinematic|cinématique/.test(t)?'cinematic':/illustrated|illustré|illustration|painterly/.test(t)?'illustrated':'retro';
}
