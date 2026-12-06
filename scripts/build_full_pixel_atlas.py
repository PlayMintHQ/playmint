"""Preview-only full original sprite atlas index. No model or paid API calls."""
import argparse, ast, collections, gzip, hashlib, json, mmap, shutil, struct, tempfile, urllib.request, zipfile
from pathlib import Path
SHA='6c9771d1f0db422d7f360f3104bef1fc3cfebf87b6caba2dc7b1a6c1bcb7f24b'
URL='https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m/resolve/main/pixel-art-16x16-1.4m.zip'
ROWS=1409404
SHARDS=128
def header(f):
    if f.read(8)!=b'\x93NUMPY\x01\x00':raise ValueError('Unexpected NPY version')
    n=struct.unpack('<H',f.read(2))[0]
    return ast.literal_eval(f.read(n).decode('ascii')),10+n
def build(archive,out):
    with archive.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=SHA:raise ValueError('Original archive checksum mismatch')
    out.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(archive) as z, tempfile.TemporaryDirectory() as work:
        labels=json.loads(z.read('objects.json')); captions=json.loads(z.read('captions.json'))
        if len(labels)!=ROWS or len(captions)!=ROWS:raise ValueError('Invalid source row counts')
        groups=collections.defaultdict(list)
        for i,subject in enumerate(labels):
            if not isinstance(subject,str) or not subject.strip() or len(subject)>100:raise ValueError('Bad subject')
            groups[subject].append(i)
        if len(groups)!=6194:raise ValueError('Subject count mismatch')
        del labels
        with z.open('palette.npy') as f:
            h,_=header(f);palette=f.read()
        if h!={'descr':'|u1','fortran_order':False,'shape':(4097,3)} or len(palette)!=4097*3:raise ValueError('Invalid palette')
        (out/'palette.bin').write_bytes(palette)
        t=Path(work)/'tokens.npy'
        with z.open('tokens.npy') as src,t.open('wb') as dst:shutil.copyfileobj(src,dst,1024*1024)
        with t.open('rb') as f:
            h,start=header(f)
            if h!={'descr':'<u2','fortran_order':False,'shape':(ROWS,256)} or t.stat().st_size!=start+ROWS*512:raise ValueError('Invalid token array')
            with mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as data:
                index={};total=0
                buckets=[[] for _ in range(SHARDS)]
                for subject in sorted(groups):buckets[int.from_bytes(hashlib.sha256(subject.encode()).digest()[:2],'little')%SHARDS].append(subject)
                for shard,subjects in enumerate(buckets):
                    name=f'shard-{shard:03d}.bin'
                    with (out/name).open('wb') as dst:
                        for subject in subjects:
                            block=bytearray()
                            for i in groups[subject]:
                                cap=captions[i].encode('utf-8')
                                if len(cap)>1024:raise ValueError('Caption too long')
                                pos=start+i*512
                                block.extend(struct.pack('<IH',i,len(cap)));block.extend(data[pos:pos+512]);block.extend(cap)
                            compressed=gzip.compress(block,compresslevel=3,mtime=0)
                            index[subject]={'shard':name,'offset':dst.tell(),'length':len(compressed),'count':len(groups[subject]),'sha256':hashlib.sha256(compressed).hexdigest()}
                            dst.write(compressed);total+=len(groups[subject])
        if total!=ROWS:raise ValueError('Incomplete index')
        report={'version':1,'dataset':'Angais/pixel-art-atlas-1.4m','archiveSha256':SHA,'status':'preview-candidates-not-commercially-approved','license':'CC0-1.0 (rights held by dataset author only)','nativeSize':16,'rows':total,'subjects':len(index),'paletteSha256':hashlib.sha256(palette).hexdigest(),'index':index}
        (out/'manifest.json').write_text(json.dumps(report,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
        print('FULL_PIXEL_ATLAS_REPORT '+json.dumps({'indexedRows':total,'subjects':len(index),'shards':SHARDS,'bytes':sum(x.stat().st_size for x in out.iterdir()),'status':report['status']}),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=Path);p.add_argument('--archive',type=Path);a=p.parse_args()
    if a.archive:build(a.archive,a.out)
    else:
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'source.zip'
            with urllib.request.urlopen(URL,timeout=60) as src,f.open('wb') as dst:
                size=0
                while chunk:=src.read(1024*1024):
                    size+=len(chunk)
                    if size>300*1024*1024:raise ValueError('Source exceeds archive budget')
                    dst.write(chunk)
            build(f,a.out)
