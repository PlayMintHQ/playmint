"""Render the trial reviewer with a local simulated cast. Block every upload and provider call."""
from io import BytesIO
import runpy
import shutil
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
audio = runpy.run_path(str(root / 'scripts/test-audio-lite-browser.py'))
sheet = Image.new('RGBA', (540, 180), '#ff00ff')
for i, role in enumerate(['chaser', 'ranged', 'heavy']):
    with Image.open(root / f'public/assets/visual-quality/quest-{role}.png') as art:
        frame = art.resize((108, 96), Image.Resampling.NEAREST)
        sheet.alpha_composite(frame, (i * 180 + 37, 45))
buffer = BytesIO()
sheet.save(buffer, 'PNG')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox', '--disable-webgl'])
    for mobile in [False, True]:
        context, page, attempts, _, errors = audio['isolation'](browser, mobile=mobile)
        assert page.goto(audio['ORIGIN'] + '/gemini-trial-review').ok
        for client_label in ['Baseline', 'Stage 5']:
            page.get_by_label(f'{client_label} contact sheet', exact=True).set_input_files({
                'name': 'simulated-cast.png', 'mimeType': 'image/png', 'buffer': buffer.getvalue(),
            })
        audio['wait'](page, "() => [...document.querySelectorAll('figure img')].length === 6")
        assert all(page.get_by_text(f'{label} ·', exact=False).count() == 2 for label in ('swordsman', 'archer', 'armored guard'))
        assert page.get_by_role('link', name='Download playtest candidate').count() == 6
        assert not attempts, attempts
        assert not errors, errors
        print(f'PASS local paired cast inspection, six cells, and zero uploads ({mobile=})')
        context.close()
