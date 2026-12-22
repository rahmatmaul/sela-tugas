import { useState } from 'react';
import { GlassCard, TouchButton } from '@sela/ui';
import { useAppServices } from '../providers/AppServicesContext';
import { useSession } from '../hooks/useAppData';
import { errorMessage } from '../lib/taskActions';
import { IconUser } from '../components/icons';

type Method = 'password' | 'otp';

/** Panel autentikasi Guest-First: Email + Password atau Email OTP 6 digit (Issue #14). */
export function AuthPanel() {
  const { auth } = useAppServices();
  const session = useSession();
  const [method, setMethod] = useState<Method>('otp');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await fn();
      if (success) setInfo(success);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (session.mode === 'authenticated') {
    return (
      <GlassCard variant="elevated" className="settings-card" aria-labelledby="auth-title">
        <h2 id="auth-title" className="section-title">
          Akun
        </h2>
        <p className="auth-status" data-testid="auth-status">
          <IconUser /> Masuk sebagai <strong>{session.email}</strong>. Tugas lokal ikut tersinkron.
        </p>
        <TouchButton
          variant="glass"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await auth.signOut();
              setOtpSent(false);
              setCode('');
            }, 'Kamu keluar. Kembali ke Mode Tamu.')
          }
        >
          Keluar
        </TouchButton>
      </GlassCard>
    );
  }

  return (
    <GlassCard variant="elevated" className="settings-card" aria-labelledby="auth-title">
      <h2 id="auth-title" className="section-title">
        Akun
      </h2>
      <p className="guest-pill" data-testid="auth-status">
        <IconUser /> Mode Tamu (Lokal)
      </p>
      <p className="hint">
        Semua tugas tersimpan di perangkat ini. Masuk untuk sinkron ke HP, Web, dan Sela Notch — tugas lokal
        otomatis digabung.
      </p>

      <div className="segmented" role="tablist" aria-label="Metode masuk">
        <button type="button" role="tab" aria-selected={method === 'otp'} onClick={() => setMethod('otp')}>
          Email OTP
        </button>
        <button type="button" role="tab" aria-selected={method === 'password'} onClick={() => setMethod('password')}>
          Email + Password
        </button>
      </div>

      <label className="field">
        <span className="field-label">Email</span>
        <input
          className="input"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@kampus.ac.id"
        />
      </label>

      {method === 'password' ? (
        <form
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => auth.signInWithPassword(email, password));
          }}
        >
          <label className="field">
            <span className="field-label">Kata sandi</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <div className="footer-actions">
            <TouchButton
              variant="glass"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const next = await auth.signUpWithPassword(email, password);
                  if (next.mode !== 'authenticated') {
                    setInfo('Akun dibuat! Cek inbox email untuk verifikasi, lalu klik Masuk.');
                  }
                })
              }
            >
              Daftar
            </TouchButton>
            <TouchButton type="submit" variant="primary" disabled={busy}>
              Masuk
            </TouchButton>
          </div>
        </form>
      ) : !otpSent ? (
        <TouchButton
          variant="primary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await auth.signInWithEmailOtp(email);
              setOtpSent(true);
            }, `Kode 6 digit dikirim ke ${email.trim()}.`)
          }
        >
          Kirim kode OTP
        </TouchButton>
      ) : (
        <form
          className="auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => auth.verifyEmailOtp(email, code));
          }}
        >
          <label className="field">
            <span className="field-label">Kode OTP (6 digit)</span>
            <input
              className="input input--otp sela-tabular"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="\d{6}"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>
          <div className="footer-actions">
            <TouchButton variant="ghost" onClick={() => setOtpSent(false)}>
              Ganti email
            </TouchButton>
            <TouchButton type="submit" variant="primary" disabled={busy || code.length !== 6}>
              Verifikasi
            </TouchButton>
          </div>
        </form>
      )}

      {info && (
        <p className="status-line" role="status">
          {info}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </GlassCard>
  );
}
