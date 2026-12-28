#!/usr/bin/env python3
"""Sprite Lampu NYALA vs MATI dari aset original utuh (2026-12-29,
Kenichi "Yop" saat ditanya sprite nyala-mati dibuat).

NYALA = sprite original persis (lampu*-insaniquarium.png, bulb menyala
di dalam kap). MATI = sprite yang sama, HANYA area bulb + interior kap
diubah: kaca bulb jadi abu-biru redup, spill cahaya hangat di interior
kap digelapkan/didinginkan, halo cahaya dihilangkan. Badan/ekor/sirip/
mata/kap luar tidak disentuh sama sekali.

Output varian mati (belum di-wire ke game, preview dulu):
  assets/fish/lampu-{stage}-off.webp
  assets/cast/lampu/{stage}-badan-mati.webp
Preview: ~/workspace/your_files/oddquarium-lampu-preview-nyala-mati.png
"""
from PIL import Image, ImageDraw, ImageFont
import math, os

ROOT = os.path.expanduser("~/workspace/oddquarium-build")
SRC = {
    "anak": "~/workspace/oddquarium/sprites/level1-insaniquarium-demo/lampu-anak-insaniquarium.png",
    "dewasa": "~/workspace/oddquarium/sprites/level1-insaniquarium-demo/lampu-insaniquarium.png",
    "raja": "~/workspace/oddquarium/sprites/level1-insaniquarium-demo/lampu-raja-insaniquarium.png",
}
LABEL = {"anak": "Anak", "dewasa": "Remaja", "raja": "Dewasa"}
# Pusat + radius kaca bulb saja (beda dari pusat mask interior kap)
BULB = {"anak": (840, 348, 62), "dewasa": (892, 338, 44), "raja": (912, 392, 58)}
# Pusat bulb + mask interior kap, px master canvas 1024.
# u = sumbu sepanjang garis rim kap, v = tegak lurus ke arah bukaan kap
# (sisi interior). Sisi v sangat negatif = kap luar, tidak diubah.
MASK = {
    # cx, cy, ru, rv, sudut u (derajat), v_mulai_pudar, v_nol
    "anak":   (905, 352, 195, 128, 134, -48, -100),
    "dewasa": (884, 340, 185, 122, 134, -42, -94),
    "raja":   (918, 398, 118, 110, 0,   999, 999),  # bola bulb di bawah rim
}

def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)

def mati_pixel(r, g, b, a, glass_f):
    """Warna mati: glass_f=1 kaca bulb, 0 interior kap."""
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    warm = r - b
    # interior kap / trim: hue dipertahankan, gelap + dingin (tanpa spill)
    grey = lum * 0.38
    ir = (r * 0.50 + grey * 0.50) * 0.78
    ig = (g * 0.50 + grey * 0.50) * 0.86
    ib = (b * 0.50 + grey * 0.50) * 1.00
    if lum > 125 and warm > 18 and glass_f > 0:
        # kaca bulb menyala -> kaca abu-biru, shading dipertahankan
        t = max(0.0, min(1.0, (lum - 110) / 145.0))
        base = 72 + 96 * t
        gr, gg, gb = base * 0.88, base * 0.97, base * 1.10
        ir += (gr - ir) * glass_f
        ig += (gg - ig) * glass_f
        ib += (gb - ib) * glass_f
    return (int(min(255, ir)), int(min(255, ig)), int(min(255, ib)), a)

