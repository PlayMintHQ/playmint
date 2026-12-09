export const RPG_ARTS=[
 {id:'retro',label:'Retro Rich',family:'Retro Enhanced',description:'AI forest sprites · crisp pixel art · warm daylight'},
 {id:'illustrated',label:'Illustrated Adventure',family:'Illustrated Premium',description:'Illustrated · partial AI forest trial; complete cast pending'},
 {id:'cinematic',label:'Desert Identity',family:'Cinematic Premium',description:'Cinematic · partial AI forest trial; complete cast pending'},
 {id:'dark',label:'Dark Lush',family:'Illustrated Premium',description:'Library-only fallback · AI pack not recovered'}
];
export const rpgArt=id=>RPG_ARTS.find(x=>x.id===id)||RPG_ARTS[0];
export function resolveRpgArt(prompt,selected){
 if(RPG_ARTS.some(x=>x.id===selected))return selected;
 const t=String(prompt||'').toLowerCase();
 return /dark lush|dark fantasy|sombre|nocturne|gothic/.test(t)?'dark':/desert identity|cinematic|cinématique/.test(t)?'cinematic':/illustrated|illustré|illustration|painterly/.test(t)?'illustrated':'retro';
}
