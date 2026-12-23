import QRCode from 'qrcode';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthSession } from '@sela/contracts';
import { createRemoteClient, type RemoteClientConfig } from '../sync/remoteClient';
import { formatSupabaseAuthError } from '../auth/authErrors';

export const PAIRING_EMAIL_DOMAIN = 'sync.selatugas.app';
export const PAIRING_IDENTITY_STORAGE_KEY = 'sela:pairing-identity:v1';
export const DEFAULT_PAIRING_TTL_MS = 3 * 60 * 1000;
export const DEFAULT_WEB_APP_URL = 'https://rahmatmaul.github.io/sela-tugas/';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export interface StoredPairingIdentity {
  email: string;
  secret: string;
}

export interface ParsedPairingInput {
  code: string;
  publicKey?: string;
}

export interface EncryptedPairingEnvelope {
  pk: string;
  iv: string;
  ct: string;
}

export interface PairingHostSession {
  code: string;
  displayCode: string;
  qrPayload: string;
  qrSvg: string;
  expiresAt: number;
  cancel: () => Promise<void>;
}

export interface PairingHostCallbacks {
  webAppUrl?: string;
  ttlMs?: number;
  onStatus?: (message: string) => void;
  onPaired?: (session: AuthSession) => void;
  onError?: (message: string) => void;
  onExpired?: () => void;
}

export interface ApprovePairingOptions {
  /** Kata sandi akun email pribadi jika pengguna masuk manual (tidak disimpan ke localStorage). */
  personalPassword?: string;
  timeoutMs?: number;
  onStatus?: (message: string) => void;
}

export interface ApprovePairingResult {
  paired: true;
  email: string;
  createdNewIdentity: boolean;
}

export function isPairingSyncEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(`@${PAIRING_EMAIL_DOMAIN}`));
}

export function formatSessionDisplayName(email: string | null | undefined): string {
  if (!email) return 'Pengguna';
  if (isPairingSyncEmail(email)) return 'Perangkat Terhubung (QR Permanen)';
  return email;
}

export function readStoredPairingIdentity(): StoredPairingIdentity | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PAIRING_IDENTITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPairingIdentity>;
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.secret === 'string' &&
      isPairingSyncEmail(parsed.email) &&
      parsed.secret.length >= 16
    ) {
      return { email: parsed.email, secret: parsed.secret };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredPairingIdentity(identity: StoredPairingIdentity): void {
  if (typeof localStorage === 'undefined') return;
  // Aturan keamanan keras: JANGAN pernah menyimpan kata sandi email pribadi pengguna.
  if (!isPairingSyncEmail(identity.email)) return;
  try {
    localStorage.setItem(PAIRING_IDENTITY_STORAGE_KEY, JSON.stringify(identity));
  } catch {
    /* abaikan jika storage penuh */
  }
}

export function clearStoredPairingIdentity(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(PAIRING_IDENTITY_STORAGE_KEY);
  } catch {
    /* abaikan */
  }
}

export function generatePairingCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[(bytes[i] ?? 0) % CODE_ALPHABET.length] ?? 'A';
  }
  return out;
}

export function formatPairingCode(code: string): string {
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  return clean.length > 3 ? `${clean.slice(0, 3)}-${clean.slice(3)}` : clean;
}

export function normalizePairingCode(raw: string): string | null {
  const clean = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!/^[23456789A-HJ-NP-Z]{6}$/.test(clean)) {
    return null;
  }
  return clean;
}

export function buildPairingQrPayload(
  code: string,
  publicKeyB64u: string,
  webAppUrl: string = DEFAULT_WEB_APP_URL
): string {
  const normalized = normalizePairingCode(code) ?? code.toUpperCase();
  const base = webAppUrl.replace(/\?.*$/, '');
  return `${base}?pair=${encodeURIComponent(normalized)}&pk=${encodeURIComponent(publicKeyB64u)}`;
}

