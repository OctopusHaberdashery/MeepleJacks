"""Builds the installable web app (PWA) into pwa/build/.

The game is bundled into one self-contained page, with a manifest, icons and a service worker
so an iPhone can add it to the home screen and open it full screen and offline.
Usage: python pwa/build.py
"""
import re
import shutil
import sys
import time
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parent
web = root / 'web'
out = here / 'build'
shutil.rmtree(out, ignore_errors=True)
out.mkdir()

html = (web / 'index.html').read_text(encoding='utf8')
if '<!--pwa-->' not in html:
    sys.exit('pwa/build.py: web/index.html has lost its <!--pwa--> marker')


def inline(m):
    src = (web / m.group(1)).read_text(encoding='utf8')
    if '</script' in src:
        sys.exit('pwa/build.py: %s contains a closing script tag' % m.group(1))
    return '<script>\n' + src + '\n</script>'


html, n = re.subn(r'<script src="(js/[\w.-]+)"></script>', inline, html)
if n < 5:
    sys.exit('pwa/build.py: expected the game scripts in web/index.html, found %d' % n)
html = html.replace('<!--pwa-->', (here / 'head.html').read_text(encoding='utf8').strip())
(out / 'index.html').write_text(html, encoding='utf8')

version = re.search(r'<div class="ver">v([^<]+)</div>', html).group(1)
build = '%s-%d' % (version, int(time.time()))
(out / 'sw.js').write_text((here / 'sw.js').read_text(encoding='utf8').replace('__BUILD__', build), encoding='utf8')
for name in ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']:
    shutil.copy(here / name, out / name)
(out / '.nojekyll').write_text('', encoding='utf8')       # serve the files exactly as they are
print('web app %s built in %s (%d scripts, %d KB)' % (build, out, n, len(html.encode('utf8')) // 1024))
