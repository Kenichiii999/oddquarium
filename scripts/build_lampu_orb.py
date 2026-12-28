#!/usr/bin/env python3
"""Sprite Lampu original: bola cahaya menyala di dalam bolongan kap.

Kenichi 2026-12-29: "Kek gini lohhhh" + "Udh ikutin ini aja" menunjuk
sprite original — bulb = bola cahaya (inti putih-kuning, halo kuning
lembut) di dalam kap, TANPA drat/leher/filamen/outline kaca. Preview
qa/lampu-original/preview.py disetujui; script ini mengimplementasikan
geometri yang sama ke aset game (koordinat cast = preview - 200 x).

Per tahap (master px, koordinat cast.js):
  anak   orb (935,512) r88   badan lebar 1259
  dewasa orb (905,535) r98   badan lebar 1158
  raja   orb (955,502) r82   badan lebar 1275
Sprite orb persegi 4r, terpotong garis rim kap (feather 36px) supaya
terbaca tersembunyi di dalam kap. bright = persis preview;
dim = geometri sama, lebih redup (idle gameplay).
"""
from PIL import Image, ImageDraw, ImageFont
import numpy as np, os

ROOT = os.path.join(os.path.dirname(__file__), '..')
ORB = {'anak': (935, 512, 88), 'dewasa': (905, 535, 98), 'raja': (955, 502, 82)}
RIM = {'anak': ((800, 545), (1170, 320)),
       'dewasa': ((780, 575), (1130, 350)),
       'raja': ((730, 615), (1210, 425))}
BODYW = {'anak': 1259, 'dewasa': 1158, 'raja': 1275}
BODYH = {'anak': 686, 'dewasa': 681, 'raja': 685}


def orb_sprite(stage, bright=True):
    ox, oy, r = ORB[stage]
    s = r * 4
    y, x = np.mgrid[0:s, 0:s]
    d = np.sqrt((x - s / 2) ** 2 + (y - s / 2) ** 2) / (s / 2)
    core = np.clip(1 - d / 0.62, 0, 1) ** 0.38
    halo = np.clip(1 - d, 0, 1) ** 2.2
    a = np.clip(core * 255 + halo * 150, 0, 255)
    img = np.zeros((s, s, 4), np.float32)
    img[:, :, 0] = 255
    img[:, :, 1] = 238 - 70 * np.clip(d / 0.62, 0, 1)
    img[:, :, 2] = 205 - 160 * np.clip(d / 0.62, 0, 1)
    img[:, :, 3] = a
    # clip ke sisi dalam rim kap
    (x1, y1), (x2, y2) = RIM[stage]
    gx = x + (ox - s // 2)
    gy = y + (oy - s // 2)
    dist = ((x2 - x1) * (gy - y1) - (y2 - y1) * (gx - x1)) / np.hypot(x2 - x1, y2 - y1)
    img[:, :, 3] *= np.clip(dist / 36 + 0.5, 0, 1)
    if not bright:  # redup: alpha + warna diturunkan, geometri sama
        img[:, :, 3] *= 0.55
        img[:, :, 1] *= 0.82
        img[:, :, 2] *= 0.62
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGBA')


def main():
    for stage in ORB:
        for bright, suf, cast_suf in [(True, 'bulb-bright', 'bohlam-terang'),
                                      (False, 'bulb-dim', 'bohlam-redup')]:
            im = orb_sprite(stage, bright)
            for rel in (f'assets/fish/lampu-{stage}-{suf}.webp',
                        f'assets/cast/lampu/{stage}-{cast_suf}.webp'):
                im.save(os.path.join(ROOT, rel), 'WEBP', quality=92, method=6)
                print(rel, im.size)
    qa_sheet()


def part(stage, suf, w, h):
    im = Image.open(os.path.join(ROOT, f'assets/fish/lampu-{stage}-{suf}.webp')).convert('RGBA')
    return im.resize((round(w), round(h)), Image.LANCZOS)


def place(c, im, px, py, ox, oy):
    c.alpha_composite(im, (round(px - ox * im.width), round(py - oy * im.height)))


def qa_sheet():
    """Komposit geometri cast.js persis (canvas 1410, center 453,340)."""
    BG = (38, 54, 72, 255)
    try:
        font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 30)
    except Exception:
        font = ImageFont.load_default()
    W, H = 750, 460
    sheet = Image.new('RGBA', (W * 3, H), BG)
    d = ImageDraw.Draw(sheet)
    for i, stage in enumerate(['anak', 'dewasa', 'raja']):
        c = Image.new('RGBA', (1500, 800), BG)
        # offset +200 x dari cast supaya muat canvas (sama preview)
        place(c, part(stage, 'tail', 463, 375), 174 + 200, 419, 0.92, 0.52)
        place(c, part(stage, 'fin', 174, 222), 208 + 200, 545, 0.82, 0.05)
        place(c, part(stage, 'body', BODYW[stage], BODYH[stage]), 579 + 200, 341, 0.5, 0.5)
        ox, oy, r = ORB[stage]
        place(c, part(stage, 'bulb-bright', 4 * r, 4 * r), ox + 200, oy, 0.5, 0.5)
        im = c.resize((W, 400), Image.LANCZOS)
        sheet.alpha_composite(im, (i * W, 0))
        d.text((i * W + 16, H - 48), f'Lampu deploy — {stage.capitalize()}',
               fill=(220, 235, 250, 255), font=font)
    out = os.path.expanduser('~/workspace/oddquarium-build/qa/lampu-original/deploy-sheet.png')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    sheet.convert('RGB').save(out)
    print('qa', out)


if __name__ == '__main__':
    main()
