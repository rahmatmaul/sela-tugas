import { useState } from 'react';
import type { AuthAdapter, AuthSession } from '@sela/contracts';

export interface NotchAuthPanelProps {
  auth: AuthAdapter;
  session: AuthSession;
  cloudConfigured: boolean;
  onSyncNow: () => Promise<void>;
  onClose: () => void;
}

type AuthMethod = 'password' | 'otp';

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : 'Gagal memproses akun. Coba lagi.';
}

/**
 * Panel akun ringkas di dalam Sela Notch (740x290) untuk login Email+Password / OTP
 * agar data dari HP & Web langsung tersinkron otomatis ke Desktop Notch.
 */
export function NotchAuthPanel({
  auth,
  session,
  cloudConfigured,
  onSyncNow,
  onClose
}: NotchAuthPanelProps) {
  const [method, setMethod] = useState<AuthMethod>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusy(false);
    }
  };

  if (session.mode === 'authenticated') {
    return (
      <section className="notch-auth-panel" aria-label="Status akun sinkronisasi">
        <div className="notch-auth-row">
          <div>
            <p className="notch-auth-title">Sinkronisasi Cloud Aktif</p>
            <p className="notch-auth-sub" data-testid="notch-auth-email">
              Masuk sebagai <strong>{session.email ?? 'Pengguna'}</strong> — perubahan dari HP & Web otomatis masuk.
            </p>
          </div>
          <div className="notch-auth-actions">
            <button
              type="button"
              className="notch-auth-btn notch-auth-btn--primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await onSyncNow();
                  setInfo('Data sudah diperbarui dari cloud.');
                })
              }
            >
              Sinkronkan
            </button>
            <button
              type="button"
              className="notch-auth-btn"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await auth.signOut();
                  setInfo('Keluar dari akun. Kembali ke Mode Tamu.');
                })
              }
            >
              Keluar
            </button>
            <button type="button" className="notch-auth-btn" onClick={onClose}>
              Kembali
            </button>
          </div>
        </div>
        {info && <p className="notch-auth-info">{info}</p>}
        {error && <p className="notch-auth-error">{error}</p>}
      </section>
    );
  }

  return (
    <section className="notch-auth-panel" aria-label="Masuk akun Sela Tugas">
      <div className="notch-auth-top">
        <div>
          <p className="notch-auth-title">
            {cloudConfigured ? 'Masuk untuk Sinkron HP ↔ Laptop' : 'Mode Lokal (Cloud belum aktif)'}
          </p>
          <p className="notch-auth-sub">
            Gunakan email yang sama dengan HP/Web agar semua tugas langsung tersinkron otomatis.
          </p>
        </div>
        <div className="notch-auth-tabs" role="tablist" aria-label="Metode masuk desktop">
          <button
            type="button"
            role="tab"
            aria-selected={method === 'password'}
            className={`notch-auth-tab ${method === 'password' ? 'is-active' : ''}`}
            onClick={() => {
              setMethod('password');
              setError(null);
            }}
          >
            Password
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={method === 'otp'}
            className={`notch-auth-tab ${method === 'otp' ? 'is-active' : ''}`}
            onClick={() => {
              setMethod('otp');
              setError(null);
            }}
          >
            Email OTP
          </button>
          <button type="button" className="notch-auth-btn" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>

      {method === 'password' ? (
        <form
          className="notch-auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await auth.signInWithPassword(email, password);
              await onSyncNow();
              onClose();
            });
          }}
        >
          <input
            type="email"
            className="notch-auth-input"
            aria-label="Email akun"
            placeholder="Email (contoh: nama@kampus.ac.id)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            className="notch-auth-input"
            aria-label="Kata sandi"
            placeholder="Kata sandi (min. 6 karakter)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            className="notch-auth-btn"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const next = await auth.signUpWithPassword(email, password);
                if (next.mode === 'authenticated') {
                  await onSyncNow();
                  onClose();
                } else {
                  setInfo('Akun dibuat! Cek email untuk konfirmasi, lalu klik Masuk.');
                }
              })
            }
          >
            Daftar
          </button>
          <button type="submit" className="notch-auth-btn notch-auth-btn--primary" disabled={busy}>
            Masuk
          </button>
        </form>
      ) : !otpSent ? (
        <form
          className="notch-auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await auth.signInWithEmailOtp(email);
              setOtpSent(true);
              setInfo(`Kode OTP 6 digit dikirim ke ${email.trim()}.`);
            });
          }}
        >
          <input
            type="email"
            className="notch-auth-input"
            aria-label="Email akun OTP"
            placeholder="Email (contoh: nama@kampus.ac.id)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <button type="submit" className="notch-auth-btn notch-auth-btn--primary" disabled={busy}>
            Kirim OTP
          </button>
        </form>
      ) : (
        <form
          className="notch-auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await auth.verifyEmailOtp(email, otp);
              await onSyncNow();
              onClose();
            });
          }}
        >
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            className="notch-auth-input sela-tabular"
            aria-label="Kode OTP 6 digit"
            placeholder="Masukkan 6 digit kode OTP"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
          <button
            type="button"
            className="notch-auth-btn"
            disabled={busy}
            onClick={() => setOtpSent(false)}
          >
            Ubah Email
          </button>
          <button type="submit" className="notch-auth-btn notch-auth-btn--primary" disabled={busy}>
            Verifikasi
          </button>
        </form>
      )}

      {info && <p className="notch-auth-info">{info}</p>}
      {error && <p className="notch-auth-error">{error}</p>}
    </section>
  );
}
