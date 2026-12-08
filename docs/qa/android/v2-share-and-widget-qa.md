# QA Android v2: Share dan Widget

## Verifikasi otomatis

Pada checkout fitur, hasil verifikasi:

```sh
cd android
./gradlew testDebugUnitTest assembleDebug lintDebug
```

Semua perintah lulus. Unit test mencakup normalisasi teks multiline, batas ukuran gambar 6 MiB, struktur payload, konsumsi payload satu kali, dan validasi ringkasan widget.

## Pemeriksaan perangkat

Belum dijalankan: tidak ada perangkat atau emulator Android yang terhubung saat QA ini dibuat (`adb devices -l` kosong). Jalankan checklist berikut sebelum rilis atau integrasi final:

- [ ] Dari WhatsApp, bagikan teks biasa ke Sela Tugas; teks multiline dipertahankan dan line ending dinormalisasi.
- [ ] Bagikan gambar di bawah 6 MiB; pastikan nama dan MIME type ikut terbaca serta payload dapat dikonsumsi sekali.
- [ ] Bagikan gambar lebih besar dari 6 MiB; pastikan gambar ditolak dengan pesan yang jelas tanpa membaca seluruh file ke memori.
- [ ] Uji penyedia konten yang tidak melaporkan ukuran file; batas tetap ditegakkan saat stream dibaca.
- [ ] Tambahkan widget ukuran 4×1 dan 4×2; pastikan masing-masing memakai tampilan ringkas dan luas.
- [ ] Periksa judul tugas, mata kuliah, hitung mundur, progres, jumlah tugas aktif, serta keadaan kosong.
- [ ] Ketuk widget dan pastikan aplikasi terbuka.
- [ ] Simpan screenshot widget 4×1, widget 4×2, keadaan kosong, dan sheet berbagi sebagai bukti QA perangkat.
