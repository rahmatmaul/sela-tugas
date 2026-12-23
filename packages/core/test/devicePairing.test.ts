import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  PAIRING_EMAIL_DOMAIN,
  approvePairingFromDevice,
  buildPairingQrPayload,
  clearStoredPairingIdentity,
  decryptPairingPayload,
  encryptPairingPayload,
  formatPairingCode,
  formatSessionDisplayName,
  formatSupabaseAuthError,
  generateEphemeralKeyPair,
  generatePairingCode,
  isPairingSyncEmail,
  normalizePairingCode,
  parsePairingQrInput,
  readStoredPairingIdentity,
  renderPairingQrSvg,
  restorePairingSessionIfNeeded,
  saveStoredPairingIdentity,
  startPairingHost
} from '../src';

// In-memory Broadcast hub simulating Supabase Realtime Broadcast between Laptop and Phone
function createMockBroadcastHub() {
  type Handler = (msg: { payload: Record<string, unknown> }) => void;
  const rooms = new Map<string, Set<{ id: string; handlers: Map<string, Handler[]> }>>();
  let seq = 0;

  function makeClient(options: {
    initialEmail?: string | null;
    signUpReturnsSession?: boolean;
  } = {}) {
    let activeSession: { user: { id: string; email: string } } | null = options.initialEmail
      ? { user: { id: 'user-existing', email: options.initialEmail } }
      : null;

    const client = {
      auth: {
        getSession: vi.fn(async () => ({ data: { session: activeSession }, error: null })),
        signUp: vi.fn(async ({ email }: { email: string; password: string }) => {
          if (options.signUpReturnsSession === false) {
            return { data: { session: null, user: { id: 'pending', email } }, error: null };
          }
          activeSession = { user: { id: `uid-${email.slice(0, 8)}`, email } };
          return { data: { session: activeSession, user: activeSession.user }, error: null };
        }),
        signInWithPassword: vi.fn(async ({ email }: { email: string; password: string }) => {
          activeSession = { user: { id: `uid-laptop-${email.slice(0, 8)}`, email } };
          return { data: { session: activeSession, user: activeSession.user }, error: null };
        })
      },
      channel: vi.fn((roomName: string) => {
        const entry = { id: `ch-${++seq}`, handlers: new Map<string, Handler[]>() };
        if (!rooms.has(roomName)) rooms.set(roomName, new Set());

        const ch = {
          on(_type: string, filter: { event: string }, cb: Handler) {
            const list = entry.handlers.get(filter.event) ?? [];
            list.push(cb);
            entry.handlers.set(filter.event, list);
            return ch;
          },
          subscribe(cb?: (status: string) => void) {
            rooms.get(roomName)!.add(entry);
            queueMicrotask(() => cb?.('SUBSCRIBED'));
            return ch;
          },
          async send(msg: { type: string; event: string; payload: Record<string, unknown> }) {
            const peers = rooms.get(roomName);
            if (!peers) return 'ok';
            for (const peer of peers) {
              if (peer.id === entry.id) continue;
              const list = peer.handlers.get(msg.event) ?? [];
              for (const fn of list) {
                queueMicrotask(() => fn({ payload: msg.payload }));
              }
            }
            return 'ok';
          },
          _roomName: roomName,
          _entry: entry
        };
        return ch;
      }),
      removeChannel: vi.fn(async (ch: { _roomName?: string; _entry?: unknown }) => {
        if (ch._roomName && ch._entry) {
          rooms.get(ch._roomName)?.delete(ch._entry as never);
        }
        return 'ok';
      })
    };

    return client as unknown as SupabaseClient & {
      auth: {
        getSession: ReturnType<typeof vi.fn>;
        signUp: ReturnType<typeof vi.fn>;
        signInWithPassword: ReturnType<typeof vi.fn>;
      };
    };
  }

  return { makeClient };
}

