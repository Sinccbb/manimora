# ManiMora - Beginner-Friendly GUI & Video Editor for Manim

**ManiMora** is a Filmora-style multi-track video editor integrated directly with **Manim Community Edition**. It bridges the gap between standard video editing and programmatic math animation—allowing creators to build smooth Manim animations without writing hundreds of lines of Python just to adjust timing or position.

> **Looking for a Manim GUI or a no-code Manim editor?** ManiMora lets you treat Manim scenes as standard transparent clips on a multi-track timeline—complete with drag-and-drop transitions, Easy Forms, and AI prompt generation.

## Why ManiMora?
Standard video editors make it easy to cut clips, sync voiceovers, and move elements around, but animating mathematical equations is painful. Conversely, **Manim** produces gorgeous math animations, but coding every transition and timing adjustment from scratch slows down content creation for YouTube, TikTok, Reels, and lectures.

ManiMora combines both workflows:
- **No-Code Mode:** Use **Easy Forms** or **Gemini AI** to generate equations, graphs, and morphs visually.
- **Pro Code Mode:** Edit the underlying Python code with **Two-Way Live Code Sync** and instant preview caching.

## Key Features

- **Easy Form (No-Code Manim Generator):** Built-in templates for *Step-by-Step Equation Morph*, *Dynamic Independent Variables*, *Function & Curve Plotters*, *Bar/Pie Charts*, and *Formula Callouts*.
- **Ripple Timeline Dividers:** Adjust the timing of individual equation steps directly on the timeline (`S1 • 2.0s`, `S2 • 2.0s`) to match your voiceover without changing the total clip length.
- **Drag-and-Drop Math Morphing & Transitions:** Apply standard transitions (`Fade`, `Dissolve`, `Zoom`, `Slide`) or native Manim morphs (`TransformMatchingTex`, `ReplacementTransform`, `Write`) directly between clips.
- **Two-Way Live Code Sync:** Edit Python code in the **Code** tab for automatic background rendering (with SHA-256 disk caching) and one-click **Fix with AI** error handling.
- **Adaptive Vertical Layouts (3:4 & 9:16):** Automatically docks the Preview Monitor into a vertical layout optimized for TikTok, Instagram Reels, and YouTube Shorts.
- **Built-in Stock Media & Offline Audio:** Includes ready-to-use *Dark Math Grid* backgrounds, sound effects (`Whoosh`, `Ding`, `Pop`), and ambient background tracks.
- **AI Prompt-to-Manim (Google Gemini):** Generate custom Manim animations from text prompts using your own Gemini API key.
- **One-Click MP4 Export (FFmpeg):** Renders multi-track video, transparent Manim overlays, text, transitions, and audio into `720p` or `1080p` MP4 files.

## Quick Start (Windows 1-Click Setup)

1. Clone this repository:
   ```bash
   git clone https://github.com/Sinccbb/manimora.git
   cd manimora
   ```
2. Double-click **`setup-manimora.bat`**. It automatically checks and installs Node.js, Python, FFmpeg, MiKTeX (LaTeX), Manim Community Edition, and npm dependencies.
3. Launch the app via **`ManiMora.lnk`** or **`run.bat`**.

*(Manual developer setup instructions using `npm install` and `npm run dev` remain the same—see documentation below.)*


# ManiMora - IND Ver

Video editor ala Filmora yang digabung langsung dengan **Manim Community Edition**, biar bikin video matematika tidak harus berakhir dengan nulis 200 baris Python cuma buat geser satu persamaan 2 senti ke kiri.

## Kenapa ManiMora Dibuat?

Sebenernya idenya simpel: kalau kita bikin konten matematika (buat TikTok, Reels, YouTube Shorts, atau video materi kuliah), pakai video editor biasa itu enak buat potong-potong klip, atur audio, sama geser posisi di layar, tapi susah banget kalau mau bikin animasi rumus atau grafik yang mulus. Sebaliknya, Manim hasilnya cakep banget, cuma ya... nulis kodenya dari nol buat setiap transisi dan *timing* itu kadang bikin capek duluan sebelum videonya jadi.

