// Original SVG illustrations rendered once into reusable Phaser textures.
// Two separate visual languages, with a single shared perspective and scale.
// No API calls, no remote writes, no external art dependencies.
import { REQUIRED_BIOME_PROPS } from './rpgHarmony.js';

const STYLES={
 retro:{ink:'#25353c',line:3.1,leaf:'#44834e',light:'#a1c66c',dark:'#285d4b',wood:'#805044',bark:'#c79562',wall:'#c89562',roof:'#965142',roofLight:'#e1bc78',gold:'#f4d080',gem:'#72d9c9',robe:'#317f84',cloth:'#f0ddb0',skin:'#a36949',hair:'#49373b',shadow:'#294536',stone:'#839a8c',sand:'#c6a575',magic:'#b6efcf',sky:'#e8e4ba'},
 illustrated:{ink:'#353e34',line:1.55,leaf:'#477b53',light:'#a8bd69',dark:'#294f45',wood:'#805b42',bark:'#c39863',wall:'#c89562',roof:'#8a4c38',roofLight:'#d4ab71',gold:'#e9c777',gem:'#72d8d1',robe:'#317b72',cloth:'#e5d6a5',skin:'#976245',hair:'#332e32',shadow:'#294536',stone:'#87968a',sand:'#c6a575',magic:'#a7e7d0',sky:'#e8e4ba'},
 cinematic:{ink:'#242f3a',line:2.4,leaf:'#217f79',light:'#85bba1',dark:'#24505c',wood:'#74464a',bark:'#c88455',wall:'#de9867',roof:'#9c4353',roofLight:'#efba72',gold:'#ffd478',gem:'#64f5df',robe:'#165e77',cloth:'#ffd39b',skin:'#ac6950',hair:'#2d3041',shadow:'#233a4a',stone:'#6b7b87',sand:'#d99863',magic:'#85fff2',sky:'#f6d79e'}
};
const PAL={
 retro:{forest:['#56834e','#345b42','#79a85b','#a7c77b','#d3b480','#397d82','#a9dfca'],desert:['#c99964','#986b50','#e1b779','#f1d29a','#e9c48b','#397d82','#a9dfca'],ruins:['#7c927a','#435f5b','#9eb19a','#c8cfab','#bca984','#397d82','#a9dfca'],ice:['#9abccc','#567c94','#c1d9df','#eaf1dd','#b2c8ce','#397d82','#a9dfca'],water:['#73a16b','#426b58','#9ec587','#d1dba0','#d3b480','#397d82','#a9dfca'],lava:['#9c6655','#573d48','#bc8665','#e7b279','#c4966e','#ad4d3e','#ffc36e'],city:['#6d858e','#3c5365','#95adb0','#c3cebc','#a3ac9d','#397d82','#a9dfca'],space:['#607d92','#394d67','#8da4b6','#c1d5d9','#a4b9ba','#397d82','#a9dfca']},
 illustrated:{forest:['#45664c','#28463c','#65875a','#a3b87c','#c7ad7b','#375c59','#94c4ab'],desert:['#bd9868','#805c49','#d3b07b','#e6ce9a','#dbbf8b','#42736e','#a6cbbc'],ruins:['#687d68','#3d534c','#97a68a','#bec5a2','#bcad89','#456d65','#a6d6c3']},
 cinematic:{forest:['#376b62','#204753','#4e9080','#95bd9d','#c5a274','#28596a','#91e1ce'],desert:['#c47a54','#864953','#e0a26e','#ffd19a','#ebba7b','#2d6973','#8ed8ca'],ruins:['#586d74','#334b5d','#8eaaa5','#c1cbb0','#d3a77b','#366d78','#94e8da']}
};
export const AUTHORED_BIOMES=['forest','desert','ruins','ice','water','lava','city','space'];
const PROPS={...REQUIRED_BIOME_PROPS,ice:['slate','rock','cabin','cabin2','cottage','gate2','chest','collectible'],water:['palm','palm2','rock','acacia','grass','grass2','sand','hut','hut2','cottage','cabin','gate','chest','collectible'],lava:['slate','sandstone','sandstone2','rock','hut2','templeGate2','templeGate','chest','collectible'],city:['urbanCrate','chest','collectible','gate'],space:['urbanCrate','chest','collectible','gate'],ruins:['slate','rock','sandstone','sandstone2','baobab','grass','grass2','hut2','cottage2','templeGate2','templeGate','chest','collectible']};
const escape=v=>String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
const path=(d,f,s='none',w=1,extra='')=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round" '+extra+'/>';
const ellipse=(x,y,rx,ry,f,s='none',w=1,extra='')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" '+extra+'/>';
const rect=(x,y,w,h,f,s='none',sw=1,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const poly=(points,f,s='none',w=1)=>'<polygon points="'+points+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linejoin="round"/>';
const group=(transform,body)=>'<g transform="'+transform+'">'+body+'</g>';
function random(seed){let n=2166136261;for(const c of String(seed))n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
function defs(s,film){
 const grad=(id,a,b)=>'<linearGradient id="'+id+'" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="'+a+'"/><stop offset="'+(film?'.46':'1')+'" stop-color="'+(film?a:b)+'"/>'+(film?'<stop offset=".47" stop-color="'+b+'"/><stop offset="1" stop-color="'+b+'"/>':'')+'</linearGradient>';
 return '<defs>'+grad('leaf',s.light,s.leaf)+grad('shade',s.leaf,s.dark)+grad('roof',s.roofLight,s.roof)+grad('clay',s.wall,s.wood)+grad('wood',s.bark,s.wood)+grad('robe',s.gem,s.robe)+grad('stone',s.cloth,s.stone)+grad('sand',s.gold,s.wall)+grad('gold',s.cloth,s.gold)+grad('skin',s.skin,s.wood)+grad('dragon',s.gold,s.dark)+grad('wing',s.roofLight,s.roof)+'<radialGradient id="glow"><stop offset="0" stop-color="'+s.magic+'" stop-opacity=".85"/><stop offset=".45" stop-color="'+s.gem+'" stop-opacity=".4"/><stop offset="1" stop-color="'+s.gem+'" stop-opacity="0"/></radialGradient></defs>';
}
const fill=id=>'url(#'+id+')';
function svg(w,h,s,film,body){return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+defs(s,film)+body+'</svg>'}
function leafCluster(s,film,x,y,r,seed){
 const rand=random(seed);let out='';
 if(film){
  out+=poly([[-1,-.35],[-.65,-.9],[.16,-1],[.85,-.54],[1,.18],[.5,.8],[-.35,.93],[-.92,.4]].map(([a,b])=>(x+a*r)+','+(y+b*r)).join(' '),fill('leaf'),s.ink,1.3);
  out+=poly(x+','+y+' '+(x+r*.85)+','+(y-r*.54)+' '+(x+r)+','+(y+r*.18)+' '+(x+r*.5)+','+(y+r*.8),s.dark);
  out+=poly((x-r*.65)+','+(y-r*.9)+' '+(x+r*.16)+','+(y-r)+' '+x+','+y+' '+(x-r*.82)+','+(y+r*.2),s.light);
  for(let i=0;i<5;i++){const a=rand()*6.28,rr=rand()*r*.65,X=x+Math.cos(a)*rr,Y=y+Math.sin(a)*rr;out+=path('M'+X+' '+Y+' l'+(r*.18)+' '+(-r*.1), 'none',s.dark,.9);}
 }else{
  out+=ellipse(x,y,r,r*.7,fill('shade'),s.ink,1);
  for(let i=0;i<13;i++){const a=rand()*6.28,rr=Math.sqrt(rand())*r*.78,X=x+Math.cos(a)*rr,Y=y+Math.sin(a)*rr*.63,R=r*(.18+rand()*.28);out+=ellipse(X,Y,R,R*.58,i%3===0?s.dark:fill('leaf'),'none');}
  for(let i=0;i<25;i++){const a=rand()*6.28,rr=Math.sqrt(rand())*r*.82,X=x+Math.cos(a)*rr,Y=y+Math.sin(a)*rr*.58;out+=path('M'+X+' '+Y+' q-3 -4 5 -6','none',i%3===0?s.dark:s.light,.9,'opacity=".65"');}
 }
 return out;
}
function tree(s,film,kind,seed){
 let out='',acacia=kind.startsWith('acacia'),variant=kind.endsWith('2');
 const canopy=acacia?[[51,69,34],[97,53,43],[140,69,35],[96,82,43]]:[[48,73,30],[81,49,39],[115,53,40],[142,78,32],[86,88,45],[116,94,34]];
 out+=ellipse(98,164,50,12,s.shadow,'none',1,'opacity=".19"');
 out+=path(acacia?'M83 164 Q95 120 91 91 L55 63 L63 58 L99 83 L127 50 L134 55 L110 96 Q105 132 115 164 Q98 178 83 164Z':'M64 161 Q79 133 77 103 L50 76 L59 69 L87 91 L89 54 L100 51 L104 88 L137 63 L145 71 L116 108 Q111 136 128 163 Q99 176 64 161Z',fill('wood'),s.ink,s.line);
 out+=path('M92 154 Q97 123 94 98 M104 151 Q100 122 104 111 M79 157 L84 136','none',s.bark,2,'opacity=".75"');
 for(let i=0;i<canopy.length;i++){let [x,y,r]=canopy[i];out+=leafCluster(s,film,x+(variant?5:0),y+(variant?((i%2)*9-4):0),r,seed+i);}
 out+=path('M69 163 Q86 154 94 163 M109 163 Q121 156 133 163','none',s.ink,1.3);
 return out;
}
function palm(s,film,seed){
 let out=ellipse(103,166,35,9,s.shadow,'none',1,'opacity=".2"')+path('M88 165 Q93 117 111 64 L122 66 Q106 114 105 165Z',fill('wood'),s.ink,s.line);
 for(let i=0;i<7;i++){const y=84+i*11,x=112-(y-84)*.21;out+=path('M'+(x-8)+' '+y+' l12 4','none',s.ink,1.2);}
 for(const [angle,len] of [[-112,65],[-65,64],[-15,62],[26,65],[65,55],[111,58],[157,55]]){out+=group('translate(115 62) rotate('+angle+')',path(film?'M0 0 L'+(len*.48)+' -15 L'+len+' 0 L'+(len*.5)+' 12 Z':'M0 0 Q'+(len*.48)+' -23 '+len+' 4 Q'+(len*.5)+' 7 0 0Z',fill('leaf'),s.ink,s.line)+path('M3 0 Q'+(len*.45)+' -6 '+(len-2)+' 3','none',s.dark,1.3));}
 out+=ellipse(112,66,8,7,s.wood,s.ink,1);
 return out;
}
function rock(s,film,desert,seed){
 const c=desert?fill('sand'):fill('stone'),rand=random(seed);
 let out=ellipse(96,151,65,11,s.shadow,'none',1,'opacity=".18"');
 const rocks=[[24,143,43,33],[56,145,78,65],[114,146,53,40]];
 for(let i=0;i<rocks.length;i++){const [x,y,w,h]=rocks[i],q=rand()*7;const d='M'+x+' '+y+' L'+(x-3)+' '+(y-h*.43)+' L'+(x+w*.27)+' '+(y-h)+' L'+(x+w*.72)+' '+(y-h+q)+' L'+(x+w)+' '+(y-h*.4)+' L'+(x+w*.87)+' '+y+'Z';out+=path(d,c,s.ink,s.line);out+=poly((x+w*.27)+','+(y-h)+' '+(x+w*.72)+','+(y-h+q)+' '+(x+w*.57)+','+(y-h*.49)+' '+(x+3)+','+(y-h*.43),desert?s.gold:s.cloth);out+=poly((x+w*.57)+','+(y-h*.49)+' '+(x+w*.72)+','+(y-h+q)+' '+(x+w)+','+(y-h*.4)+' '+(x+w*.87)+','+y+' '+(x+w*.55)+','+(y-4),desert?s.wood:s.stone);if(!film)for(let k=0;k<8;k++){let X=x+w*.2+rand()*w*.5,Y=y-h*.25-rand()*h*.3;out+=path('M'+X+' '+Y+' l5 -2','none',s.ink,.65,'opacity=".35"');}}
 return out;
}
function grass(s,film,seed,sand=false){
 let out='',r=random(seed);
 if(sand){for(let i=0;i<9;i++){let x=32+r()*124,y=115+r()*33;out+=path('M'+(x-8)+' '+y+' q10 -5 22 -1','none',i%2?s.gold:s.wall,film?2.5:1.7,'opacity=".7"');}return out;}
 for(let i=0;i<23;i++){let x=35+r()*125,y=120+r()*32,h=9+r()*32,dx=r()*25-12;out+=path('M'+x+' '+y+' Q'+(x+dx*.5)+' '+(y-h*.6)+' '+(x+dx)+' '+(y-h)+' Q'+(x+dx-3)+' '+(y-h*.3)+' '+(x-2)+' '+y+'Z',i%3===0?s.light:i%3===1?s.leaf:s.dark,'none');}
 for(let i=0;i<5;i++){let x=43+r()*106,y=103+r()*31;out+=ellipse(x,y,3,2,i%2?s.gold:s.cloth);}
 return out;
}
function cactus(s,film,seed){
 let x=94+(random(seed)()-.5)*18;
 return ellipse(98,164,37,8,s.shadow,'none',1,'opacity=".18"')+path('M'+(x-14)+' 165 L'+(x-14)+' 112 L'+(x-40)+' 104 Q'+(x-52)+' 100 '+(x-52)+' 78 L'+(x-52)+' 66 Q'+(x-43)+' 55 '+(x-34)+' 66 L'+(x-34)+' 84 L'+(x-14)+' 90 L'+(x-14)+' 39 Q'+x+' 21 '+(x+14)+' 39 L'+(x+14)+' 74 L'+(x+36)+' 65 L'+(x+36)+' 50 Q'+(x+45)+' 39 '+(x+54)+' 50 L'+(x+54)+' 70 Q'+(x+54)+' 83 '+(x+14)+' 94 L'+(x+14)+' 165Z',fill('leaf'),s.ink,s.line)+path('M'+x+' 157 V43 M'+(x-7)+' 154 V63 M'+(x+8)+' 152 V70','none',s.light,film?2:1.2,'opacity=".75"');
}
function house(s,film,kind,desert,seed){
 const round=!desert&&kind.startsWith('hut'),r=random(seed),v=Math.floor(r()*12)-6;
 let out=ellipse(98,162,72,13,s.shadow,'none',1,'opacity=".2"');
 if(round){
  out+=path('M38 85 Q96 64 154 85 L154 141 Q95 178 38 141Z',fill('clay'),s.ink,s.line);
  out+=path('M111 84 L154 85 V141 Q132 154 111 160Z',s.wood,'none',1,'opacity=".48"');
  out+=path('M19 93 Q45 41 96 24 Q151 45 172 93 Q98 117 19 93Z',fill('roof'),s.ink,s.line);
  out+=path('M96 24 Q126 63 139 102 L172 93 Q151 45 96 24Z',s.roof,'none',1,'opacity=".65"');
  for(let i=0;i<(film?7:21);i++){let x=27+i*(138/(film?7:21));out+=path('M96 30 Q'+(96+(x-96)*.55)+' 56 '+x+' 94','none',i%3===0?s.roof:s.roofLight,film?1.6:1,'opacity=".64"');}
  out+=ellipse(96,27,6,5,s.gold,s.ink,1);
  out+=path('M79 152 V123 Q79 108 95 108 Q111 108 111 123 V152Z',s.ink,s.wood,2);
  out+=path('M85 148 V126 Q85 115 95 115 L95 149Z',s.wood);
  out+=path('M45 129 Q55 133 65 130 M125 131 Q137 129 148 124','none',s.gold,2);
  out+=ellipse(61,115,8,6,s.dark,s.ink,1)+ellipse(132,115,8,6,s.dark,s.ink,1);
 }else{
  out+=poly('32,72 125,55 163,83 163,143 70,165 32,133',fill('clay'),s.ink,s.line);
  out+=poly('125,55 163,83 163,143 125,153',s.wood,s.ink,1);
  out+=poly('70,105 125,94 125,153 70,165',s.wall,s.ink,1);
  if(desert){
   out+=poly('22,76 113,47 173,77 83,108',s.gold,s.ink,s.line);
   out+=poly('30,65 113,39 167,66 167,78 83,105 30,78',fill('sand'),s.ink,s.line);
   out+=path('M30 65 L83 93 L167 66 M83 93 V105','none',s.ink,1.5);
   out+=poly('83,56 113,47 136,60 106,69',s.wood,s.ink,1);
   out+=rect(107,29,12,25,s.wall,s.ink,1,1);
  }else{
   out+=poly('19,82 76,30 137,28 173,84 112,104 70,104',fill('roof'),s.ink,s.line);
   out+=poly('76,30 112,104 173,84 137,28',s.roof,s.ink,1);
   for(let i=0;i<(film?6:15);i++){let x=25+i*9;out+=path('M'+(76+i*2.7)+' 32 L'+x+' '+(82+i*.7),'none',s.roofLight,film?1.6:1,'opacity=".65"');}
   out+=rect(118,18,14,32,s.wood,s.ink,1,2);
  }
  out+=path('M85 160 V131 Q85 119 95 117 Q105 116 105 128 V155Z',s.ink,s.wood,1.7);
  for(const [x,y] of [[45,110],[112,116],[142,100]]){out+=rect(x,y,13,16,s.dark,s.ink,1,2)+path('M'+(x+6)+' '+y+' v16 M'+x+' '+(y+8)+' h13','none',s.gold,1.2);}
  out+=path('M35 138 L70 162 L125 149 L160 140','none',s.gold,1.4);
 }
 if(!film){for(let i=0;i<15;i++){let x=48+r()*96,y=137+r()*11;out+=path('M'+x+' '+y+' l4 -1','none',s.ink,.7,'opacity=".32"');}}
 out+=poly('76,157 108,157 119,168 78,172 66,164',s.sand,s.ink,1);
 return group('translate('+v+' 0)',out);
}
function temple(s,film,gate,desert){
 let out=ellipse(98,164,72,12,s.shadow,'none',1,'opacity=".2"');
 if(!gate){
  out+=poly('19,150 95,31 176,150 96,176',fill('sand'),s.ink,s.line);
  out+=poly('95,31 176,150 96,176',s.wood,s.ink,1);
  out+=poly('95,31 96,176 19,150',s.sand);
  for(let i=0;i<7;i++){let y=53+i*14,k=(y-31)/119;out+=path('M'+(95-76*k)+' '+y+' L'+(96)+' '+(y+26*k)+' L'+(95+81*k)+' '+y,'none',s.wood,film?1.8:1.2,'opacity=".6"');}
  out+=path('M70 166 L70 137 L95 103 L119 136 L119 169 L96 176Z',s.ink,s.wood,2);
  out+=poly('75,166 95,118 112,138 112,169 96,173',s.dark);
  out+=poly('88,84 96,70 104,84 96,96',s.gem,s.ink,1);
 }else{
  out+=poly('23,156 96,136 169,156 96,177',s.stone,s.ink,s.line);
  out+=path('M36 153 V79 Q36 39 96 29 Q156 39 156 79 V153 L135 160 V81 Q135 58 96 50 Q57 58 57 81 V160Z',desert?fill('sand'):fill('stone'),s.ink,s.line);
  out+=path('M48 154 V80 Q48 49 96 39 Q145 49 145 80 V154','none',desert?s.gold:s.cloth,3);
  out+=path('M59 153 V81 Q59 58 96 51 Q133 58 133 81 V153Z',s.dark,s.ink,1.3,'opacity=".83"');
  out+=ellipse(96,112,37,51,fill('glow'));
  out+=path('M67 146 Q115 118 91 82 Q75 65 112 74 Q145 117 105 153Z',s.gem,'none',1,'opacity=".28"');
  for(const [x,y] of [[47,84],[47,117],[145,84],[145,117]])out+=poly(x+','+(y-5)+' '+(x+4)+','+y+' '+x+','+(y+5)+' '+(x-4)+','+y,s.gold,s.ink,.8);
  out+=poly('96,23 108,39 96,54 84,39',s.gem,s.ink,2)+poly('96,23 96,54 84,39',s.cloth);
  out+=poly('40,160 152,160 164,172 28,172',s.sand,s.ink,1.3);
 }
 return out;
}
function reward(s,film,slot){
 if(slot==='chest')return ellipse(96,139,56,12,s.shadow,'none',1,'opacity=".24"')+poly('42,88 113,63 151,83 151,126 80,151 42,130',fill('wood'),s.ink,s.line)+poly('42,88 80,112 151,83 113,63',fill('gold'),s.ink,s.line)+poly('80,112 151,83 151,126 80,151',s.wood,s.ink,s.line)+path('M46 104 L80 124 L147 98 M55 81 L93 101 M104 66 L140 86 M80 112 V151','none',s.gold,4)+rect(108,105,14,17,s.gold,s.ink,1,2)+ellipse(115,114,2,3,s.ink);
 let out=ellipse(96,146,38,10,s.shadow,'none',1,'opacity=".2"')+ellipse(96,100,65,65,fill('glow'));
 out+=poly('96,36 139,74 129,126 96,153 61,126 53,74',s.gem,s.ink,2);
 out+=poly('96,36 96,153 53,74',s.cloth,s.ink,1)+poly('96,36 139,74 96,88',s.magic,s.ink,1)+poly('96,88 139,74 129,126 96,153',s.robe,s.ink,1);
 return out;
}
export function propMarkup(art,biome,slot){
 const base=STYLES[art],s=art==='retro'&&biome==='ice'?{...base,leaf:'#759eaa',light:'#e5eadb',dark:'#486d83',roof:'#69879b',roofLight:'#e5eadb',stone:'#a5c4ce'}:art==='retro'&&biome==='lava'?{...base,stone:'#977567',cloth:'#e0bd88',leaf:'#a78056',light:'#e0bc79',dark:'#674a43'}:base,film=art==='cinematic'||art==='retro',desert=biome==='desert',seed=art+biome+slot;
 let body;
 if(/^(baobab|acacia)/.test(slot))body=tree(s,film,slot,seed);
 else if(/^palm/.test(slot))body=palm(s,film,seed);
 else if(/^cactus/.test(slot))body=cactus(s,film,seed);
 else if(/^(grass|sand$|sand2$)/.test(slot))body=grass(s,film,seed,desert);
 else if(/^(hut|cottage|cabin)/.test(slot))body=house(s,film,slot,desert,seed);
 else if(/gate/i.test(slot))body=temple(s,film,true,desert);
 else if(slot==='pyramid')body=temple(s,film,false,true);
 else if(slot==='urbanCrate')body=house(s,film,'cottage',true,seed);
 else if(['chest','collectible'].includes(slot))body=reward(s,film,slot);
 else body=rock(s,film,desert,seed);
 return svg(192,192,s,film,body);
}
function humanoid(s,film,slot,role,dir,frame,tier=0){
 const isHero=slot==='hero',npc=slot==='npc',enemy=slot==='enemy',up=dir==='up',side=dir==='left'||dir==='right',face=dir==='left'?-1:1,walk=[1,2,3,4].includes(frame),attack=frame===5,step=walk?[0,5,0,-5][frame-1]:0,bob=walk?Math.abs(step)*.25:0;
 const robe=isHero?fill('robe'):npc?fill('gold'):fill('clay'),accent=isHero?s.gold:npc?s.roof:s.gem;
 let out='';
 // Low elliptical footprint. The silhouette is deliberately asymmetric:
 // a travel cape, shoulder satchel, and weapon identify each class.
 const outline=s.ink,sw=film?2.1:1.5;
 out+=ellipse(72,119,24,7,s.shadow,'none',1,'opacity=".21"');
 let body='';
 body+=path('M51 67 Q42 91 42 110 Q63 124 98 111 Q101 91 91 65Z',npc?s.cloth:enemy?s.roof:fill('shade'),outline,sw);
 if(film)body+=poly('51,67 68,98 42,110 51,67',s.dark);else body+=path('M51 75 Q50 94 47 108 M89 76 Q96 96 94 109','none',accent,1.15,'opacity=".67"');
 body+=path('M55 92 L69 92 L66 '+(111+step)+' L54 '+(112+step)+'Z',s.wood,outline,sw)+path('M75 92 L88 92 L89 '+(112-step)+' L76 '+(111-step)+'Z',s.wood,outline,sw);
 body+=path('M53 '+(108+step)+' L67 '+(108+step)+' L70 '+(119+step)+' L51 '+(119+step)+'Z',s.ink,outline,1)+path('M76 '+(108-step)+' L89 '+(108-step)+' L94 '+(119-step)+' L75 '+(119-step)+'Z',s.ink,outline,1);
 body+=path('M54 57 Q72 50 91 57 L97 89 Q86 106 72 106 Q54 107 47 89Z',robe,outline,sw);
 body+=path('M54 58 L70 70 L91 57 L87 81 L56 81Z',npc?s.cloth:accent,outline,1.1);
 if(film)body+=poly('71,70 91,57 97,89 78,101',enemy?s.wood:s.dark);else{body+=path('M59 81 Q62 92 55 99 M80 82 Q85 94 89 99','none',s.cloth,1,'opacity=".7"');}
 body+=path('M49 85 Q73 91 95 85 L94 92 Q72 98 50 92Z',s.wood,outline,1);
 body+=rect(67,86,12,8,accent,outline,1,2);
 body+=path('M79 96 L91 94 L96 103 L89 109 L78 106Z',s.bark,outline,1.2)+path('M80 99 L92 100','none',s.gold,1);
 const arm=attack?group('rotate(-45 92 64)',path('M85 58 Q99 56 103 68 L101 84 Q94 88 88 81Z',robe,outline,sw)+ellipse(96,84,6,5,s.skin,outline,1)):path('M85 58 Q99 56 101 69 L98 84 Q91 88 86 82Z',robe,outline,sw)+ellipse(92,84,6,5,s.skin,outline,1);
 body+=path('M55 59 Q45 55 41 68 L43 '+(82-step*.3)+' Q51 88 57 81Z',robe,outline,sw)+ellipse(49,83-step*.3,6,5,s.skin,outline,1)+arm;
 // Upgrade changes silhouette, not merely a color tint. All 24 frames are rendered.
 if(isHero&&tier>0&&role==='mage'){
 const gem=tier===2?'#ffb651':s.gem;body+=group('rotate('+(attack?-24:7)+' 102 83)',path('M104 116 L101 31','none',outline,7)+path('M104 116 L101 31','none',tier===2?s.gold:s.bark,4.8)+path('M84 23 Q87 10 101 7 Q115 10 119 23 L111 40 L101 48 L91 40Z',tier===2?s.gold:s.robe,outline,2)+poly('101,10 113,25 101,41 89,25',gem,outline,1.4)+ellipse(101,24,tier===2?23:17,tier===2?23:17,fill('glow'))+(tier===2?path('M84 24 L76 16 L81 36 M119 24 L127 16 L122 36','none',s.gold,3):''));
 }else if(isHero&&tier>0&&role==='archer'){
 body+=path('M100 32 Q135 73 100 117 L107 104 Q124 73 107 44Z',tier===2?s.gold:s.robe,outline,2)+path('M100 32 L100 117','none',s.cloth,1.4)+poly('102,35 113,44 105,53',tier===2?s.gold:s.gem,outline,1)+poly('105,97 113,105 102,115',tier===2?s.gold:s.gem,outline,1);
 }else if(isHero&&tier>0){
 body+=group('rotate('+(attack?45:-12)+' 102 84)',path('M99 91 L96 48 L107 25 L120 48 L112 91Z',tier===2?s.gold:fill('stone'),outline,2)+path('M107 32 L106 86','none',tier===2?s.cloth:s.gem,2.4)+path('M93 91 H119','none',s.gold,5)+path('M106 93 V110','none',s.wood,6)+ellipse(106,110,5,4,s.gem,outline,1));
 }else if((isHero&&role==='mage')||npc){
  body+=group('rotate('+(attack?-24:7)+' 102 83)',path('M104 116 L101 32','none',outline,6)+path('M104 115 L101 32','none',s.bark,3.8)+path('M101 35 Q87 27 94 16 Q102 9 111 17 Q118 28 101 35Z',s.gold,outline,1.8)+poly('101,15 108,23 101,31 94,23',npc?s.cloth:s.gem,outline,1)+ellipse(101,23,15,15,fill('glow')));
 }else if(isHero&&role==='archer'){
  body+=path('M104 42 Q128 78 103 113','none',outline,6)+path('M104 42 Q128 78 103 113','none',s.gold,3)+path('M104 42 L104 113','none',s.cloth,1);
 }else{
  body+=group('rotate('+(attack?52:-16)+' 102 84)',path('M102 91 L102 46 L109 35 L114 46 L108 91Z',fill('stone'),outline,1.7)+path('M98 91 H114','none',s.gold,4)+path('M106 93 V105','none',s.wood,5));
 }
 body+=ellipse(72,42,19,21,s.skin,outline,sw);
 if(up){body+=path('M51 44 Q48 19 71 17 Q96 17 94 45 Q84 56 63 55Z',enemy?s.ink:s.hair,outline,sw);body+=path('M58 25 Q72 18 86 29 M62 36 Q71 30 88 38','none',npc?s.cloth:s.wood,1.6);}
 else{
  body+=path('M51 40 Q49 18 72 17 Q94 18 94 39 L87 34 Q80 38 72 28 Q62 39 51 40Z',npc?s.cloth:enemy?s.ink:s.hair,outline,sw);
  if(npc){body+=path('M53 36 Q53 20 72 16 Q91 20 94 36 L83 33 L65 33Z',s.cloth,outline,1.4)+path('M57 47 Q72 69 88 47 L84 59 L72 65 L60 59Z',s.cloth,outline,1.2);}
  if(enemy){body+=path('M53 37 L72 28 L91 37 L88 49 L72 56 L56 49Z',s.ink,outline,1.4)+path('M57 40 L67 43 M77 43 L87 40','none',s.gem,2.4);}
  else if(side){body+=ellipse(78,41,2.4,2.9,s.ink)+path('M83 42 L87 47 L82 48 M74 53 Q79 55 84 51','none',outline,1.1);}
  else{body+=ellipse(64,41,2.4,2.8,s.ink)+ellipse(80,41,2.4,2.8,s.ink)+path('M72 42 L69 48 L74 48 M66 52 Q72 55 78 52','none',outline,1.1);}
  if(isHero){body+=path('M54 29 Q73 17 90 29','none',s.gold,3)+poly('72,22 77,28 72,34 67,28',s.gem,outline,1);}
 }
 if(!film&&!enemy){body+=path('M57 40 Q60 36 65 37 M81 37 L86 39','none',s.wood,1.2,'opacity=".65"');}
 if(side)body=group('translate(72 0) scale(.86 1) translate(-72 0)',body);
 if(face===-1)body=group('translate(144 0) scale(-1 1)',body);
 out+=group('translate(0 '+(-bob)+')',body);
 return out;
}
function dragon(s,film,dir,frame){
 const flap=frame===1||frame===3?8:0,attack=frame===5,up=dir==='up',face=dir==='left'?-1:1,side=dir==='left'||dir==='right';
 let out=ellipse(72,114,45,11,s.shadow,'none',1,'opacity=".22"'),body='';
 body+=path('M69 89 Q39 112 12 96 Q27 119 56 109 Q70 105 79 96Z',fill('dragon'),s.ink,1.8);
 body+=path('M57 66 Q28 '+(26-flap)+' 8 '+(35-flap)+' L19 75 L35 67 L43 86 L61 81Z',fill('wing'),s.ink,1.9)+path('M87 66 Q116 '+(26-flap)+' 136 '+(35-flap)+' L125 75 L109 67 L101 86 L83 81Z',fill('wing'),s.ink,1.9);
 body+=path('M57 66 L17 '+(39-flap)+' M51 76 L35 67 M87 66 L127 '+(39-flap)+' M93 76 L109 67','none',s.gold,1.7);
 for(const [x,y] of [[53,83],[91,83],[53,106],[91,106]])body+=ellipse(x,y,11,8,s.wood,s.ink,1.5)+path('M'+(x-8)+' '+(y+3)+' l3 5 M'+x+' '+(y+4)+' l2 5 M'+(x+7)+' '+(y+3)+' l2 4','none',s.gold,1.3);
 body+=ellipse(72,81,27,32,fill('dragon'),s.ink,2.1);
 body+=path('M72 52 Q86 72 80 110 Q65 120 59 99 Q57 71 72 52Z',s.gold,s.ink,1);
 for(let i=0;i<5;i++)body+=path('M60 '+(71+i*7)+' Q72 '+(76+i*7)+' 82 '+(71+i*7),'none',s.wood,1.2);
 body+=path('M57 49 L44 24 L62 39 L72 24 L81 39 L101 24 L87 50Z',s.gold,s.ink,1.8);
 body+=path('M48 48 Q49 32 72 34 Q95 32 96 48 L101 61 L90 76 L54 76 L43 61Z',fill('dragon'),s.ink,2);
 if(up)body+=poly('51,45 72,29 93,45 85,61 59,61',s.dark,s.ink,1);
 else{body+=poly('50,48 65,47 62,55 54,55',s.magic,s.ink,1)+poly('94,48 79,47 82,55 90,55',s.magic,s.ink,1);body+=path('M58 58 L86 58 L91 66 Q72 82 53 66Z',s.gold,s.ink,1.2)+ellipse(63,65,2.5,2,s.ink)+ellipse(81,65,2.5,2,s.ink)+path('M60 71 Q72 '+(attack?83:75)+' 84 71','none',s.ink,2);}
 if(attack)body+=ellipse(72,89,26,25,fill('glow'));
 if(side)body=group('translate(72 0) scale(.84 1) translate(-72 0)',body);
 if(face===-1)body=group('translate(144 0) scale(-1 1)',body);
 return out+body;
}
export function actorMarkup(art,slot,role,bossKind,tier=0){
 const s=STYLES[art],film=art==='cinematic'||art==='retro',dirs=['down','left','right','up'],size=144;let body='';
 for(let y=0;y<4;y++)for(let f=0;f<6;f++){
  const d=dirs[y],content=slot==='boss'&&bossKind==='dragon'?dragon(s,film,d,f):humanoid(s,film,slot==='boss'?'enemy':slot,role,d,f,tier);
  body+=group('translate('+(f*size)+' '+(y*size)+')',slot==='boss'&&bossKind!=='dragon'?group('translate(72 72) scale(1.09) translate(-72 -72)',content):content);
 }
 return svg(size*6,size*4,s,film,body);
}
export function groundMarkup(art,biome){
 const s=STYLES[art],film=art==='cinematic'||art==='retro',p=PAL[art][biome],r=random(art+'-'+biome+'-tile');let body=rect(0,0,192,192,p[0]);
 for(let i=0;i<(film?30:82);i++){const x=Math.floor(r()*192),y=Math.floor(r()*192),w=8+r()*40,h=4+r()*21;body+=film?poly(x+','+y+' '+(x+w)+','+(y-h*.3)+' '+(x+w*.7)+','+(y+h)+' '+(x-w*.25)+','+(y+h*.6),p[i%4]):ellipse(x,y,w*.55,h*.55,p[i%4],'none',1,'opacity=".19"');}
 for(let i=0;i<(film?32:115);i++){let x=r()*192,y=r()*192;if(biome==='desert')body+=path('M'+x+' '+y+' q6 -3 13 0','none',i%2?p[2]:p[1],film?1.5:.7,'opacity=".25"');else body+=path('M'+x+' '+y+' l-2 -4 m2 4 l3 -7','none',p[i%3===0?3:1],film?1.5:.8,'opacity=".40"');}
 return svg(192,192,s,film,body);
}
export function fxMarkup(art,slot){
 const s=STYLES[art],film=art==='cinematic'||art==='retro';let body=ellipse(96,96,77,77,fill('glow'));
 if(slot==='fire'){body+=path('M96 15 Q126 46 118 69 Q155 48 159 99 Q163 150 96 175 Q31 150 32 102 Q33 68 64 58 Q56 101 81 102 Q70 56 96 15Z','#ff9345',s.ink,film?3:1.6)+path('M96 80 Q128 110 112 149 Q96 166 81 149 Q67 119 96 80Z','#fff2ab','#ffc45c',2);}
 else if(slot==='frost'){for(let i=0;i<6;i++)body+=group('translate(96 96) rotate('+(i*60)+')',poly('0,-83 10,-36 0,-12 -10,-36','#a7f4ff','#e1ffff',film?3:1.6)+path('M0 -43 L19 -58 M0 -43 L-19 -58','none','#b8efff',3));body+=poly('96,65 125,96 96,127 67,96','#d7ffff','#78bfdc',2);}
 else if(slot==='attack'){body+=path('M27 130 Q28 49 155 26 Q94 58 71 134 Q55 155 27 130Z',s.gold,s.cloth,film?3:1.6)+path('M37 130 Q49 66 137 38','none',s.magic,4);}
 else if(slot==='heal'){body+=ellipse(96,96,51,51,'none',s.magic,5)+path('M88 58 H104 V86 H132 V102 H104 V130 H88 V102 H60 V86 H88Z',s.magic,s.cloth,2);}
 else{body+=poly('96,16 108,70 157,42 122,91 176,105 120,116 143,165 101,133 76,179 77,122 24,139 65,99 21,71 76,80',slot==='skill'?s.gem:s.gold,s.cloth,film?2.5:1.2);}
 for(let i=0;i<8;i++){const a=i*Math.PI/4,x=96+Math.cos(a)*64,y=96+Math.sin(a)*64;body+=poly(x+','+(y-8)+' '+(x+3)+','+y+' '+x+','+(y+8)+' '+(x-3)+','+y,s.cloth);}
 return svg(192,192,s,film,body);
}
async function raster(markup,w,h,pixel=false){
 const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup);await image.decode();
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d',{willReadFrequently:true});
 if(!pixel){c.drawImage(image,0,0,w,h);return canvas;}
 const low=document.createElement('canvas');low.width=w/3;low.height=h/3;const l=low.getContext('2d',{willReadFrequently:true});l.drawImage(image,0,0,low.width,low.height);const d=l.getImageData(0,0,low.width,low.height);
 for(let i=0;i<d.data.length;i+=4){if(d.data[i+3]<112){d.data[i]=d.data[i+1]=d.data[i+2]=d.data[i+3]=0;continue;}for(let k=0;k<3;k++)d.data[i+k]=Math.round(Math.round(d.data[i+k]*31/255)*255/31);d.data[i+3]=255;}l.putImageData(d,0,0);c.imageSmoothingEnabled=false;c.drawImage(low,0,0,w,h);return canvas;
}
async function digest(canvas){
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed')),'image/png'));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
}
function bounds(canvas,x=0,y=0,w=canvas.width,h=canvas.height){
 const p=canvas.getContext('2d').getImageData(x,y,w,h).data;let left=w,top=h,right=0,bottom=0;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){if(p[(j*w+i)*4+3]>64){left=Math.min(left,i);top=Math.min(top,j);right=Math.max(right,i+1);bottom=Math.max(bottom,j+1);}}
 if(right<=left||bottom<=top)throw Error('Empty artwork');
 return {left,top,right,bottom};
}
const cache=new Map();
export async function buildAuthoredRpgSet(plan){
 const art=plan.art,biomes=[...new Set(plan.regions||[])];
 if(!STYLES[art]||!biomes.length||biomes.some(b=>!AUTHORED_BIOMES.includes(b))||!['mage','archer','rogue','guardian','warrior'].includes(plan.role)||art!=='retro'&&!['dragon','champion','sorcerer'].includes(plan.bossKind))return null;
 // Only humanoid opponents can use the authored guardian set. Do not silently
 // replace a requested alien, wolf or robot with a fantasy humanoid.
 if(art!=='retro'&&!['Sentinel','Guardian','Bandit','Revenant'].includes(plan.enemy))return null;
 const directionId='authored-'+art+'-v3';
 const key=JSON.stringify([art,biomes,plan.role,plan.bossKind,plan.enemy]);
 if(cache.has(key))return cache.get(key);
 const promise=(async()=>{
  const actors={},props={},grounds={},palettes={},report=[];
  const add=async(group,slot,markup,w,h,frames=false)=>{
   const image=await raster(markup,w,h,art==='retro');const id=directionId+'-'+slot,sha256=await digest(image);
   let rec={id,sha256,width:w,height:h,art,directionId,view:frames?'topdown':'three-quarter'};
   if(frames){const dirs=['down','left','right','up'],directions={};dirs.forEach((d,i)=>{const a=i*6;directions[d]={idle:[a],walk:[a+1,a+2,a+3,a+4],run:[a+1,a+2,a+3,a+4],attack:[a+5]};});rec.frames={frameWidth:144,frameHeight:144,cols:6,rows:4,idleFrameIndex:0,idleBox:bounds(image,0,0,144,144),directions,clips:directions.down};}
   else bounds(image);
   group[slot]={image,rec,qualification:'authored-style-preview'};report.push({slot,id,qualification:'authored-style-preview'});
  };
  const jobs=['hero','npc','enemy','boss'].map(slot=>add(actors,slot,actorMarkup(art,slot,plan.role,plan.bossKind),864,576,true));
  jobs.push(add(actors,'heroRare',actorMarkup(art,'hero',plan.role,plan.bossKind,1),864,576,true),add(actors,'heroLegendary',actorMarkup(art,'hero',plan.role,plan.bossKind,2),864,576,true),add(actors,'companion',actorMarkup(art,'hero','guardian',plan.bossKind,1),864,576,true));
  for(const biome of biomes){palettes[biome]=PAL[art][biome];jobs.push(add(grounds,biome,groundMarkup(art,biome),192,192));for(const slot of PROPS[biome])jobs.push(add(props,biome+':'+slot,propMarkup(art,biome,slot),192,192));}
  for(const slot of ['attack','skill','heal','pickup','fire','frost'])jobs.push(add(props,'fx:'+slot,fxMarkup(art,slot),192,192));
  await Promise.all(jobs);
  return {status:'authored-preview',directionId,actors,props,grounds,palettes,report};
 })();
 cache.set(key,promise);try{return await promise}catch(e){cache.delete(key);throw e;}
}
