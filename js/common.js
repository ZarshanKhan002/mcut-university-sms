// ============================================================
// MCUT University SMS — Common helpers
// ============================================================

import { supabase } from './supabase-client.js';

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

export function toast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = message;
  container.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

export function openModal(html, onMount) {
  document.querySelectorAll('.modal-backdrop').forEach(n => n.remove());
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(); });
  const escHandler = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', escHandler);
  wrap._escHandler = escHandler;
  if (typeof onMount === 'function') onMount(wrap);
  return wrap;
}

export function closeModal() {
  document.querySelectorAll('.modal-backdrop').forEach(n => {
    if (n._escHandler) document.removeEventListener('keydown', n._escHandler);
    n.remove();
  });
}

export function confirmDialog(message, onConfirm) {
  openModal(`
    <div class="modal-header"><h3>Confirm</h3></div>
    <div class="modal-body"><p>${escapeHtml(message)}</p></div>
    <div class="modal-footer">
      <button class="btn btn-ghost" id="confirm-cancel">Cancel</button>
      <button class="btn btn-danger" id="confirm-ok">Confirm</button>
    </div>
  `, (wrap) => {
    wrap.querySelector('#confirm-cancel').addEventListener('click', closeModal);
    wrap.querySelector('#confirm-ok').addEventListener('click', async () => {
      await onConfirm();
      closeModal();
    });
  });
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* ---------- Storage helpers ---------- */

export async function signPhotoUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  try {
    const { data, error } = await supabase
      .storage.from('photos').createSignedUrl(path, 3600);
    if (error) { console.error('signPhotoUrl:', error); return null; }
    return data?.signedUrl || null;
  } catch (e) {
    console.error('signPhotoUrl exception:', e);
    return null;
  }
}

export async function uploadPhoto(file, path) {
  const { data, error } = await supabase
    .storage.from('photos')
    .upload(path, file, { upsert: true, cacheControl: '3600' });
  if (error) throw new Error(error.message);
  return data.path;
}

export function brandingUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  const { data } = supabase.storage.from('branding').getPublicUrl(path);
  return data?.publicUrl || null;
}