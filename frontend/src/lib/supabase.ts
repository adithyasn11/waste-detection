import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const missingConfigError =
  'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.';

const missingConfigClient = {
  auth: {
    getSession: async () => {
      throw new Error(missingConfigError);
    },
    refreshSession: async () => {
      throw new Error(missingConfigError);
    },
    signOut: async () => {
      throw new Error(missingConfigError);
    },
    signInWithOAuth: async () => {
      throw new Error(missingConfigError);
    },
    exchangeCodeForSession: async () => {
      throw new Error(missingConfigError);
    },
    setSession: async () => {
      throw new Error(missingConfigError);
    },
    getUser: async () => {
      throw new Error(missingConfigError);
    },
  },
} as unknown as SupabaseClient;

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : missingConfigClient;
