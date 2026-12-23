import { useCallback, useEffect, useRef, useState } from 'react';
import { GlassCard, TouchButton } from '@sela/ui';
import {
  approvePairingFromDevice,
  formatPairingCode,
  formatSessionDisplayName,
  isPairingSyncEmail,
  parsePairingQrInput,
  startPairingHost,
  type PairingHostSession
} from '@sela/core';
import { useAppServices } from '../providers/AppServicesContext';
import { useSession } from '../hooks/useAppData';
import { errorMessage } from '../lib/taskActions';
import { IconUser } from '../components/icons';
import { QrScannerModal } from '../components/QrScannerModal';

type Method = 'qr' | 'password' | 'otp';

export interface AuthPanelProps {
  initialPairPayload?: string | null;
  onPairHandled?: () => void;
}

/**
 * Panel sinkronisasi Guest-First:
 * - Utama: QR Code 1x Seumur Hidup (tanpa email, tanpa OTP, permanen walau laptop restart)
 * - Sekunder: Email + Password & Email OTP 6 digit
 */
export function AuthPanel({ initialPairPayload = null, onPairHandled }: AuthPanelProps) {
  const { auth, sync, supabaseConfig = null } = useAppServices();
  const session = useSession();
  const [method, setMethod] = useState<Method>(() =>
    initialPairPayload || supabaseConfig ? 'qr' : 'otp'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  // State QR 1x (scan / kode 6 huruf / tampilkan QR)
  const [pairCodeInput, setPairCodeInput] = useState('');
  const [personalPassConfirm, setPersonalPassConfirm] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showHostQr, setShowHostQr] = useState(false);
  const [hostSession, setHostSession] = useState<PairingHostSession | null>(null);
  const [hostStatus, setHostStatus] = useState('Menyiapkan QR terenkripsi...');
  const [hostNonce, setHostNonce] = useState(0);
  const activeHostRef = useRef<PairingHostSession | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const pendingDeepLink = initialPairPayload ? parsePairingQrInput(initialPairPayload) : null;
  const isPersonalEmailSession =
    session.mode === 'authenticated' && !isPairingSyncEmail(session.email);

  const stopHost = useCallback(async () => {
    const prev = activeHostRef.current;
    activeHostRef.current = null;
    if (prev) {
      await prev.cancel();
    }
  }, []);

  useEffect(() => {
    if (!showHostQr || !supabaseConfig || session.mode === 'authenticated') {
      void stopHost();
      setHostSession(null);
      return;
    }

    let cancelled = false;
    setError(null);
    setHostStatus('Menyiapkan QR terenkripsi...');

    void startPairingHost(supabaseConfig, {
      onStatus: (msg) => {
        if (!cancelled) setHostStatus(msg);
      },
      onPaired: () => {
        if (cancelled) return;
        setShowHostQr(false);
        setInfo('Perangkat ini terhubung permanen! Semua tugas tersinkron otomatis.');
        void sync.listTasks();
      },
      onError: (msg) => {
        if (!cancelled) setError(msg);
      },
      onExpired: () => {
        if (!cancelled) setHostStatus('QR kedaluwarsa. Klik Ganti QR untuk membuat kode baru.');
      }
    })
      .then((host) => {
        if (cancelled) {
          void host.cancel();
          return;
        }
        activeHostRef.current = host;
        setHostSession(host);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      });

    return () => {
      cancelled = true;
      void stopHost();
    };
  }, [showHostQr, supabaseConfig, session.mode, hostNonce, stopHost, sync]);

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

  const handleApprovePairing = useCallback(
    async (rawPayload: string) => {
      if (!supabaseConfig) {
        setError('Sinkronisasi cloud belum dikonfigurasi pada build lokal ini.');
        return;
      }
      await run(async () => {
        const res = await approvePairingFromDevice(supabaseConfig, rawPayload, {
          personalPassword: isPersonalEmailSession ? personalPassConfirm : undefined,
          onStatus: (msg) => setInfo(msg)
        });
        setPairCodeInput('');
        setPersonalPassConfirm('');
        onPairHandled?.();
        await sync.listTasks();
        setInfo(
          res.createdNewIdentity
            ? 'Berhasil! HP & Laptop kini terhubung permanen seumur hidup (tanpa email). Semua tugas otomatis sinkron.'
            : 'Perangkat baru terhubung permanen! Tugas HP ↔ Laptop otomatis sinkron.'
        );
      });
    },
    [supabaseConfig, isPersonalEmailSession, personalPassConfirm, onPairHandled, sync]
  );

  const renderQrPairingSection = (connected: boolean) => (
    <div className="qr-pairing-box" data-testid="qr-pairing-section">
      {pendingDeepLink && (
        <div className="qr-banner" role="region" aria-label="Konfirmasi koneksi QR Laptop">
          <p className="qr-banner-title">
            QR Laptop terdeteksi (Kode{' '}
            <strong className="sela-tabular">{formatPairingCode(pendingDeepLink.code)}</strong>)
          </p>
          <p className="hint">
            Ketuk tombol di bawah untuk menghubungkan Laptop secara permanen dengan HP ini.
          </p>
          <div className="footer-actions">
            <TouchButton
              variant="primary"
              disabled={busy}
              onClick={() => void handleApprovePairing(initialPairPayload!)}
            >
              {busy ? 'Menghubungkan...' : 'Hubungkan Laptop Sekarang'}
            </TouchButton>
          </div>
        </div>
      )}

      <p className="hint">
        {connected
          ? 'Mau sambungkan Laptop Sela Notch atau browser lain? Cukup scan QR di layar Laptop 1x — otomatis login permanen walau laptop dimatikan.'
          : 'Cara paling cepat tanpa email & tanpa OTP. Buka Sela Notch di Laptop → klik Masuk, lalu scan QR-nya 1x dari HP ini.'}
      </p>

      {isPersonalEmailSession && (
        <label className="field">
          <span className="field-label">Konfirmasi kata sandi akun ({session.email})</span>
          <input
            className="input"
            type="password"
            value={personalPassConfirm}
            onChange={(e) => setPersonalPassConfirm(e.target.value)}
            placeholder="Masukkan sandi sekali untuk menyambungkan Laptop"
          />
        </label>
      )}

      <div className="qr-action-row">
        <TouchButton
          variant="primary"
          disabled={busy || !supabaseConfig}
          onClick={() => setScannerOpen(true)}
        >
          Scan QR Laptop (1x)
        </TouchButton>
        {!connected && (
          <TouchButton
            variant="glass"
            disabled={busy || !supabaseConfig}
            onClick={() => setShowHostQr((v) => !v)}
          >
            {showHostQr ? 'Tutup QR Layar Ini' : 'Tampilkan QR di Layar Ini'}
          </TouchButton>
        )}
      </div>

      <form
        className="qr-code-form"
        onSubmit={(e) => {
          e.preventDefault();
          void handleApprovePairing(pairCodeInput);
        }}
      >
        <label className="field qr-code-field">
          <span className="field-label">Atau ketik Kode 6 Huruf dari Laptop</span>
          <input
            className="input input--otp sela-tabular"
            type="text"
            maxLength={7}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="K7M-94P"
            value={pairCodeInput}
            onChange={(e) => setPairCodeInput(formatPairingCode(e.target.value))}
          />
        </label>
        <TouchButton
          type="submit"
          variant="glass"
          disabled={busy || !supabaseConfig || pairCodeInput.replace(/-/g, '').length !== 6}
        >
          Hubungkan
        </TouchButton>
      </form>

      {showHostQr && !connected && (
        <div className="qr-host-card" data-testid="web-host-qr">
          <div className="qr-host-svg-box">
            {hostSession?.qrSvg ? (
              <div
                className="qr-host-svg"
                dangerouslySetInnerHTML={{ __html: hostSession.qrSvg }}
              />
            ) : (
              <span className="hint">Memuat QR...</span>
            )}
          </div>
          <div className="qr-host-meta">
            <span className="field-label">Kode 6 Huruf</span>
            <strong className="qr-host-code sela-tabular">
              {hostSession?.displayCode ?? '--- ---'}
            </strong>
            <p className="hint">{hostStatus}</p>
            <TouchButton variant="ghost" onClick={() => setHostNonce((n) => n + 1)}>
              Ganti QR
            </TouchButton>
          </div>
        </div>
      )}
    </div>
  );

  if (session.mode === 'authenticated') {
    const label = formatSessionDisplayName(session.email);
    return (
      <GlassCard variant="elevated" className="settings-card" aria-labelledby="auth-title">
        <h2 id="auth-title" className="section-title">
          Sinkronisasi &amp; Akun
        </h2>
        <p className="auth-status" data-testid="auth-status">
          <IconUser /> <strong>{label}</strong> — tugas HP, Laptop, dan Web otomatis tersinkron.
        </p>

        {supabaseConfig && renderQrPairingSection(true)}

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

        <TouchButton
          variant="glass"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await auth.signOut();
              setOtpSent(false);
              setCode('');
            }, 'Perangkat ini keluar. Kembali ke Mode Tamu.')
          }
        >
          Keluar dari Perangkat Ini
        </TouchButton>

        <QrScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onDetected={(raw) => {
            setScannerOpen(false);
            void handleApprovePairing(raw);
          }}
        />
      </GlassCard>
    );
  }

  return (
    <GlassCard variant="elevated" className="settings-card" aria-labelledby="auth-title">
      <h2 id="auth-title" className="section-title">
        Sinkronisasi &amp; Akun
      </h2>
      <p className="guest-pill" data-testid="auth-status">
        <IconUser /> Mode Tamu (Lokal)
      </p>
      <p className="hint">
        Semua tugas aman tersimpan lokal. Hubungkan lewat <strong>QR 1x</strong> (tanpa email) atau akun email
        agar otomatis sinkron antara HP, Web, dan Laptop Sela Notch.
      </p>

      <div className="segmented" role="tablist" aria-label="Metode masuk">
        <button type="button" role="tab" aria-selected={method === 'qr'} onClick={() => setMethod('qr')}>
          QR 1x (Cepat)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === 'password'}
          onClick={() => setMethod('password')}
        >
          Email + Sandi
        </button>
        <button type="button" role="tab" aria-selected={method === 'otp'} onClick={() => setMethod('otp')}>
          Email OTP
        </button>
      </div>

      {method === 'qr' ? (
        renderQrPairingSection(false)
      ) : (
        <>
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
                        setInfo(
                          'Akun dibuat! Cek email untuk konfirmasi, atau matikan Confirm email di Supabase agar langsung aktif.'
                        );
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
        </>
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

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(raw) => {
          setScannerOpen(false);
          void handleApprovePairing(raw);
        }}
      />
    </GlassCard>
  );
}
