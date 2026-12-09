"""Preview-only import of explicitly CC0 sound libraries. Never calls a paid provider.
Original files are content-addressed. Unknown semantics remain indexed, not auto-played."""
import concurrent.futures, hashlib, io, json, os, re, sys, time, urllib.error, urllib.request, zipfile
from pathlib import Path
from urllib.parse import urlparse

MAX_ARCHIVE=65*1024*1024
CACHE=Path(os.environ.get('PLAYMINT_AUDIO_CACHE','node_modules/.cache/playmint-source-audio'))
SOURCES=[
 ('impact','Kenney','https://kenney.nl/assets/impact-sounds','https://kenney.nl/media/pages/assets/impact-sounds/87b4ddecda-1677589768/kenney_impact-sounds.zip','zip'),
 ('digital','Kenney','https://kenney.nl/assets/digital-audio','https://kenney.nl/media/pages/assets/digital-audio/216eac4753-1677590265/kenney_digital-audio.zip','zip'),
 ('rpg','Kenney','https://opengameart.org/content/50-rpg-sound-effects','https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip','zip'),
 ('retro','SubspaceAudio','https://opengameart.org/content/512-sound-effects-8-bit-style','https://opengameart.org/sites/default/files/The%20Essential%20Retro%20Video%20Game%20Sound%20Effects%20Collection%20%5B512%20sounds%5D.zip','zip'),
 ('chipmusic','SubspaceAudio','https://opengameart.org/content/5-chiptunes-action','https://opengameart.org/sites/default/files/5%20Action%20Chiptunes%20By%20Juhani%20Junkala.zip','zip'),
 ('scifi','SRG774','https://opengameart.org/content/dark-sci-fi-audio-pack','https://opengameart.org/sites/default/files/ogg.zip','zip'),
 ('snowmusic','CleytonKauffman','https://opengameart.org/content/snow-theme','https://opengameart.org/sites/default/files/snow_theme_1.zip','zip'),
 ('dungeon','JaggedStone','https://opengameart.org/content/loopable-dungeon-ambience','https://opengameart.org/sites/default/files/dungeon_ambient_1_0.ogg','ogg'),
 ('wind','SketchMan3','https://opengameart.org/content/wind-whoosh-loop','https://opengameart.org/sites/default/files/wind%20woosh%20loop.ogg','ogg'),
 ('forest','TinyWorlds','https://opengameart.org/content/forest-ambience','https://opengameart.org/sites/default/files/Forest_Ambience.mp3','mp3'),
]
# The two official Kenney endpoints may return HTML rather than ZIP bytes.
# Only these explicitly reviewed alternative URLs are accepted. The Impact mirror
# must match the independently published original archive digest exactly.
FALLBACKS={
 'impact':[('https://kenney.nl/assets/impact-sounds','https://cdn.codexve.cn/impact-sounds/impact-sounds.zip','029d734af1582474edf3a694d1b0cebc97c1c152f2f39fa34d4c2bafc5de77f8')],
 'digital':[('https://opengameart.org/node/12493','https://opengameart.org/sites/default/files/Digital_SFX_Set.zip',None)],
}
def valid_archive(raw,fmt,expected_hash=None):
 if not raw or len(raw)>MAX_ARCHIVE:return False
 if expected_hash and hashlib.sha256(raw).hexdigest()!=expected_hash:return False
 return zipfile.is_zipfile(io.BytesIO(raw)) if fmt=='zip' else valid(fmt,raw)
def cache_paths(url):
 key=hashlib.sha256(url.encode()).hexdigest()
 return CACHE/(key+'.bin'),CACHE/(key+'.json')
def cached_archive(url,fmt,expected_hash):
 try:
  path,meta=cache_paths(url);info=json.loads(meta.read_text())
  if info.get('url')!=url or path.stat().st_size>MAX_ARCHIVE:return None
  raw=path.read_bytes()
  if hashlib.sha256(raw).hexdigest()!=info.get('sha256') or not valid_archive(raw,fmt,expected_hash):return None
  return raw
 except (OSError,ValueError,TypeError):return None
