# Hasil uji internal Windows, issue #37

**Tanggal pengujian** 15 Desember 2026 WIB  
**Build** SelaTugas-v2.0.0-windows-notch.exe, rilis v2.0.0, sumber `4f56b5d`  
**SHA-256** `00025609c40f4a234de3bb3b6c23c8fe7421a0a213fcea94f3dad7b0677f2f58`

| Tes | Hasil | Pengamatan |
| --- | --- | --- |
| TC-01 — Standalone | Lulus | Idle Pill tampil di tepi atas layar. WebView memuat `http://tauri.localhost/`. Port dev 4318 tidak memiliki listener. |
| TC-02 — Buka Jemuran Tugas | Lulus | `Ctrl+Shift+Space` membuka panel dengan Quick-Add dan area timeline. Skenario memilih jalur shortcut. |
| TC-03 — Quick-Add | Lulus | Input `Makalah IMK QA besok 23:59 #IMK !tinggi ~30m` menampilkan kartu Makalah IMK QA dengan matkul IMK dan tenggat 23.59 WIB. |
| TC-04 — Mini Mode Sela | Lulus | Tombol Sela menjalankan timer. Hitungan berkurang dan tetap terlihat saat panel dilipat. |
| TC-05 — Anti-close dan Hard Quit | Lulus | `Alt+F4` melipat panel dengan proses tetap berjalan. Maulana memilih **Keluar Sela Tugas** dari System Tray dan proses awal terverifikasi berhenti. |

Entri Windows Startup **Sela Tugas** aktif dan menunjuk ke build rilis yang sama dengan argumen `--minimized`. Setelah Hard Quit, perintah tersebut dijalankan ulang. Proses baru membuka Idle Pill melalui `http://tauri.localhost/` tanpa dev server. Pengujian memakai sesi Windows yang sama.

## Bukti

- [TC-01 — Idle Pill](./bukti-windows-01-idle.jpg)
- [TC-04 — Timer saat panel dilipat](./bukti-windows-04-timer.jpg)
- [TC-05 — Idle Pill setelah Alt+F4](./bukti-windows-05-alt-f4.jpg)
- [Workflow CI untuk build yang diuji](https://github.com/rahmatmaul/sela-tugas/actions/runs/49546565883)
