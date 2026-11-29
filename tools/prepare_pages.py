import json
from pathlib import Path
import re
import sys

from PIL import Image


def main(site):
    art = site / 'assets' / 'art'
    sizes = {}
    for source in sorted(art.glob('*.webp')):
        with Image.open(source) as original:
            width, height = original.size
        for scale in (2, 4):
            with Image.open(art / f'{scale}x' / source.name) as enlarged:
                if enlarged.size != (width * scale, height * scale):
                    raise ValueError(f'{source.name} has the wrong dimensions at {scale}×')
                enlarged.verify()
        sizes[source.name] = [width, height]

    if not sizes:
        raise ValueError('No artwork to publish')
    (site / 'art-sizes.js').write_text(f'globalThis.CITY_ART_SIZES = {json.dumps(sizes)};\n', encoding='utf-8')

    index = site / 'index.html'
    html = index.read_text(encoding='utf-8')
    app_script = '  <script src="app.js" defer></script>'
    if app_script not in html:
        raise ValueError('Cannot find the application script in index.html')
    html = html.replace(app_script, '  <script src="art-sizes.js" defer></script>\n' + app_script, 1)

    width, height = sizes['cover.webp']
    cover = 'assets/art/cover.webp'
    srcset = f'{cover} {width}w, assets/art/2x/cover.webp {width * 2}w, assets/art/4x/cover.webp {width * 4}w'
    image = (f'<img src="{cover}" srcset="{srcset}" sizes="(max-width: 1376px) 96vw, 1328px" '
             f'width="{width}" height="{height}" alt="" fetchpriority="high">')
    html, replacements = re.subn(r'<img src="assets/art/cover\.webp"[^>]*>', lambda _: image, html)
    if replacements != 1:
        raise ValueError('Cannot find one cover image in index.html')
    index.write_text(html, encoding='utf-8')
    print(f'Validated 2× and 4× images for all {len(sizes)} source files.')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