Jadi ManiMora ini jembatan di tengahnya. Klip Manim diperlakukan sebagai klip biasa di timeline multi-track (dengan *background* transparan), bisa di-*drag*, di-*split*, dikasih *keyframe*, atau ditumpuk di atas video rekaman layar. Kalau lagi malas ngoding, pakai **Easy Form** atau **Gemini AI**; kalau lagi niat *ngulik*, edit langsung kode Python-nya dan lihat hasilnya *auto-render* di Preview Monitor.

## Fitur Utama

- **Easy Form (Tanpa Ngoding):** Pilih template (*Step-by-Step Equation Morph* mulai dari 1 persamaan dan bisa tambah langkah sepuasnya dengan opsi highlight dan durasi per baris, *Dynamic Independent Variable* buat animasi variabel bebas yang berubah live di rentang `[a, b]` lengkap dengan evaluasi rumus otomatis, *Function & Curve Plotter*, *Bar / Pie Chart*, *Title & Formula Callout* dengan pilihan tanpa kotak/underline/box/glow), isi kotak inputnya, dan kode Manim otomatis ter-generate serta langsung dirender ke preview.
- **Timing Persamaan di Timeline (Ripple Divider):** Setiap langkah di *Step-by-Step Equation Morph* muncul sebagai garis pemisah internal di dalam satu klip timeline (`S1 • 2.0s`, `S2 • 2.0s`, ...). Geser garis pemisahnya ke kiri atau kanan untuk menyesuaikan *timing* antar persamaan terhadap *voiceover* tanpa mengubah total durasi klip.
- **Auto / Manual Preview & Fullscreen:** Di header Preview Monitor ada saklar **Auto | Manual** (dengan pengaturan jeda detik saat `Auto`, dan tombol **Update All Scene** saat `Manual`) plus tombol **Full Screen** lengkap dengan scrubber timeline dan tombol `Esc` untuk keluar.
- **Stock Media & Audio Bawaan:** Tab **Stock Media** menyediakan latar *Dark Math Grid* siap pakai di track `V1`, dan tab **Audio** menyediakan efek suara (`Whoosh`, `Ding`, `Pop`, `Soft Click`) serta musik latar (*Calm Math Ambient*, *Minimal Focus Pulse*) yang jalan 100% offline.
- **Text Overlay Editor:** Tambah klip teks di atas video, edit teks multi-baris langsung dari tab **Text** di Inspector atau klik ganda (*double-click*) di Preview Monitor, lengkap dengan pilihan font, warna, outline, dan kotak latar.
- **Two-Way Live Code Sync:** Edit kode Python di tab **Code** dan setelah jeda tanpa mengetik, ManiMora otomatis me-render ulang preview-nya (pakai cache SHA-256 supaya bagian yang sama tidak perlu dirender ulang). Kalau ada *typo* di Python atau LaTeX, ada pesan error yang lebih manusiawi + tombol **Fix with AI**.
- **Layout Adaptif Vertikal (3:4 & 9:16):** Saat memilih rasio vertikal (`3:4 Edu 1440x1920`, `3:4 1080x1440`, atau `9:16 TikTok`), Preview Monitor otomatis pindah ke kolom kanan penuh dari atas ke bawah, mirip mode *vertical docking* di Filmora.
- **Drag-and-Drop Transitions + Math Morphing:** Tarik transisi standar (`Fade`, `Dissolve`, `Blur Dissolve`, `Zoom`, `Slide`, `Flash`) atau **Math Morph** (`TransformMatchingTex`, `ReplacementTransform`, `Write / Unwrite`) langsung ke ujung klip atau ke sambungan di antara dua klip. Token LaTeX dipecah otomatis supaya pangkat (`x^2`) dan indeks (`a_n`) tetap utuh tanpa `key_map`.
- **Bounding Box Rapat & Magnetic Snapping:** Seleksi klip Manim menempel rapat di sekitar konten yang terlihat (bukan satu kanvas penuh), lengkap dengan *handle* ukuran/rotasi dan garis bantu magnetik di tengah atau tepi layar.
- **AI Prompt-to-Manim (Google Gemini):** Pakai Google Gemini Interactions API (default `gemini-4-hydrogen`). Masukkan API key dan Model ID di **Gemini API Settings** pada Inspector, lalu klik **Save API Settings** dan **Test Key** untuk memastikan koneksi siap sebelum generate animasi (ada juga mode offline kalau belum isi API key).
- **Export MP4 (FFmpeg):** Gabungkan semua layer video, overlay transparan Manim, transisi, teks, dan audio menjadi satu file `.mp4` (`720p Draft` atau `1080p HQ`).

