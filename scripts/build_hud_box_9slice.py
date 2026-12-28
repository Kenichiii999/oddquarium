"""9-slice kotak koin/Kerang: ikon diskala seragam (bulat), tengah memanjang."""
from PIL import Image
import os
BASE = os.path.join(os.path.dirname(__file__), '..', 'assets', 'ui', 'hud')

def nine_slice(src, dst, out_w, out_h, left, right):
    im = Image.open(os.path.join(BASE, src)).convert('RGBA')
    scale = out_h / im.height
    lw, rw = round(left * scale), round(right * scale)
    canvas = Image.new('RGBA', (out_w, out_h), (0, 0, 0, 0))
    # tengah: strip vertikal polos di-stretch horizontal
    mid_src = im.crop((left, 0, im.width - right, im.height))
    canvas.paste(mid_src.resize((out_w - lw - rw, out_h), Image.LANCZOS), (lw, 0))
    canvas.paste(im.crop((0, 0, left, im.height)).resize((lw, out_h), Image.LANCZOS), (0, 0))
    canvas.paste(im.crop((im.width - right, 0, im.width, im.height)).resize((rw, out_h), Image.LANCZOS), (out_w - rw, 0))
    canvas.save(os.path.join(BASE, dst), 'WEBP', quality=92)
    print(dst, canvas.size)

# HUD koin tampil 252x56, Kerang HUD 252x44, Kerang menu 232x72 (4x supersample)
nine_slice('kotak-uang-koin.webp', 'kotak-uang-koin-hud.webp', 1008, 224, 200, 60)
nine_slice('kotak-kerang.webp', 'kotak-kerang-hud.webp', 1008, 176, 180, 60)
nine_slice('kotak-kerang.webp', 'kotak-kerang-menu.webp', 928, 288, 180, 60)
