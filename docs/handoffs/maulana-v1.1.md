# Mulai kerja Maulana

Akun: `rahmatmaul`. Branch sudah dibuat: `feat/maulana-v1.1-reminders`.

- [Issue #4: keputusan jadwal deterministik](https://github.com/rahmatmaul/sela-tugas/issues/4).
- [Issue #5: CI dan bukti perangkat](https://github.com/rahmatmaul/sela-tugas/issues/5).
- [Issue #6: integrasi dan APK](https://github.com/rahmatmaul/sela-tugas/issues/6), setelah dua PR fitur siap.

Mulai dari pemeriksaan kompatibilitas wrapper pada #5: commit Robby 6bd9078 mengubah wrapper menjadi 9.7.1, sementara build demo memakai 8.11.1 bersama AGP 8.9.2/JDK 17. Perubahan Robby dipertahankan pada baseline baru. Catat hasil pemeriksaan dan koordinasikan perbaikan jika diperlukan melalui PR, bukan menimpa main. Native Android dan CI dapat dikembangkan berurutan dalam branch Maulana sambil Robby mengerjakan UI.

## Prompt untuk Codex milik Maulana

```text
Saya Maulana, akun GitHub rahmatmaul, melanjutkan Sela Tugas bersama Robby.
Repository: https://github.com/rahmatmaul/sela-tugas
Branch: feat/maulana-v1.1-reminders
Kerjakan issue #4 dan #5 sesuai rancangan versi 1.1 dan kontrak yang tetap.
Baca AGENTS.md, CONTRIBUTING.md, docs/contracts/v1-api.md dan rencana.
Robby/Maghrobby mengerjakan public/ pada branch sendiri. Area saya native
Android, unit tests, CI serta bukti QA. Jangan mengerjakan bagian Robby.
Uji cutoff, catch-up dan klaim dengan waktu deterministik. Pisahkan hasil
tes unit/build dari uji suara/notifikasi pada perangkat nyata.
Pakai MCP GitHub untuk issue dan PR jika tersedia. Catat source serta
hasil pemeriksaan dan buka PR menuju main. Jangan melakukan merge otomatis.
Pembaruan APK distribusi dan versi dilakukan sesudah kedua PR terintegrasi.
```

## Saat dua PR siap

Tinjau perubahan Robby dan catatan verifikasinya. Rekomendasi urutan ada di [CONTRIBUTING](../../CONTRIBUTING.md). Sebelum merge PR berikutnya, perbarui branch terhadap `origin/main` terbaru, selesaikan konflik di branch dan jalankan pemeriksaan gabungan. Tidak perlu memakai `develop` untuk update kecil ini.

Hanya Maulana memperbarui APK distribusi dari source gabungan. Periksa signing key yang pernah dipakai sebelum menjanjikan update tanpa kehilangan data. Hasil yang belum diperiksa tetap ditandai belum diuji di checklist.
