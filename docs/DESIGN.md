# Sela Tugas v2.0 — Liquid Glass Design System (`@sela/ui`)

Panduan visual resmi untuk menjaga seluruh layar **Web App**, **Mobile Liquid Glass (Android/PWA)**, dan **Desktop Sela Notch** tetap tajam, tenang, dan bebas *AI slop*.

## Prinsip Inti

1. **Kaca yang Terkontrol, Bukan Blur Asal-asalan:**
   - Permukaan kaca memakai `backdrop-filter: blur(20px) saturate(165%)` dengan latar translucent terkalibrasi dan border specular `1px` (`--glass-border`).
   - Sediakan fallback latar solid via `@supports not (backdrop-filter: blur(1px))`.
2. **Keterbacaan Nomor Satu (WCAG AA):**
   - Teks utama (`--ink-primary`) minimal kontras `4.5:1` pada Light dan Dark mode.
   - Teks sekunder (`--ink-secondary`) diberi tint dari warna latar permukaan — bukan abu-abu mati.
   - Angka tenggat, jam, dan timer wajib menggunakan `font-variant-numeric: tabular-nums`.
3. **Ergonomi Satu Tangan & Aksesibilitas:**
   - Semua kontrol interaktif mobile minimal `44 × 44 CSS px` (`--touch-target: 44px`).
   - Fokus keyboard (`:focus-visible`) jelas dengan ring `--accent-ring`.
   - Hormati `@media (prefers-reduced-motion: reduce)`.
4. **Larangan Keras (Anti-Slop):**
   - Dilarang memakai teks gradasi (*gradient text*).
   - Dilarang menaruh label kicker/eyebrow kecil di atas heading utama.
   - Dilarang menaruh garis warna satu sisi (*left accent stripe*) pada kartu bersudut melengkung.
   - Dilarang memakai emoji Unicode sebagai sistem ikon — gunakan ikon SVG dengan ketebalan stroke konsisten (`1.75px`).
   - Dilarang menumpuk kartu di dalam kartu (*nested cards*).

## Komponen Terkunci di `@sela/ui`

- `GlassCard` — permukaan kaca utama (`elevated | subtle | interactive`)
- `GlassSheet` — *bottom sheet* mobile / dialog desktop dengan focus restore & tombol `Escape`
- `FloatingDock` — navigasi bawah mengambang dengan area sentuh `>= 44×44 px`
- `UrgencyBadge` — status urgensi dengan teks + ikon SVG (tidak mengandalkan warna saja)
- `ProgressBar` — bilah progres sub-tugas aksesibel (`role="progressbar"`) + angka tabular
- `TouchButton` — tombol aksesibel `>= 44×44 px` (`primary | glass | ghost | danger`)