def save_archive(url,raw):
 try:
  CACHE.mkdir(parents=True,exist_ok=True)
  path,meta=cache_paths(url)
  tmp=path.with_suffix('.tmp');tmp.write_bytes(raw);tmp.replace(path)
  tmp=meta.with_suffix('.meta.tmp');tmp.write_text(json.dumps({'url':url,'sha256':hashlib.sha256(raw).hexdigest()}));tmp.replace(meta)
 except OSError:pass
def retry_delay(error):
 # Respect explicit Retry-After. A long provider delay stops this build's
 # source import rather than hammering it or hiding a partial inventory.
 if not isinstance(error,urllib.error.HTTPError) or error.code not in (429,502,503,504):return None
 raw=error.headers.get('Retry-After') if error.headers else None
 if raw is None:return 4 if error.code!=429 else 8
 try:delay=max(1,int(raw))
 except (ValueError,TypeError):return None
 return delay if delay<=12 else None
def fetch(s):
 k,author,page,url,fmt=s
 errors=[]
 candidates=[(page,url,None),*FALLBACKS.get(k,[])]
 for candidate_page,candidate_url,expected_hash in candidates:
  raw=cached_archive(candidate_url,fmt,expected_hash)
  if raw is not None:return (k,author,candidate_page,candidate_url,fmt),raw,None,'verified-cache'
 for candidate_page,candidate_url,expected_hash in candidates:
  for attempt in range(2):
   try:
    headers={'User-Agent':'PlayMint asset importer/1.1','Accept':'application/zip,application/octet-stream,audio/*','Referer':candidate_page}
    with urllib.request.urlopen(urllib.request.Request(candidate_url,headers=headers),timeout=12) as res:
     host=urlparse(res.url).hostname
     allowed=('opengameart.org','www.opengameart.org','kenney.nl','www.kenney.nl')
     if host not in allowed and not (expected_hash and host=='cdn.codexve.cn'):raise ValueError('unexpected host')
     raw=res.read(MAX_ARCHIVE+1)
    if not valid_archive(raw,fmt,expected_hash):raise ValueError('invalid archive, hash or size')
    save_archive(candidate_url,raw)
    return (k,author,candidate_page,candidate_url,fmt),raw,None,'download'
   except Exception as e:
    errors.append(str(e)[:160])
    delay=retry_delay(e)
    if attempt==0 and delay is not None:time.sleep(delay);continue
    break
 return s,None,'; '.join(errors),'unavailable'
def classify(k,name):
 n=name.lower().replace('_',' ').replace('-',' ')
 if k=='chipmusic':return 'music','retro',[],['runner','platformer','shooter'],[]
 if k=='snowmusic':return 'music','illustrated',['ice'],['runner','platformer'],[]
 if k=='scifi':
  if re.search(r'\b(urgent|pulse)\b',n):return 'music','cinematic',['city','space'],['shooter','runner'],[]
  if re.search(r'\b(sector|airy)\b',n):return 'music','cinematic',['city','space'],['platformer','runner'],[]
  if 'victory' in n:return 'effect','cinematic',['city','space'],[],['victory']
  return 'unclassified','cinematic',[],[],[]
 if k in ('dungeon','wind','forest'):return 'ambience','any',{'dungeon':['lava'],'wind':['ice'],'forest':['forest']}[k],[],[]
 family={'retro':'retro','rpg':'illustrated','digital':'cinematic','impact':'any'}[k]
 # Explicit semantic matches; ambiguous filenames stay in inventory.
 cues=[]
 for pat,cs in [
 (r'jump',['jump']),(r'land(ing)?|footstep|foot step|step (grass|stone|snow|wood|metal)',['landing']),
 (r'coin|pickup|pick up|collect',['pickup']),(r'power.?up|upgrade',['upgrade']),
 (r'sword|knife|swing|slash|swish',['melee']),(r'punch',['punch','melee']),
 (r'laser|phaser|shoot|shot|blaster',['questShot','arenaShot']),(r'impact|hit|thud',['projectileImpact','enemyDamage','collision']),
 (r'hurt|damage',['playerDamage','enemyDamage']),(r'explosion|death|defeat',['enemyDefeat']),
 (r'heal',['heal']),(r'shield',['ward']),(r'victory|success|level complete',['waveComplete']),(r'game.?over|failure',['gameOver']),
 (r'door|creak',['chestOpen']),(r'footstep|foot step|step (grass|stone|snow|wood|metal)',['footstep']),
 (r'splash',['splash']),(r'fire crackle',['fire'])]:
  if re.search(pat,n):cues+=cs
 return ('effect' if cues else 'unclassified'),family,[],[],list(dict.fromkeys(cues))
