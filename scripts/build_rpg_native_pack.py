import zipfile,io,base64,hashlib,json,gzip,random
from PIL import Image,ImageDraw,ImageOps
z=zipfile.ZipFile('/tmp/top.zip')
assert hashlib.sha256(open('/tmp/top.zip','rb').read()).hexdigest()=='20820baf4fcc4172d0bb68507010a91abe3087b78ecceb8c3382903ff76409e6'
def src(s,kind=''):
 n=next(n for n in z.namelist() if n.startswith('tiny-RPG-forest-files/PNG/'+kind) and n.endswith(s))
 return Image.open(io.BytesIO(z.read(n))).convert('RGBA')
assets={}
def put(id,im,origin,frames=None):
 assert im.getbbox(),id
 b=io.BytesIO();im.save(b,format='PNG',optimize=True);raw=b.getvalue()
 assets[id]={'id':id,'width':im.width,'height':im.height,'sha256':hashlib.sha256(raw).hexdigest(),'png':base64.b64encode(raw).decode(),'origin':origin,'view':'topdown' if frames else 'three-quarter'}
 if frames:assets[id]['frames']=frames
 return id
def crop(s,w):
 a=src(s,'spritesheets/');assert a.width%w==0
 return [a.crop((x,0,x+w,a.height)) for x in range(0,a.width,w)]
