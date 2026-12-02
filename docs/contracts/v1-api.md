# Kontrak UI, backend dan Android untuk versi 1.1

Baseline API awal: `971edb776af29992b539be1a1f57c374f9786ea0`. Baseline kerja terbaru: `6bd9078d41029c210c8b740401c0843d37841fa6`, yang hanya memperbarui Gradle Wrapper. Bentuk API tetap sama. Kontrak ini mendokumentasikan implementasi yang ada, bukan API baru.

## Transport

- Desktop: `api(path, method, payload)` mengirim HTTP ke `/api/` + path.
- Android: helper UI yang sama memanggil `window.SelaAndroid.request(id, path, method, JSON.stringify(payload ?? {}))`.
- Native membalas `window.SelaNativeReceive(id, { ok: true, data })` atau `{ ok: false, error: string }`. `id` menghubungkan reply dengan request.
- Error HTTP berbentuk `{ error: string }`, dengan status non-2xx. Helper UI melempar Error agar form dapat mempertahankan input.
- Jangan mengubah nama bridge, route, tipe field atau arti status pada dua branch fitur secara terpisah.

## Route yang dipakai UI

| Path | Metode | Input utama | Hasil yang dipakai |
| --- | --- | --- | --- |
| `tasks` | GET | Tidak ada | Array Task, tugas aktif terurut menurut due/created |
| `tasks` | POST | title, course, description, due, files, removeFiles | Task tersimpan |
| `tasks/{id}` | PATCH | Field yang berubah dan version saat ini | Task dengan version bertambah |
| `tasks/{id}` | DELETE | Tidak ada | `{ ok: true }` |
| `settings` | GET | Tidak ada | enabled, hour, platform, alarmBusy, lastError, today, notifications |
| `settings` | PATCH | `{ enabled: boolean }` | enabled tersimpan. UI membaca GET settings lagi |
| `alarms/preview` | POST | `{ stage: 1 atau 2 atau 3 }` | ok; status detail bisa berbeda menurut platform |
| `demo` | POST/DELETE | Tidak ada | POST menghasilkan array tugas. DELETE tidak harus menghasilkan array |
| `dictate` | POST | Objek kosong, khusus Android | `{ text: string }`, teks kosong untuk batal |

Desktop mempunyai route diagnostik tambahan. Itu bukan alasan UI mengasumsikan route diagnostik tersebut tersedia pada Android.

## Task dan lampiran

Task: `id: string`, `title: string`, `course: string`, `description: string`, `due: YYYY-MM-DD`, `done: boolean`, `demo: boolean`, `version: number`, `created: ISO timestamp`, `updated: ISO timestamp`, `files: SavedFile[]`.

SavedFile: `id`, `name`, `type`, `url`. Gunakan URL dari response untuk membaca foto/audio. Upload baru: `{ name, type, data }`, dengan data base64 tanpa awalan data URL. `removeFiles` berisi ID lampiran tersimpan, bukan nama file.

- Judul 1-140 karakter setelah trim. Mata kuliah maksimal 100, catatan maksimal 5000.
- Tanggal valid menurut kalender. Data tetap lokal per perangkat.
- Maksimal empat lampiran aktif, masing-masing 6 * 1024 * 1024 byte.
- Tipe foto: JPEG, PNG, WebP, GIF. Audio: WebM, OGG, WAV, MPEG, MP4.
- PATCH memakai `version` yang terakhir dibaca. Desktop mengembalikan konflik 409 bila versi berubah. Jangan menimpa perubahan lain secara diam-diam atau memalsukan version.

## Settings dan waktu

`enabled` adalah preferensi pengingat, `notifications` menunjukkan kemampuan/izin notifikasi. `today` adalah tanggal Asia/Jakarta yang menjadi acuan prioritas. `hour` saat ini string `09.00 WIB`. Field tambahan desktop seperti `analytics` boleh tidak tersedia pada Android.

`platform` Android adalah `android`. Desktop mengikuti platform Node. `alarmBusy` dipakai untuk ketersediaan pratinjau. `lastError` dapat null atau string.

UI tetap membaca kondisi izin dari response settings, termasuk sesudah toggle dan pratinjau. Status form tidak boleh hilang akibat refresh data berkala.

## Batas integrasi versi 1.1

Jam 09.00 Asia/Jakarta, H-3/H-2/H-1, delivery key `id/due/stage`, schema SQLite, empat lampiran dan batas VN 60 detik dipertahankan. Tidak menambah endpoint, autentikasi, sinkronisasi atau layanan AI berbayar. Usulan perubahan kontrak dicatat pada [issue koordinasi #1](https://github.com/rahmatmaul/sela-tugas/issues/1) sebelum kedua jalur diubah.
