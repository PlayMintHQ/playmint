"""Repack the PlayMint top-down actors at their game resolution, from two archived commits."""
import io
import subprocess
from pathlib import Path
from PIL import Image, ImageColor

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/assets/arena-cast"
ROOF = "41eef3b9d0e07aab981f198975a34b4431206854"
WARDEN = "3a8ddb3836e74470cc160078c1756d40a835e066"


def archived(commit, path):
    return subprocess.check_output(["git", "show", f"{commit}:public/assets/{path}"], cwd=ROOT)


# Exposed armour, painted midtones and joints retain the original shading.
# Teal-white identifies the pilot, magenta marks drones and ochre marks armour.
RAMPS = {
    "player": ("#132331", "#223849", "#397788", "#81c5cc", "#d9f4e3", "#f7fff0"),
    "drone": ("#241c34", "#39283c", "#8d476f", "#cd7993", "#ffb5ad", "#fff1dc"),
    "tank": ("#251f2b", "#393140", "#885f4c", "#c79765", "#f2cb8f", "#ffefd2"),
}
STOPS = [0, 32, 58, 96, 142, 255]


def armour_palette(role):
    colors = [ImageColor.getrgb(c) for c in RAMPS[role]]
    table = []
    for value in range(256):
        hi = next(i for i in range(1, len(STOPS)) if value <= STOPS[i])
        t = (value - STOPS[hi-1]) / (STOPS[hi] - STOPS[hi-1])
        table.extend(round(a + t * (b-a)) for a,b in zip(colors[hi-1], colors[hi]))
    return table


OUT.mkdir(parents=True, exist_ok=True)
for role in ("player", "drone", "tank"):
    original = Image.open(io.BytesIO(archived(ROOF, f"advanced/rooftop-{role}.webp"))).convert("RGBA")
    atlas = Image.new("RGBA", (384, 384))
    palette = armour_palette(role)
    for idx in range(16):
        x, y = idx % 4 * 192, idx // 4 * 192
        tile = original.crop((x, y, x + 192, y + 192)).resize((96, 96), Image.Resampling.LANCZOS)
        armor = tile.convert("L").convert("P")
        armor.putpalette(palette)
        armor = armor.convert("RGBA")
        armor.putalpha(tile.getchannel("A"))
        atlas.paste(armor, (x // 2, y // 2))
    atlas = atlas.quantize(colors=192, method=Image.Quantize.FASTOCTREE).convert("RGBA")
    atlas.save(OUT / f"{role}.webp", lossless=True, method=6)
(OUT / "warden.webp").write_bytes(archived(WARDEN, "bosses/arena-lava.webp"))
(OUT / "orbital-deck.webp").write_bytes(archived(ROOF, "advanced/space-arena.webp"))
