"""Bake four weight-transfer poses from a registered side-view hero, offline."""
import argparse
import base64
import io
import json
import os
from pathlib import Path

import numpy as np
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from PIL import Image
from scipy.ndimage import map_coordinates


def stride(frame, phase):
    # Move the near and far boots in opposite directions below the hip.
    # Premultiplied RGBA prevents dark fringes where the legs lift.
    bounds = frame.getbbox()
    left, top, right, bottom = bounds
    height = bottom - top
    y, x = np.indices((frame.height, frame.width), dtype=float)
    hip = top + height * .54
    weight = np.clip((y - hip) / (bottom - hip), 0, 1)
    side = np.tanh((x - (left + right) / 2) / max(2, height * .045))
    swing = side * phase
    sx = x - swing * height * .095 * weight**1.5
    sy = y + np.maximum(0, swing) * height * .045 * weight**2
    rgba = np.asarray(frame.convert('RGBa'))
    posed = np.stack([map_coordinates(c, [sy, sx], order=1, mode='constant')
                      for c in rgba.transpose(2, 0, 1)], axis=2)
    return Image.frombytes('RGBa', frame.size, posed.tobytes()).convert('RGBA')


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--key-file', type=Path, required=True)
    key = AESGCM(args.parse_args().key_file.read_bytes())
    path = Path(__file__).resolve().parents[2] / 'public/art-trial/quest.bin'
    raw = path.read_bytes()
    pack = json.loads(key.decrypt(raw[:12], raw[12:], None))
    for slots in pack['styles'].values():
        for file in slots['hero']['files']:
            strip = Image.open(io.BytesIO(base64.b64decode(file['data']))).convert('RGBA')
            w, h = file['width'], file['height']
            standing = strip.crop((0, 0, w, h))
            for i, phase in enumerate([0, 1, 0, -1]):
                strip.paste(stride(standing, phase), (i*w, 0))
            out = io.BytesIO()
            strip.save(out, 'WEBP', quality=94)
            file['data'] = base64.b64encode(out.getvalue()).decode()
    iv = os.urandom(12)
    path.write_bytes(iv + key.encrypt(iv, json.dumps(pack,separators=(',',':')).encode(), None))
