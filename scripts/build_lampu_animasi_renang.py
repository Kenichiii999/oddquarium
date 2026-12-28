#!/usr/bin/env python3
"""Lampu animasi renang (preview pertama, Kenichi 2026-12-29 "Yg ini aja coba dah").

Persis qa/lampu-animasi-renang/preview.py: ekor + sirip renang dipisah
polygon (pangkal di bawah badan) dari sprite MATI, badan NYALA/MATI/blink
dihapus polygon inset-nya. Layer ekor -> sirip -> badan, wag ekor +-10deg,
paddle sirip +-14deg (amplitudo di cast.js). Sirip atas tetap menyatu diam.
"""
from PIL import Image, ImageDraw
import os

ROOT = os.path.expanduser("~/workspace/oddquarium-build")
FISH = f"{ROOT}/assets/fish"
CAST = f"{ROOT}/assets/cast/lampu"

# polygon part, polygon erase badan, pivot (koordinat sprite 768) — dari preview.py
CFG = {
    "anak": dict(
        tail=([(0,70),(120,70),(145,140),(175,165),(188,182),(188,235),(160,252),(110,330),(0,348)],
              [(0,70),(114,70),(138,145),(160,170),(170,186),(170,230),(148,246),(104,330),(0,348)], (172,205)),
        fin=([(165,238),(252,238),(268,300),(242,348),(172,348),(152,300)],
             [(172,264),(248,254),(266,300),(242,348),(172,348),(160,306)], (215,255))),
    "dewasa": dict(
        tail=([(0,68),(132,84),(176,160),(206,186),(206,232),(170,252),(118,302),(0,322)],
              [(0,68),(126,84),(166,164),(191,190),(191,226),(160,246),(112,300),(0,322)], (196,208)),
        fin=([(124,248),(252,248),(258,322),(220,360),(138,360),(112,308)],
             [(136,274),(240,268),(250,322),(220,360),(138,360),(122,314)], (190,265))),
    "raja": dict(
        tail=([(0,78),(142,94),(186,164),(212,186),(212,236),(174,256),(118,322),(0,348)],
              [(0,78),(136,94),(176,168),(196,190),(196,230),(164,250),(112,320),(0,348)], (200,210)),
        fin=([(224,252),(322,252),(328,330),(300,348),(232,348),(212,308)],
             [(236,280),(310,272),(320,330),(300,348),(232,348),(222,312)], (272,268))),
}

def mask(size, poly):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return m

def part(img, poly):
    p = Image.new("RGBA", img.size, (0, 0, 0, 0))
    p.paste(img, (0, 0), mask(img.size, poly))
    return p

def erased(img, polys):
    b = img.copy(); a = b.getchannel("A")
    for poly in polys:
        a = Image.composite(Image.new("L", img.size, 0), a, mask(img.size, poly))
    b.putalpha(a)
    return b

for st, cfg in CFG.items():
    off = Image.open(f"{FISH}/lampu-{st}-off.webp").convert("RGBA")
    on = Image.open(f"{FISH}/lampu-{st}-body.webp").convert("RGBA")
    blink = Image.open(f"{FISH}/lampu-{st}-blink.webp").convert("RGBA")
    # sprite utuh saat ini mungkin sudah terhapus ekor/sirip bila script
    # dijalankan ulang — part tetap dari off apa adanya (idempoten cukup).
    tail = part(off, cfg["tail"][0]); fin = part(off, cfg["fin"][0])
    polys = [cfg["tail"][1], cfg["fin"][1]]
    body_on, body_off, body_blink = erased(on, polys), erased(off, polys), erased(blink, polys)
    tail.save(f"{FISH}/lampu-{st}-tail.webp", quality=92)
    fin.save(f"{FISH}/lampu-{st}-fin.webp", quality=92)
    body_on.save(f"{FISH}/lampu-{st}-body.webp", quality=92)
    body_off.save(f"{FISH}/lampu-{st}-off.webp", quality=92)
    body_blink.save(f"{FISH}/lampu-{st}-blink.webp", quality=92)
    tail.save(f"{CAST}/{st}-ekor.webp", quality=92)
    fin.save(f"{CAST}/{st}-sirip-renang.webp", quality=92)
    body_on.save(f"{CAST}/{st}-badan.webp", quality=92)
    body_off.save(f"{CAST}/{st}-badan-mati.webp", quality=92)
    body_blink.save(f"{CAST}/{st}-badan-mata-tertutup.webp", quality=92)
    print(st, off.size, "tail bbox", tail.getbbox(), "fin bbox", fin.getbbox())
print("ok")
