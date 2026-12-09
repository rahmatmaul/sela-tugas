# Sela Tugas v2.0 — Laporan QA Visual & Fungsional `@sela/web` (`#13`, `#14`, `#15`)

- **Pemilik Jalur:** Robby (`@Maghrobby`)
- **Branch:** `feat/v2-robby-web` (basis `v2/main`)
- **Cakupan:** Mobile Liquid Glass App (`#13`), Web Dashboard & Mode Sela Focus (`#14`), Radar Penumpukan 14 Hari & PWA Offline Polish (`#15`)
- **Kontrak M1:** Menggunakan `createMockSyncAdapter(MOCK_TASKS_V2)`, `createMockAuthAdapter()`, dan `createMockAlarmBridge()` dari `@sela/contracts` melalui `AppServicesContext`, serta primitif Liquid Glass dari `@sela/ui`. Tidak ada import langsung dari `@sela/core`.

---

## 1. Ringkasan Verifikasi Otomatis

| Perintah | Hasil | Catatan |
| --- | --- | --- |
| `pnpm --filter @sela/web typecheck` | **Lulus (0 error)** | `tsc --noEmit` strict |
| `pnpm --filter @sela/web test` | **Lulus (3 file, 10/10 test)** | `mobileFlow.test.tsx`, `dashboardFlow.test.tsx`, `radarAndPwa.test.tsx` |
| `pnpm --filter @sela/web build` | **Lulus** | Bundle Vite + `dist/manifest.webmanifest` + `dist/sw.js` + ikon PWA |
| `node apps/web/scripts/qa-capture.mjs` | **Lulus (8/8 viewport)** | 0 horizontal overflow, 0 kontrol sentuh `< 44×44 px` |

---

## 2. Audit Lintas Viewport (Light & Dark)

Seluruh pengukuran dijalankan dengan Chrome headless terhadap hasil build produksi (`apps/web/dist`) pada `deviceScaleFactor: 2`:

| Screenshot | Viewport | Tema | Layar | Horizontal Overflow | Kontrol `< 44px` | Status |
| --- | --- | --- | --- | --- | --- | --- |
| [mobile-320-light-focus.png](./mobile-320-light-focus.png) | `320 × 680` | Light | Mode Sela Mobile + Floating Dock | `0px` | `0` | Lulus |
| [mobile-375-light-timeline.png](./mobile-375-light-timeline.png) | `375 × 812` | Light | Timeline + Radar 14 Hari + Floating Dock | `0px` | `0` | Lulus |
| [mobile-390-dark-inbox.png](./mobile-390-dark-inbox.png) | `390 × 844` | Dark | Inbox + Atur Tenggat | `0px` | `0` | Lulus |
| [mobile-390-dark-focus.png](./mobile-390-dark-focus.png) | `390 × 844` | Dark | Mode Sela Mobile Dark | `0px` | `0` | Lulus |
| [web-dashboard-780-light.png](./web-dashboard-780-light.png) | `780 × 900` | Light | Tablet/Web Dashboard | `0px` | `0` | Lulus |
| [web-dashboard-1280-light-focus.png](./web-dashboard-1280-light-focus.png) | `1280 × 840` | Light | Web Dashboard + Mode Sela + Radar Kanan | `0px` | `0` | Lulus |
| [web-dashboard-1280-dark-timeline.png](./web-dashboard-1280-dark-timeline.png) | `1280 × 840` | Dark | Web Timeline + Radar Kanan | `0px` | `0` | Lulus |
| [web-dashboard-1440-dark-settings.png](./web-dashboard-1440-dark-settings.png) | `1440 × 900` | Dark | Pengaturan Adaptif & Autentikasi Guest/OTP | `0px` | `0` | Lulus |

---

## 3. Audit Kepatuhan `docs/DESIGN.md` (Liquid Glass Anti-Slop)

- **Permukaan Kaca & Fallback:** Memakai `.sela-glass` (`GlassCard`, `GlassSheet`, `FloatingDock`, `TouchButton`, `UrgencyBadge`, `ProgressBar`) dari `@sela/ui` dengan fallback `@supports not (backdrop-filter: blur(1px))`.
- **Kontras WCAG AA (`>= 4.5:1`):**
  - Light: `--ink-primary` (`#0f1c29`) & `--ink-secondary` (`#3b4f63`) di atas `--glass-surface` / `#f8fafc`.
  - Dark: `--ink-primary` (`#eef5fc`) & `--ink-secondary` (`#b7cadc`) di atas `--glass-surface` / `#131e2c`.
  - Angka timer, tanggal, jam, dan hitungan menggunakan `.sela-tabular` (`font-variant-numeric: tabular-nums`).
- **Anti-Slop:**
  - Tidak ada *gradient text*.
  - Tidak ada *eyebrow kicker* di atas heading utama.
  - Tidak ada *left accent stripe* pada kartu bersudut melengkung.
  - Seluruh ikon menggunakan SVG stroke `1.75px` (`apps/web/src/components/icons.tsx`), bukan emoji.
  - Tidak ada kartu bersarang (*nested cards*).
- **Aksesibilitas Keyboard & Gerak:**
  - `Ctrl+K` / `Cmd+K` membuka Command Palette, navigasi `ArrowUp`/`ArrowDown`/`Enter`, tutup dengan `Escape`.
  - Skip-link `"Lewati ke konten utama"` dan fokus ring `:focus-visible` aktif di seluruh kontrol.
  - `prefers-reduced-motion: reduce` dihormati via `@sela/ui/glass.css`.
  - Footer `QuickCaptureSheet` dan `TaskDetailSheet` dibuat `position: sticky` agar tombol **Simpan** tetap terjangkau saat keyboard mobile terbuka.

---

## 4. Verifikasi Fitur & PWA

- **Quick-Capture & Inbox (`#13`):** Simpan ke Inbox tanpa tanggal wajib, atur tenggat inline dari Inbox, CRUD penuh, checklist sub-tugas memperbarui `ProgressBar` secara otomatis, validasi batas maksimal `4` lampiran dan `<= 6 MiB`/file, perekam VN maks `60s` dengan status eksplisit, serta *draft-dirty guard* sebelum menutup sheet.
- **Web Dashboard & Mode Sela (`#14`):** Command Palette `Ctrl+K`, Mode Sela slot `15m / 25m / 45m` dengan Focus Timer (`Start/Pause/Reset/Selesai`), checklist & pratinjau lampiran berdampingan, pengaturan jam pengingat kustom + `beforeDueHours` + tema (`system | light | dark`) + pratinjau 3 nada (`gentle | medium | urgent`), serta indikator **Mode Tamu (Lokal)** + login Email/Password dan Email OTP 6 digit.
- **Radar 14 Hari & PWA (`#15`):** Grafik kepadatan 14 hari menyorot dan menampilkan *Crash Warning* untuk hari dengan `>= 3` tugas aktif, klik hari memfilter daftar tugas Timeline, empty state 14 hari rapi. Build menghasilkan `manifest.webmanifest` valid, ikon `192px`, `512px`, `maskable-512px`, `apple-touch-icon`, meta `theme-color` adaptif Light/Dark, dan `sw.js` untuk caching offline aset statis.