describe('devicePairing — QR Sekali Seumur Hidup & Error Formatter', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => { storage.set(k, v); },
      removeItem: (k: string) => { storage.delete(k); }
    });
  });

  afterEach(() => {
    clearStoredPairingIdentity();
    vi.unstubAllGlobals();
  });

  it('menerjemahkan error rate limit email Supabase ke pesan Indonesia yang jelas', () => {
    const err = formatSupabaseAuthError(new Error('email rate limit exceeded'));
    expect(err.message).toContain('QR 1x');
    expect(err.message).toContain('Confirm email');
  });

  it('memformat nama sesi QR permanen secara rapi & melindungi kata sandi email pribadi', () => {
    expect(isPairingSyncEmail(`pair.1234abcd@${PAIRING_EMAIL_DOMAIN}`)).toBe(true);
    expect(formatSessionDisplayName(`pair.1234abcd@${PAIRING_EMAIL_DOMAIN}`)).toBe(
      'Perangkat Terhubung (QR Permanen)'
    );
    expect(formatSessionDisplayName('maulana@kampus.ac.id')).toBe('maulana@kampus.ac.id');

    // Jangan pernah menyimpan kata sandi email pribadi ke localStorage
    saveStoredPairingIdentity({ email: 'maulana@gmail.com', secret: 'rahasia-pribadi-123456' });
    expect(readStoredPairingIdentity()).toBeNull();

    // Simpan hanya kunci sinkronisasi mesin @sync.selatugas.app
    saveStoredPairingIdentity({
      email: `pair.abcdef12@${PAIRING_EMAIL_DOMAIN}`,
      secret: 'Sela2!high-entropy-machine-key'
    });
    expect(readStoredPairingIdentity()?.email).toBe(`pair.abcdef12@${PAIRING_EMAIL_DOMAIN}`);
  });

  it('membuat dan mem-parse QR payload serta kode 6 karakter dengan akurat', async () => {
    const code = generatePairingCode();
    expect(normalizePairingCode(code)).toBe(code);
    expect(formatPairingCode(code)).toMatch(/^[23456789A-HJ-NP-Z]{3}-[23456789A-HJ-NP-Z]{3}$/);

    const { publicKeyB64u } = await generateEphemeralKeyPair();
    const url = buildPairingQrPayload(code, publicKeyB64u);
    expect(url).toContain(`?pair=${code}&pk=`);

    const parsedUrl = parsePairingQrInput(url);
    expect(parsedUrl).toEqual({ code, publicKey: publicKeyB64u });

    const parsedManual = parsePairingQrInput(`  ${formatPairingCode(code).toLowerCase()} `);
    expect(parsedManual).toEqual({ code });

    const svg = await renderPairingQrSvg(url);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });

  it('mengenkripsi dan mendekripsi payload pairing via ECDH P-256 + AES-GCM-256 dan menolak manipulasi', async () => {
    const recipient = await generateEphemeralKeyPair();
    const secretPayload = {
      email: `pair.deadbeef@${PAIRING_EMAIL_DOMAIN}`,
      secret: 'Sela2!super-secret-machine-token-99'
    };

    const envelope = await encryptPairingPayload(recipient.publicKeyB64u, secretPayload);
    expect(envelope.ct).not.toContain('deadbeef');
    expect(envelope.ct).not.toContain('super-secret');

    const decrypted = await decryptPairingPayload(recipient.keyPair.privateKey, envelope);
    expect(decrypted).toEqual(secretPayload);

    // Manipulasi ciphertext wajib gagal dekripsi (AES-GCM auth tag)
    const tampered = { ...envelope, ct: envelope.ct.slice(0, -2) + 'AA' };
    await expect(decryptPairingPayload(recipient.keyPair.privateKey, tampered)).rejects.toThrow();
  });

  it('menjalankan handshake end-to-end scan QR langsung (HP Guest -> Laptop permanen tanpa email)', async () => {
    const hub = createMockBroadcastHub();
    const laptopClient = hub.makeClient();
    const phoneClient = hub.makeClient();
    const cfg = { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon' };

    let pairedOnLaptop: { mode: string; email: string | null } | null = null;
    const host = await startPairingHost(
      cfg,
      {
        onPaired: (session) => {
          pairedOnLaptop = session;
        }
      },
      laptopClient
    );

    const result = await approvePairingFromDevice(cfg, host.qrPayload, {}, phoneClient);

    expect(result.paired).toBe(true);
    expect(result.createdNewIdentity).toBe(true);
    expect(isPairingSyncEmail(result.email)).toBe(true);
    expect(laptopClient.auth.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(pairedOnLaptop).toMatchObject({ mode: 'authenticated', email: result.email });

    // Pemulihan otomatis setelah laptop lama mati / restart
    const freshLaptopClient = hub.makeClient();
    const restored = await restorePairingSessionIfNeeded(freshLaptopClient);
    expect(restored?.mode).toBe('authenticated');
    expect(restored?.email).toBe(result.email);
  });

  it('menjalankan handshake end-to-end via Kode 6 Karakter manual (ECDH 2 arah)', async () => {
    const hub = createMockBroadcastHub();
    const laptopClient = hub.makeClient();
    const phoneClient = hub.makeClient();
    const cfg = { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon' };

    let pairedEmail: string | null = null;
    const host = await startPairingHost(
      cfg,
      {
        onPaired: (s) => {
          pairedEmail = s.email;
        }
      },
      laptopClient
    );

    // Pengguna hanya mengetik kode 6 huruf (mis. K7M-94P) tanpa kamera
    const result = await approvePairingFromDevice(cfg, host.displayCode, {}, phoneClient);

    expect(result.paired).toBe(true);
    expect(pairedEmail).toBe(result.email);
    expect(laptopClient.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it('memberi pesan jelas jika Confirm email di Supabase masih ON', async () => {
    const hub = createMockBroadcastHub();
    const laptopClient = hub.makeClient();
    const phoneClient = hub.makeClient({ signUpReturnsSession: false });
    const cfg = { supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon' };

    const host = await startPairingHost(cfg, {}, laptopClient);
    await expect(approvePairingFromDevice(cfg, host.qrPayload, {}, phoneClient)).rejects.toThrow(
      /Confirm email/i
    );
    await host.cancel();
  });
});
