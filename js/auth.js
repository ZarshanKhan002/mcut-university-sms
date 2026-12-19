import { supabase } from './supabase-client.js';

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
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
    redirectTo: window.location.origin + window.location.pathname.replace(/\/pages\/.*$/, '/') + 'login.html',
  });
  if (error) throw new Error(error.message);
}

/** Compute the app root URL (works on localhost and GitHub Pages). */
export function appRoot() {
  // e.g. https://user.github.io/mcut-university-sms/pages/admin-dashboard.html → https://user.github.io/mcut-university-sms/
  // e.g. http://127.0.0.1:5500/pages/admin-dashboard.html → http://127.0.0.1:5500/
  // e.g. http://127.0.0.1:5500/login.html → http://127.0.0.1:5500/
  let path = window.location.pathname;
  if (path.includes('/pages/')) {
    path = path.replace(/\/pages\/.*$/, '/');
  } else {
    // Strip the filename (login.html, index.html, etc.)
    path = path.replace(/\/[^/]*$/, '/');
  }
  if (!path.endsWith('/')) path += '/';
  return window.location.origin + path;
}

export function dashboardPathForRole(role) {
  const root = appRoot();
  switch (role) {
    case 'admin':   return root + 'pages/admin-dashboard.html';
    case 'teacher': return root + 'pages/teacher-dashboard.html';
    case 'student': return root + 'pages/student-dashboard.html';
    default:        return root + 'login.html';
  }
}

export async function requireAuth(allowedRoles = null) {
  let profile;
  try {
    profile = await getCurrentProfile();
  } catch (err) {
    console.error(err);
    await supabase.auth.signOut();
    window.location.href = appRoot() + 'login.html';
    return null;
  }

  if (!profile) {
    window.location.href = appRoot() + 'login.html';
    return null;
  }

  if (!profile.is_active) {
    await signOut();
    window.location.href = appRoot() + 'login.html?error=account_disabled';
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    window.location.href = dashboardPathForRole(profile.role);
    return null;
  }

  return profile;
}