def make_mati(im, stage):
    cx, cy, ru, rv, ang, v_fade, v_zero = MASK[stage]
    th = math.radians(ang)
    ux, uy = math.cos(th), math.sin(th)      # sepanjang rim
    vx, vy = -math.sin(th), math.cos(th)     # ke bukaan kap (interior)
    if stage != "raja" and vy < 0:
        vx, vy = -vx, -vy
    px = im.load()
    out = im.copy()
    op = out.load()
    x0, x1 = max(0, cx - ru - 30), min(im.width, cx + ru + 30)
    y0, y1 = max(0, cy - rv - 90), min(im.height, cy + rv + 90)
    for y in range(y0, y1):
        for x in range(x0, x1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            dx, dy = x - cx, y - cy
            u = dx * ux + dy * uy
            v = dx * vx + dy * vy
            d = (u / ru) ** 2 + (v / rv) ** 2
            if d >= 1.15:
                continue
            m = 1.0 - smooth(0.52, 1.05, d)          # feather tepi elips
            if stage != "raja":
                m *= 1.0 - smooth(v_zero, v_fade, v) if v < v_fade else 1.0
                # smooth() naik dari v_zero ke v_fade; di bawah v_zero = 0
                if v <= v_zero:
                    m = 0.0
            if m <= 0:
                continue
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            warm = r - b
            # kekuatan: piksel hangat/terang (cahaya) diubah penuh,
            # piksel sudah gelap/dingin hanya sedikit
            strength = 0.35 + 0.65 * smooth(0, 90, warm + max(0, lum - 130))
            k = m * strength
            bx, by, br = BULB[stage]
            bd = math.hypot(x - bx, y - by) / br
            glass_f = 1.0 - smooth(0.78, 1.28, bd)
            nr, ng, nb, na = mati_pixel(r, g, b, a, glass_f)
            if a < 210:
                na = int(a * (1 - 0.78 * k))        # halo cahaya hilang
            op[x, y] = (int(r + (nr - r) * k), int(g + (ng - g) * k),
                        int(b + (nb - b) * k), na)
    return out

W = 768
sprites = {}
for stage, src in SRC.items():
    im = Image.open(os.path.expanduser(src)).convert("RGBA")
    off = make_mati(im, stage)
    sprites[stage] = (im, off)
    h = round(im.height * W / im.width)
    small = off.resize((W, h), Image.LANCZOS)
    for o in [f"assets/fish/lampu-{stage}-off.webp",
              f"assets/cast/lampu/{stage}-badan-mati.webp"]:
        p = os.path.join(ROOT, o)
        small.save(p, "WEBP", quality=92, method=6)
        print(o, small.size, os.path.getsize(p))

# ---- Preview: nyala vs mati, full sprite + zoom kap ----
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 30)
    font_s = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 24)
except Exception:
    font = font_s = ImageFont.load_default()

PW, PH = 1280, 1160
sheet = Image.new("RGB", (PW, PH), (26, 40, 60))
d = ImageDraw.Draw(sheet)
d.text((28, 18), "PREVIEW Lampu NYALA vs MATI (aset original, belum deploy)",
       fill=(255, 230, 150), font=font_s)
col_w = PW // 3
for i, stage in enumerate(["anak", "dewasa", "raja"]):
    on, off = sprites[stage]
    x = i * col_w + 16
    d.text((x, 58), LABEL[stage], fill=(255, 255, 255), font=font)
    for j, (img, tag) in enumerate([(on, "NYALA (original)"), (off, "MATI (baru)")]):
        y = 104 + j * 282
        thumb = img.resize((col_w - 32, round(img.height * (col_w - 32) / img.width)),
                           Image.LANCZOS)
        sheet.paste(thumb, (x, y), thumb)
        d.text((x, y + thumb.height + 8), tag,
               fill=(255, 214, 90) if j == 0 else (170, 195, 220), font=font_s)
    # zoom kap mati
    crop = off.crop((640, 40, 1024, off.height))
    zw = col_w - 32
    crop = crop.resize((zw, round(crop.height * zw / crop.width)), Image.LANCZOS)
    sheet.paste(crop, (x, 688), crop)
    d.text((x, 688 + crop.height + 8), "zoom kap MATI", fill=(170, 195, 220), font=font_s)

out = os.path.expanduser("~/workspace/your_files/oddquarium-lampu-preview-nyala-mati.png")
sheet.save(out)
print("preview", out, sheet.size)
