# QA Android v2: WebView dan Alarm Bridge

## Verifikasi otomatis

Pada checkout fitur, perintah berikut lulus dengan Android SDK 35, Build Tools 35.0.0, dan JDK 17:

```sh
cd android
./gradlew testDebugUnitTest assembleDebug
```

`lintDebug` juga lulus. Unit test mencakup parsing dan validasi `ScheduledAlarm`, pemetaan nada ke aset WAV, deduplikasi alarm, serta drain antrean aksi notifikasi.

## Pemeriksaan perangkat

Belum dijalankan: tidak ada perangkat atau emulator Android yang terhubung saat QA ini dibuat (`adb devices -l` kosong). Jalankan checklist berikut sebelum rilis atau integrasi final:

- [ ] Instal APK debug dan buka aplikasi tanpa bundle web; fallback menjelaskan bahwa bundle v2 belum disertakan.
- [ ] Dengan bundle v2 tersedia, pastikan `file:///android_asset/web/index.html` terbuka dan bridge `window.SelaAndroidV2` tersedia.
- [ ] Kirim beberapa alarm, lalu kirim ulang alarm dengan ID yang sama; hanya satu jadwal per ID yang tersimpan.
- [ ] Pastikan nada `gentle`, `medium`, dan `urgent` memutar aset yang sesuai melalui preview dan notifikasi.
- [ ] Picu alarm; tombol **Snooze 2 Jam** menjadwalkan ulang dua jam kemudian dan aksi hanya muncul sekali dari `drainPendingActions()`.
- [ ] Picu alarm; tombol **Selesai** membatalkan alarm tugas lainnya dan mengantrekan `mark_done` satu kali.
- [ ] Restart perangkat dan ubah zona/waktu; alarm tersimpan dijadwalkan kembali.
- [ ] Uji notifikasi dengan izin notifikasi aktif dan nonaktif.

Simpan screenshot notifikasi, hasil aksi snooze/selesai, dan fallback/bundle ke lampiran QA perangkat ketika pengujian manual dilakukan.
