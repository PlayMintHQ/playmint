#!/usr/bin/env python3
"""Import original 2D pixel assets for the NES/SNES track.

Run offline with --archives pointing to the three pinned ZIPs, or explicitly
enable --download. Nothing is imported into public/ or into production.
A source index is not a qualified playable pack. No synthetic animation labels.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import struct
import urllib.request
import zipfile

SOURCES = {
    "side": {
        "filename": "side.zip",
        "url": "https://opengameart.org/sites/default/files/Sideview%20Fantasy%20Patreon%20Collection.zip",
        "page": "https://opengameart.org/content/sideview-fantasy-patreon-collection",
        "creator": "Ansimuz",
        "sha256": "1db88b28715f5dd9aabc80b69c055ae8b0727ac153ebde3cfebfd62c2a8f366a",
        "view": "side"
    },
    "sam": {
        "filename": "sam.zip",
        "url": "https://opengameart.org/sites/default/files/Samurai.zip",
        "page": "https://opengameart.org/node/47664",
        "creator": "DezrasDragons / Jason-Em (Classic Hero base)",
        "sha256": "575fa3f7a5c0890094abdf379d6b175ef31aa1ebfceed7818129b7a994df2225",
        "view": "side"
    },
    "top": {
        "filename": "top.zip",
        "url": "https://opengameart.org/sites/default/files/tiny-rpg-forest-files.zip",
        "page": "https://opengameart.org/content/tiny-rpg-forest",
        "creator": "Ansimuz",
        "sha256": "20820baf4fcc4172d0bb68507010a91abe3087b78ecceb8c3382903ff76409e6",
        "view": "topdown-directional"
    }
}

def selected(key, name):
    if not name.lower().endswith(".png") or name.startswith("__MACOSX/"):
        return False
    if key == "sam":
        return name.startswith("1x/")
    if key == "side":
        root = "Sideview Fantasy Patreon Collection/"
        if not name.startswith(root):
            return False
        return ("Environments/mist-forest-background/layers/" in name or
                "Environments/forest-road-background/PNG/" in name or
                ("Sprites/" in name and "/PNG/spritesheets/" in name))
    # No demo UI, screenshots, code, or duplicated assets. Native PNG source only.
    return name.startswith("tiny-RPG-forest-files/PNG/")

def digest(data):
    return hashlib.sha256(data).hexdigest()

def acquire(source, root, download):
    path = root / source["filename"]
    if not path.exists():
        if not download:
            raise FileNotFoundError(path)
        root.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(source["url"], timeout=45) as response:
            data = response.read(32 * 1024 * 1024 + 1)
        if len(data) > 32 * 1024 * 1024 or digest(data) != source["sha256"]:
            raise ValueError("Unexpected archive bytes: " + source["filename"])
        path.write_bytes(data)
    if digest(path.read_bytes()) != source["sha256"]:
        raise ValueError("Archive hash mismatch: " + source["filename"])
    return path

def build(root, out, download=False):
    index = {"version": 1, "family": "retro", "status": "source-candidates-only",
             "sources": SOURCES, "assets": []}
    for key, source in SOURCES.items():
        path = acquire(source, root, download)
        with zipfile.ZipFile(path) as z:
            for info in sorted(z.infolist(), key=lambda i: i.filename):
                name = info.filename
                if not selected(key, name):
                    continue
                parts = PurePosixPath(name).parts
                if not parts or ".." in parts or name.startswith("/") or "\\" in name:
                    raise ValueError("Unsafe ZIP path")
                if info.file_size > 8 * 1024 * 1024:
                    raise ValueError("Unexpected PNG size")
                data = z.read(info)
                if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
                    raise ValueError("Invalid PNG header " + name)
                width, height = struct.unpack(">II", data[16:24])
                if not 0 < width <= 8192 or not 0 < height <= 8192:
                    raise ValueError("Invalid PNG dimensions " + name)
                relative = Path(key, *parts)
                target = out / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
                index["assets"].append({
                    "id": key + ":" + name, "source": key,
                    "archive": source["filename"], "path": name,
                    "localPath": relative.as_posix(), "sha256": digest(data),
                    "width": width, "height": height,
                    "medium": "native-pixel-2d", "view": source["view"],
                    "license": {"id": "CC0-1.0", "commercialUse": True,
                                "redistribution": True, "reviewed": True},
                    "artReview": "pending", "gameplayReview": "pending"
                })
    if any(not any(a["source"] == key for a in index["assets"]) for key in SOURCES):
        raise ValueError("Empty source selection")
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"total": len(index["assets"]), "bySource": {
        key: sum(a["source"] == key for a in index["assets"]) for key in SOURCES
    }, "status": index["status"]}))
    return index

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--archives", type=Path, required=True)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--download", action="store_true")
    args = p.parse_args()
    build(args.archives, args.output, args.download)