def actor(id,cell,fn,origin):
 w,h=cell;sheet=Image.new('RGBA',(w*8,h*4));dirs={}
 for j,d in enumerate(['down','left','right','up']):
  clips={}
  for k,action,count in [(0,'idle',1),(1,'walk',4),(5,'attack',3)]:
   ids=[]
   for i in range(count):
    im=fn(d,action,i);assert im.size==cell and im.getbbox(),(id,d,action,i)
    ix=j*8+k+i;sheet.alpha_composite(im,((ix%8)*w,(ix//8)*h));ids.append(ix)
   clips[action]=ids
  clips['run']=clips['walk'];dirs[d]=clips
 box=fn('down','idle',0).getbbox()
 return put(id,sheet,origin,{'frameWidth':w,'frameHeight':h,'cols':8,'rows':4,'idleFrameIndex':0,'idleBox':dict(zip(['left','top','right','bottom'],box)),'directions':dirs,'clips':dirs['down']})
def recolor(im,mp):
 im=im.copy();im.putdata([(*mp.get(p[:3],p[:3]),p[3]) if p[3] else p for p in im.getdata()]);return im
N='#3c1e2b';D='#5f302a';B='#945826';L='#ba814c';G='#5b8a19';H='#8db024';S='#b8815b';T='#ffbf8b';Y='#f8c46b';W='#f8e6ae';C='#47777b';A='#70b4a1';P='#87506b'
def hero(d,act,i,role,tier):
 side={'down':'front','up':'back','left':'side','right':'side'}[d];name='hero-'+act+'-'+side+'.png'
 if act=='walk' and side=='back':name='hero-back-walk.png'
 seq=crop('/'+name,32);im=seq[i%len(seq)]
 if act=='attack' and role not in ('mage','archer'):
  im.alpha_composite(crop('/hero-attack-'+side+'-weapon.png',32)[i%3])
 colors={'mage':[(72,119,123),(54,82,94),(105,170,160)],'archer':[(109,126,44),(58,91,36),(167,185,76)],'rogue':[(134,80,107),(81,49,76),(177,115,137)],'guardian':[(133,145,145),(78,98,108),(184,197,186)],'warrior':[(141,176,36),(37,105,18),(162,192,60)]}[role]
 im=recolor(im,{(141,176,36):colors[0],(91,138,25):colors[1],(37,105,18):colors[1],(255,198,158):(196,132,88),(184,129,91):(131,76,45)})
 if d=='right':im=ImageOps.mirror(im)
 if role in ('mage','archer') or tier:
  dr=ImageDraw.Draw(im);x=23 if d!='left' else 8;y=20+([0,1,0,-1][i%4] if act=='walk' else 0);col=Y if tier==2 else A if tier==1 else W
  if role=='mage':
   dr.line((x,y+8,x,y-9),fill=N,width=3);dr.line((x,y+7,x,y-8),fill=L,width=1);dr.polygon([(x,y-13),(x+3,y-10),(x,y-6),(x-3,y-10)],fill=col,outline=N);dr.point((x-1,y-11),fill=W)
  elif role=='archer':
   dr.line((x,y-8,x+3,y-4,x+4,y,x+3,y+5,x,y+8),fill=N,width=3);dr.line((x,y-8,x+3,y-4,x+4,y,x+3,y+5,x,y+8),fill=col,width=1);dr.line((x,y-8,x,y+8),fill=W)
  else:
   dr.polygon([(x,y-12),(x+2,y-8),(x+1,y+3),(x-1,y+3),(x-2,y-8)],fill=col,outline=N);dr.line((x-3,y+3,x+3,y+3),fill=Y);dr.line((x,y+4,x,y+7),fill=D,width=2)
 return im
for role in ('mage','archer','rogue','guardian','warrior'):
 for tier in range(3):actor('hero-'+role+'-'+str(tier),(32,32),lambda d,a,i,r=role,t=tier:hero(d,a,i,r,t),'Tiny RPG Forest native hero; native-pixel class/equipment adaptation')
def creature(who,d,a,i):
 side={'down':'front','up':'back','left':'side','right':'side'}[d];w=24 if who=='mole' else 31
 if a=='attack':a='idle'
 seq=crop('/'+who+'-'+a+'-'+side+'.png',w);im=seq[i%len(seq)]
 return ImageOps.mirror(im) if d=='right' else im
actor('mole',(24,24),lambda d,a,i:creature('mole',d,a,i),'Tiny RPG Forest native mole; no native attack clip')
actor('treant',(31,35),lambda d,a,i:creature('treant',d,a,i),'Tiny RPG Forest native treant; no native attack clip')
# Missing cast: new pixel sprites drawn directly on the native 32 px grid.
def person(who,d,a,i):
 im=Image.new('RGBA',(32,32));p=ImageDraw.Draw(im);back=d=='up';side=d in ('left','right');shift=[0,1,0,-1][i%4] if a=='walk' else 0
 x=16;skin=S;robe={'oracle':P,'merchant':B,'companion':C,'sorcerer':'#873251'}[who];trim={'oracle':W,'merchant':Y,'companion':A,'sorcerer':Y}[who]
 p.ellipse((9,27,23,30),fill='#492f26')
 p.rectangle((11,24+shift,14,28+shift),fill=N);p.rectangle((17,24-shift,20,28-shift),fill=N)
 if who in ('oracle','sorcerer'):
  p.polygon([(11,13),(20,13),(23,26),(8,26)],fill=robe,outline=N);p.line((12,15,11,24),fill=trim,width=2);p.line((20,16,21,24),fill=D)
 elif who=='merchant':
  p.polygon([(10,13),(21,13),(23,24),(9,24)],fill=robe,outline=N);p.rectangle((12,15,19,23),fill=trim);p.rectangle((15,18,18,21),fill=L);p.rectangle((21,16,25,24),fill=D,outline=N)
 else:
  p.polygon([(9,14),(22,14),(21,24),(10,24)],fill=robe,outline=N);p.rectangle((11,14,20,17),fill=A);p.line((12,20,20,20),fill=N);p.rectangle((15,19,17,21),fill=Y)
 p.rectangle((9,6,22,14),fill=N);p.rectangle((11,7,20,13),fill=skin)
 if who=='oracle':
  p.polygon([(8,9),(9,4),(12,2),(19,2),(23,5),(24,9)],fill=W,outline=N);p.line((11,5,21,5),fill=Y);p.rectangle((13,12,18,15),fill=W)
 elif who=='merchant':
  p.rectangle((9,4,22,8),fill=B,outline=N);p.rectangle((7,8,24,9),fill=Y);p.point((15,5),fill=W)
 elif who=='companion':
  p.polygon([(9,9),(10,4),(15,2),(21,4),(23,9),(21,12),(11,12)],fill=C,outline=N);p.rectangle((13,5,17,7),fill=A);p.line((11,9,21,9),fill=N)
 else:p.polygon([(7,10),(10,5),(17,1),(23,10)],fill=P,outline=N);p.line((10,8,21,8),fill=Y)
 if not back:
  if side:p.point((13,11),fill=N)
  else:p.point((13,11),fill=N);p.point((18,11),fill=N)
 else:p.rectangle((11,9,20,13),fill=robe)
 if who in ('oracle','sorcerer'):
  p.line((25,28,25,11),fill=N,width=3);p.line((25,28,25,11),fill=L);p.polygon([(25,7),(28,10),(25,13),(22,10)],fill=A if who=='oracle' else Y,outline=N)
 if who=='companion':
  p.polygon([(23,15),(28,14),(30,17),(28,23),(24,25),(21,22),(21,17)],fill=C,outline=N);p.line((25,16,25,22),fill=Y);p.line((23,19,28,19),fill=Y)
  p.line((5,11 if a=='attack' else 17,8,24),fill=W,width=2)
 return ImageOps.mirror(im) if d=='right' else im
for who in ('oracle','merchant','companion','sorcerer'):actor(who,(32,32),lambda d,a,i,w=who:person(w,d,a,i),'new PlayMint native pixel drawing')
def dragon(d,a,i):
 im=Image.new('RGBA',(64,64));p=ImageDraw.Draw(im);f=[0,-3,0,3][i%4] if a=='walk' else -3 if a=='attack' else 0
 # Tail, membrane wings, scales, claws, horned head: silhouette at actual pixel scale.
 p.ellipse((13,50,53,60),fill='#492f26')
 p.polygon([(31,44),(43,46),(55,40),(60,31),(61,39),(56,48),(43,54),(27,54)],fill='#366551',outline=N);p.line((44,49,54,44,58,39),fill=A,width=2)
 for sign in (-1,1):
  def pt(x,y):return (32+sign*x,y)
  p.polygon([pt(8,28),pt(25,11+f),pt(30,18+f),pt(27,41),pt(19,35),pt(13,42)],fill='#873251',outline=N)
  p.polygon([pt(10,28),pt(25,14+f),pt(23,32),pt(19,30),pt(13,38)],fill='#b85852')
  p.line([pt(10,30),pt(25,14+f)],fill=Y,width=2);p.line([pt(13,34),pt(27,39)],fill=D)
 p.polygon([(20,26),(32,21),(44,27),(48,42),(43,51),(32,56),(21,51),(16,42)],fill='#366551',outline=N)
 p.polygon([(25,30),(38,30),(41,43),(37,51),(27,51),(22,43)],fill=Y,outline=D)
 for y in range(34,50,4):p.line((26,y,37,y),fill=B)
 for x in (19,42):
  p.rectangle((x,47,x+7,53),fill=G,outline=N);p.line((x,53,x+7,53),fill=W,width=2)
 p.polygon([(19,20),(17,8),(25,13),(30,8),(36,8),(42,13),(49,7),(45,21),(43,29),(21,29)],fill='#366551',outline=N)
 p.polygon([(20,18),(24,12),(31,16),(40,12),(44,18),(41,26),(23,26)],fill=H)
 p.polygon([(24,22),(40,22),(44,28),(39,32),(25,32),(20,28)],fill=Y,outline=N)
 if d=='up':
  p.polygon([(20,17),(31,10),(44,17),(43,30),(21,30)],fill=G,outline=N);p.line((31,14,31,26),fill=A,width=2)
 elif d in ('left','right'):
  p.rectangle((18,19,22,21),fill=W);p.point((19,20),fill=N);p.polygon([(18,23),(29,25),(26,31),(16,29)],fill=Y,outline=N)
 else:
  p.rectangle((23,18,27,21),fill=W);p.rectangle((37,18,41,21),fill=W);p.point((25,19),fill=N);p.point((39,19),fill=N);p.point((28,26),fill=D);p.point((36,26),fill=D)
 if a=='attack':p.line((26,30,38,30),fill='#f45d39',width=2)
 return ImageOps.mirror(im) if d=='right' else im
actor('dragon',(64,64),dragon,'new PlayMint native pixel drawing')
# Source props at native dimensions, not SVG or resized illustrations.
for id in ['tree-orange','tree-pink','tree-dried','rock-monument','bush-tall','bush','sign','trunk','rock']:
 put(id,src('/'+id+'.png','environment/'),'Tiny RPG Forest native object')
put('crystal',src('/misc/gem.png','spritesheets/').crop((0,0,7,7)),'Tiny RPG Forest native gem')
# New pixel props share the source palette and resolution.
def objectart(kind):
 im=Image.new('RGBA',(48,48));p=ImageDraw.Draw(im)
 if kind in ('hut','house','sandhouse','ruin'):
  p.ellipse((4,37,44,45),fill='#492f26')
  if kind=='ruin':
   p.rectangle((6,13,42,39),fill='#76654d',outline=N);p.rectangle((9,16,39,36),outline=L,width=2);p.rectangle((18,24,31,39),fill=N);p.rectangle((9,9,15,17),fill=L,outline=N);p.rectangle((31,8,39,17),fill=L,outline=N)
   for x,y in [(10,20),(32,24),(12,33),(35,31)]:p.line((x,y,x+5,y),fill=D)
  else:
   p.rectangle((8,19,39,39),fill=L if kind!='sandhouse' else '#bd853d',outline=N)
   p.rectangle((9,28,38,37),fill=B);p.rectangle((20,26,28,39),fill=N);p.rectangle((12,24,17,29),fill=C,outline=D);p.rectangle((31,24,36,29),fill=C,outline=D)
   if kind=='sandhouse':
    p.polygon([(5,13),(11,7),(37,7),(43,13),(43,20),(5,20)],fill=Y,outline=N);p.rectangle((8,15,40,18),fill=L);p.line((10,9,36,9),fill=W)
   else:
    p.polygon([(4,22),(9,14),(24,4),(39,14),(44,22),(40,25),(8,25)],fill=Y if kind=='hut' else '#963c2e',outline=N)
    for y in range(12,24,3):p.line((max(7,24-(y-4)*2),y,min(40,24+(y-4)*2),y),fill=B)
    p.line((14,12,24,6,34,12),fill=W,width=2)
 elif kind in ('cactus','palm'):
  p.ellipse((10,38,38,44),fill='#74502c')
  if kind=='cactus':
   p.polygon([(19,40),(19,25),(11,25),(8,22),(8,14),(13,12),(15,19),(19,19),(19,6),(23,3),(28,6),(28,23),(33,23),(33,14),(38,13),(40,16),(40,27),(36,30),(28,30),(28,40)],fill=G,outline=N);p.line((22,7,22,38),fill=H,width=2);p.line((35,16,35,25),fill=H)
  else:
   p.polygon([(21,42),(24,16),(29,16),(28,42)],fill=L,outline=N)
   for y in range(23,40,5):p.line((24,y,28,y+1),fill=D)
   for poly in [[(25,16),(5,7),(2,13),(16,18)],[(25,16),(9,25),(5,20),(17,14)],[(25,16),(26,2),(30,4),(32,15)],[(25,16),(42,4),(46,10),(34,17)],[(25,16),(45,24),(40,28),(33,20)]]:
    p.polygon(poly,fill=G,outline=N);p.line((poly[0],poly[1]),fill=H,width=2)
 elif kind=='chest' or kind=='chestOpen':
  im=Image.new('RGBA',(24,24));p=ImageDraw.Draw(im)
  p.rectangle((3,12,20,20),fill=N);p.rectangle((4,13,19,19),fill=B);p.rectangle((5,14,18,17),fill=L)
  for x in (6,17):p.rectangle((x,12,x+1,19),fill=Y)
  if kind=='chest':p.rectangle((3,8,20,13),fill=N);p.rectangle((5,6,18,11),fill=L);p.line((5,8,18,8),fill=Y);p.rectangle((11,11,13,15),fill=Y)
  else:p.rectangle((3,4,20,10),fill=N);p.rectangle((4,5,19,9),fill=L);p.rectangle((5,11,19,14),fill=N);p.rectangle((9,11,15,14),fill=Y)
 elif kind in ('gate','templeGate'):
  p.rectangle((5,12,13,43),fill=B,outline=N);p.rectangle((35,12,43,43),fill=B,outline=N);p.polygon([(5,13),(5,10),(12,5),(36,5),(43,10),(43,13)],fill=L,outline=N);p.rectangle((13,14,34,17),fill=Y,outline=D);p.line((8,15,8,40),fill=L,width=2);p.line((38,15,38,40),fill=L,width=2)
 elif kind=='pyramid':
  p.polygon([(24,3),(47,36),(25,44),(1,36)],fill=L,outline=N);p.polygon([(24,3),(25,44),(47,36)],fill=B,outline=D)
  for y in range(13,37,6):p.line((max(3,24-(y-3)*2//3),y,24,y+3),fill=Y)
 elif kind=='crate':
  p.polygon([(6,15),(23,6),(43,15),(43,37),(25,44),(6,37)],fill=C,outline=N);p.polygon([(6,15),(25,23),(43,15),(23,6)],fill=A,outline=N);p.line((25,23,25,44),fill=N,width=2);p.rectangle((11,26,20,30),fill=Y,outline=N)
 return im
for k in ['hut','house','sandhouse','ruin','cactus','palm','chest','chestOpen','gate','templeGate','pyramid','crate']:put(k,objectart(k),'new PlayMint native pixel drawing')
# Color adaptation of genuine library art; same pixels/perspective.
def tint(im,colors):
 out=im.copy();out.putdata([(*colors(p[:3]),p[3]) if p[3] else p for p in im.getdata()]);return out
for biome in ['forest','desert','ruins','ice','water','lava','city','space']:
 ramp={'forest':[(51,83,42),(82,116,43),(116,139,47),(157,164,70)],'desert':[(121,76,36),(165,113,49),(205,155,75),(233,189,111)],'ruins':[(59,66,54),(84,102,79),(119,133,98),(157,161,121)],'ice':[(69,101,123),(112,153,167),(164,195,192),(220,229,205)],'water':[(49,94,83),(70,127,99),(116,156,111),(172,185,121)],'lava':[(72,41,43),(117,62,47),(160,88,54),(205,138,67)],'city':[(46,59,67),(77,96,98),(116,133,127),(160,171,153)],'space':[(43,53,77),(64,86,112),(99,125,144),(148,168,173)]}[biome]
 # Native solid floor tile and sparse path detail from the source tileset.
 t=src('/environment/tileset.png');idx=634-9;x=idx%34*16;y=idx//34*16;tile=t.crop((x,y,x+16,y+16))
 def adapt(rgb):return ramp[max(0,min(3,(sum(rgb)//3-45)//40))]
 tile=tint(tile,adapt)
 ground=Image.new('RGBA',(64,64),ramp[1]);r=random.Random(biome)
 for yy in range(0,64,16):
  for xx in range(0,64,16):ground.alpha_composite(tile,(xx,yy))
 p=ImageDraw.Draw(ground)
 for i in range(38):
  xx=r.randrange(1,63);yy=r.randrange(1,63);p.point((xx,yy),fill=ramp[2 if i%3 else 0])
  if i%5==0:p.line((xx,yy,xx+1,yy),fill=ramp[2])
 put('ground-'+biome,ground,'Tiny RPG Forest native terrain tile, palette adaptation')
 road=Image.new('RGBA',(32,32),ramp[2]);p=ImageDraw.Draw(road)
 for i in range(22):
  xx=r.randrange(1,31);yy=r.randrange(1,31);p.line((xx,yy,min(31,xx+i%3),yy),fill=ramp[1 if i%3 else 3])
 put('road-'+biome,road,'new PlayMint native pixel terrain path')
# native effects: original direct pixel drawing with discrete clusters.
for slot in ['attack','skill','heal','pickup','fire','frost']:
 im=Image.new('RGBA',(32,32));p=ImageDraw.Draw(im);color={'attack':W,'skill':A,'heal':'#8db024','pickup':Y,'fire':'#f08b35','frost':'#b8e3e1'}[slot]
 if slot=='attack':p.polygon([(3,24),(8,11),(20,4),(29,4),(20,10),(12,20),(9,27)],fill=color,outline=Y)
 elif slot=='fire':p.polygon([(4,24),(5,15),(10,10),(12,18),(18,3),(23,13),(26,10),(29,22),(23,28),(10,28)],fill=color,outline='#963c2e');p.polygon([(12,26),(17,15),(21,22),(20,27)],fill=Y)
 elif slot=='frost':
  for a,b in [((16,2),(16,30)),((3,9),(29,23)),((3,23),(29,9))]:p.line((a,b),fill=color,width=3)
  p.rectangle((13,13,18,18),fill=W)
 elif slot=='heal':p.rectangle((13,5,18,26),fill=color);p.rectangle((5,13,26,18),fill=color);p.line((14,6,14,25),fill=W)
 else:p.polygon([(16,2),(20,12),(30,16),(20,20),(16,30),(12,20),(2,16),(12,12)],fill=color,outline=W)
 put('fx-'+slot,im,'new PlayMint native pixel effect')
# Store one immutable data pack; slot map reuses the same asset bytes.
pack={'version':1,'directionId':'playmint-mistwood-native-v1','sourceArchive':'Tiny RPG Forest — Ansimuz (source already imported in PlayMint)','sourceSha256':'20820baf4fcc4172d0bb68507010a91abe3087b78ecceb8c3382903ff76409e6','assets':assets}
raw=json.dumps(pack,separators=(',',':')).encode();gzip.open('/tmp/pack.json.gz','wb',compresslevel=9).write(raw)
print('assets',len(assets),'compressed',len(open('/tmp/pack.json.gz','rb').read()),'json',len(raw))
# Source-size overview for actual output verification.
ids=['hero-mage-0','hero-mage-2','oracle','merchant','companion','mole','dragon','treant','tree-orange','hut','sandhouse','palm','cactus','rock','chest','gate']
qa=Image.new('RGB',(320,240),'#546c3b')
for i,id in enumerate(ids):
 r=assets[id];im=Image.open(io.BytesIO(base64.b64decode(r['png']))).convert('RGBA')
 if 'frames' in r:
  f=r['frames'];im=im.crop((0,0,f['frameWidth'],f['frameHeight']))
 im=im.crop(im.getbbox());im.thumbnail((76,57),Image.Resampling.NEAREST);x=i%4*80;y=i//4*60;qa.paste(im,(x+(80-im.width)//2,y+(60-im.height)//2),im)
qa.quantize(colors=128).save('/tmp/packqa.png',optimize=True)
print('qa',len(open('/tmp/packqa.png','rb').read()))

