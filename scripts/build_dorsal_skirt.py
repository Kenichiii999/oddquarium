#!/usr/bin/env python3
"""Skirt pangkal dorsal: Kenichi 2026-12-29 fin atas masih putus pas gerak.

Dorsal hasil ekstrak build_dorsal_fish.py berputar di pangkal; band overlap
tipis -> celah erase di badan kelihatan (putus). Fix: tiap kolom dorsal
diperpanjang ke bawah (skirt) memakai warna piksel terbawah kolom itu,
solid 6% tinggi canvas lalu fade sampai 12%. Dorsal di belakang badan,
jadi skirt cuma kelihatan mengisi celah pangkal. Jam Anak TIDAK disentuh
(lonceng di atasnya; fin-nya tidak digerakkan lagi di cast.js/ui.js).
Idempoten: skirt lama terdeteksi dari alpha fade di bawah pangkal asli?
Tidak — jalankan sekali per aset; backup di /tmp/dorsal-skirt-backup.
"""
import os, shutil, glob
from PIL import Image
import numpy as np

ROOT = os.path.join(os.path.dirname(__file__), '..')
BACKUP = '/tmp/dorsal-skirt-backup'

def skirt(path):
    im = Image.open(path).convert('RGBA')
    a = np.array(im).astype(np.float32)
    h, w = a.shape[:2]
    solid = max(4, int(h * 0.06))
    total = max(solid + 2, int(h * 0.12))
    alpha = a[:, :, 3]
    out = a.copy()
    for x in range(w):
        col = np.where(alpha[:, x] > 40)[0]
        if len(col) == 0:
            continue
        y0 = col.max()
        color = a[y0, x, :3]
        for d in range(1, total + 1):
            y = y0 + d
            if y >= h:
                break
            if alpha[y, x] > 40:
                continue
            fade = 1.0 if d <= solid else 1.0 - (d - solid) / max(1, total - solid)
            out[y, x, :3] = color
            out[y, x, 3] = max(out[y, x, 3], 255 * fade)
    os.makedirs(BACKUP, exist_ok=True)
    bak = os.path.join(BACKUP, os.path.relpath(path, ROOT).replace('/', '__'))
    if not os.path.exists(bak):
        shutil.copy2(path, bak)
    Image.fromarray(out.astype(np.uint8)).save(path, 'WEBP', quality=92)
    print('skirt', os.path.relpath(path, ROOT), im.size)

def main():
    targets = []
    for p in sorted(glob.glob(os.path.join(ROOT, 'assets/fish/*dorsal*.webp'))):
        if 'jam-anak' in os.path.basename(p):
            print('skip jam-anak (lonceng, fin diam)', os.path.basename(p))
            continue
        targets.append(p)
    for p in [
        'assets/cast/sendok/dewasa/sendok-dewasa-sirip-punggung.webp',
        'assets/cast/jam/dewasa-sirip-punggung.webp',
        'assets/cast/lampu/dewasa-sirip-punggung.webp',
    ]:
        targets.append(os.path.join(ROOT, p))
    for p in targets:
        skirt(p)

if __name__ == '__main__':
    main()
