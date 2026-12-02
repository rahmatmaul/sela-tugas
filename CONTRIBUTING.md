# Cara kolaborasi Sela Tugas

Koordinasi versi 1.1: [issue #1](https://github.com/rahmatmaul/sela-tugas/issues/1). [Rancangan](docs/superpowers/specs/2026-12-02-v1.1-collaboration-design.md), [rencana implementasi](docs/superpowers/plans/2026-12-02-v1.1-parallel-work.md) dan [kontrak](docs/contracts/v1-api.md).

## Siapa mengerjakan apa

| Pelaksana | Branch | Issue | Area |
| --- | --- | --- | --- |
| Robby / Maghrobby | `feat/robby-v1.1-ui` | #2 dan #3 | `public/`, `qa/ui/` |
| Maulana / rahmatmaul | `feat/maulana-v1.1-reminders` | #4 dan #5 | Native Android, unit tests, CI, QA |
| Maulana sebagai integrator | Branch rilis dibuat setelah integrasi | #6 | Build gabungan, APK dan catatan rilis |

Kedua branch fitur telah disiapkan dari baseline yang sama. Kerjakan issue dalam jalur sendiri secara berurutan. Jangan mengubah file milik partner tanpa mencatat kebutuhan perubahan dan koordinasi pada issue terkait.

## Mulai dari clone baru

```sh
git clone https://github.com/rahmatmaul/sela-tugas.git
cd sela-tugas
git fetch origin
```

Robby:

```sh
git switch --track origin/feat/robby-v1.1-ui
```

Maulana:

```sh
git switch --track origin/feat/maulana-v1.1-reminders
```

Jika branch lokal sudah ada, gunakan `git switch nama-branch` dan periksa perubahan lokal sebelum menyinkronkan. Jangan mengulang `--track` untuk branch yang sudah ada. Setelah PR rencana digabung, `git fetch origin` lalu `git merge origin/main` pada branch milik sendiri agar panduan terbaru ikut tersedia.

## Akun dan commit

Periksa `git config user.name` dan `git config user.email`. Pakai identitas sendiri dan email yang terhubung ke akun GitHub sendiri atau alamat noreply yang disediakan akun tersebut. Codex/Antigravity mengerjakan source di checkout pelaksana. Commit pekerjaan Robby harus dibuat melalui identitas Robby, bukan menyalin identitas Maulana.

Status collaborator memberi akses. Grafik contributor berasal dari riwayat kontribusi yang memenuhi ketentuan GitHub dan dapat membutuhkan waktu untuk diperbarui.

## Pemeriksaan yang relevan

- Node 24: dari root, jalankan `npm test`.
- Android: Java 17, SDK 35 dan Build Tools 35.0.0. Windows: dari `android`, jalankan `.\gradlew.bat testDebugUnitTest lintDebug assembleDebug`. Linux/macOS: `sh gradlew testDebugUnitTest lintDebug assembleDebug`.
- Layout UI: periksa 320, 375, 780 dan 1280 px, judul/nama file panjang, empat lampiran dan keyboard HP.
- Perilaku form/VN: cek draft bersih/kotor, batal/buang, save berhasil/gagal dan callback rekaman lama.
- Uji HP: isi [checklist perangkat](docs/qa/v1.1-device-checklist.md). Tes unit atau build tidak membuktikan suara terdengar di HP.

Jangan menaruh `.env.local`, data tugas asli, database, `local.properties` atau signing key di commit. Build lokal tanpa PostHog diperbolehkan. Bukti memakai data demo.

## Commit, push dan PR

Gunakan perubahan kecil dengan pesan yang menyebut issue, misalnya `fix(ui): preserve unsaved notes (#3)`. Tinjau `git diff` dan gunakan `git add` pada file yang memang dikerjakan, lalu commit dan push branch sendiri.

PR menargetkan `main`. Cantumkan masalah, perilaku hasil perubahan, issue, cara verifikasi dan bukti. PR Robby dapat menutup #2 dan #3. PR Maulana dapat menutup #4 dan #5. Jangan menutup issue hanya karena branch dibuat.

Maulana meninjau PR Robby. Robby dapat meninjau PR Maulana. Maulana mengambil keputusan merge. Main belum memiliki proteksi otomatis pada saat rencana dibuat, sehingga aturan ini perlu dijalankan oleh kedua pelaksana.

## Menggabungkan hasil

1. Tinjau dan merge PR dokumentasi rencana jika sesuai.
2. Kedua orang bekerja pada branch fitur masing-masing dan membuka PR setelah ada commit yang layak ditinjau. Draft PR boleh untuk pekerjaan yang belum siap.
3. Setelah satu PR fitur digabung, pemilik PR yang lain menjalankan `git fetch origin` lalu `git merge origin/main` pada branch fitur sendiri. Selesaikan konflik pada branch itu dan jalankan cek kembali.
4. Maulana meninjau dan merge PR kedua sesudah pemeriksaan gabungan.
5. Kerjakan #6 pada source gabungan. Catat SHA dan bangun APK dari source tersebut. Perubahan UI belum masuk APK lama pada folder downloads sebelum rebuild.

Jangan memakai `git push --force` ke main atau menyalin folder kerja partner di atas checkout sendiri. Jika perubahan perlu dibatalkan setelah merge, buat PR revert yang dapat ditinjau.

[Referensi pull request GitHub](https://docs.github.com/en/pull-requests/reference/pull-requests).
