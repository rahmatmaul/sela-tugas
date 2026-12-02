# Sela Tugas: panduan agen pengembangan

## Konteks kerja

Baca issue yang ditugaskan, `CONTRIBUTING.md`, `docs/contracts/v1-api.md` dan rancangan/rencana versi 1.1 sebelum mengubah aplikasi. GitHub issue #1 adalah koordinasi pekerjaan terbaru. Dokumen presentasi November menjelaskan versi demo sebelumnya.

## Pemilik area versi 1.1

- Robby / Maghrobby: branch `feat/robby-v1.1-ui`, issue #2 dan #3, file `public/` dan bukti/checklist `qa/ui/`.
- Maulana / rahmatmaul: branch `feat/maulana-v1.1-reminders`, issue #4 dan #5, native Android, unit tests dan CI.
- Maulana mengoordinasikan perubahan file bersama, kontrak, rilis APK dan merge.

Gunakan branch pelaksana. Catat kebutuhan menyentuh file area lain pada issue sebelum memperluas scope. Jangan menjalankan pekerjaan partner secara terselubung atau mengubah identitas git menjadi identitas partner.

## Kontrak yang dipertahankan

Tetap gunakan stack yang ada, schema SQLite, payload/version tugas, bridge SelaAndroid/SelaNativeReceive, jam 09.00 Asia/Jakarta, tahap H-3/H-2/H-1, delivery key id/due/stage, empat lampiran maksimal 6 MiB per file dan VN maksimal 60 detik. Tidak menambah cloud sync, auth, framework UI atau layanan AI berbayar dalam versi 1.1.

## Verifikasi dan pelaporan

Jalankan pemeriksaan yang sesuai issue. Perubahan layout memerlukan pemeriksaan visual dan interaksi, bukan tes yang hanya menyalin CSS. Perubahan logika pengingat memerlukan kasus waktu deterministik. Rekaman dari mikrofon sintetis harus diberi keterangan. Catat perintah, hasil dan bagian yang belum diperiksa.

Jangan menambahkan secret, data asli atau signing key ke repo. Jangan menimpa APK distribusi pada branch fitur. Jangan menyatakan notifikasi/izin bekerja pada HP hanya karena assembleDebug atau unit test berhasil.

Sertakan diff, hasil verifikasi dan issue pada PR. Maulana menentukan merge. Jangan mengubah proteksi/akses repo atau melakukan force push sebagai bagian dari penyelesaian issue fitur.
