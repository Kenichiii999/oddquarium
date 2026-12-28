#!/usr/bin/env python3
"""Revert fin atas Sendok/Jam/Lampu ke sprite badan UTUH, diam saja
(Kenichi 2026-12-29: versi fin gerak malah tambah rusak).

- Badan/blink/eat/left dipulihkan persis dari aset sebelum dorsal
  dipisah: assets/fish/ dari oddquarium-prototype (sprite utuh),
  salinan Fishdex dewasa assets/cast/ dari oddquarium/assets-game-ready.
- File dorsal ikan (assets/fish/*-dorsal.webp, cast dewasa
  *-sirip-punggung.webp Sendok/Jam/Lampu) dihapus; kode tidak lagi
  memuat part dorsal ikan (cast.js/ui.js). Helper Sapu/Bel sirip
  punggung asli terpisah TIDAK disentuh. Koper/Celengan tidak disentuh.
"""
import os, shutil

ROOT = os.path.join(os.path.dirname(__file__), '..')
PROTO = os.path.expanduser('~/workspace/oddquarium-prototype/assets')
READY = os.path.expanduser('~/workspace/oddquarium/assets-game-ready')

FISH_RESTORE = []
for t in ['sendok', 'jam', 'lampu']:
    for st in ['anak', 'dewasa', 'raja']:
        for suf in ['body', 'blink', 'eat', 'left-body', 'left-blink']:
            rel = f'fish/{t}-{st}-{suf}.webp'
            if os.path.exists(os.path.join(PROTO, rel)):
                FISH_RESTORE.append(rel)
CAST_RESTORE = [
    'cast/sendok/dewasa/sendok-dewasa-badan-mata-terbuka.webp',
    'cast/sendok/dewasa/sendok-dewasa-badan-mata-tertutup.webp',
    'cast/sendok/dewasa/sendok-dewasa-badan-mulut-terbuka.webp',
    'cast/jam/dewasa-badan.webp',
    'cast/jam/dewasa-badan-mata-tertutup.webp',
    'cast/lampu/dewasa-badan.webp',
    'cast/lampu/dewasa-badan-mata-tertutup.webp',
]
DELETE = [f'fish/{t}-{st}-{suf}.webp' for t in ['sendok', 'jam', 'lampu']
          for st in ['anak', 'dewasa', 'raja'] for suf in ['dorsal', 'left-dorsal']] + [
    'cast/sendok/dewasa/sendok-dewasa-sirip-punggung.webp',
    'cast/jam/dewasa-sirip-punggung.webp',
    'cast/lampu/dewasa-sirip-punggung.webp',
]


def main():
    for rel in FISH_RESTORE:
        shutil.copyfile(os.path.join(PROTO, rel), os.path.join(ROOT, 'assets', rel))
        print('restore', rel)
    for rel in CAST_RESTORE:
        shutil.copyfile(os.path.join(READY, rel), os.path.join(ROOT, 'assets', rel))
        print('restore', rel)
    for rel in DELETE:
        p = os.path.join(ROOT, 'assets', rel)
        if os.path.exists(p):
            os.remove(p)
            print('delete', rel)
    print('selesai: fin atas menyatu di badan utuh, diam; helper/Koper/Celengan utuh')


if __name__ == '__main__':
    main()
