import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuthAdapter, AuthSession } from '@sela/contracts';
import {
  formatSessionDisplayName,
  startPairingHost,
  type PairingHostSession
} from '@sela/core';

export interface NotchAuthPanelProps {
  auth: AuthAdapter;
  session: AuthSession;
  cloudConfigured: boolean;
  supabaseConfig?: { supabaseUrl: string; supabaseAnonKey: string } | null;
  webAppUrl?: string;
  onSyncNow: () => Promise<void>;
  onClose: () => void;
}

type AuthMethod = 'qr' | 'password' | 'otp';

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : 'Gagal memproses akun. Coba lagi.';
}

/**
 * Panel akun ringkas di dalam Sela Notch (740x290).
 * Mendukung QR Code Sekali Seumur Hidup (scan 1x dari HP, otomatis login permanen walau laptop mati/restart)
 * serta fallback Email + Password & Email OTP.
 */
export function NotchAuthPanel({
  auth,
  session,
  cloudConfigured,
  supabaseConfig = null,
  webAppUrl,
  onSyncNow,
  onClose
}: NotchAuthPanelProps) {
  const [method, setMethod] = useState<AuthMethod>(() => (supabaseConfig ? 'qr' : 'password'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [qrSession, setQrSession] = useState<PairingHostSession | null>(null);
  const [qrStatus, setQrStatus] = useState<string>('Menyiapkan QR terenkripsi...');
  const [qrExpired, setQrExpired] = useState(false);
  const [qrNonce, setQrNonce] = useState(0);
  const activeHostRef = useRef<PairingHostSession | null>(null);

  const stopHost = useCallback(async () => {
    const prev = activeHostRef.current;
    activeHostRef.current = null;
    if (prev) {
      await prev.cancel();
    }
  }, []);

  useEffect(() => {
    if (session.mode === 'authenticated' || method !== 'qr' || !supabaseConfig) {
      void stopHost();
      setQrSession(null);
      return;
    }

    let cancelled = false;
    setError(null);
    setQrExpired(false);
    setQrStatus('Menyiapkan QR terenkripsi...');

    void startPairingHost(supabaseConfig, {
      webAppUrl,
      onStatus: (msg) => {
        if (!cancelled) setQrStatus(msg);
      },
      onPaired: () => {
        if (cancelled) return;
        setQrStatus('Terhubung permanen! Menyinkronkan tugas dari HP...');
        setInfo('Laptop terhubung permanen dengan HP.');
        void onSyncNow().then(() => {
          if (!cancelled) onClose();
        });
      },
      onError: (msg) => {
        if (!cancelled) setError(msg);
      },
      onExpired: () => {
        if (!cancelled) {
          setQrExpired(true);
          setQrStatus('Kode QR kedaluwarsa. Klik Buat QR Baru.');
        }
      }
    })
      .then((host) => {
        if (cancelled) {
          void host.cancel();
          return;
        }
        activeHostRef.current = host;
        setQrSession(host);
      })
      .catch((err) => {
        if (!cancelled) setError(formatError(err));
      });

    return () => {
      cancelled = true;
      void stopHost();
    };
  }, [session.mode, method, supabaseConfig, webAppUrl, qrNonce, onSyncNow, onClose, stopHost]);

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
    const label = formatSessionDisplayName(session.email);
    return (
      <section className="notch-auth-panel" aria-label="Status akun sinkronisasi">
        <div className="notch-auth-row">
          <div>
            <p className="notch-auth-title">Sinkronisasi Cloud Aktif (Permanen)</p>
            <p className="notch-auth-sub" data-testid="notch-auth-email">
              Terhubung sebagai <strong>{label}</strong> — otomatis tersambung walau laptop dimatikan &amp; restart.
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
                  setInfo('Perangkat ini diputus. Kembali ke Mode Tamu.');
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
            {cloudConfigured ? 'Hubungkan HP ↔ Laptop (Sekali Seumur Hidup)' : 'Mode Lokal (Cloud belum aktif)'}
          </p>
          {method !== 'qr' && (
            <p className="notch-auth-sub">
              Gunakan email yang sama dengan HP/Web, atau pindah ke tab QR 1x tanpa email.
            </p>
          )}
        </div>
        <div className="notch-auth-tabs" role="tablist" aria-label="Metode masuk desktop">
          <button
            type="button"
            role="tab"
            aria-selected={method === 'qr'}
            className={`notch-auth-tab ${method === 'qr' ? 'is-active' : ''}`}
            onClick={() => {
              setMethod('qr');
              setError(null);
            }}
          >
            QR 1x
          </button>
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
            Email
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
            OTP
          </button>
          <button type="button" className="notch-auth-btn" onClick={onClose}>
            Tutup
          </button>
        </div>
      </div>

      {method === 'qr' ? (
        <div className="notch-qr-layout" data-testid="notch-qr-panel">
          <div className="notch-qr-box" aria-label="QR Code pairing Sela Tugas">
            {qrSession?.qrSvg ? (
              <div
                className="notch-qr-svg"
                dangerouslySetInnerHTML={{ __html: qrSession.qrSvg }}
              />
            ) : (
              <span className="notch-qr-loading">
                {supabaseConfig ? 'Memuat QR...' : 'Cloud tidak aktif'}
              </span>
            )}
          </div>

          <div className="notch-qr-info">
            <div className="notch-qr-code-row">
              <span className="notch-qr-code-label">Kode 6 Huruf</span>
              <strong className="notch-qr-code sela-tabular" data-testid="notch-qr-code">
                {qrSession?.displayCode ?? '--- ---'}
              </strong>
              <button
                type="button"
                className="notch-auth-btn"
                disabled={!supabaseConfig}
                onClick={() => setQrNonce((n) => n + 1)}
              >
                {qrExpired ? 'Buat QR Baru' : 'Ganti QR'}
              </button>
            </div>
            <p className="notch-qr-guide">
              Di HP buka <strong>Sela Tugas → Setelan → Scan QR Laptop</strong> (atau ketik kode di atas). Cukup <strong>1x scan</strong>, tetap masuk otomatis walau laptop mati &amp; restart.
            </p>
            <p className="notch-qr-status" role="status">
              <span className="notch-sync-dot" aria-hidden="true" />
              <span>{qrStatus}</span>
            </p>
          </div>
        </div>
      ) : method === 'password' ? (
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
                  setInfo('Akun dibuat! Cek email untuk konfirmasi, atau matikan Confirm email di Supabase.');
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
