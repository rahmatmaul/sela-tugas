# Bahan Presentasi PPT & Dokumentasi Final — Sela Tugas v2.0

> **Disiapkan untuk:** Tim Dokumentasi (**Aurel** & **Kajes**)  
> **Repository:** https://github.com/rahmatmaul/sela-tugas  
> **Web App Online:** https://rahmatmaul.github.io/sela-tugas/  
> **Download Aplikasi (`.exe` Windows & `.apk` Android):** https://github.com/rahmatmaul/sela-tugas/releases/tag/v2.0.0  
> **Bukti Timeline & Kerja Paralel GitHub:** https://github.com/rahmatmaul/sela-tugas/issues/10

---

## 1. Struktur Slide PPT Siap Pakai (12 Slide)

### Slide 1 — Judul & Identitas Produk
- **Judul:** **Sela Tugas v2.0**
- **Subjudul:** Asisten Tangkap-Cepat & Eksekusi Tugas Mahasiswa Lintas Perangkat (Web Online · Desktop Rust Notch · Android Liquid Glass)
- **Visual yang dipakai:** Gabungan `docs/qa/desktop/notch-expanded-jemuran.png` + `docs/qa/ui/mobile-390-dark-focus.png`

### Slide 2 — Latar Belakang & Masalah pada Versi Awal (v1.1)
- **Masalah di v1.1 (Baseline Demo, tag `v1.1.0`):**
  1. **Friction tinggi:** Mahasiswa harus buka form panjang dan mengisi judul, matkul, serta tanggal satu per satu — kalah cepat dari mencatat di grup WA pribadi.
  2. **Hanya mencatat, tidak membantu mengerjakan:** Alarm hanya teriak panik pukul 09.00 WIB (H-3/H-2/H-1) tanpa membantu memecah tugas besar menjadi cicilan kecil.
  3. **HP dan Laptop terputus total:** Data SQLite di HP dan Windows terpisah; catat di kampus pakai HP tidak muncul saat mengerjakan di laptop kosan.
  4. **Harus menjalankan `.cmd` lokal di Windows:** Tidak bisa dibuka langsung melalui URL online; tampilan masih berupa tabel HTML standar.

### Slide 3 — Transformasi 180° Sela Tugas v2.0 (Solusi Utama)
Gunakan tabel perbandingan ini langsung ke slide:

| Dimensi | Versi Lama (v1.1) | Rombakan Final (v2.0) |
| --- | --- | --- |
| **Akses Web** | Server lokal `.cmd` di Windows | **Web App Online (PWA)** di link publik + cache offline |
| **Desktop** | Browser lokal + popup PowerShell | **Sela Notch ("Jemuran Tugas")** native Rust/Tauri v2 (~10 MB), selalu nempel di tepi atas layar |
| **Mobile UI** | Tabel HTML datar | **iOS-inspired Liquid Glass** (`@sela/ui`, Light & Dark WCAG AA ≥ 4.5:1) |
| **Tangkap Tugas** | Form panjang wajib semua field | **Smart Indonesian Parser 1-baris**, **Inbox tanpa tanggal**, & **Share langsung dari WhatsApp** |
| **Eksekusi** | Centang selesai biasa | **Mode Sela** (slot 15/25/45m + checklist sub-tugas + Focus Timer) + **Radar Penumpukan 14 Hari** |
| **Alarm & Sync** | Kaku jam 09.00 WIB, lokal terisolasi | **Pengingat Adaptif** (progres ≥ 75% nada halus, jam kustom, Snooze 2j saat UI mati) + **Offline-First & Supabase Realtime Sync** |

### Slide 4 — Arsitektur Sistem & Tech Stack
- **Monorepo `pnpm`:** 1 kontrak sumber kebenaran (`@sela/contracts`) + 1 Design System Liquid Glass (`@sela/ui`) dipakai bersama oleh Web, Mobile/Android, dan Desktop.
- **Stack:**
  - **Web & Mobile UI:** React 19 + TypeScript + Vite 6 + Liquid Glass CSS + PWA Service Worker
  - **Desktop Native:** **Rust + Tauri v2** (window frameless transparan, always-on-top, hover watcher `180ms`, global shortcut `Ctrl+Shift+Space`, guard anti-close, auto-start Windows, System Tray, pemutar `.wav` native)
  - **Android Native:** Java Hybrid `WebView` v2 memuat bundle Web Liquid Glass + `AlarmManager` native (`window.SelaAndroidV2`) + Share Intent dari WhatsApp + Home Screen Countdown Widget
  - **Core, Sync & Export:** IndexedDB offline-first + Supabase (Auth Email/Password & OTP, PostgreSQL RLS, Storage 6 MiB, Realtime Sync) + `@sela/export` (`.ics` RFC 5545 & Backup JSON)

