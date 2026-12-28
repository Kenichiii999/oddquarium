#!/usr/bin/env python3
"""Cutout transparan sprite Lampu NYALA generate (Anak/Remaja/Dewasa)
+ sheet preview nyala vs mati. Preview dulu, belum deploy (Kenichi)."""
import os, sys
sys.path.insert(0, os.path.expanduser("~/workspace/oddquarium-build/scripts"))
from build_lampu_mati_cutout import cutout
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.expanduser("~/workspace/oddquarium-build")
NYALA = {
 "anak": "qa/lampu-nyala-generate/media-generation-edit-the-first-image-this-exac-0-418946fc-7517-410b-bfc7-9039f8380bff.webp",
 "dewasa": "qa/lampu-nyala-generate/media-generation-edit-the-first-image-this-exac-0-40d3ea6a-4a3e-4936-a6ff-583b668dd85b.webp",
 "raja": "qa/lampu-nyala-generate/media-generation-edit-the-first-image-this-exac-0-7d938261-e91a-466f-a98f-8dfe781d85a9.webp",
}
LABEL = {"anak":"Anak","dewasa":"Remaja","raja":"Dewasa"}

def font(sz):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

cells={}
for stage, rel in NYALA.items():
    img, bg, bbox = cutout(os.path.join(BASE, rel))
    outdir=os.path.join(BASE,"qa/lampu-nyala-generate")
    img.save(os.path.join(outdir,f"lampu-{stage}-nyala-generate-transparan.png"))
    small=img.resize((768, round(768*img.height/img.width)), Image.LANCZOS)
    small.save(os.path.join(outdir,f"lampu-{stage}-nyala-generate-transparan.webp"), quality=92)
    print(stage, "bg", bg.astype(int), "trim", img.size, "->", small.size)
    mati=Image.open(os.path.join(BASE,f"qa/lampu-mati-baru/lampu-{stage}-mati-baru-transparan.webp")).convert("RGBA")
    cells[stage]=(small, mati)

# sheet: kolom tahap, baris NYALA / MATI, bg navy (kotak sudah dibuang,
# sprite transparan ditempel) + strip aqua bawah buat bukti transparan
W,H=1560,980
sheet=Image.new("RGB",(W,H),(13,34,64))
d=ImageDraw.Draw(sheet)
d.text((24,16),"PREVIEW Lampu NYALA vs MATI — kotak background dibuang, transparan (belum deploy)",font=font(30),fill=(255,232,160))
colw=W//3
for i,stage in enumerate(["anak","dewasa","raja"]):
    x=i*colw
    d.text((x+24,64),LABEL[stage],font=font(34),fill=(255,255,255))
    for j,(img,lab) in enumerate([(cells[stage][0],"NYALA (generate, transparan)"),(cells[stage][1],"MATI (sprite baru, transparan)")]):
        y=118+j*400
        im=img.copy(); im.thumbnail((colw-32,330),Image.LANCZOS)
        sheet.paste(im,(x+(colw-im.width)//2,y),im)
        d.text((x+24,y+338),lab,font=font(24),fill=(255,217,102) if j==0 else (170,200,230))
# strip aqua bukti transparan anak nyala+mati kecil
d.rectangle([0,H-64,W,H],fill=(120,220,225))
for i,stage in enumerate(["anak","dewasa","raja"]):
    for j in range(2):
        im=cells[stage][j].copy(); im.thumbnail((220,56),Image.LANCZOS)
        sheet.paste(im,(30+i*520+j*240,H-60),im)
out=os.path.expanduser("~/workspace/your_files/oddquarium-lampu-preview-nyala-mati-transparan.png")
sheet.save(out); print(out, sheet.size)