def valid(ext,raw):
 return (ext=='ogg' and raw[:4]==b'OggS') or (ext=='wav' and raw[:4]==b'RIFF' and raw[8:12]==b'WAVE') or (ext=='mp3' and (raw[:3]==b'ID3' or len(raw)>2 and raw[0]==255 and raw[1]&224==224))
def main(root):
 ROOT=Path(root);ROOT.mkdir(parents=True,exist_ok=True)
 records=[];reports=[];seen=set()
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
  for s,raw,error,origin in pool.map(fetch,SOURCES):
   k,author,page,url,fmt=s;count=0
   if raw is not None:
    try:
     if fmt=='zip':
      z=zipfile.ZipFile(io.BytesIO(raw))
      if len(z.infolist())>3000 or sum(n.file_size for n in z.infolist())>180*1024*1024:raise ValueError('archive limit')
      files=[n for n in z.infolist() if not n.is_dir() and Path(n.filename).suffix.lower() in ('.ogg','.wav','.mp3') and 0<n.file_size<=16*1024*1024 and '__MACOSX' not in n.filename]
      # Prefer compressed versions of identical named tracks.
      groups={}
      for n in files:
       base=Path(n.filename).stem.lower();ext=Path(n.filename).suffix.lower();rank={'.ogg':0,'.mp3':1,'.wav':2}[ext]
       if base not in groups or rank<groups[base][0]:groups[base]=(rank,n)
      items=[(n.filename,z.read(n)) for _,n in groups.values()]
     else:items=[(url.split('/')[-1],raw)]
     for member,b in items:
      ext=Path(member).suffix.lower()[1:]
      if not valid(ext,b):continue
      digest=hashlib.sha256(b).hexdigest()
      if digest in seen:continue
      seen.add(digest);kind,family,themes,modes,cues=classify(k,member)
      file=digest[:24]+'.'+ext;(ROOT/file).write_bytes(b)
      records.append(dict(id=digest[:24],file=file,sha256=digest,bytes=len(b),kind=kind,family=family,themes=themes,modes=modes,cues=cues,source=k,member=member,author=author,sourcePage=page,license='CC0-1.0'))
      count+=1
    except Exception as e:error=str(e)
   reports.append(dict(source=k,author=author,page=page,url=url,archiveSha256=hashlib.sha256(raw).hexdigest() if raw else None,count=count,error=error,origin=origin))
 records.sort(key=lambda r:r['id'])
 missing=[r['source'] for r in reports if r['error'] or r['count']==0]
 manifest=dict(version=1,status='source-candidate',records=records,sources=reports,coverage={'complete':not missing,'missingSources':missing,'fallback':'bundled-audio-and-procedural'})
 (ROOT/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')))
 print('SOURCE_AUDIO_REPORT '+json.dumps({'total':len(records),'complete':not missing,'missingSources':missing,'music':sum(r['kind']=='music' for r in records),'ambience':sum(r['kind']=='ambience' for r in records),'effects':sum(r['kind']=='effect' for r in records),'unclassified':sum(r['kind']=='unclassified' for r in records),'sources':[{'source':r['source'],'count':r['count'],'error':r['error']} for r in reports]}))
 

if __name__=='__main__':main(sys.argv[1])
