# Oddquarium — Prototipe Web

Game akuarium pixel-art kayak Insaniquarium: kasih makan ikan aneh, kumpulin koin,
beli telur, lawan Mulut Melayang. Prototipe buat ngetes seru/nggaknya, bukan game final.

## Cara main

Buka `index.html` di browser HP/desktop (landscape). Satu file, tanpa internet,
tanpa install. Phaser 3.90 sudah tertanam di dalam file.

- **Tap air** — jatuhin pelet makanan di titik itu
- **Tap koin** — ambil koin (masuk penghitung kiri atas)
- **Tombol Beli Telur** (50 koin) — telur netas jadi ikan random dari 3 spesies
- **Tap Mulut Melayang** berulang-ulang — nurunin HP-nya sebelum dia makan ikan
- **Ikon speaker** — mute/unmute

Mulai dengan 100 koin, 2 Mata Tiga, 1 Es Batu, 1 Pelangi, 1 Siput Koin.

## Isi prototipe

- **Tank**: air gradien biru, sinar cahaya, gelembung naik, rumput laut goyang,
  koral, peti harta, pasir berbintik. Skala responsif (FIT), pixel-art nearest-neighbor.
- **Mata Tiga** (oranye, tepat 3 mata diagonal): berenang paling cepat, nyamber pelet
  duluan, koin 10.
- **Es Batu** (ikan balok es + kristal salju): lambat, koin besar senilai 30.
- **Pelangi**: warna badannya bergeser terus (8 frame palet), koin 20.
- **Loop inti**: pelet tenggelam → ikan makan → kenyang + tumbuh sedikit →
  ikan kenyang jatuhin koin berkala → tap koin buat koleksi. Ikan lapar jadi pucat,
  lambat, berhenti jatuhin koin (tidak mati di prototipe).
- **Siput Koin**: jalan di dasar, otomatis ngumpulin koin yang jatuh ke pasir.
- **Mulut Melayang bersirip**: muncul tiap 45–60 detik (pertama ~40 detik) dengan
  peringatan, ngejar ikan terdekat, ikan kabur. HP 12 tap, ada bar HP, flash saat
  kena. Kalau nangkap ikan, ikan dimakan (layar goyang dikit). Kalah = burst 8 koin bonus.
- **Suara**: blip sintetis WebAudio (makan, koin, kena pukul, peringatan, netas),
  mulai setelah tap pertama. Tanpa file audio.
- **Juice**: sparkle koin, ripple pelet, squash ikan saat makan, popup +koin,
  screen shake kecil saat gigitan musuh.

## File

- `index.html` — game utuh satu file (~1,23 MB, Phaser tertanam)
- `game.js` — source game (tanpa Phaser) buat dikembangkan
- `qa.mjs` — script QA headless (Playwright)
- `screenshots/` — hasil screenshot QA

## QA (2026-12-16, Chromium headless)

- Console error: 0
- Tap pelet: pelet jatuh dan dimakan ikan ✓
- Tap koin: saldo naik sesuai nilai ✓
- Beli telur: ikan bertambah 4 → 5 ✓
- Musuh spawn, ditap sampai kalah, bonus koin keluar, ikan selamat ✓
- Belum dites: sentuhan asli di HP Kenichi, performa di Realme 6 Pro, suara
  (headless tidak bisa dengar), main lama (balance ekonomi jangka panjang)

## Keterbatasan prototipe

- Sprite digambar dari pixel-map di kode, belum se-detail konsep gambar 32-bit.
- Belum ada: Fishdex, level/tank upgrade, simpan progres, spesies/musuh/pembantu lain.
- Ekonomi belum dibalance serius (pelet gratis, maks 10 sekaligus).

## Update sprite v2 (2026-12-16)

Kenichi main prototipe v1: gameplay lumayan, tapi "spritenya jelek bgt".
Semua sprite code-drawn diganti sprite pixel-art detail gaya konsep 32-bit
(Dave the Diver/Balatro), dibuat pakai image generation lalu di-chroma-key
(background magenta), di-trim, dan di-embed base64 ke index.html:

- Mata Tiga (tepat 3 mata, terverifikasi zoom), Es Batu (biru vivid, kristal
  salju), Pelangi (8 frame hue-shift dari sprite dasar), Siput Koin,
  Mulut Melayang bersirip, koin, telur — plus dekorasi rumput laut, koral,
  peti harta biar gayanya konsisten.
- Gameplay TIDAK berubah (kecepatan, nilai koin, HP musuh 12, telur 50).
  Animasi renang tetap squash/wiggle transform di kode.
- Sprite PNG ada di `sprites/`; build ulang pakai `python3 build.py`
  (inline Phaser + base64 sprite ke index.html, sekarang ~2,1 MB).
- QA ulang: console error 0, tap pelet/koin/telur/musuh semua jalan,
  screenshot baru di `screenshots/`.

## Update animasi makan (2026-12-16)
Kenichi: "Ini belum ada animasi makannya ya" — sekarang ada:
- Frame mulut terbuka per spesies (`mata-eat`, `es-eat`, `pelangi-eat0..7`),
  hasil edit AI dari sprite v2 di background magenta + chroma-key/despill PIL.
  Mata Tiga tetap tepat 3 mata di frame makan (verifikasi zoom).
- Ikan membuka mulut saat mendekati pelet (<82px), lalu lunge, pelet
  tersedot + mengecil ke titik mulut, 2x chomp (~0,36 dtk) dengan remah
  cokelat, pulse badan, dan blip makan per chomp.
- Pelangi: frame makan ikut siklus hue 8 frame yang sama.
- Angka gameplay tidak berubah. QA: qa-eat.mjs (chomp tertangkap:
  tex mata-eat, hunger +42, growth naik), qa.mjs regresi lolos, 0 error.
  Screenshot: screenshots/6-eating.png.