## Keyboard Shortcuts & Controls

| Shortcut / Aksi | Fungsi |
|---|---|
| `Space` | Play / Pause preview |
| `Ctrl + B` | Split klip di posisi playhead |
| `Ctrl + Shift + R` | Render / Update semua klip Manim yang tertunda |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo |
| `Ctrl + C` / `Ctrl + X` / `Ctrl + V` | Copy / Cut / Paste klip |
| `Ctrl + D` | Duplicate klip |
| `Del` / `Shift + Del` | Delete / Ripple Delete klip |
| `Alt + [` / `Alt + ]` | Trim awal / akhir klip ke playhead |
| `E` | Enable / Disable klip |
| `N` | Nyalakan / matikan timeline snapping |
| `Ctrl + S` | Simpan project (`.manimora.json`) |
| `Ctrl + Home` | Pusatkan objek terpilih tepat ke tengah kanvas |
| `Ctrl + Mouse Wheel` | Zoom in / out timeline |
| Tahan `Alt` (saat geser di Preview) | Bypass magnetic snapping sementara |
| Klik Kanan di Timeline | Buka context menu ala Filmora |

## Persiapan & Cara Menjalankan

### Cara Cepat (Windows, 1 Klik)

Kalau baru clone repo di Windows, cukup klik ganda **`setup-manimora.bat`** di folder utama project. Script ini otomatis mengecek dan memasang Node.js, Python, FFmpeg, MiKTeX (LaTeX), Manim Community, dependensi `npm`, serta membuat shortcut **`ManiMora.lnk`** berikon aplikasi.

Setelah selesai, buka aplikasi tanpa jendela terminal dengan klik ganda **`ManiMora.lnk`** (atau **`run.bat`**).

### Cara Manual (Dev Mode)

Pastikan tool berikut sudah terpasang dan ada di `PATH`:
1. **Node.js** (v20+ disarankan)
2. **Python** (3.10+) + **Manim Community Edition** (`pip install manim`)
3. **FFmpeg** & **FFprobe**
4. **LaTeX** (MiKTeX / TeX Live, dibutuhkan Manim untuk `MathTex`)

Jalankan secara lokal:

```bash
git clone https://github.com/Sinccbb/manimora.git
cd "manimora"
npm install
cp .env.example .env   # opsional: isi GEMINI_API_KEY, atau langsung simpan lewat UI Inspector
npm run dev
```

Untuk mengatur Gemini AI langsung di dalam aplikasi: pilih klip **Custom AI Magic**, klik **Gemini API Settings** di Inspector, tempel `GEMINI_API_KEY` kamu, klik **Save API Settings**, lalu klik **Test Key** untuk memastikan statusnya hijau (`Ready`).

## Roadmap & Catatan Jujur (Known Quirks)

- Render Manim pertama kali di Windows memang agak makan waktu beberapa detik (terutama kalau baru buka Python + LaTeX), tapi hasil yang sama otomatis masuk cache disk biar berikutnya langsung muncul.
- Transisi `Zoom` / `Slide` sudah jalan mulus di Preview Monitor; di FFmpeg export saat ini transisi standar dirender sebagai alpha fade yang bersih, sementara transisi **Math Morph** yang sudah di-render ikut di-overlay langsung ke hasil akhir.
- Kalau ketemu bug aneh (atau bug yang ternyata terasa seperti fitur :D), silakan buka issue atau PR.
