# ManiMora

Hybrid video editor (ala Filmora) yang digabung langsung sama **Manim Community Edition** , biar bikin video matematika tidak harus berakhir dengan nulis 200 baris Python cuma buat geser satu persamaan 2 senti ke kiri.


## Kenapa ManiMora Dibuat?

Sebenernya idenya simpel: kalau kita bikin konten matematika (buat TikTok, Reels, YouTube Shorts, atau video materi kuliah), pakai video editor biasa itu enak buat potong-potong klip, atur audio, sama geser posisi di layar , tapi susah banget kalau mau bikin animasi rumus atau grafik yang mulus. Sebaliknya, Manim hasilnya cakep banget, cuma ya… nulis kodenya dari nol buat setiap transisi dan *timing* itu kadang bikin capek duluan sebelum videonya jadi.

Jadi ManiMora ini jembatan di tengahnya. Klip Manim diperlakukan sebagai klip biasa di timeline multi-track (dengan *background* transparan), bisa di-*drag*, di-*split*, dikasih *keyframe*, atau ditumpuk di atas video rekaman layar. Kalau lagi malas ngoding, pakai **Easy Form** atau **Gemini AI**; kalau lagi niat *ngulik*, edit langsung kode Python-nya dan lihat hasilnya *auto-render* di Preview Monitor.

## Fitur Utama

- **Easy Form (Tanpa Ngoding):** Pilih template (*Step-by-Step Equation Morph* mulai dari 1 persamaan dan bisa tambah langkah sepuasnya dengan opsi highlight per baris, *Function & Curve Plotter*, *Bar / Pie Chart*, *Title & Formula Callout* dengan pilihan tanpa kotak/underline/box/glow), isi kotak inputnya, dan kode Manim otomatis ter-generate serta langsung dirender ke preview.
- **Text Overlay Editor:** Tambah klip teks di atas video, edit teks multi-baris langsung dari tab **Text** di Inspector atau klik ganda (*double-click*) di Preview Monitor, lengkap dengan pilihan font, warna, outline, dan kotak latar.
- **Two-Way Live Code Sync:** Edit kode Python di tab **Code** dan setelah jeda 1,2 detik tanpa mengetik, ManiMora otomatis me-render ulang preview-nya (pakai cache SHA-256 supaya bagian yang sama tidak perlu dirender ulang). Kalau ada *typo* di Python atau LaTeX, ada pesan error yang lebih manusiawi + tombol **Fix with AI**.
- **Layout Adaptif Vertikal (3:4 & 9:16):** Saat memilih rasio vertikal (`3:4 Edu 1440×1920`, `3:4 1080×1440`, atau `9:16 TikTok`), Preview Monitor otomatis pindah ke kolom kanan penuh dari atas ke bawah , mirip mode *vertical docking* di Filmora.
- **Drag-and-Drop Transitions + Math Morphing:** Tarik transisi standar (`Fade`, `Dissolve`, `Blur Dissolve`, `Zoom`, `Slide`, `Flash`) atau **Math Morph** (`TransformMatchingTex`, `ReplacementTransform`, `Write / Unwrite`) langsung ke ujung klip atau ke sambungan di antara dua klip. Token LaTeX dipecah otomatis supaya pangkat (`x^2`) dan indeks (`a_n`) tetap utuh tanpa `key_map`.
- **Bounding Box Rapat & Magnetic Snapping:** Seleksi klip Manim menempel rapat di sekitar konten yang terlihat (bukan satu kanvas penuh), lengkap dengan *handle* ukuran/rotasi dan garis bantu magnetik di tengah atau tepi layar.
- **AI Prompt-to-Manim (Google Gemini):** Pakai Google Gemini Interactions API (default `gemini-4-hydrogen`), dengan *fallback* generator lokal kalau kamu belum memasukkan API key.
- **Export MP4 (FFmpeg):** Gabungkan semua layer video, overlay transparan Manim, transisi, dan audio menjadi satu file `.mp4` (`720p Draft` atau `1080p HQ`).

## Persiapan & Cara Menjalankan

Pastikan tool berikut sudah terpasang dan ada di `PATH`:
1. **Node.js** (v20+ disarankan)
2. **Python** (3.10+) + **Manim Community Edition** (`pip install manim`)
3. **FFmpeg** & **FFprobe**
4. **LaTeX** (MiKTeX / TeX Live , dibutuhkan Manim untuk `MathTex`)

Jalankan secara lokal:

```bash
git clone https://github.com/Sinccbb/manimora.git
cd "Manim Project"
npm install
cp .env.example .env   # opsional: isi GEMINI_API_KEY kalau mau pakai AI online
npm run dev
```

## Roadmap & Catatan Jujur (Known Quirks)

- Render Manim pertama kali di Windows memang agak makan waktu beberapa detik (terutama kalau baru buka Python + LaTeX), tapi hasil yang sama otomatis masuk cache disk biar berikutnya langsung muncul.
- Transisi `Zoom` / `Slide` sudah jalan mulus di Preview Monitor; di FFmpeg export saat ini transisi standar dirender sebagai alpha fade yang bersih, sementara transisi **Math Morph** yang sudah di-render ikut di-overlay langsung ke hasil akhir.
- Kalau ketemu bug aneh (atau bug yang ternyata terasa seperti fitur :D), silakan buka issue atau PR.
<<<<<<< HEAD
=======

