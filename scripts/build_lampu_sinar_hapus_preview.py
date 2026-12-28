#!/usr/bin/env python3
"""Hapus sinar/halo glow di sekitar bohlam sprite Lampu NYALA (Anak/Remaja/Dewasa).

Halo hasil generate terbakar opaque gelap desaturasi (max<160, rentang warna
<60) mengelilingi bohlam terang; bohlam sendiri terang kekuningan (max>200).
Flood-fill dari luar di wilayah kap (x>=400, y>=80) hanya melewati piksel
halo-like, jadi badan/kap/bohlam tidak disentuh. Preview dulu, belum deploy.
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.expanduser("~/workspace/oddquarium-build")
STAGES = ["anak", "dewasa", "raja"]
LABEL = {"anak": "Anak", "dewasa": "Remaja", "raja": "Dewasa"}


def font(sz):
    p = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    return ImageFont.truetype(p, sz) if os.path.exists(p) else ImageFont.load_default()


BULB = {"anak": (650, 230), "dewasa": (660, 245), "raja": (680, 265)}


def hapus_sinar(im, stage):
    a = np.array(im).astype(int)
    h, w = a.shape[:2]
    rgb, alpha = a[:, :, :3], a[:, :, 3]
    mx, mn = rgb.max(2), rgb.min(2)
    halo = (alpha > 0) & (mx < 160) & ((mx - mn) < 60)
    # elips ketat di sekitar bohlam saja; sambungan badan/kap di luar
    # elips tidak disentuh (flood wilayah kap lebar memakan strand Dewasa)
    cx, cy = BULB[stage]
    yy, xx = np.mgrid[0:h, 0:w]
    region = (((xx - cx) / 112.0) ** 2 + ((yy - cy) / 98.0) ** 2) <= 1.0
    halo &= region
    # flood dari piksel transparan di wilayah kap, lewati piksel halo-like
    seen = np.zeros((h, w), bool)
    dq = deque()
    ys, xs = np.where(region & (alpha == 0))
    for y, x in zip(ys[::7], xs[::7]):  # seed jarang cukup, flood menyebar
        if not seen[y, x]:
            seen[y, x] = True
            dq.append((y, x))
    removed = np.zeros((h, w), bool)
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and region[ny, nx] and not seen[ny, nx]:
                if alpha[ny, nx] == 0 or halo[ny, nx]:
                    seen[ny, nx] = True
                    if halo[ny, nx]:
                        removed[ny, nx] = True
                    dq.append((ny, nx))
    out = a.copy()
    out[removed, 3] = 0
    # tepi anti-alias 1px di bekas halo: piksel gelap desat yang nempel area
    # terhapus ikut dibuang biar tidak ada garis sinar tersisa
    dil = removed.copy()
    dil[1:, :] |= removed[:-1, :]; dil[:-1, :] |= removed[1:, :]
    dil[:, 1:] |= removed[:, :-1]; dil[:, :-1] |= removed[:, 1:]
    edge = dil & ~removed & region & (alpha > 0) & (mx < 185) & ((mx - mn) < 75)
    out[edge, 3] = 0
    return Image.fromarray(out.astype(np.uint8), "RGBA"), int(removed.sum()), int(edge.sum())


cells = {}
outdir = os.path.join(BASE, "qa/lampu-nyala-tanpa-sinar")
os.makedirs(outdir, exist_ok=True)
for stage in STAGES:
    src = Image.open(os.path.join(
        BASE, f"qa/lampu-nyala-generate/lampu-{stage}-nyala-generate-transparan.webp")).convert("RGBA")
    clean, n_halo, n_edge = hapus_sinar(src, stage)
    clean.save(os.path.join(outdir, f"lampu-{stage}-nyala-tanpa-sinar.png"))
    clean.save(os.path.join(outdir, f"lampu-{stage}-nyala-tanpa-sinar.webp"), quality=92)
    # verifikasi bohlam terang tidak berubah
    def bright(im):
        a = np.array(im).astype(int)
        return int(((a[:, :, 3] > 0) & (a[:, :, :3].max(2) > 210) &
                    (a[:, :, 0] > 200) & (a[:, :, 2] < 220)).sum())
    print(stage, clean.size, "halo dibuang", n_halo, "tepi", n_edge,
          "bohlam terang sebelum/sesudah", bright(src), bright(clean))
    mati = Image.open(os.path.join(
        BASE, f"qa/lampu-mati-baru/lampu-{stage}-mati-baru-transparan.webp")).convert("RGBA")
    cells[stage] = (clean, mati)

W, H = 1560, 980
sheet = Image.new("RGB", (W, H), (13, 34, 64))
d = ImageDraw.Draw(sheet)
d.text((24, 16), "PREVIEW Lampu NYALA tanpa sinar vs MATI — transparan (belum deploy)",
       font=font(30), fill=(255, 232, 160))
colw = W // 3
for i, stage in enumerate(STAGES):
    x = i * colw
    d.text((x + 24, 64), LABEL[stage], font=font(34), fill=(255, 255, 255))
    for j, (img, lab) in enumerate([
            (cells[stage][0], "NYALA (sinar dihapus, transparan)"),
            (cells[stage][1], "MATI (sprite baru, transparan)")]):
        y = 118 + j * 400
        im = img.copy(); im.thumbnail((colw - 32, 330), Image.LANCZOS)
        sheet.paste(im, (x + (colw - im.width) // 2, y), im)
        d.text((x + 24, y + 338), lab, font=font(24),
               fill=(255, 217, 102) if j == 0 else (170, 200, 230))
d.rectangle([0, H - 64, W, H], fill=(120, 220, 225))
for i, stage in enumerate(STAGES):
    for j in range(2):
        im = cells[stage][j].copy(); im.thumbnail((220, 56), Image.LANCZOS)
        sheet.paste(im, (30 + i * 520 + j * 240, H - 60), im)
out = os.path.expanduser("~/workspace/your_files/oddquarium-lampu-preview-tanpa-sinar.png")
sheet.save(out)
print(out, sheet.size)
