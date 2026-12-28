"""Lampu MATI: bohlam bentuk/ukuran/posisi SAMA PERSIS dengan nyala.
Siluet tidak diubah sama sekali (alpha identik); hanya piksel bohlam
yang terang kekuningan diubah jadi kaca abu-biru mati, shading asli
dipertahankan. Halo glow hangat di sekitar bohlam dihilangkan."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, os

ROOT='/home/hatch/workspace/oddquarium-build'
OUT=f'{ROOT}/qa/lampu-bohlam-sama'
os.makedirs(OUT, exist_ok=True)
# kotak bohlam per tahap (x0,y0,x1,y1) di koordinat sprite 768px
BOX={'anak':(575,155,715,275),'dewasa':(595,195,715,295),'raja':(605,210,745,335)}
LABEL={'anak':'Anak','dewasa':'Remaja','raja':'Dewasa'}

def make_off(name):
    im=Image.open(f'{ROOT}/assets/fish/lampu-{name}-body.webp').convert('RGBA')
    a=np.asarray(im).astype(np.float32)
    r,g,b,al=a[...,0],a[...,1],a[...,2],a[...,3]
    x0,y0,x1,y1=BOX[name]
    region=np.zeros(r.shape,bool); region[y0:y1,x0:x1]=True
    # bohlam nyala = sangat terang, pucat kekuningan (B relatif tinggi,
    # beda dari interior kap oranye/emas yang B-nya rendah)
    warm=(r-b)  # kekuningan
    score=np.clip((b-95)/70,0,1)*np.clip((g-150)/70,0,1)*np.clip((r-185)/60,0,1)
    score=np.where(region,score,0)
    # haluskan tepi mask
    mask=Image.fromarray((score*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))
    m=np.asarray(mask).astype(np.float32)/255.0
    m=np.clip(m*1.15,0,1)
    # kaca mati: luminansi asli dikompres ke abu-biru redup, shading tetap
    lum=0.299*r+0.587*g+0.114*b
    glass=np.stack([58+lum*0.42, 68+lum*0.46, 84+lum*0.50],axis=-1)
    rgb=a[...,:3]*(1-m[...,None])+glass*m[...,None]
    # halo glow: piksel semi-transparan hangat di kotak bohlam -> pudar
    halo=region&(al>0)&(al<200)&(warm>25)
    alpha=al.copy(); alpha[halo]*=0.25
    out=np.dstack([rgb,alpha]).clip(0,255).astype(np.uint8)
    res=Image.fromarray(out,'RGBA')
    res.save(f'{OUT}/lampu-{name}-mati-bohlam-sama.webp',lossless=True)
    res.save(f'{OUT}/lampu-{name}-mati-bohlam-sama.png')
    # verifikasi siluet: alpha hanya berubah di halo glow, bentuk bohlam utuh
    solid_before=(al>200); solid_after=(alpha>200)
    print(name,'mask px',int((m>0.5).sum()),'solid alpha berubah',int((solid_before!=solid_after).sum()))
    return im,res

pairs={n:make_off(n) for n in BOX}
# sheet preview: baris nyala vs mati + zoom kap
W,H=1500,1080
sheet=Image.new('RGB',(W,H),(13,27,48)); d=ImageDraw.Draw(sheet)
def font(sz,bold=True):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        try: return ImageFont.truetype(p,sz)
        except: pass
    return ImageFont.load_default()
d.text((30,18),'PREVIEW Lampu MATI — bohlam bentuk sama persis nyala, cuma mati (belum deploy)',font=font(30),fill=(255,232,150))
colw=490
for i,name in enumerate(BOX):
    x=20+i*colw
    d.text((x+10,66),LABEL[name],font=font(30),fill=(255,255,255))
    for row,(im,cap) in enumerate([(pairs[name][0],'NYALA (original)'),(pairs[name][1],'MATI (bohlam sama, mati)')]):
        y=110+row*470
        thumb=im.copy(); thumb.thumbnail((colw-20,300))
        sheet.paste(thumb,(x+10,y),thumb)
        d.text((x+10,y+222),cap,font=font(24),fill=(255,210,90) if row==0 else (165,205,235))
        # zoom kap
        x0,y0,x1,y1=BOX[name]
        crop=im.crop((max(0,x0-90),max(0,y0-70),min(768,x1+45),min(im.height,y1+35)))
        crop.thumbnail((colw-20,185))
        sheet.paste(crop,(x+10,y+258),crop)
sheet.save('/home/hatch/workspace/your_files/oddquarium-lampu-preview-bohlam-sama.png')
print('sheet ok')
