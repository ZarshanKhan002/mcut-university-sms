import { supabase } from './supabase-client.js';

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyAuthError(error.message));
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getCurrentProfile() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, email, phone, photo_path, is_active')
    .eq('id', session.user.id)
    .single();

  if (error) {
    console.error('[auth] profile fetch failed:', error);
    throw new Error('Could not load profile: ' + error.message);
  }
  return data;
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/login.html',
  });
  if (error) throw new Error(friendlyAuthError(error.message));
}

export function dashboardPathForRole(role) {
  switch (role) {
    case 'admin':   return 'pages/admin-dashboard.html';
    case 'teacher': return 'pages/teacher-dashboard.html';
    case 'student': return 'pages/student-dashboard.html';
    default:        return 'login.html';
  }
}

export async function requireAuth(allowedRoles = null) {
  let profile;
  try {
    profile = await getCurrentProfile();
  } catch (err) {
    console.error(err);
    await supabase.auth.signOut();
    window.location.href = '../login.html';
    return null;
  }

  if (!profile) {
    window.location.href = '../login.html';
    return null;
  }

  if (!profile.is_active) {
    await signOut();
    window.location.href = '../login.html?error=account_disabled';
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    window.location.href = dashboardPathForRole(profile.role);
    return null;
  }

  return profile;
}

function friendlyAuthError(msg) {
  const m = (msg || '').toLowerCase();
  if (m.includes('invalid login')) return 'Incorrect email or password.';
  if (m.includes('email not confirmed')) return 'Please confirm your email before signing in.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a moment.';
  if (m.includes('network')) return 'Network error. Check your connection.';
  if (m.includes('user not found')) return 'No account found for that email.';
  return msg || 'Sign-in failed. Please try again.';
}