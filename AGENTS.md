# Sela Tugas v2.0 — Panduan Agen Pengembangan (AI-Ready)

Dokumen ini adalah aturan baku untuk seluruh pengembang dan AI coding agent yang mengerjakan **Sela Tugas v2.0** pada branch `v2/main`.

## 1. Sumber Kebenaran Wajib Baca

Sebelum menulis kode pada issue mana pun, baca berurutan:
1. Issue GitHub yang ditugaskan (`#10` adalah Master Roadmap & Timeline).
2. `docs/specs/v2.0-sela-tugas-design.md` (arsitektur & keputusan desain).
3. `docs/DESIGN.md` (aturan visual Liquid Glass anti-slop).
4. `packages/contracts/src/` (kontrak tipe data, Zod schema, `SyncAdapter`, `AuthAdapter`, `NativeAlarmBridge`).

## 2. Matriks Kepemilikan Folder (Aturan Keras 0-Konflik)

| Pemilik | GitHub | Branch Fitur | Folder Eksklusif (BOLEH) | Folder Terlarang (DILARANG) |
| --- | --- | --- | --- | --- |
| **Maulana (SPM)** | `@rahmatmaul` | `feat/v2-foundation`, `feat/v2-maulana-notch` | M0: root, `packages/contracts/**`, `packages/ui/**`, `docs/specs/**`, `.github/**` · M1: `apps/desktop/**`, `docs/qa/desktop/**` | Di M1 tidak menyentuh `apps/web/**`, `packages/core/**`, `packages/export/**`, `supabase/**`, `android/**` |
| **Robby** | `@Maghrobby` | `feat/v2-robby-web` | `apps/web/**`, `docs/qa/ui/**` | `packages/contracts/**`, `packages/ui/**`, `packages/core/**`, `packages/export/**`, `apps/desktop/**`, `supabase/**`, `android/**` |
| **Noval** | `@ramadhannouval5-dev` | `feat/v2-noval-core` | `packages/core/**`, `supabase/**`, `docs/qa/core/**` | `packages/contracts/**`, `packages/ui/**`, `packages/export/**`, `apps/web/**`, `apps/desktop/**`, `android/**` |
| **Rizki** | `@muhamadrizki-m` | `feat/v2-rizki-android`, `feat/v2-rizki-export` | `android/**`, `packages/export/**`, `docs/qa/android/**`, `docs/qa/export/**` | `packages/contracts/**`, `packages/ui/**`, `packages/core/**`, `apps/web/**`, `apps/desktop/**`, `supabase/**` |

- **JANGAN menyentuh branch `main`!** Seluruh branch fitur dibuat dari `v2/main` dan PR ditargetkan ke `v2/main`.
- **DILARANG mengedit folder jalur partner** atau mengubah `@sela/contracts` / `@sela/ui` dari branch M1 tanpa kesepakatan SPM di Issue `#10`.
- Selama M1, `apps/web` (Robby) dan `apps/desktop` (Maulana) wajib mengonsumsi `createMockSyncAdapter(MOCK_TASKS_V2)` dan `createMockAuthAdapter()` dari `@sela/contracts` — dilarang meng-import langsung dari `@sela/core` sebelum Phase 2 (`#19`).

## 3. Kontrak Produk yang Dipertahankan

- **Batas data:** Judul `1..140` karakter (auto `"Catatan cepat"` saat `status === 'inbox'`), mata kuliah maks `100`, catatan maks `5000`, maks `4` lampiran (`<= 6 MiB`/file), VN maks `60` detik.
- **Guest-First + Email/Password & OTP:** Aplikasi wajib bisa dipakai tanpa login (IndexedDB lokal) lalu me-merge tugas lokal saat login.
- **Single Source of Truth Alarm:** `packages/core` menghitung `ScheduledAlarm[]` lalu mengirimkannya via `NativeAlarmBridge` ke Desktop Rust dan Android Java.
- **Desktop Notch:** Fokus Windows 10/11, global shortcut **`Ctrl+Shift+Space`**, debounce hover `180ms`.
- **Visual Liquid Glass Anti-Slop:** Kontras teks utama minimal WCAG AA (`>= 4.5:1`), target sentuh mobile `>= 44×44 CSS px`, hormati `prefers-reduced-motion`, dilarang memakai gradient text, eyebrow kicker di atas heading, atau emoji sebagai pengganti ikon UI.

## 4. Verifikasi & Aturan PR

- Jalankan test & typecheck paket masing-masing (`pnpm --filter <pkg> test && pnpm --filter <pkg> typecheck`, `cargo test` untuk Rust, `./gradlew testDebugUnitTest` untuk Android) sebelum membuka PR.
- Perubahan UI wajib menyertakan screenshot QA pada viewport target di `docs/qa/`.
- Jangan meng-commit secret, `.env.local`, API key Supabase production, atau signing key.
- Setiap PR mencantumkan `Refs #10` dan `Closes #<nomor-issue>`. Maulana (`@rahmatmaul`) menentukan merge ke `v2/main` dan rilis ke `main`.
