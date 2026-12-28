#!/usr/bin/env python3
"""Lampu pakai ASET ORIGINAL UTUH persis yang ditunjuk Kenichi
(2026-12-29: "Kok ikan lampunya gak make aset yg ini aja cuy??").

Sumber: sprite utuh level1-insaniquarium-demo/lampu*-insaniquarium.png
(ekor+sirip+kap+bulb menyala menyatu di satu sprite). TIDAK ada orb
buatan, tidak ada part bohlam/ekor/sirip terpisah lagi. Satu-satunya
part tambahan = cahaya (glow) original di belakang badan untuk denyut
makan. Blink = sprite utuh yang sama (tidak ada varian mata tertutup
utuh; memakai badan part lama bikin mismatch).
"""
from PIL import Image
import os

ROOT = os.path.expanduser("~/workspace/oddquarium-build")
SRC = {
    "anak": "~/workspace/oddquarium/sprites/level1-insaniquarium-demo/lampu-anak-insaniquarium.png",
    "dewasa": "~/workspace/oddquarium/sprites/level1-insaniquarium-demo/lampu-insaniquarium.png",
    "raja": "~/workspace/oddquarium/sprites/level1-insaniquarium-demo/lampu-raja-insaniquarium.png",
}
W = 768  # downscale dari 1024, tetap tajam untuk display maks 238px

for stage, src in SRC.items():
    im = Image.open(os.path.expanduser(src)).convert("RGBA")
    h = round(im.height * W / im.width)
    im = im.resize((W, h), Image.LANCZOS)
    outs = [
        f"assets/fish/lampu-{stage}-body.webp",
        f"assets/fish/lampu-{stage}-blink.webp",
        f"assets/cast/lampu/{stage}-badan.webp",
        f"assets/cast/lampu/{stage}-badan-mata-tertutup.webp",
    ]
    for o in outs:
        p = os.path.join(ROOT, o)
        im.save(p, "WEBP", quality=92, method=6)
        print(o, im.size, os.path.getsize(p))

# Hapus part lama yang tidak dipakai lagi (orb bohlam + ekor/sirip pisah)
for stage in SRC:
    for o in [f"assets/fish/lampu-{stage}-bulb-bright.webp",
              f"assets/fish/lampu-{stage}-bulb-dim.webp",
              f"assets/fish/lampu-{stage}-tail.webp",
              f"assets/fish/lampu-{stage}-fin.webp",
              f"assets/cast/lampu/{stage}-bohlam-terang.webp",
              f"assets/cast/lampu/{stage}-bohlam-redup.webp",
              f"assets/cast/lampu/{stage}-ekor.webp",
              f"assets/cast/lampu/{stage}-sirip-renang.webp"]:
        p = os.path.join(ROOT, o)
        if os.path.exists(p):
            os.remove(p); print("hapus", o)