</details>

<details>
<summary><b>ENGLISH VERSION</b></summary>

## Why ManiMora Exists

If you make math videos (for TikTok, Reels, YouTube Shorts, or lectures), traditional video editors are great for cutting clips, mixing audio, and dragging things around on screen — right up until you need animated equations or function plots. On the flip side, Manim produces gorgeous math animations, but writing 200 lines of Python just to nudge an equation two centimeters to the left gets exhausting fast.

ManiMora sits in the middle. Manim scenes are first-class transparent clips on a multi-track timeline: you can drag, split, trim, keyframe, and layer them over screen recordings. When you just want to get a video done, use the **Easy Form** or **Gemini AI**; when you want full control, tweak the Python code and watch the Preview Monitor auto-render it.

## Key Features

- **No-Code Easy Form:** Pick a preset (*Step-by-Step Equation Morph* starting with 1 equation and adding as many steps as you want with per-step highlight modes, *Function & Curve Plotter*, *Bar / Pie Chart*, *Title & Formula Callout* with plain/pulse/underline/box/glow options), fill in plain inputs, and ManiMora generates and renders the Manim clip automatically.
- **Editable Text Overlays:** Edit multi-line text from the **Text** tab in the Inspector or double-click directly on the Preview Monitor, with font family, weight, alignment, outline, and optional background pill controls.
- **Two-Way Live Code Sync:** Edit the Python script in the **Code** tab and ManiMora auto-renders a draft preview 1.2s after you stop typing (cached by SHA-256 hash). Syntax or LaTeX mistakes are translated into readable messages with a **Fix with AI** button.
- **Adaptive Vertical Layout (3:4 & 9:16):** Switching to `3:4 Edu (1440×1920)`, `3:4 (1080×1440)`, or `9:16 TikTok` docks the Preview Monitor to a full-height right column, giving vertical videos plenty of breathing room.
- **Drag-and-Drop Transitions + Math Morphing:** Drag standard transitions (`Fade`, `Dissolve`, `Blur Dissolve`, `Zoom`, `Slide`, `Flash`) or **Math Morph** transitions (`TransformMatchingTex`, `ReplacementTransform`, `Write / Unwrite`) onto clip edges or straddling the cut between two clips. LaTeX equations are tokenized safely so superscripts (`x^2`) and subscripts (`a_n`) stay intact without `key_map`.
- **Tight Selection Box & Magnetic Snapping:** Manim clips get a content-fitted dashed bounding box (based on actual non-transparent pixels) with resize/rotation handles and magnetic alignment guides.
- **AI Prompt-to-Manim (Google Gemini):** Uses the Google Gemini Interactions API (`gemini-4-hydrogen` by default), with a local offline fallback if you haven't added an API key yet.
- **MP4 Export (FFmpeg):** Composites all tracks, transparent Manim overlays, transitions, and audio into H.264 + AAC `.mp4` (`720p Draft` or `1080p HQ`).

## Keyboard Shortcuts & Controls

| Shortcut / Action | Description |
|---|---|
| `Space` | Play / Pause preview |
| `Ctrl + B` | Split clip at playhead |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo |
| `Ctrl + C` / `Ctrl + X` / `Ctrl + V` | Copy / Cut / Paste clip |
| `Ctrl + D` | Duplicate clip |
| `Del` / `Shift + Del` | Delete / Ripple Delete clip |
| `Alt + [` / `Alt + ]` | Trim clip start / end to playhead |
| `E` | Enable / Disable clip |
| `N` | Toggle timeline snapping |
| `Ctrl + S` | Save project (`.manimora.json`) |
| `Ctrl + Mouse Wheel` | Zoom timeline in / out |
| Hold `Alt` (while dragging on Preview) | Temporarily bypass magnetic snapping |
| Right-Click on Timeline | Open Filmora-style context menu |

## Prerequisites & Quick Start

Make sure these are installed and available on your `PATH`:
1. **Node.js** (v20+ recommended)
2. **Python** (3.10+) + **Manim Community Edition** (`pip install manim`)
3. **FFmpeg** & **FFprobe**
4. **LaTeX** (MiKTeX / TeX Live — required by Manim for `MathTex`)

Run locally:

```bash
git clone <your-repo-url>
cd "Manim Project"
npm install
cp .env.example .env   # optional: set GEMINI_API_KEY for online AI generation
npm run dev
```

## Roadmap & Known Quirks

- First-time Manim renders take a few seconds while Python and LaTeX spin up, though identical renders hit the SHA-256 disk cache immediately afterward.
- `Zoom` and `Slide` transitions animate live in the Preview Monitor; FFmpeg export currently renders standard transitions as clean alpha fades while compositing rendered **Math Morph** `.webm` clips directly.
- If you run into a weird bug (or a bug that accidentally feels like a feature :D), feel free to open an issue or PR.

</details>
>>>>>>> 434da73 (hapusin highlight gak perlu)
