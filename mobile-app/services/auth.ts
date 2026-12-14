import { createMockAuth } from '@/services/mockAuth';
import { supabase } from '@/services/supabase';
import { createSupabaseAuth } from '@/services/supabaseAuth';

export * from '@/services/authTypes';

export const authService = supabase ? createSupabaseAuth(supabase) : createMockAuth();

if (__DEV__ && authService.kind === 'mock') {
  console.info('[auth] Supabase values missing in .env, using the local mock login.');
}