export function parsePairingQrInput(raw: string): ParsedPairingInput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Coba parse sebagai URL (https://.../?pair=XXXXXX&pk=... atau selatugas://pair?...)
  if (trimmed.includes('pair=') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('selatugas://')) {
    try {
      const url = new URL(trimmed.startsWith('pair=') ? `https://selatugas.app/?${trimmed}` : trimmed);
      const pairParam = url.searchParams.get('pair') ?? url.searchParams.get('c') ?? '';
      const code = normalizePairingCode(pairParam);
      if (!code) return null;
      const pk = url.searchParams.get('pk')?.trim() || undefined;
      return { code, publicKey: pk };
    } catch {
      /* lanjut ke parse kode manual */
    }
  }

  // 2. Coba parse sebagai kode manual 6 karakter (mis. K7M-94P atau K7M94P)
  const code = normalizePairingCode(trimmed);
  if (code) {
    return { code };
  }

  return null;
}

export async function renderPairingQrSvg(payload: string): Promise<string> {
  return QRCode.toString(payload, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 196,
    color: {
      dark: '#081418',
      light: '#ffffff'
    }
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function requireSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Enkripsi perangkat (Web Crypto) membutuhkan konteks HTTPS/localhost.');
  }
  return subtle;
}

export async function generateEphemeralKeyPair(): Promise<{
  keyPair: CryptoKeyPair;
  publicKeyB64u: string;
}> {
  const subtle = requireSubtleCrypto();
  const keyPair = await subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const rawPub = new Uint8Array(await subtle.exportKey('raw', keyPair.publicKey));
  return {
    keyPair,
    publicKeyB64u: bytesToBase64Url(rawPub)
  };
}

async function deriveAesKey(privateKey: CryptoKey, peerPublicKeyB64u: string): Promise<CryptoKey> {
  const subtle = requireSubtleCrypto();
  const peerRaw = base64UrlToBytes(peerPublicKeyB64u);
  const peerKey = await subtle.importKey(
    'raw',
    peerRaw.buffer.slice(peerRaw.byteOffset, peerRaw.byteOffset + peerRaw.byteLength) as ArrayBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const sharedBits = await subtle.deriveBits({ name: 'ECDH', public: peerKey }, privateKey, 256);
  const hashed = await subtle.digest('SHA-256', sharedBits);
  return subtle.importKey('raw', hashed, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptPairingPayload(
  recipientPublicKeyB64u: string,
  payload: StoredPairingIdentity
): Promise<EncryptedPairingEnvelope> {
  const subtle = requireSubtleCrypto();
  const { keyPair, publicKeyB64u } = await generateEphemeralKeyPair();
  const aesKey = await deriveAesKey(keyPair.privateKey, recipientPublicKeyB64u);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
  return {
    pk: publicKeyB64u,
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(cipherBuffer))
  };
}

export async function decryptPairingPayload(
  recipientPrivateKey: CryptoKey,
  envelope: EncryptedPairingEnvelope
): Promise<StoredPairingIdentity> {
  const subtle = requireSubtleCrypto();
  const aesKey = await deriveAesKey(recipientPrivateKey, envelope.pk);
  const iv = base64UrlToBytes(envelope.iv);
  const ct = base64UrlToBytes(envelope.ct);
  const plainBuffer = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer.slice(iv.byteOffset, iv.byteOffset + iv.byteLength) as ArrayBuffer },
    aesKey,
    ct.buffer.slice(ct.byteOffset, ct.byteOffset + ct.byteLength) as ArrayBuffer
  );
  const parsed = JSON.parse(new TextDecoder().decode(plainBuffer)) as Partial<StoredPairingIdentity>;
  if (typeof parsed.email !== 'string' || typeof parsed.secret !== 'string' || !parsed.email || !parsed.secret) {
    throw new Error('Payload pairing tidak valid.');
  }
  return { email: parsed.email, secret: parsed.secret };
}

