# Sela Tugas v2.0

**Asisten tangkap-cepat dan eksekusi tugas lintas perangkat untuk mahasiswa** — hadir di **Web App Online (PWA)**, **Desktop Windows Native Sela Notch ("Jemuran Tugas" berbasis Rust/Tauri v2)**, dan **Android Liquid Glass APK**.

- **Web App Online (Langsung Buka):** https://rahmatmaul.github.io/sela-tugas/
- **Unduh Desktop Windows `.exe` & Android `.apk`:** [GitHub Releases v2.0.0](https://github.com/rahmatmaul/sela-tugas/releases/tag/v2.0.0)
- **Master Roadmap, Timeline & Bukti Kerja Paralel:** [Issue #10](https://github.com/rahmatmaul/sela-tugas/issues/10)
- **Arsip Baseline Sebelumnya:** [Tag `v1.1.0`](https://github.com/rahmatmaul/sela-tugas/releases/tag/v1.1.0) *(demo lokal CRUD v1.1)*

---

## Transformasi v1.1 → v2.0

| Aspek | Sela Tugas v1.1 (Baseline Demo) | Sela Tugas v2.0 (Rombakan Penuh) |
| --- | --- | --- |
| **Akses Web** | Harus jalankan skrip lokal `.cmd` di Windows | **Web App Online + PWA** siap buka dari link publik & offline cache |
| **Pengalaman Desktop** | Halaman browser biasa + popup PowerShell | **Sela Notch ("Jemuran Tugas")** native Rust/Tauri v2 (~10 MB), selalu nyantol di tepi atas layar, hover `180ms` / `Ctrl+Shift+Space`, anti-close guard, auto-start & System Tray |
| **Tampilan Mobile** | Tabel HTML datar | **iOS-inspired Liquid Glass** (`@sela/ui`, Light & Dark WCAG AA ≥ 4.5:1), Floating Bottom Dock, Quick-Capture < 3 detik |
| **Tangkap Tugas** | Form wajib manual per field | **Smart Indonesian Parser** (`"Makalah IMK besok 23:59 #IMK !tinggi ~45m"`), **Inbox tanpa tanggal wajib**, **Share langsung dari WhatsApp** (Android) |
| **Eksekusi & Perencanaan** | Centang selesai biasa | **Mode Sela** (slot 15/25/45 menit + checklist sub-tugas + Focus Timer), **Radar Penumpukan 14 Hari** (Crash Warning ≥ 3 tugas/hari), **Ekspor Kalender `.ics` & Backup JSON** |
| **Pengingat & Sinkronisasi** | Jam 09.00 WIB kaku, data HP & Laptop terpisah | **Pengingat Adaptif** (jam kustom, jelang tenggat, nada halus saat progres ≥ 75%, Snooze 2 Jam / Selesai saat UI mati) + **Offline-First IndexedDB & Supabase Realtime Sync** (Guest-to-Account Merge) |

---

## Cuplikan Antarmuka v2.0

### 1. Desktop Sela Notch — "Jemuran Tugas" (Rust / Tauri v2)
![Sela Notch Idle Pill](docs/qa/desktop/notch-idle.png)
![Sela Notch Expanded Jemuran Tugas](docs/qa/desktop/notch-expanded-jemuran.png)
![Sela Notch Mini Mode Sela](docs/qa/desktop/notch-mini-sela.png)

### 2. Web Dashboard & Radar Penumpukan 14 Hari (Light & Dark Liquid Glass)
![Web Dashboard Light Focus](docs/qa/ui/web-dashboard-1280-light-focus.png)
![Web Dashboard Dark Timeline](docs/qa/ui/web-dashboard-1280-dark-timeline.png)

### 3. Mobile Liquid Glass (Android APK & PWA)
![Mobile Dark Focus](docs/qa/ui/mobile-390-dark-focus.png)

---

## Arsitektur Monorepo & Kontribusi Tim (4 Jalur Paralel · 0 Merge Conflict)

Seluruh pengembangan v2.0 dijalankan paralel di atas branch `v2/main` dengan kontrak terkunci di `@sela/contracts` & `@sela/ui`, sehingga seluruh PR dari 4 anggota tim digabung tanpa satu pun *merge conflict*:

| Anggota | GitHub | Tanggung Jawab & Paket | Issue Selesai |
| --- | --- | --- | --- |
| **Maulana (SPM)** | `@rahmatmaul` | Fondasi Monorepo, `@sela/contracts`, Liquid Glass `@sela/ui`, **Desktop Rust/Tauri v2 Sela Notch**, CI/CD, Integrasi 4 Jalur & Rilis | `#10`, `#11`, `#12`, `#21`, `#19`, `#20` |
| **Robby** | `@Maghrobby` | **Web App Online & Mobile Liquid Glass** (`apps/web`), Quick-Capture, Inbox, Command Palette `Ctrl+K`, Mode Sela UI, Radar 14 Hari & PWA | `#13`, `#14`, `#15` |
| **Noval** | `@ramadhannouval5-dev` | **Backend Supabase** (SQL Migrations, RLS, Storage) & **`@sela/core`** (Offline-First IndexedDB Sync, Guest Merge, Smart ID Parser, Mode Sela & Adaptive Alarm Rules) | `#16`, `#17` |
| **Rizki** | `@muhamadrizki-m` | **Android Native Shell v2** (`android`: `SelaAndroidV2`, `AlarmManager` + Snooze/Done, Share-from-WhatsApp, Home Screen Widget) & **`@sela/export`** (`.ics` RFC 5545 & Backup JSON) | `#18`, `#23`, `#24` |

---

## Menjalankan di Lokal (Pengembang)

Prasyarat: **Node.js ≥ 22.13**, **pnpm ≥ 9** (dan **Rust** untuk menjalankan desktop Tauri / **JDK 17** untuk Android).

```powershell
# 1. Install seluruh paket monorepo
pnpm install

# 2. Jalankan seluruh unit test, E2E integration test, dan typecheck (92+ tests)
pnpm test
pnpm typecheck
pnpm build

# 3. Jalankan Web App (http://127.0.0.1:4317)
pnpm --filter @sela/web dev

# 4. Jalankan Desktop Sela Notch UI (http://127.0.0.1:4318) atau native Tauri
pnpm --filter @sela/desktop dev
```

### Mengaktifkan Cloud Sync Realtime (Supabase)
1. Buat proyek Supabase gratis dan jalankan migrasi di [`supabase/migrations/`](supabase/migrations/) (panduan lengkap di [`supabase/README.md`](supabase/README.md)).
2. Salin `.env.example` menjadi `.env.local` (jangan commit ke Git!) lalu isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
3. Untuk GitHub Pages / Vercel, tambahkan dua variabel tersebut pada Repository Variables / Project Environment Variables. Tanpa variabel tersebut, aplikasi tetap berjalan penuh dalam mode lokal (*offline-first*).
