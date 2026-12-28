#!/usr/bin/env python3
"""Sprite fin atas BERSIH untuk gerak fin (Kenichi 2026-12-29).

Masalah versi lama: dorsal diekstrak pakai poligon kotak yang memotong
badan (gagang Sendok / rim Jam / pangkal Lampu ikut terpotong), lalu
skirt pangkal (build_dorsal_skirt.py) menyeret warna ke bawah jadi
smear biru kotor saat fin bergerak.

Versi bersih ini:
- badan asli dipulihkan utuh (komposit dorsal pra-skirt dari commit
  awal repo bersih 5b9b542 + badan sekarang = sprite asli),
- sprite fin baru = piksel fin asli di dalam poligon SILUET KETAT
  mengikuti bentuk fin saja (bukan kotak, tanpa skirt/smear),
- badan dihapus hanya di area fin (poligon erase sedikit lebih kecil,
  band pangkal tipis tetap di badan supaya fin tidak putus saat
  goyang halus +-3,2 derajat),
- Jam Anak: fin atas TIDAK dibuat part gerak (lonceng di atasnya) —
  badan dipulihkan utuh, dorsal dikosongkan.
- Koper & Celengan tidak disentuh sama sekali (Koper kata Kenichi
  jangan diapa-apain fin atasnya).

Jalankan dari root build: python3 scripts/build_dorsal_clean.py
Sumber dorsal pra-skirt dibaca dari repo bersih staging (git show).
"""
import os, subprocess
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..')
STAGING = os.path.expanduser('~/workspace/oddquarium-clean-repo-staging')
BASE_COMMIT = '5b9b542'

# poligon siluet ketat fin (fraksi canvas badan); erase = sama tapi
# dasarnya dinaikkan sedikit (band pangkal tetap di badan).
FIN = {
    ('sendok', 'anak'): [[(.225, .37), (.25, .18), (.315, .095), (.375, .15), (.375, .37)]],
    ('sendok', 'dewasa'): [[(0, .41), (0, .17), (.075, .115), (.125, .30), (.175, .075),
                            (.235, .28), (.30, .015), (.39, .17), (.39, .41)]],
    ('sendok', 'raja'): [[(0, .49), (0, .14), (.14, .015), (.34, .07), (.43, .24),
                          (.36, .42), (.19, .51)]],
    ('jam', 'dewasa'): [[(0, .54), (0, .09), (.11, .015), (.29, .11), (.375, .21),
                         (.25, .29), (.145, .42), (.105, .56)]],
    ('jam', 'raja'): [[(0, .56), (0, .10), (.10, .025), (.27, .09), (.315, .28),
                       (.20, .44), (.12, .60)]],
    ('lampu', 'anak'): [[(.385, .33), (.41, .10), (.50, .025), (.595, .10), (.595, .33)]],
    ('lampu', 'dewasa'): [
        [(.235, .62), (.295, .30), (.235, .045), (.30, .01), (.475, .25), (.42, .45), (.32, .62)],
        [(.015, .62), (.03, .35), (.10, .27), (.16, .42), (.205, .29), (.26, .38), (.25, .62)],
    ],
    ('lampu', 'raja'): [[(0, .62), (0, .20), (.13, .145), (.34, .19), (.43, .34),
                         (.34, .52), (.18, .64)]],
}
ERASE_LIFT = 0.08  # dasar erase naik segini dari dasar fin


def preskirt_dorsal(rel):
    data = subprocess.check_output(
        ['git', '-C', STAGING, 'show', f'{BASE_COMMIT}:assets/{rel}'])
    from io import BytesIO
    return Image.open(BytesIO(data)).convert('RGBA')


def mask(size, polys, mirror=False, lift=0.0):
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    for poly in polys:
        pts = [((1 - x if mirror else x) * size[0], (y - (lift if y == max(p[1] for p in poly) else 0)) * size[1])
               for x, y in poly]
        d.polygon(pts, fill=255)
    return m.filter(ImageFilter.GaussianBlur(0.6))


