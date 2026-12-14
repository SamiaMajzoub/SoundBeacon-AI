// EXPO_PUBLIC_* vars are inlined at build time, so read each one by its full name.
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
  useMock: process.env.EXPO_PUBLIC_USE_MOCK !== 'false',
};

export const isSupabaseConfigured = env.supabaseUrl !== '' && env.supabaseAnonKey !== '';
