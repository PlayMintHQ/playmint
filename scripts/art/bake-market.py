"""Bake the market catalog offline. Requires Pillow, Playwright and local Chromium."""
import base64
import hashlib
import io
import json
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright
from market_cast import ROOT, bake_cast

HERE = Path(__file__).resolve().parent
CATALOG = HERE.parents[1] / 'src/game/advanced/assets.json'

def bake_market():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page = browser.new_page()
        page.add_script_tag(path=str(HERE/'sahel-market.js'))
        urls = page.evaluate('Object.fromEntries(Object.entries(marketSurfaces()).map(([role,c])=>[role,c.toDataURL()]))')
        for role, url in urls.items():
            raw = base64.b64decode(url.split(',', 1)[1])
            image = Image.open(io.BytesIO(raw))
            if role in ('sky','arena'):
                options = {'quality':90, 'method':6} if role=='arena' else {'lossless':True}
                image.convert('RGB').save(ROOT/f'sahel-{role}.webp',**options)
            else:
                image.save(ROOT/f'sahel-{role}.png', optimize=True)
        browser.close()
    bake_cast()
    catalog = json.loads(CATALOG.read_text())
    for prefix in ('sahel','traveler','kilnbeast'):
        for path in ROOT.glob(prefix+'-*'):
            with Image.open(path) as im:
                catalog[path.stem] = dict(file=path.name,hash=hashlib.sha256(path.read_bytes()).hexdigest(),
                                          height=im.height,width=im.width)
    CATALOG.write_text(json.dumps(catalog,indent=2,sort_keys=True)+'\n')

if __name__ == '__main__':
    bake_market()
