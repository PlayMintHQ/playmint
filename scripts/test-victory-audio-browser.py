"""Exercise the real audio comparison UI with local media only."""

import os
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


BASE = os.environ.get('PLAYMINT_AUDIO_REVIEW_URL', 'http://127.0.0.1:4204').rstrip('/')
TRACKS = ['Victory', 'Happy Ending', 'Marching Fanfare']


def audition(page, width, height, mobile, requests):
    assert page.goto(f'{BASE}/victory-audio-review').ok
    page.get_by_role('heading', name='Choose a victory fanfare').wait_for()
    assert page.locator('audio').count() == 1
    assert page.locator('audio').evaluate('(node) => !node.src && node.paused')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not requests, requests

    for title in TRACKS:
        play = page.get_by_role('button', name=f'Play {title}', exact=True)
        (play.tap if mobile else lambda: play.press('Enter'))()
        page.get_by_role('button', name=f'Pause {title}', exact=True).wait_for()
        page.wait_for_function('document.querySelector("audio").currentTime > .12')
        duration = page.locator('audio').evaluate('(node) => node.duration')
        assert 5 <= duration <= 8, (title, duration)
        assert page.get_by_role('button', name=f'Pause {title}', exact=True).bounding_box()['height'] >= 42

    stop = page.get_by_role('button', name='Pause Marching Fanfare')
    (stop.tap if mobile else stop.click)()
    page.wait_for_function('document.querySelector("audio").paused')
    paused_at = page.locator('audio').evaluate('(node) => node.currentTime')
    restart = page.get_by_role('button', name='Play Marching Fanfare')
    (restart.tap if mobile else restart.click)()
    page.wait_for_function('previous => document.querySelector("audio").currentTime > previous', arg=paused_at)

    if width == 1280:
        page.wait_for_function('document.querySelector("audio").ended', timeout=9500)
        restart.wait_for()
        restart.click()
        page.wait_for_function('(() => { const a = document.querySelector("audio"); return !a.paused && a.currentTime < 2 })()')
        page.route(f'{BASE}/', lambda route: route.fulfill(body='PlayMint home fixture'))
        page.get_by_role('link', name='Back to PlayMint').click()
        assert urlsplit(page.url).path == '/'
    print(f'PASS {width}x{height}: real decoding, keyboard or touch, switching, pause and resume')


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox', '--autoplay-policy=user-gesture-required'])
        for width, height, mobile in [(1280, 800, False), (390, 844, True), (844, 390, True), (320, 680, True)]:
            context = browser.new_context(viewport={'width': width, 'height': height}, is_mobile=mobile, has_touch=mobile)
            requests, blocked, errors = [], [], []

            def intercept(route):
                url = urlsplit(route.request.url)
                origin = f'{url.scheme}://{url.netloc}'
                if route.request.method != 'GET' or origin != BASE or url.path.startswith('/api/'):
                    blocked.append((route.request.method, url.path))
                    route.abort()
                else:
                    if url.path.endswith('.mp3'):
                        requests.append(url.path)
                    route.continue_()

            context.route('**/*', intercept)
            page = context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            try:
                audition(page, width, height, mobile, requests)
                expected = ('victory-', 'happy-ending-', 'marching-fanfare-')
                assert all(any(path.rsplit('/', 1)[-1].startswith(prefix) for path in requests) for prefix in expected), requests
                assert not errors, errors
                assert all(method == 'GET' and not path.startswith('/api/') for method, path in blocked), blocked
            finally:
                context.close()
        browser.close()
