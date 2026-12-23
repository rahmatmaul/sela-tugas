import {
  type Session
} from '@supabase/supabase-js';

import type {
  AuthAdapter,
  AuthSession
} from '@sela/contracts';
import { createRemoteClient } from '../sync/remoteClient';
import { formatSupabaseAuthError } from './authErrors';
import {
  clearStoredPairingIdentity,
  restorePairingSessionIfNeeded
} from '../pairing/devicePairing';

export interface SupabaseAuthConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

function toAuthSession(
  session: Session | null
): AuthSession {
  if (!session) {
    return {
      mode: 'guest',
      userId: null,
      email: null
    };
  }

  return {
    mode: 'authenticated',
    userId: session.user.id,
    email: session.user.email ?? null
  };
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();

  if (!normalized.includes('@')) {
    throw new Error('Format email tidak valid.');
  }

  return normalized;
}

export function createSupabaseAuthAdapter(
  config: SupabaseAuthConfig
): AuthAdapter {
  const client = createRemoteClient(config);

  return {
    async getSession(): Promise<AuthSession> {
      const { data, error } =
        await client.auth.getSession();

      if (error) throw formatSupabaseAuthError(error);

      if (data.session) {
        return toAuthSession(data.session);
      }

      // Pemulihan otomatis permanen untuk perangkat yang sudah pernah di-pair via QR 1x
      const restored = await restorePairingSessionIfNeeded(client);
      return restored ?? toAuthSession(null);
    },

    async signInWithEmailOtp(
      email: string
    ): Promise<void> {
      const { error } =
        await client.auth.signInWithOtp({
          email: normalizeEmail(email),
          options: {
            shouldCreateUser: true
          }
        });

      if (error) throw formatSupabaseAuthError(error);
    },

    async verifyEmailOtp(
      email: string,
      token: string
    ): Promise<AuthSession> {
      const cleanToken = token.trim();

      if (!/^\d{6}$/.test(cleanToken)) {
        throw new Error(
          'Kode OTP harus 6 digit angka.'
        );
      }

      const { data, error } =
        await client.auth.verifyOtp({
          email: normalizeEmail(email),
          token: cleanToken,
          type: 'email'
        });

      if (error) throw formatSupabaseAuthError(error);

      return toAuthSession(data.session);
    },

    async signInWithPassword(
      email: string,
      password: string
    ): Promise<AuthSession> {
      const { data, error } =
        await client.auth.signInWithPassword({
          email: normalizeEmail(email),
          password
        });

      if (error) throw formatSupabaseAuthError(error);

      return toAuthSession(data.session);
    },

    async signUpWithPassword(
      email: string,
      password: string
    ): Promise<AuthSession> {
      if (password.length < 6) {
        throw new Error(
          'Kata sandi minimal 6 karakter.'
        );
      }

      const { data, error } =
        await client.auth.signUp({
          email: normalizeEmail(email),
          password
        });

      if (error) throw formatSupabaseAuthError(error);

      return toAuthSession(data.session);
    },

    async signOut(): Promise<void> {
      clearStoredPairingIdentity();
      const { error } =
        await client.auth.signOut({
          scope: 'local'
        });

      if (error) throw formatSupabaseAuthError(error);
    },

    onAuthChange(
      cb: (session: AuthSession) => void
    ): () => void {
      const { data } =
        client.auth.onAuthStateChange(
          (_event, session) => {
            cb(toAuthSession(session));
          }
        );

      return () => {
        data.subscription.unsubscribe();
      };
    }
  };
}