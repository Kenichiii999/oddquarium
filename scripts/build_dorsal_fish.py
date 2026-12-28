#!/usr/bin/env python3
"""Pisahkan sirip atas (dorsal) Sendok/Jam/Lampu dari sprite badan.

Kenichi 2026-12-28: sirip atas helper goyang, ikan tidak. Sirip atas ikan
menyatu di sprite badan, jadi diekstrak jadi part sendiri:
- part dorsal = piksel asli di dalam poligon sirip (termasuk band pangkal
  yang overlap badan, supaya tidak bolong saat berputar halus),
- badan/blink/eat/left = piksel sirip dihapus (poligon erase sedikit lebih
  kecil dari poligon part -> band pangkal tetap di badan juga).
Komposit 0 derajat identik sprite asli. Canvas part = canvas badan penuh,
origin rotasi = titik pangkal (pivot fraksi di DORSAL).
"""
import os, shutil
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..')
BACKUP = '/tmp/dorsal-original-backup'

# (poligon part, poligon erase, pivot fraksi) koordinat fraksi canvas badan
DORSAL = {
    ('sendok', 'anak'): (
        [[(.22, .05), (.38, .05), (.38, .38), (.22, .38)]],
        [[(.23, .05), (.37, .05), (.37, .32), (.23, .32)]],
        (.30, .36)),
    ('sendok', 'dewasa'): (
        [[(0, 0), (.39, 0), (.39, .48), (0, .48)]],
        [[(0, 0), (.38, 0), (.38, .43), (0, .43)]],
        (.19, .46)),
    ('sendok', 'raja'): (
        [[(0, 0), (.43, 0), (.40, .42), (.20, .52), (0, .52)]],
        [[(0, 0), (.42, 0), (.38, .38), (.20, .45), (0, .45)]],
        (.20, .50)),
    ('jam', 'anak'): (
        [[(.02, 0), (.98, 0), (.98, .27), (.02, .27)]],
        [[(.02, 0), (.98, 0), (.98, .225), (.02, .225)]],
        (.50, .25)),
    ('jam', 'dewasa'): (
        [[(0, 0), (.48, 0), (.48, .18), (.36, .21), (.22, .28), (.13, .42), (.10, .52), (0, .52)]],
        [[(0, 0), (.47, 0), (.47, .155), (.35, .185), (.21, .25), (.12, .39), (.09, .48), (0, .48)]],
        (.20, .28)),
    ('jam', 'raja'): (
        [[(0, .02), (.31, .09), (.27, .30), (.15, .50), (0, .54)]],
        [[(0, .02), (.30, .09), (.25, .29), (.13, .46), (0, .50)]],
        (.13, .44)),
    ('lampu', 'anak'): (
        [[(.38, .03), (.60, .03), (.60, .32), (.38, .32)]],
        [[(.39, .03), (.59, .03), (.59, .27), (.39, .27)]],
        (.48, .30)),
    ('lampu', 'dewasa'): (
        [[(.01, .30), (.25, .30), (.25, .62), (.01, .62)],
         [(.23, .01), (.48, .27), (.41, .44), (.31, .54), (.26, .62), (.24, .44)]],
        [[(.01, .30), (.24, .30), (.24, .57), (.01, .57)],
         [(.23, .01), (.47, .27), (.40, .42), (.30, .51), (.26, .57), (.24, .44)]],
        (.26, .58)),
    ('lampu', 'raja'): (
        [[(0, .15), (.43, .21), (.41, .47), (.25, .63), (0, .61)]],
        [[(0, .15), (.42, .21), (.39, .44), (.24, .57), (0, .55)]],
        (.20, .56)),
}

def mask(size, polys, mirror=False):
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    for poly in polys:
        pts = [((1 - x if mirror else x) * size[0], y * size[1]) for x, y in poly]
        d.polygon(pts, fill=255)
    return m.filter(ImageFilter.GaussianBlur(0.7))

def split(body_path, dorsal_path, part_polys, erase_polys, mirror=False, write_dorsal=True):
    im = Image.open(body_path).convert('RGBA')
    pm = mask(im.size, part_polys, mirror)
    em = mask(im.size, erase_polys, mirror)
    alpha = im.split()[3]
    # part: piksel asli dalam poligon part
    dorsal = im.copy()
    dorsal.putalpha(Image.composite(alpha, Image.new('L', im.size, 0), pm))
    # badan: hapus poligon erase
    keep = Image.composite(Image.new('L', im.size, 0), alpha, em)
    body = im.copy(); body.putalpha(keep)
    os.makedirs(BACKUP, exist_ok=True)
    bak = os.path.join(BACKUP, os.path.relpath(body_path, ROOT).replace('/', '__'))
    if not os.path.exists(bak):
        shutil.copy2(body_path, bak)
    body.save(body_path, 'WEBP', quality=92)
    if write_dorsal:
        dorsal.save(dorsal_path, 'WEBP', quality=92)
    return dorsal, body

def main():
    for (t, st), (pp, ep, pivot) in DORSAL.items():
        base = os.path.join(ROOT, 'assets/fish', f'{t}-{st}')
        split(base + '-body.webp', base + '-dorsal.webp', pp, ep)
        for suf in ['blink', 'eat']:
            p = f'{base}-{suf}.webp'
            if os.path.exists(p):
                split(p, None, pp, ep, write_dorsal=False)
        if t == 'jam':  # varian kiri = mirror penuh
            split(base + '-left-body.webp', base + '-left-dorsal.webp', pp, ep, mirror=True)
            p = base + '-left-blink.webp'
            if os.path.exists(p):
                split(p, None, pp, ep, mirror=True, write_dorsal=False)
        print(t, st, 'pivot', pivot)
    # salinan Fishdex katalog (dewasa) di assets/cast/
    cast = {
        'sendok': ('cast/sendok/dewasa/sendok-dewasa-badan-mata-terbuka.webp',
                   'cast/sendok/dewasa/sendok-dewasa-badan-mata-tertutup.webp',
                   'cast/sendok/dewasa/sendok-dewasa-sirip-punggung.webp'),
        'jam': ('cast/jam/dewasa-badan.webp', 'cast/jam/dewasa-badan-mata-tertutup.webp',
                'cast/jam/dewasa-sirip-punggung.webp'),
        'lampu': ('cast/lampu/dewasa-badan.webp', 'cast/lampu/dewasa-badan-mata-tertutup.webp',
                  'cast/lampu/dewasa-sirip-punggung.webp'),
    }
    for t, (body, blink, dorsal) in cast.items():
        pp, ep, _ = DORSAL[(t, 'dewasa')]
        split(os.path.join(ROOT, 'assets', body), os.path.join(ROOT, 'assets', dorsal), pp, ep)
        split(os.path.join(ROOT, 'assets', blink), None, pp, ep, write_dorsal=False)
        print('cast', t)

if __name__ == '__main__':
    main()
