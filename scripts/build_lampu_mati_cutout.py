#!/usr/bin/env python3
"""Cutout transparan sprite Lampu MATI baru (generate, background navy solid).

Kenichi: "cuma kok ada kotak kotak di lampu yg matinya?" — sprite generate
background-nya kotak navy solid, beda dengan sprite NYALA original yang
transparan. Script ini membuang background-nya:

1. Warna background = median piksel border.
2. Kandidat background = jarak warna ke background < 32, diambil komponen
   yang menyentuh border (flood-fill dari tepi) -> alpha 0. Mata gelap /
   interior kap tidak ikut terbuang karena tidak terhubung ke border.
3. Kantong background tertutup di antara sirip/ekor (komponen kandidat
   tidak menyentuh border tapi warnanya nyaris persis background,
   jarak rata-rata < 10) juga dibuang.
4. Pita tepi 3px di sekitar background: alpha dari jarak warna
   (unmixing) + decontaminate warna navy supaya tidak ada fringe gelap
   saat ditempel di air akuarium yang terang.
5. Trim ke bbox alpha (+padding 8px), simpan full-res PNG + versi
   lebar 768 WebP (ukuran sama sprite body NYALA di assets/fish).
"""
import os

import numpy as np
from PIL import Image
from scipy import ndimage

BASE = os.path.expanduser("~/workspace/oddquarium-build/qa/lampu-mati-baru")
STAGES = ["anak", "dewasa", "raja"]  # dewasa=Remaja, raja=Dewasa (naming lama)


def cutout(path):
    im = Image.open(path).convert("RGB")
    arr = np.asarray(im).astype(np.float64)
    h, w, _ = arr.shape

    border = np.concatenate([
        arr[0, :, :], arr[-1, :, :], arr[:, 0, :], arr[:, -1, :],
    ])
    bg = np.median(border, axis=0)
    dist = np.sqrt(((arr - bg) ** 2).sum(axis=2))

    cand = dist < 32
    labels, n = ndimage.label(cand)
    border_labels = set(np.unique(np.concatenate([
        labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1],
    ]))) - {0}
    bg_mask = np.isin(labels, list(border_labels))

    # Kantong navy tertutup (di antara sirip/ekor): warna ~persis bg.
    for lab in range(1, n + 1):
        if lab in border_labels:
            continue
        comp = labels == lab
        if comp.sum() < 200000 and dist[comp].mean() < 10:
            bg_mask |= comp

    alpha = np.where(bg_mask, 0.0, 255.0)

    # Pita tepi: unmixing alpha + buang kontaminasi navy.
    band = ndimage.binary_dilation(bg_mask, iterations=3) & ~bg_mask
    t0, t1 = 6.0, 70.0
    a = np.clip((dist - t0) / (t1 - t0), 0.0, 1.0)
    alpha[band] = np.minimum(alpha[band], a[band] * 255.0)

    out = arr.copy()
    ab = alpha[band] / 255.0
    safe = ab > 0.02
    band_idx = np.where(band)
    fg = (arr[band] - (1 - ab)[:, None] * bg[None, :]) / np.maximum(ab, 0.02)[:, None]
    out[band] = np.where(safe[:, None], np.clip(fg, 0, 255), arr[band])
    alpha[band] = np.where(safe, alpha[band], 0.0)

    rgba = np.dstack([out, alpha]).astype(np.uint8)
    img = Image.fromarray(rgba, "RGBA")

    bbox = img.getchannel("A").getbbox()
    pad = 8
    bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad),
            min(w, bbox[2] + pad), min(h, bbox[3] + pad))
    return img.crop(bbox), bg, bbox


def main():
    for stage in STAGES:
        src = os.path.join(BASE, f"lampu-{stage}-mati-baru.webp")
        img, bg, bbox = cutout(src)
        full = os.path.join(BASE, f"lampu-{stage}-mati-baru-transparan.png")
        img.save(full)
        small = img.resize((768, round(768 * img.height / img.width)),
                           Image.LANCZOS)
        webp = os.path.join(BASE, f"lampu-{stage}-mati-baru-transparan.webp")
        small.save(webp, quality=92)
        a = np.asarray(img.getchannel("A"))
        print(f"{stage}: bg={bg.astype(int)} trim={img.size} "
              f"->768x{small.height} alpha0={(a == 0).mean():.1%} "
              f"partial={((a > 0) & (a < 255)).mean():.2%}")
        print(f"  {full}\n  {webp}")


if __name__ == "__main__":
    main()
