import { signIn, getCurrentProfile, dashboardPathForRole, sendPasswordReset } from './auth.js';

const form = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const loginBtn = document.getElementById('login-btn');
const formError = document.getElementById('form-error');
const toggleBtn = document.getElementById('toggle-password');
const forgotLink = document.getElementById('forgot-link');

// On page load: if already signed in, redirect to dashboard
(async function checkExisting() {
  const profile = await getCurrentProfile();
  if (profile && profile.is_active) {
    window.location.href = dashboardPathForRole(profile.role);
  }
})();

// Show / hide password
toggleBtn?.addEventListener('click', () => {
  const isPwd = passwordInput.type === 'password';
  passwordInput.type = isPwd ? 'text' : 'password';
  toggleBtn.textContent = isPwd ? 'Hide' : 'Show';
});

// Forgot password
forgotLink?.addEventListener('click', async (e) => {
  e.preventDefault();
  const email = emailInput.value.trim();
  if (!email) {
    showError('Enter your email first, then click "Forgot password".');
    return;
  }
  try {
    await sendPasswordReset(email);
    showSuccess('Password reset email sent. Check your inbox.');
  } catch (err) {
    showError(err.message);
  }
});

// Form submit
form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  let valid = true;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    document.getElementById('email-error').classList.add('show');
    valid = false;
  }
  if (!password) {
    document.getElementById('password-error').classList.add('show');
    valid = false;
  }
  if (!valid) return;

  setLoading(true);
  try {
    await signIn(email, password);
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('Could not load profile');
    if (!profile.is_active) {
      throw new Error('Your account is disabled. Contact the administrator.');
    }
    window.location.href = dashboardPathForRole(profile.role);
  } catch (err) {
    showError(translateAuthError(err.message));
  } finally {
    setLoading(false);
  }
});

function setLoading(on) {
  loginBtn.disabled = on;
  loginBtn.innerHTML = on ? '<span class="loader"></span> Signing in…' : 'Sign in';
}

function clearErrors() {
  document.querySelectorAll('.error-text').forEach(el => el.classList.remove('show'));
  formError.textContent = '';
}

function showError(msg) {
  formError.textContent = msg;
  formError.classList.add('show');
}

function showSuccess(msg) {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = 'toast success';
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

function translateAuthError(msg) {
  const m = (msg || '').toLowerCase();
  if (m.includes('invalid login')) return 'Incorrect email or password.';
  if (m.includes('email not confirmed')) return 'Please confirm your email before signing in.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a moment and try again.';
  if (m.includes('network')) return 'Network error. Check your connection.';
  if (m.includes('user already registered')) return 'This email is already registered. Use a different email or sign in.';
  return msg || 'Sign-in failed. Please try again.';
}
