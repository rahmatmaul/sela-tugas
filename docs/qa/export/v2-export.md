# QA `@sela/export`

## Cakupan

- Ekspor tugas aktif bertenggat ke iCalendar RFC 5545 dengan waktu sumber WIB, escaping teks, alarm H-1, dan line folding berbasis oktet UTF-8.
- Ekspor serta impor backup JSON schema v2 dengan validasi Zod dari `@sela/contracts`.
- Impor melewatkan item tugas yang tidak valid dan melaporkan `skippedCount`; struktur backup, versi, waktu ekspor, dan pengaturan yang rusak ditolak dengan pesan bahasa Indonesia.

## Verifikasi

Perintah verifikasi langsung yang digunakan dari root checkout Windows:

```sh
packages/export/node_modules/.bin/vitest run packages/export/test/export.test.ts
packages/export/node_modules/.bin/tsc --noEmit -p packages/export/tsconfig.json
```

Hasil pada checkout fitur: **27/27 unit test lulus** dan **typecheck lulus**. Binary `.cmd` yang dipasang pnpm digunakan pada Windows.

Dependency test lokal dipasang dengan `pnpm install --lockfile=false --trust-lockfile --ignore-scripts`. Perintah pnpm standar untuk menjalankan skrip lebih dulu ditolak saat pnpm mencoba memasang workspace: tiga paket pada lockfile baseline baru dirilis dan masih berada dalam jendela minimum umur rilis pnpm. Lockfile root tidak diubah karena batas file issue hanya mengizinkan `packages/export/**` dan `docs/qa/export/**`.

**Catatan integrasi:** `pnpm-lock.yaml` belum memiliki importer dev dependency `@sela/export`. Workflow repo menggunakan `pnpm install --frozen-lockfile`, sehingga lockfile perlu diperbarui oleh pemilik root/integrasi sebelum CI cabang ini dapat memasang paket secara bersih.
