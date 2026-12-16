# Oddquarium — Roadmap & Planning Lists

> Dokumen perencanaan. Versi sekarang masih prototipe sementara (live: https://oddquarium.vercel.app).
> List di bawah buat diisi/dipilih Kenichi. Status: ✅ sudah jadi · 🔜 rencana terdekat · 💡 ide, belum dipilih.

## 1. Ikan (spesies)
| Ikan | Status | Koin | Sifat |
|---|---|---|---|
| Mata Tiga | ✅ | 10 | Cepat ke pelet, mata tiga segitiga |
| Es Batu | ✅ | 30 | Lambat, koin gede, renang kaku |
| Pelangi | ✅ | 20 | Ganti warna, glitch sesekali |
| Ubur-Ubur Listrik | 🔜 Paket 3 | ? | Berenang vertikal, nyetrum musuh tiap 3 dtk, peluang telur 15% |
| Profesor | 💡 | | |
| Tulang Transparan | 💡 | | |
| Kaki Jalan | 💡 | | |
| Kotak Emas | 💡 | | |
| Balon | 💡 | | |
| Lampu | 💡 | | |
| Kumis | 💡 | | |
| Topi Koboi | 💡 | | |
| Api | 💡 | | |
| Jam | 💡 | | |
| Kunci | 💡 | | |
| Payung | 💡 | | |
| Magnet | 💡 | | |
| Bayangan | 💡 | | |
| Naga Mini | 💡 | | |
| Kucing Air | 💡 | | |

Keputusan yang perlu diambil: rarity tier (common/rare/epic?), harga telur naik bertahap (Paket 3: +15 maks 150), ikan dari telur langka vs telur biasa.

## 2. Musuh
| Musuh | Status | HP | Serangan |
|---|---|---|---|
| Mulut Melayang bersirip | ✅ | 12 | Makan ikan, tap buat ngalahin |
| Cumi-Cumi Tinta Hitam | 🔜 Paket 3 | 18 | Awan tinta nutupin layar 4 dtk, tap/usap buat ngusir |
| Mata Raksasa | 💡 | | |
| Cacing Portal | 💡 | | |
| Robot Penyedot | 💡 | | |
| Hantu Ikan | 💡 | | |
| Slime Koin | 💡 | | |
| Tentakel Retakan | 💡 | | |
| Ubur-ubur Kabel | 💡 | | |

## 3. Helper
| Helper | Status | Tugas |
|---|---|---|
| Siput Koin | ✅ | Ngumpulin koin di dasar, sembunyi pas musuh datang |
| Kepiting Perisai | 💡 | |
| Kuda Laut Kurir | 💡 | |
| Kerang Mutiara | 💡 | |
| Gurita Kecil | 💡 | |
| Belut Listrik | 💡 | |
| Penyu Tua | 💡 | |
| Ubur-ubur Lampu | 💡 | |

## 4. Fitur
- ✅ Tap pelet (2 koin, gratis saat koin 0), ikan lapar/pucat/pingsan
- ✅ Koin drop + koleksi, telur random 50 koin
- ✅ Upgrade: Pelet / Laser Tap / Kapasitas Pelet (Lv1–3)
- ✅ Auto-save localStorage + Reset Data
- ✅ Fishdex (kartu koleksi + siluet)
- ✅ Peti harta interaktif (90 dtk, tap 5×, koin + mutiara 50)
- 🔜 Paket 3: harga telur naik, Ubur-Ubur Listrik, Cumi Tinta
- 💡 Level / tank baru, tema tank
- 💡 Telur langka terpisah
- 💡 Nama ikan
- 💡 Mode malam
- 💡 Evolusi ikan
- 💡 Misi harian / pencapaian

## 5. Tank / Level
- ✅ Tank 1: akuarium dasar (gradien biru, pasir, koral, peti)
- 💡 Tank berikutnya: tema apa? Syarat buka: koin / jumlah ikan / level?
- 💡 Background lebih detail (sekarang masih gambar kode sederhana)

## 6. Suara
- ✅ SFX synth: makan, koin, drop, hit, chomp, warn, hatch, mutiara
- 💡 Musik latar: mau gaya apa? (sekarang belum ada)
- 💡 SFX tambahan: upgrade, Fishdex buka, peti terbuka

## 7. Rilis
- ✅ Web: https://oddquarium.vercel.app (Vercel)
- ✅ Repo publik: https://github.com/Kenichiii999/oddquarium
- 💡 Nama final game (Oddquarium masih nama kerja)
- 💡 APK Android (Capacitor wrap / Godot) — kapan?
- 💡 Publish: Play Store (akun developer berbayar) / itch.io / tetap web

## Catatan balancing (perlu dites sesi panjang di HP)
- Laser Lv3 damage 4, Kapasitas Lv3 maks 16 pelet (interpretasi spec Gemini; bisa diubah mentok 3 / 12)
- Jendela tap peti 5 detik sejak bergetar (bisa dilonggarkan)
- Harga upgrade vs pendapatan awal belum teruji sesi panjang
