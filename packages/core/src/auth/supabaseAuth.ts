import {
  createClient,
  type Session
} from '@supabase/supabase-js';

import type {
  AuthAdapter,
  AuthSession
} from '@sela/contracts';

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
  const client = createClient(
    config.supabaseUrl,
    config.supabaseAnonKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  return {
    async getSession(): Promise<AuthSession> {
      const { data, error } =
        await client.auth.getSession();

      if (error) throw error;

      return toAuthSession(data.session);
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

      if (error) throw error;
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

      if (error) throw error;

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

      if (error) throw error;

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

      if (error) throw error;

      return toAuthSession(data.session);
    },

    async signOut(): Promise<void> {
      const { error } =
        await client.auth.signOut({
          scope: 'local'
        });

      if (error) throw error;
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