# Mulai kerja Robby

Akun: `Maghrobby`. Branch sudah dibuat: `feat/robby-v1.1-ui`.

1. Baca [issue #2: UI HP](https://github.com/rahmatmaul/sela-tugas/issues/2).
2. Kerjakan [issue #3: draft dan VN](https://github.com/rahmatmaul/sela-tugas/issues/3) pada branch yang sama setelah layout stabil.
3. Ikuti [CONTRIBUTING](../../CONTRIBUTING.md) dan [kontrak](../contracts/v1-api.md).
4. Lampirkan bukti UI dan buka PR menuju `main`. Maulana meninjau dan merge.

## Prompt untuk Codex atau Antigravity milik Robby

```text
Saya Robby, akun GitHub Maghrobby, mengerjakan Sela Tugas.
Repository: https://github.com/rahmatmaul/sela-tugas
Branch: feat/robby-v1.1-ui
Mulai dari issue #2, kemudian #3.
Baca issue, AGENTS.md, CONTRIBUTING.md, docs/contracts/v1-api.md,
dan rancangan serta rencana versi 1.1. Jika dokumen belum ada di checkout
main, baca dari branch docs/v1.1-parallel-plan atau PR rencananya.
Area saya public/ dan qa/ui/. Maulana mengerjakan Android serta CI.
Jaga kontrak dan fitur yang ada, gunakan identitas git saya sendiri,
periksa tampilan/interaksi yang disebut issue dan lampirkan bukti nyata.
Selesaikan perubahan pada branch saya, lalu buka PR ke main.
Jangan mengubah akses/proteksi repo, menyentuh file partner tanpa koordinasi,
memaksa push ke main, atau merge PR secara otomatis.
Jika GitHub MCP tersedia, pakai untuk membaca issue dan menghubungkan PR.
Jika tidak tersedia, gunakan git dan halaman GitHub yang saya akses.
```

## Bentuk PR

Judul contoh: `feat(ui): perbaiki pencatatan mobile dan draft v1.1`.
Isi PR: `Closes #2`, `Closes #3`, langkah uji, screenshot, kondisi mikrofon dan bagian yang belum diuji. Catatan mikrofon sintetis harus dipisahkan dari hasil ucapan/VN pada HP nyata.

Sesudah PR Maulana masuk, fetch lalu merge `origin/main` ke branch sendiri dan periksa ulang UI pada source gabungan. Jangan menimpa APK lama; Maulana membangun ulang setelah kedua jalur masuk.
