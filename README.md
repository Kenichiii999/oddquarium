# Oddquarium — Adventure 1.0.0

Game aquarium Insaniquarium-like: Level 1 **Akuarium Rumah** (6 stage).

Main: https://oddquarium-adventure.vercel.app

## Isi
- 5 ikan benda rumah tangga: Sendok (Common), Jam Dinding (Uncommon), Lampu Meja (Rare), Celengan (Epic), Koper (Legendary)
- 3 tahap tumbuh: Anak → Dewasa → Raja
- Helper: Sapu, Kipas Angin, Bel
- Musuh: Ikan Sedot, Ikan Gunting, dan cakar Mochi
- Selesaikan stage dengan membeli 3 keping Anak Kunci Emas
- Fishdex, telur acak + beli langsung, auto-save (resume persis di tengah stage)

## Jalanin lokal
Serve folder ini dengan static server apa pun, lalu buka `index.html`:

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

Dibuat dengan Phaser 3 (`assets/vendor/phaser.min.js`), tanpa build step.
Struktur: `index.html` + `src/` (core, cast, helper, monster, ui, audio, main) + `assets/`.
