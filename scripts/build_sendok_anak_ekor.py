#!/usr/bin/env python3
"""Potong batang runcing sprite ekor Sendok Anak.

Sprite ekor asli punya batang panjang ke kanan (x>~200 dari 512);
pas wag batang itu nongol keluar dari belakang gagang badan
(Kenichi 2026-12-29: "bagian batang yg diekornya masih kelihatan").
Potong di x=215 dengan feather 6px: sisa stub berakhir di master
x~63, selalu tertutup gagang badan (x>=0) bahkan saat wag +-16
derajat, sirip ekornya utuh.
"""
from PIL import Image
import numpy as np, os

ROOT = os.path.join(os.path.dirname(__file__), '..')
TARGETS = [
    'assets/fish/sendok-anak-tail.webp',
    'assets/cast/sendok/anak/sendok-anak-ekor.webp',
]
CUT_X, FEATHER = 215, 6

for rel in TARGETS:
    path = os.path.join(ROOT, rel)
    im = Image.open(path).convert('RGBA')
    arr = np.array(im).astype(np.float32)
    w = im.width
    # skala cut mengikuti lebar sprite (target sama-sama 512)
    cut = CUT_X * w / 512
    xs = np.arange(w, dtype=np.float32)
    mask = np.clip((cut + FEATHER - xs) / (2 * FEATHER), 0, 1)
    arr[:, :, 3] *= mask[None, :]
    out = Image.fromarray(arr.astype(np.uint8), 'RGBA')
    out.save(path, 'WEBP', quality=92, method=6)
    print(rel, im.size, 'cut at', cut)