function generateMachineSyncIdentity(): StoredPairingIdentity {
  const idBytes = crypto.getRandomValues(new Uint8Array(8));
  const hexId = Array.from(idBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const secretBytes = crypto.getRandomValues(new Uint8Array(24));
  const secret = `Sela2!${bytesToBase64Url(secretBytes)}`;
  return {
    email: `pair.${hexId}@${PAIRING_EMAIL_DOMAIN}`,
    secret
  };
}

/**
 * Memastikan perangkat pengirim (HP/Web) sudah memiliki identitas sinkronisasi cloud aktif.
 * - Jika sudah terhubung via QR sebelumnya → pakai kunci sinkronisasi yang sama.
 * - Jika masih Mode Tamu → buat akun sinkronisasi otomatis (0 email, 0 ketik sandi).
 * - Jika login pakai email pribadi → wajibkan konfirmasi sandi 1x agar sandi pribadi tidak pernah disimpan mentah.
 */
export async function ensurePairingCredentials(
  client: SupabaseClient,
  personalPassword?: string
): Promise<{ identity: StoredPairingIdentity; createdNewIdentity: boolean }> {
  const { data: sessionData } = await client.auth.getSession();
  const activeEmail = sessionData.session?.user.email ?? null;
  const stored = readStoredPairingIdentity();

  if (activeEmail && stored && stored.email.toLowerCase() === activeEmail.toLowerCase()) {
    return { identity: stored, createdNewIdentity: false };
  }

  if (activeEmail && !isPairingSyncEmail(activeEmail)) {
    if (!personalPassword || personalPassword.length < 6) {
      throw new Error(
        `Perangkat ini masuk dengan email ${activeEmail}. Masukkan kata sandimu sekali untuk menyambungkan perangkat baru, atau keluar dulu untuk memakai QR tanpa email.`
      );
    }
    return {
      identity: { email: activeEmail, secret: personalPassword },
      createdNewIdentity: false
    };
  }

  // Jika pernah punya stored pairing identity namun session sempat kosong, masuk ulang dulu
  if (!activeEmail && stored) {
    const { data, error } = await client.auth.signInWithPassword({
      email: stored.email,
      password: stored.secret
    });
    if (!error && data.session) {
      return { identity: stored, createdNewIdentity: false };
    }
  }

  // Buat identitas sinkronisasi permanen baru (tanpa perlu ketik email/OTP)
  const fresh = generateMachineSyncIdentity();
  const { data, error } = await client.auth.signUp({
    email: fresh.email,
    password: fresh.secret
  });

  if (error) {
    throw formatSupabaseAuthError(error);
  }

  if (!data.session) {
    throw new Error(
      "Supabase masih mengaktifkan 'Confirm email'. Buka Supabase Dashboard → Authentication → Providers → Email → matikan 'Confirm email' lalu Save agar QR 1x langsung aktif seumur hidup tanpa email."
    );
  }

  saveStoredPairingIdentity(fresh);
  return { identity: fresh, createdNewIdentity: true };
}

/**
 * Memulihkan session sinkronisasi permanen secara senyap jika perangkat
 * pernah di-pair lewat QR 1x namun refresh token kedaluwarsa setelah lama offline.
 */
export async function restorePairingSessionIfNeeded(
  client: SupabaseClient
): Promise<AuthSession | null> {
  const { data } = await client.auth.getSession();
  if (data.session) {
    return {
      mode: 'authenticated',
      userId: data.session.user.id,
      email: data.session.user.email ?? null
    };
  }

  const stored = readStoredPairingIdentity();
  if (!stored) return null;

  const { data: signed, error } = await client.auth.signInWithPassword({
    email: stored.email,
    password: stored.secret
  });
  if (error || !signed.session) return null;

  return {
    mode: 'authenticated',
    userId: signed.session.user.id,
    email: signed.session.user.email ?? null
  };
}

function subscribeChannel(
  channel: ReturnType<SupabaseClient['channel']>,
  timeoutMs = 10_000
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Koneksi ruang pairing cloud timeout. Periksa internet lalu coba lagi.'));
      }
    }, timeoutMs);

    channel.subscribe((status) => {
      if (settled) return;
      if (status === 'SUBSCRIBED') {
        settled = true;
        clearTimeout(timer);
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        settled = true;
        clearTimeout(timer);
        reject(new Error('Gagal terhubung ke saluran QR Realtime. Periksa koneksi internet.'));
      }
    });
  });
}