### Slide 5 — Alur Kerja Sistem End-to-End (Dari Tangkap Sampai Selesai)
1. **Tangkap (< 3 detik):** Mahasiswa di kelas cukup:
   - Ketik 1 baris: `"Makalah IMK besok 23:59 #IMK !tinggi ~45m"` → **Smart Indonesian Parser** (`@sela/core`) otomatis mengekstrak Judul, Mata Kuliah, Tanggal + Jam, Prioritas, dan Estimasi Menit.
   - Atau lempar foto papan tulis / rekam VN (maks 60 detik) langsung ke **Inbox** tanpa wajib isi tanggal.
   - Atau di HP Android, klik **Share / Bagikan** dari chat grup WhatsApp kelas → pilih **Sela Tugas** → otomatis masuk aplikasi!
2. **Simpan & Sinkron Otomatis (Guest-First + Realtime):**
   - Langsung tersimpan lokal di **IndexedDB** walau tanpa sinyal/login (*Guest Mode*).
   - Begitu login (Email + Password / Email OTP 6 digit), seluruh tugas lokal otomatis di-merge ke akun Supabase (*Guest-to-Account Merge*) dan langsung tersinkron **otomatis tanpa klik tombol sync** ke **Desktop Sela Notch** dan **Web Dashboard**.
3. **Pantau & Cicil (Mode Sela & Radar 14 Hari):**
   - **Radar 14 Hari** memperingatkan lebih awal (*Crash Warning*) bila ada hari dengan ≥ 3 tenggat menumpuk.
   - Di laptop, arahkan mouse ke tepi atas tengah (atau `Ctrl+Shift+Space`) → turun **"Jemuran Tugas"** sepanjang timeline Hari Ini → +7 Hari.
   - Klik **`▶ Sela`** (15 / 25 / 45 menit) → aplikasi memilihkan 1 sub-tugas paling kritis yang muat di waktu luang + jalankan Focus Timer.
4. **Pengingat Adaptif & Ekspor:**
   - `@sela/core` menghitung `ScheduledAlarm[]` dan mendorongnya ke Rust (Desktop) & `AlarmManager` (Android) — alarm tetap bunyi walau UI ditutup, lengkap dengan tombol **Snooze 2 Jam** / **Selesai**.
   - Tugas bisa diekspor ke Google/Apple Calendar (`.ics`) atau cadangan `.json` dari menu Setelan.

### Slide 6 — Demo Fitur 1: Desktop "Sela Notch — Jemuran Tugas" (Rust / Tauri v2)
- **Cara pakai untuk dijelaskan:**
  1. Jalankan `SelaTugas-v2.0.0-windows-notch.exe` (~10 MB) → otomatis menempel tipis di tengah atas layar & mendaftar Auto-Start Windows.
  2. Saat idle, tampil **Idle Pill** menampilkan tugas terdekat + hitung mundur (`1h 5j`).
  3. Arahkan kursor ke tepi atas tengah (tahan 180ms agar tidak gampang tersenggol tab browser) atau tekan **`Ctrl+Shift+Space`** → terbuka mulus **"Jemuran Tugas"** berisi timeline horizontal + kartu gantung + Quick-Add + tombol **`▶ Sela`**.
  4. Kebal dari `Alt+F4` (*anti-close guard*: hanya melipat kembali ke atas). Untuk keluar permanen (*Hard Quit*), klik ikon **System Tray** di pojok kanan bawah Windows → **`Keluar Sela Tugas`**.
- **Screenshot wajib di slide:**
  - `docs/qa/desktop/notch-idle.png`
  - `docs/qa/desktop/notch-expanded-jemuran.png`
  - `docs/qa/desktop/notch-mini-sela.png`

### Slide 7 — Demo Fitur 2: Web Dashboard Liquid Glass, Mode Sela & Radar 14 Hari
- **Cara pakai untuk dijelaskan:**
  1. Buka URL publik https://rahmatmaul.github.io/sela-tugas/ dari browser apa saja.
  2. Tekan **`Ctrl+K`** kapan saja untuk membuka Command Palette (tambah tugas 1 baris atau lompat tab tanpa mouse).
  3. Pilih slot **Ada sela 15m / 25m / 45m** di **Mode Sela** → langsung fokus mengerjakan 1 langkah dengan Pomodoro timer & checklist di sebelah kanan.
  4. Cek panel **Radar 14 Hari** untuk mendeteksi hari padat (≥ 3 tugas) dan klik tanggal untuk memfilter daftar tugas.
  5. Buka **Setelan** untuk atur jam alarm kustom, tema Light/Dark, login Email/OTP, serta **Ekspor Kalender (`.ics`) & Backup JSON**.