## Update animasi multi-frame (saran Gemini, 2026-12-16)
Kenichi: "Coba saran dari gemini ini untuk dicoba dlu" — sprite sheet
multi-frame per karakter, semua menghadap kanan + flip scaleX, kanvas
konsisten per karakter (anchor/mulut tetap sejajar):
- **Mata Tiga**: swim A/B (ekor bergantian, sirip samping naik di B),
  `mata-hungry` (pucat, cemberut, 3 mata melirik ke atas), chomp (frame
  makan lama), `mata-full` (pipi menggembung + mata senyum sebelum koin
  jatuh; koin jatuh 0,38 dtk setelah puff mulai). Tepat 3 mata di SEMUA
  frame, terverifikasi zoom contact sheet.
- **Es Batu**: swim A/B kaku (rate lambat 0,42 dtk + snap rotasi kecil),
  kilau cahaya menyapu sisik kristal tiap ~2-4 dtk, partikel embun/salju
  di mulut saat makan. Skill glow opsional dilewati.
- **Pelangi**: swim A/B ekor panjang bergelombang berbalik (8 frame hue
  per pose: pelangi0-7 + pelangiB0-7), percikan warna-warni saat makan,
  glitch RGB blink (ghost merah/biru offset 3px + jitter) tiap 3-6 dtk.
- **Siput Koin**: crawl A/B (badan memanjang <-> cangkang tertarik maju),
  SEMBUNYI total di cangkang selama musuh ada (berhenti jalan & ngumpulin),
  sparkle emas saat ambil koin.
- Frame baru hasil edit AI dari sprite v2 (magenta + chroma-key/despill),
  dinormalisasi ke kanvas base per karakter. Angka gameplay tidak berubah.
- QA: qa-anim.mjs (swim bergantian 3 spesies, hungry tex, mata-full
  sebelum koin, glitch, crawl, hide/unhide siput), qa.mjs + qa-eat.mjs
  regresi lolos, console error 0. Screenshot: 7-swim-frames.png
  (contact sheet), 8-anim-tank.png, 9-snail-hide.png.
- index.html sekarang ~3,3 MB (14 sprite frame baru, 8 di antaranya hue
  Pelangi pose B).

## Paket 1 (2026-12-16): ekonomi, upgrade, auto-save
- Pelet berharga 2 koin (gratis saat koin 0, anti soft-lock). Ikan yang
  dibiarkan di fase pucat (hunger < 30) selama 25 detik pingsan:
  mengambang terbalik ke permukaan, poof gelembung, hilang. Makan
  mereset timer kelaparan.
- Bar upgrade di atas (sebelah Beli Telur), 3 tombol Lv0-3:
  Pelet (100/250/500: cokelat -> hijau lumut -> kristal emas, kenyang
  42/58/76/96, growth lebih cepat), Laser Tap (150/350/700: damage tap
  ke Mulut Melayang 1/2/3/4 + kilatan laser), Kapasitas Pelet
  (80/200/400: maks pelet di layar 5/8/12/16; basis turun dari 10 ke 5
  sesuai spec).
- Auto-save localStorage `oddquarium-save-v1`: koin, ikan hidup + ukuran
  + hunger, level upgrade, riwayat spesies ditetaskan. Simpan tiap 2 dtk
  + saat beli/tetas/mati. Tombol Reset Data pojok kiri bawah, konfirmasi
  dua tap.
- QA: qa-paket1.mjs (biaya pelet, gratis di 0, cap, beli upgrade +
  efeknya, laser dmg, mati kelaparan, save lintas reload, reset),
  regresi qa.mjs/qa-eat.mjs/qa-anim.mjs lolos, console error 0.
  Screenshot: 10-upgrades.png, 11-faint.png.

## Paket 2 (2026-12-16): Fishdex + peti harta interaktif
- Tombol Fishdex 📖 di bar atas (sebelah Beli Telur; ikon mute pindah ke
  pojok kanan bawah). Modal ensiklopedia 4 kartu: Mata Tiga, Es Batu,
  Pelangi, Mulut Melayang. Yang sudah dimiliki tampil berwarna +
  deskripsi lucu + nilai koin + jumlah ditetaskan (dari riwayat save;
  stok awal terhitung). Yang belum: siluet hitam + tanda tanya.
  Kartu musuh terbuka setelah Mulut Melayang pertama muncul, menampilkan
  "Muncul: N× • Kalah: N×" (field `dex` baru di save, save Paket 1
  dimigrasi otomatis). Gameplay pause selama modal terbuka, tap di luar
  tombol tutup diblokir.
- Peti harta kanan bawah interaktif: tiap 90 detik bergetar + gelembung
  emas + bar hitung mundur + counter 👆 x/5. Tap 5× dalam 5 detik =
  peti terbuka, menyemburkan 3 koin senilai 20 + 1 mutiara senilai 50
  (sprite mutiara digambar di kode, popup "Mutiara +50"). Window habis
  = terkunci lagi, siklus berikutnya 90 detik. Tap peti tidak pernah
  menjatuhkan pelet; tap saat terkunci memunculkan petunjuk. Timer
  peti tidak disimpan (per sesi).
- QA: qa-paket2.mjs (Fishdex fresh/siluet/semua terbuka + hitungan,
  pause + blokir tap, tutup resume, dex persist lintas reload, peti
  terkunci tanpa pelet, ready, burst 3×20 + mutiara 50, koleksi
  mutiara +50, expiry reset), regresi qa.mjs/qa-eat.mjs/qa-anim.mjs/
  qa-paket1.mjs lolos, console error 0. Screenshot: 12-fishdex.png,
  13-chest.png.