/**
 * Sisi PENERIMA (Laptop Sela Notch atau Web Browser baru):
 * Menampilkan QR Code + Kode 6 Karakter, menunggu scan 1x dari HP,
 * lalu masuk dengan session & refresh token INDEPENDEN permanen seumur hidup.
 */
export async function startPairingHost(
  config: RemoteClientConfig,
  callbacks: PairingHostCallbacks = {},
  overrideClient?: SupabaseClient
): Promise<PairingHostSession> {
  const client = overrideClient ?? createRemoteClient(config);
  const code = generatePairingCode();
  const displayCode = formatPairingCode(code);
  const { keyPair, publicKeyB64u } = await generateEphemeralKeyPair();
  const qrPayload = buildPairingQrPayload(code, publicKeyB64u, callbacks.webAppUrl);
  const qrSvg = await renderPairingQrSvg(qrPayload);
  const ttlMs = callbacks.ttlMs ?? DEFAULT_PAIRING_TTL_MS;
  const expiresAt = Date.now() + ttlMs;

  const channel = client.channel(`sela-pair-${code}`, {
    config: { broadcast: { self: false, ack: false } }
  });

  let closed = false;
  let completed = false;
  let expireTimer: ReturnType<typeof setTimeout> | undefined;

  const cancel = async () => {
    if (closed) return;
    closed = true;
    if (expireTimer) clearTimeout(expireTimer);
    try {
      await client.removeChannel(channel);
    } catch {
      /* abaikan */
    }
  };

  channel.on('broadcast', { event: 'pair_hello' }, ({ payload }) => {
    if (closed || completed) return;
    const nonce = typeof payload?.nonce === 'string' ? payload.nonce : '';
    callbacks.onStatus?.('HP terdeteksi — membuat saluran terenkripsi...');
    void channel.send({
      type: 'broadcast',
      event: 'pair_pubkey',
      payload: { pk: publicKeyB64u, nonce }
    });
  });

  channel.on('broadcast', { event: 'pair_grant' }, ({ payload }) => {
    if (closed || completed) return;
    completed = true;
    void (async () => {
      try {
        callbacks.onStatus?.('Menerima kunci terenkripsi dari HP...');
        const envelope = payload as EncryptedPairingEnvelope;
        const credentials = await decryptPairingPayload(keyPair.privateKey, envelope);
        callbacks.onStatus?.('Menyimpan sesi permanen di perangkat ini...');

        const { data, error } = await client.auth.signInWithPassword({
          email: credentials.email,
          password: credentials.secret
        });

        if (error || !data.session) {
          const msg = formatSupabaseAuthError(error ?? 'Sesi cloud tidak terbentuk.').message;
          await channel.send({
            type: 'broadcast',
            event: 'pair_ack',
            payload: { ok: false, error: msg }
          });
          completed = false;
          callbacks.onError?.(msg);
          return;
        }

        // Simpan kunci mesin lokal agar laptop tetap auto-login permanen walau lama offline
        saveStoredPairingIdentity(credentials);

        await channel.send({
          type: 'broadcast',
          event: 'pair_ack',
          payload: { ok: true }
        });

        const session: AuthSession = {
          mode: 'authenticated',
          userId: data.session.user.id,
          email: data.session.user.email ?? null
        };
        await cancel();
        callbacks.onPaired?.(session);
      } catch (err) {
        completed = false;
        const msg = formatSupabaseAuthError(err).message;
        try {
          await channel.send({
            type: 'broadcast',
            event: 'pair_ack',
            payload: { ok: false, error: msg }
          });
        } catch {
          /* abaikan */
        }
        callbacks.onError?.(msg);
      }
    })();
  });

  await subscribeChannel(channel);
  callbacks.onStatus?.('Siap discan — arahkan kamera HP ke QR atau ketik kode 6 huruf.');

  expireTimer = setTimeout(() => {
    if (!completed && !closed) {
      void cancel();
      callbacks.onExpired?.();
    }
  }, ttlMs);

  return {
    code,
    displayCode,
    qrPayload,
    qrSvg,
    expiresAt,
    cancel
  };
}

