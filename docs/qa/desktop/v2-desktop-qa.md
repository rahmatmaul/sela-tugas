# Sela Tugas v2.0 — Desktop Sela Notch QA Report (`#12`, `#21`)

- **Pemilik Jalur:** Maulana (`@rahmatmaul`)
- **Branch:** `feat/v2-maulana-notch`
- **Target OS v2.0:** Windows 10/11 (Tauri v2 Rust + React 19 + TypeScript)

## 1. Bukti Visual (Rendered Chrome Headless 2× DPI)

| State | Screenshot | Hasil Inspeksi |
| --- | --- | --- |
| **Idle Pill** (`240 × 32 px`) | [notch-idle.png](./notch-idle.png) | Pill obsidian matte menempel presisi di tepi atas tengah, indikator titik urgensi, judul tugas terdekat terpotong rapi (`ellipsis`), hitung mundur tabular (`1h 5j`). |
| **Expanded — "Jemuran Tugas"** (`740 × 290 px`) | [notch-expanded-jemuran.png](./notch-expanded-jemuran.png) | Header Quick-Add + tombol `Web ↗` + lipat notch; garis timeline horizontal (*tali jemuran*) dengan titik hari berwarna (`Besok`, `Kam 10 Des`, `Jum 11 Des`), tali gantung vertikal ke 3 kartu tugas simetris, progress bar (`33%`, `75%`, `0%`), tombol `▶ Sela` & `✓`. |
| **Mini Mode Sela Timer** | [notch-mini-sela.png](./notch-mini-sela.png) | Fokus pada sub-tugas aktif (`Tulis analisis 5 prinsip evaluasi`), timer tabular `25:00`, kontrol `Jeda`, `+5m`, `Selesai`, `Tutup`; timer tetap tampil saat notch dilipat ke Idle Pill. |

## 2. Verifikasi Otomatis

### Frontend (`@sela/desktop`)
- `pnpm --filter @sela/desktop test` → **5/5 lulus** (`test/notchTimeline.test.tsx`):
  1. Render Idle Pill tugas terdekat & expand kronologis (lewatkan `inbox` & `done`).
  2. Tambah tugas instan via `NotchQuickAdd` langsung muncul di slot `Hari Ini`.
  3. Mulai `▶ Sela` mengaktifkan `MiniSelaTimer` (`25:00` → `+5m` = `30:00`) dan tetap terlihat di Idle Pill.
  4. Centang `✓` menyelesaikan tugas langsung dari kartu gantung.
  5. Empty state tenang (*"Sela lu lapang minggu ini."*) saat tidak ada tugas 7 hari ke depan.
- `pnpm --filter @sela/desktop typecheck` → **0 error**.
- `pnpm --filter @sela/desktop build` → **sukses** (`dist/`).

### Rust Backend (`apps/desktop/src-tauri`)
- `notch_window.rs`: 3 unit test kalkulasi posisi top-center pada `1366×768` (100% DPI), `1920×1080` (125% DPI), dan `2560×1440` (150% DPI + monitor sekunder).
- `hover_watcher.rs`: 3 unit test debounce anti-senggol `180ms`, auto-collapse `350ms`, dan `input_lock` saat mengetik di Quick-Add.
- `alarm_scheduler.rs`: 3 unit test anti-double-fire persisten lintas reload, snooze lokal +2 jam + cancel tugas, dan mapping 3 nada `.wav`.
- `pending_actions.rs`: 1 unit test persistensi, deduplikasi, dan atomic `drain()`.
- Diverifikasi penuh lewat GitHub Actions job `desktop-rust-checks` (`windows-latest`: `cargo test --lib && cargo check`).

## 3. Catatan Uji Perangkat Lokal
- Di mesin lokal ini, akses `crates.io` via `schannel` terkena error rantai sertifikat OS (`SEC_E_UNTRUSTED_ROOT`), sehingga verifikasi kompilasi penuh & `cargo test` dieksekusi pada runner resmi `windows-latest` di GitHub Actions CI sebelum PR di-merge ke `v2/main`.
