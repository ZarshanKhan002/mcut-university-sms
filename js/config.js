// ============================================================
// MCUT University SMS — Configuration
// Safe to commit: publishable (anon) key is public by design.
// RLS enforces all access control server-side.
// ============================================================

export const SUPABASE_URL = 'https://agbkqocegxxpzripvkkm.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_1Z_xwqnQKzashy6T5Vfkrw_hCJJz12d';

export const APP_NAME = 'MCUT University';
export const APP_FULL_NAME = 'MCUT University – Cloud-Based Student Management System';

// Default role after login if profile missing (should not happen; safety net)
export const FALLBACK_ROLE = 'student';
