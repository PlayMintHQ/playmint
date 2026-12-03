"""Rebuild additional slots offline using the archived 4K artwork."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageOps

args = argparse.ArgumentParser()
args.add_argument('--key-file', type=Path, required=True)
aes = AESGCM(args.parse_args().key_file.read_bytes())
root = Path(__file__).resolve().parents[2]

def read(path):
    raw = path.read_bytes()
    return aes.decrypt(raw[:12], raw[12:], None)

def material_slot(image):
    buf = io.BytesIO()
    image.save(buf, 'WEBP', quality=91)
    return dict(frames=1, files=[dict(width=image.width, height=image.height,
        data=base64.b64encode(buf.getvalue()).decode())])

# Art-directed samples in 320 x 180 contact-sheet coordinates. The cutout follows
# the painted column / basalt silhouette and the ground uses foreground stone.
samples = {
    'quest': ((61, 138, 116, 153), [(82,16),(101,18),(105,30),(99,36),(103,107),(113,131),(117,145),(70,145),(78,131),(84,102)]),
    'runner': ((8, 118, 63, 165), [(0,13),(15,12),(21,26),(21,58),(29,65),(32,103),(42,119),(49,157),(0,157)])
}
for mode in ('quest', 'runner', 'arena'):
    path = root / 'public/art-trial' / (mode+'.bin')
    pack = json.loads(read(path))
    slots = pack['styles']['premium']
    def master(kind):
        return Image.open(io.BytesIO(read(root/'artifacts/gemini4k'/f'{mode}-realistic-{kind}-flash.jpg.aes'))).convert('RGBA')
    if mode in samples:
        image = master('environment')
        def pt(x,y): return round(x*image.width/320),round(y*image.height/180)
        (l,t,r,b), outline = samples[mode]
        slots['ground'] = material_slot(ImageOps.fit(image.crop((*pt(l,t),*pt(r,b))), (512,128)))
        mask = Image.new('L', image.size)
        ImageDraw.Draw(mask).polygon([pt(x,y) for x,y in outline], fill=255)
        image.putalpha(mask)
        slots['obstacle'] = material_slot(ImageOps.contain(image.crop(mask.getbbox()), (384,384)))
    if mode != 'runner':
        image = master('cast')
        roles = ['hero','chaser','ranged','heavy','boss' if mode=='arena' else 'sorcerer']
        for col, role in enumerate(roles):
            slot = json.loads(json.dumps(slots.get(role, slots['heavy'])))
            poses = []
            for row in (0, 1):
                # The foundry cast has three narrow infantry columns and two wide vehicles.
                if mode == 'arena':
                    bounds = [0, 110, 220, 330, 506, 660]
                    left, right = [(edge * image.width / 660) for edge in bounds[col:col+2]]
                else:
                    left, right = col * image.width / 5, (col+1) * image.width / 5
                cell = image.crop((round(left+10), round(row*image.height/2+12),
                                   round(right-10), round((row+1)*image.height/2-12)))
                rgb = np.asarray(cell, dtype=np.int16)
                r,g,b = rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
                mask = ~((r-g>60)&(b-g>60)&(r>145)&(b>145))
                labels, count = ndimage.label(mask)
                areas = np.bincount(labels.ravel(), minlength=count+1)
                keep = areas > cell.width*cell.height*.0008
                keep[0] = False
                cell.putalpha(Image.fromarray((keep[labels]*255).astype('uint8')))
                poses.append(cell.crop(cell.getbbox()))
            for file in slot['files']:
                w,h = file['width'],file['height']
                strip = Image.new('RGBA',(w*slot['frames'],h))
                for i in range(slot['frames']):
                    pic = ImageOps.contain(poses[int(i>=slot['frames']//2)],(int(.96*w),int(.88*h)))
                    y = (h-pic.height)//2 if mode=='arena' else round(h*slot['rig']['anchorY'])-pic.height
                    strip.paste(pic,(w*i+(w-pic.width)//2,y))
                file['data'] = material_slot(strip)['files'][0]['data']
            slots[role] = slot
    iv=os.urandom(12)
    path.write_bytes(iv+aes.encrypt(iv,json.dumps(pack,separators=(',',':')).encode(),None))
