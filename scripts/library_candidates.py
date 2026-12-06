"""Read the offline PlayMint V2 SQLite catalogue without approving or extracting files.
Usage: python scripts/library_candidates.py catalog.sqlite sword --limit 40
Outputs candidate JSON for later review, not runtime manifests.
"""
import argparse
import json
import sqlite3
from pathlib import Path

def search(db, query, limit=40):
    query = query.strip().lower()
    if not query or len(query)>120 or not 1<=limit<=500:
        raise ValueError("Invalid query or limit")
    pattern = "%" + query.replace("\\","\\\\").replace("%","\\%").replace("_","\\_") + "%"
    out = []
    # Subject lookup is bounded independently of the 1.4M sprite rows.
    subjects = db.execute("SELECT id,label,count FROM subject WHERE lower(label) LIKE ? ESCAPE '\\' ORDER BY (lower(label)=?) DESC,count DESC,id LIMIT ?", (pattern,query,limit)).fetchall()
    for sid,label,count in subjects:
        for row,caption,visible in db.execute("SELECT row_id,caption,visible FROM sprite WHERE subject_id=? AND visible>0 ORDER BY row_id LIMIT 4", (sid,)):
            out.append({"source":"pixel-art-atlas","locator":{"row":row},"label":label,"caption":caption,"subjectCount":count,"width":16,"height":16,"status":"quarantine","runtimeApproved":False})
            if len(out)>=limit: break
        if len(out)>=limit: break
    # Reserve separate capacity for regular files and keep technical metadata.
    files=db.execute("SELECT a.name,f.path,f.ext,f.sha256,f.width,f.height,f.animations,f.status,f.pack,a.sha256 FROM file f JOIN archive a ON a.id=f.archive_id WHERE f.status='quarantine' AND f.ext IN ('.png','.webp','.glb','.gltf','.wav','.ogg') AND lower(f.path) LIKE ? ESCAPE '\\' ORDER BY f.pack,f.path LIMIT ?", (pattern,limit))
    seen=set()
    for archive,path,ext,sha,width,height,animations,status,pack,archive_sha in files:
        if sha in seen: continue
        seen.add(sha)
        out.append({"source":archive,"archiveHash":archive_sha,"locator":{"path":path},"contentHash":sha,"format":ext,"width":width,"height":height,"pack":pack,"animationNames":json.loads(animations or "[]"),"status":status,"runtimeApproved":False})
    return {"query":query,"candidateCount":len(out),"items":out,"note":"Search labels are not rights, artistic or compatibility certification. No files are extracted or approved."}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("catalog",type=Path);p.add_argument("query");p.add_argument("--limit",type=int,default=40)
    a=p.parse_args()
    with sqlite3.connect(a.catalog.resolve().as_uri()+"?mode=ro",uri=True) as db:
        print(json.dumps(search(db,a.query,a.limit),ensure_ascii=False,indent=2))
if __name__=="__main__": main()