/**
 * Sisi PENGIRIM (HP Android APK atau Web App):
 * Membaca hasil scan QR atau Kode 6 Karakter dari layar Laptop,
 * menyiapkan identitas sinkronisasi (otomatis tanpa email jika masih Guest),
 * lalu mengirim kunci terenkripsi ECDH+AES-GCM ke Laptop.
 */
export async function approvePairingFromDevice(
  config: RemoteClientConfig,
  rawInput: string,
  options: ApprovePairingOptions = {},
  overrideClient?: SupabaseClient
): Promise<ApprovePairingResult> {
  const parsed = parsePairingQrInput(rawInput);
  if (!parsed) {
    throw new Error('QR Code atau kode 6 karakter tidak valid. Periksa kembali kode di layar Laptop.');
  }

  const client = overrideClient ?? createRemoteClient(config);
  const timeoutMs = options.timeoutMs ?? 15_000;

  options.onStatus?.('Menyiapkan kunci sinkronisasi perangkat...');
  const { identity, createdNewIdentity } = await ensurePairingCredentials(
    client,
    options.personalPassword
  );

  const channel = client.channel(`sela-pair-${parsed.code}`, {
    config: { broadcast: { self: false, ack: false } }
  });

  let pubKeyResolver: ((pk: string) => void) | null = null;
  let ackResolver: ((res: { ok: boolean; error?: string }) => void) | null = null;
  const nonce = generatePairingCode();

  channel.on('broadcast', { event: 'pair_pubkey' }, ({ payload }) => {
    if (typeof payload?.pk === 'string' && (!payload.nonce || payload.nonce === nonce)) {
      pubKeyResolver?.(payload.pk);
    }
  });

  channel.on('broadcast', { event: 'pair_ack' }, ({ payload }) => {
    ackResolver?.({
      ok: Boolean(payload?.ok),
      error: typeof payload?.error === 'string' ? payload.error : undefined
    });
  });

  try {
    options.onStatus?.('Menghubungi perangkat tujuan...');
    await subscribeChannel(channel, timeoutMs);

    let targetPubKey = parsed.publicKey;
    if (!targetPubKey) {
      options.onStatus?.('Meminta kunci enkripsi dari layar Laptop...');
      targetPubKey = await new Promise<string>((resolve, reject) => {
        let done = false;
        let retryInterval: ReturnType<typeof setInterval> | undefined;
        const timer = setTimeout(() => {
          if (done) return;
          done = true;
          if (retryInterval) clearInterval(retryInterval);
          reject(
            new Error(
              'Perangkat tujuan tidak merespons. Pastikan layar QR di Laptop masih terbuka dan kode 6 hurufnya sama.'
            )
          );
        }, timeoutMs);

        pubKeyResolver = (pk) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (retryInterval) clearInterval(retryInterval);
          resolve(pk);
        };

        const sendHello = () => {
          void channel.send({
            type: 'broadcast',
            event: 'pair_hello',
            payload: { nonce }
          });
        };
        sendHello();
        retryInterval = setInterval(sendHello, 1400);
      });
    }

    options.onStatus?.('Mengenkripsi & mengirim koneksi permanen...');
    const envelope = await encryptPairingPayload(targetPubKey, identity);

    const ackPromise = new Promise<{ ok: boolean; error?: string }>((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        reject(new Error('Laptop belum mengonfirmasi koneksi. Klik Buat QR Baru di Laptop lalu coba lagi.'));
      }, timeoutMs);

      ackResolver = (res) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(res);
      };
    });

    await channel.send({
      type: 'broadcast',
      event: 'pair_grant',
      payload: envelope
    });

    const ack = await ackPromise;
    if (!ack.ok) {
      throw new Error(ack.error || 'Perangkat tujuan gagal menyimpan sesi sinkronisasi.');
    }

    return {
      paired: true,
      email: identity.email,
      createdNewIdentity
    };
  } finally {
    try {
      await client.removeChannel(channel);
    } catch {
      /* abaikan */
    }
  }
}