- **Screenshot wajib di slide:**
  - `docs/qa/ui/web-dashboard-1280-light-focus.png`
  - `docs/qa/ui/web-dashboard-1280-dark-timeline.png`
  - `docs/qa/ui/web-dashboard-1440-dark-settings.png`

### Slide 8 — Demo Fitur 3: Mobile Liquid Glass & Android Native (Share WA + Widget)
- **Cara pakai untuk dijelaskan:**
  1. Pasang `SelaTugas-v2.0.0-android.apk` di Android (atau buka Web PWA di browser HP).
  2. Navigasi satu tangan lewat **Floating Glass Bottom Dock** (`Fokus | Inbox | Timeline | Setelan`) + tombol `+` melayang.
  3. Tangkap tugas cepat di kelas lewat foto papan tulis, rekam VN (maks 60 detik), atau dikte suara ke **Inbox** (dengan *draft-dirty guard* agar catatan tidak hilang saat tertekan Back).
  4. Dari grup WhatsApp kelas, cukup **Share pesan/foto → Sela Tugas** untuk langsung masuk antrean tugas, dan pasang **Widget Sela Tugas** di Home Screen Android.
- **Screenshot wajib di slide:**
  - `docs/qa/ui/mobile-390-dark-focus.png`
  - `docs/qa/ui/mobile-390-dark-inbox.png`
  - `docs/qa/ui/mobile-375-light-timeline.png`
  - `docs/qa/ui/mobile-320-light-focus.png`

### Slide 9 — Manajemen Proyek & Kerja Paralel 4 Jalur (0 Merge Conflict)
- **Strategi Git Governance:**
  - `main` diamankan pada tag `v1.1.0` selama pengerjaan v2.0.
  - Seluruh pengembangan paralel v2.0 dilakukan di atas branch integrasi `v2/main` melalui **3 Milestone** (M0 Fondasi → M1 Paralel 4 Jalur → M2 Integrasi & Rilis).
  - **Kunci 0-Konflik:** Kontrak tipe (`@sela/contracts` + `MockSyncAdapter`) & Design System (`@sela/ui`) dikunci lebih dulu di M0, dan setiap anggota punya **folder eksklusif** di `AGENTS.md` sehingga seluruh PR M1 digabung tanpa satu pun *merge conflict*!

### Slide 10 — Rincian Kontribusi Setiap Anggota Tim (Bukti Audit Dosen)

| Anggota | Role & GitHub | Folder Eksklusif | Pull Request & Issue | Kontribusi Nyata |
| --- | --- | --- | --- | --- |
| **Maulana** | SPM, Architect & Desktop Lead (`@rahmatmaul`) | M0: `packages/contracts/`, `packages/ui/`, `.github/`, `AGENTS.md` · M1: `apps/desktop/` · M2: Integrasi & Rilis | PR `#22`, `#25`, `#26`, `#30`, `#31` · Issues `#10`, `#11`, `#12`, `#21`, `#19`, `#20` | Mengunci kontrak & Liquid Glass Design System anti-slop, membangun **Desktop Rust/Tauri v2 Sela Notch ("Jemuran Tugas")** + anti-close guard + auto-start + native alarm/tray, integrasi 4 jalur, CI/CD, & rilis `v2.0.0`. |
| **Robby** | Frontend & Mobile UI Lead (`@Maghrobby`) | `apps/web/`, `docs/qa/ui/` | PR `#29` · Issues `#13`, `#14`, `#15` | Membangun seluruh **Web App Online & Mobile Liquid Glass** (Floating Dock, Quick-Capture <3s, VN/Foto/Dikte, Draft Guard, Inbox, Command Palette `Ctrl+K`, Mode Sela UI, Radar 14 Hari, PWA, 10 unit test, & 8 screenshot QA lintas viewport). |
| **Noval** | Backend & Core Engine Lead (`@ramadhannouval5-dev`) | `packages/core/`, `supabase/` | PR `#27` · Issues `#16`, `#17` | Membangun **Migrasi SQL Supabase + RLS + Storage 6 MiB**, Offline-First IndexedDB Sync Engine + Guest-to-Account Merge, **Smart Indonesian Task Parser**, Mode Sela Recommender, & Adaptive Alarm Rules (**24 unit test deterministik lulus**). |
| **Rizki** | Android Native & Export Lead (`@muhamadrizki-m`) | `android/`, `packages/export/`, `docs/qa/android/`, `docs/qa/export/` | PR `#28` · Issues `#18`, `#23`, `#24` | Meng-upgrade **Android Hybrid Shell v2** (`window.SelaAndroidV2`, `AlarmManager` + Snooze 2j/Selesai, **Share-from-WhatsApp Intake**, **Home Screen Countdown Widget** + 4 JUnit test suite) serta paket **`@sela/export`** (`.ics` RFC 5545 & Backup JSON, **27 unit test lulus**). |

