/**
 * Menerjemahkan error mentah Supabase Auth ke bahasa Indonesia yang jelas
 * dan langsung memberi solusi bagi pengguna.
 */
export function formatSupabaseAuthError(error: unknown): Error {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Gagal memproses akun. Coba lagi.';
  const lower = raw.toLowerCase();

  if (
    lower.includes('rate limit') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('429')
  ) {
    return new Error(
      "Batas email Supabase tercapai (kuota gratis hanya 2 email/jam). Pakai tab 'QR 1x' (tanpa email), atau matikan 'Confirm email' di Supabase Dashboard → Authentication → Providers → Email."
    );
  }

  if (lower.includes('email not confirmed')) {
    return new Error(
      "Email belum dikonfirmasi. Matikan 'Confirm email' di Supabase Dashboard → Authentication → Providers → Email lalu klik Save agar langsung aktif tanpa tunggu email."
    );
  }

  if (lower.includes('invalid login credentials')) {
    return new Error('Email atau kata sandi salah. Periksa kembali atau hubungkan lewat QR 1x.');
  }

  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return new Error('Email ini sudah terdaftar. Silakan klik tombol Masuk.');
  }

  if (lower.includes('signup is disabled') || lower.includes('signups not allowed')) {
    return new Error('Pendaftaran akun sedang dinonaktifkan pada pengaturan Supabase.');
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return new Error('Tidak dapat menghubungi server cloud. Periksa koneksi internetmu lalu coba lagi.');
  }

  return error instanceof Error ? error : new Error(raw);
}
