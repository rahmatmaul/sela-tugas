# Bukti uji ulang internal Sela Tugas

Uji ulang QA pada 16 Desember 2026 WIB. Pengujian browser menggunakan Chrome, profil terpisah, dan Mode Tamu pada web publik. Data di tangkapan layar adalah tugas contoh yang dibuat untuk uji. Kode yang diperiksa berasal dari commit `286ed46480dccffd3f64ef08c76916e1e3c39a0b`. [Web publik](https://rahmatmaul.github.io/sela-tugas/) · [CI commit uji](https://github.com/rahmatmaul/sela-tugas/actions/runs/49624252715) · [Hasil browser dan detail pengukuran](hasil-browser.json).

## Core dan penyimpanan lokal, Issue #32

Penanggung jawab Noval (`@ramadhannouval5-dev`). Hasil berikut berasal dari uji ulang QA. [Issue #32](https://github.com/rahmatmaul/sela-tugas/issues/32).

| Skenario | Hasil | Bukti |
| --- | --- | --- |
| TC-01. Parser bahasa Indonesia | Lulus. Input `Makalah IMK besok 23:59 #IMK !tinggi ~45m` menghasilkan judul Makalah IMK, mata kuliah IMK, tenggat 17 Desember 23.59, prioritas tinggi, dan estimasi 45 menit saat parser diuji dengan tanggal 16 Desember. | [Hasil parser dan data tersimpan](hasil-browser.json) · [Pratinjau Command Palette](32-parser-preview.png) |
| TC-02. Input minimal tanpa tanggal | Lulus. Catatan masuk Inbox dengan tanggal dan jam tenggat kosong. | [Inbox](32-inbox.png) |
| TC-03. Rekomendasi Mode Sela | Lulus. Dari sub-tugas berdurasi 15, 25, dan 45 menit, setiap slot memilih langkah yang sesuai pada tugas uji. | [Slot 15](32-slot-15.png) · [Slot 25](32-slot-25.png) · [Slot 45](32-slot-45.png) |
| TC-04. Persistensi offline | Lulus. Tugas ditambahkan dan judulnya diubah ketika browser offline. Judul baru serta tenggat tetap muncul setelah refresh saat offline. Catatan Inbox juga masih terlihat. | [Sebelum refresh](32-offline-sebelum-refresh.png) · [Setelah refresh](32-offline-setelah-refresh.png) |
| TC-05. Unit test core | Lulus. `pnpm --filter @sela/core test` lulus 24 dari 24 tes di lima file, termasuk parser, Mode Sela, alarm adaptif, penyimpanan, dan penggabungan data tamu. | [CI commit uji](https://github.com/rahmatmaul/sela-tugas/actions/runs/49624252715) |

Temuan integrasi Web. Ketika input TC-01 disimpan lewat Command Palette, IndexedDB mencatat estimasi 25 menit, padahal parser menghasilkan 45 menit. Judul, mata kuliah, prioritas, tanggal, dan jam tersimpan sesuai hasil parser. [Perbandingan keluaran parser dan data tersimpan](hasil-browser.json).

## Konsistensi UI dan rekap, Issue #35

Penanggung jawab Aurel (`@kanindaaurel04-ops`). Pemeriksaan mengikuti sistem desain Liquid Glass di repo. [Issue #35](https://github.com/rahmatmaul/sela-tugas/issues/35) · [Bukti Light dan Dark dari Aurel](https://github.com/rahmatmaul/sela-tugas/issues/40) · [Sistem desain](../../DESIGN.md).

| Skenario | Hasil | Bukti |
| --- | --- | --- |
| TC-01. Desktop dan mobile | Lulus. Pada 1280 × 840 dan 390 × 844, Fokus, Inbox, Timeline, dan Setelan memiliki overflow horizontal 0 px. Tombol navigasi tidak bertumpuk dan judul halaman tidak terpotong. | [Desktop 1280](35-desktop-1280-light.png) · [Mobile 390](35-mobile-390-dark.png) |
| TC-02. Tema terang dan gelap | Lulus. Penggantian tema dari Setelan diterapkan. Kontras warna teks utama terhadap warna dasar dan permukaan solid yang diperiksa berada di rentang 15,28–17,36 banding 1. | [Terang](35-desktop-1280-light.png) · [Gelap](35-mobile-390-dark.png) · [Nilai warna](hasil-browser.json) |
| TC-03. State kosong | Lulus. Setelah catatan terakhir dipindahkan dari Inbox ke Timeline, Inbox menampilkan pesan keadaan kosong dan tombol Tangkap cepat. | [State kosong](35-mobile-390-empty.png) |
| TC-04. Validasi | Lulus. Form tambah tugas memberi panduan jika tenggat kosong. Form detail menampilkan “Nama tugas wajib diisi.” ketika judul dikosongkan. | [Validasi tenggat](35-mobile-390-error.png) · [Validasi judul](35-mobile-390-judul-kosong.png) |
| TC-05. Rekap dan bukti seluruh tim | Menunggu. Rekap tersedia di bawah ini. Bukti pengujian APK di HP fisik dari Rizki masih belum tercatat di GitHub. | [Issue Android #33](https://github.com/rahmatmaul/sela-tugas/issues/33) |

Sebanyak 12 dari 12 tes otomatis Web lulus. Viewport mobile diuji di Chrome dengan emulasi ukuran HP.

## Rekap bukti yang tersedia

| Penanggung jawab | Bagian | Bukti dan status |
| --- | --- | --- |
| Noval | Core, parser, dan mode offline | [Hasil uji ulang #32](#core-dan-penyimpanan-lokal-issue-32) |
| Rizki | APK Android di perangkat fisik | Menunggu hasil dan tangkapan layar. [#33](https://github.com/rahmatmaul/sela-tugas/issues/33) |
| Robby | Alur web | Lima skenario lulus dengan tangkapan layar. [Hasil #34](https://github.com/rahmatmaul/sela-tugas/issues/34#issuecomment-7739059420) |
| Aurel | UI dan rekap | Bukti tema dari Aurel dan empat skenario UI lulus pada uji ulang. Rekap bukti seluruh tim menunggu hasil Android. [#40](https://github.com/rahmatmaul/sela-tugas/issues/40) |
| Maulana | Desktop Windows | Lima skenario lulus dengan tangkapan layar. [Hasil #37](https://github.com/rahmatmaul/sela-tugas/issues/37#issuecomment-7738866234) |
| Kajes | Dokumentasi | Issue masih terbuka dengan assignee sementara. [#39](https://github.com/rahmatmaul/sela-tugas/issues/39) |