### Slide 11 — Bukti Pengujian & Kualitas (Verification Evidence)
- **Total Pengujian Otomatis Lulus 100%:**
  - `@sela/contracts`: **7/7 tests passed**
  - `@sela/ui`: **6/6 tests passed**
  - `@sela/core`: **24/24 tests passed**
  - `@sela/export`: **27/27 tests passed**
  - `@sela/desktop`: **6/6 frontend tests + 12 Rust unit tests passed** (`cargo test --lib` & `cargo build --release`)
  - `@sela/web`: **12/12 tests passed** (termasuk 2 E2E cross-track integration test)
  - Android Native: **JUnit tests + `lintDebug` + `assembleDebug` APK v2.0 passed**
  - Regresi v1 baseline: **10/10 tests passed**
- **0 TypeScript Error** di seluruh 6 paket workspace · **0 Merge Conflict** lintas 4 branch paralel!

### Slide 12 — Penutup & Tautan Demo Langsung
- QR Code / Link Web App Online: `https://rahmatmaul.github.io/sela-tugas/`
- Link GitHub Release `v2.0.0` (Windows `.exe` + Android `.apk`): `https://github.com/rahmatmaul/sela-tugas/releases/tag/v2.0.0`
- Link Repository & Audit Trail: `https://github.com/rahmatmaul/sela-tugas`

---

## 2. Daftar Lengkap 11 Screenshot HD Siap Masukkan ke PPT

Seluruh gambar tersimpan rapi di repository (bisa langsung di-download dari GitHub atau diambil dari folder lokal `docs/qa/`):

| No | Area | File Lokal | Deskripsi Singkat untuk Caption Slide |
| --- | --- | --- | --- |
| 1 | Desktop Notch | `docs/qa/desktop/notch-idle.png` | Mode Idle Pill di tepi atas layar laptop (hitung mundur tugas terdekat) |
| 2 | Desktop Notch | `docs/qa/desktop/notch-expanded-jemuran.png` | Mode Expanded **"Jemuran Tugas"** — timeline horizontal + kartu gantung + Quick-Add |
| 3 | Desktop Notch | `docs/qa/desktop/notch-mini-sela.png` | **Mini Mode Sela Timer** berjalan langsung di dalam notch |
| 4 | Web Desktop | `docs/qa/ui/web-dashboard-1280-light-focus.png` | Web Dashboard Light Mode (`1280px`) — Mode Sela Focus + Checklist + Radar 14 Hari |
| 5 | Web Desktop | `docs/qa/ui/web-dashboard-1280-dark-timeline.png` | Web Dashboard Dark Mode (`1280px`) — Timeline + Radar 14 Hari |
| 6 | Web Desktop | `docs/qa/ui/web-dashboard-1440-dark-settings.png` | Halaman Setelan Dark Mode (`1440px`) — Pengingat Adaptif, Tema & Autentikasi |
| 7 | Web Tablet | `docs/qa/ui/web-dashboard-780-light.png` | Tampilan Tablet responsif (`780px`, Light Mode) |
| 8 | Mobile Glass | `docs/qa/ui/mobile-390-dark-focus.png` | Mobile Liquid Glass Dark Mode (`390px`) — Mode Sela + Floating Dock + FAB `+` |
| 9 | Mobile Glass | `docs/qa/ui/mobile-390-dark-inbox.png` | Mobile Inbox Dark Mode (`390px`) — tumpukan cepat tanpa tanggal wajib |
| 10 | Mobile Glass | `docs/qa/ui/mobile-375-light-timeline.png` | Mobile Timeline & Radar 14 Hari Light Mode (`375px`) |
| 11 | Mobile Glass | `docs/qa/ui/mobile-320-light-focus.png` | Uji layar sempit `320px` Light Mode (0 overflow, target sentuh ≥ 44px) |