def original(body_rel, dorsal_rel):
    """Sprite asli utuh = dorsal pra-skirt di belakang badan sekarang."""
    body = Image.open(os.path.join(ROOT, 'assets', body_rel)).convert('RGBA')
    dor = preskirt_dorsal(dorsal_rel)
    if dor.size != body.size:
        dor = dor.resize(body.size)
    out = Image.new('RGBA', body.size, (0, 0, 0, 0))
    out.alpha_composite(dor)
    out.alpha_composite(body)
    return out


def save(im, rel):
    im.save(os.path.join(ROOT, 'assets', rel), 'WEBP', quality=94)
    print('write', rel, im.size)


def process(body_rel, dorsal_rel, polys, mirror=False, write_dorsal=True):
    orig = original(body_rel, dorsal_rel)
    if polys is None:  # Jam Anak: badan utuh, dorsal kosong
        save(orig, body_rel)
        if write_dorsal:
            save(Image.new('RGBA', orig.size, (0, 0, 0, 0)), dorsal_rel)
        return
    alpha = orig.split()[3]
    fin = orig.copy()
    fin.putalpha(Image.composite(alpha, Image.new('L', orig.size, 0),
                                  mask(orig.size, polys, mirror)))
    keep = Image.composite(Image.new('L', orig.size, 0), alpha,
                            mask(orig.size, polys, mirror, lift=ERASE_LIFT))
    body = orig.copy(); body.putalpha(keep)
    save(body, body_rel)
    if write_dorsal:
        save(fin, dorsal_rel)


def main():
    for t in ['sendok', 'jam', 'lampu']:
        for st in ['anak', 'dewasa', 'raja']:
            polys = None if (t, st) == ('jam', 'anak') else FIN[(t, st)]
            process(f'fish/{t}-{st}-body.webp', f'fish/{t}-{st}-dorsal.webp', polys)
            for suf in ['blink', 'eat']:
                rel = f'fish/{t}-{st}-{suf}.webp'
                if os.path.exists(os.path.join(ROOT, 'assets', rel)):
                    process(rel, f'fish/{t}-{st}-dorsal.webp', polys, write_dorsal=False)
            if t == 'jam':
                process(f'fish/jam-{st}-left-body.webp', f'fish/jam-{st}-left-dorsal.webp',
                        polys, mirror=True)
                rel = f'fish/jam-{st}-left-blink.webp'
                if os.path.exists(os.path.join(ROOT, 'assets', rel)):
                    process(rel, f'fish/jam-{st}-left-dorsal.webp', polys,
                            mirror=True, write_dorsal=False)
    # salinan Fishdex katalog (dewasa) di assets/cast/
    cast = {
        'sendok': ('cast/sendok/dewasa/sendok-dewasa-badan-mata-terbuka.webp',
                   'cast/sendok/dewasa/sendok-dewasa-badan-mata-tertutup.webp',
                   'cast/sendok/dewasa/sendok-dewasa-sirip-punggung.webp',
                   'cast/sendok/dewasa/sendok-dewasa-badan-mulut-terbuka.webp'),
        'jam': ('cast/jam/dewasa-badan.webp', 'cast/jam/dewasa-badan-mata-tertutup.webp',
                'cast/jam/dewasa-sirip-punggung.webp', None),
        'lampu': ('cast/lampu/dewasa-badan.webp', 'cast/lampu/dewasa-badan-mata-tertutup.webp',
                  'cast/lampu/dewasa-sirip-punggung.webp', None),
    }
    for t, (body, blink, dorsal, eat) in cast.items():
        process(body, dorsal, FIN[(t, 'dewasa')])
        process(blink, dorsal, FIN[(t, 'dewasa')], write_dorsal=False)
        if eat:
            process(eat, dorsal, FIN[(t, 'dewasa')], write_dorsal=False)
    print('selesai: fin bersih, tanpa skirt, Jam Anak utuh, Koper/Celengan tidak disentuh')


if __name__ == '__main__':
    main()
