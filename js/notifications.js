// ============================================================
// MCUT University SMS — Notifications module
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast, openModal, closeModal, formatDate } from './common.js';

export async function renderNotificationsPage(contentEl, profile) {
  const isAdmin = profile.role === 'admin';
  contentEl.innerHTML = `
    <div class="toolbar">
      ${isAdmin ? `<button class="btn btn-primary" id="btn-new-notif">+ Send Notification</button>` : ''}
      <div class="toolbar-spacer"></div>
      <button class="btn btn-ghost" id="btn-mark-all">Mark All Read</button>
    </div>
    <div class="card">
      <div class="card-title">${isAdmin ? 'All Notifications' : 'My Notifications'}</div>
      <div id="notif-list">Loading…</div>
    </div>`;

  document.getElementById('btn-mark-all').addEventListener('click', markAllRead);
  if (isAdmin) document.getElementById('btn-new-notif').addEventListener('click', openComposeForm);

  await loadNotifications(profile);
}

async function loadNotifications(profile) {
  const listEl = document.getElementById('notif-list');
  const isAdmin = profile.role === 'admin';

  let query = supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (!isAdmin) query = query.eq('user_id', profile.id);

  const { data, error } = await query;
  if (error) { listEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  if (!data.length) {
    listEl.innerHTML = `<div class="empty-state"><div class="icon">🔔</div><div>No notifications.</div></div>`;
    return;
  }

  listEl.innerHTML = data.map(n => `
    <div class="notif-item" data-id="${n.id}" style="padding:14px 0;border-bottom:1px solid var(--border);display:flex;gap:12px;align-items:flex-start;${n.is_read ? '' : 'background:#f8fafc;'}">
      <div style="flex:1;">
        <div style="display:flex;gap:8px;align-items:center;">
          <span class="badge badge-neutral">${escapeHtml(n.type)}</span>
          ${n.is_read ? '' : '<span class="badge badge-warning">Unread</span>'}
          <span style="font-size:11px;color:var(--text-2);margin-left:auto;">${formatDate(n.created_at)}</span>
        </div>
        <div style="font-weight:600;margin-top:6px;">${escapeHtml(n.title)}</div>
        <div style="font-size:13px;color:var(--text-2);margin-top:2px;">${escapeHtml(n.body)}</div>
      </div>
      ${n.is_read ? '' : `<button class="btn btn-ghost btn-sm" data-mark="${n.id}">Mark Read</button>`}
    </div>`).join('');

  listEl.querySelectorAll('button[data-mark]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', btn.dataset.mark);
      if (error) { toast(error.message, 'error'); return; }
      await loadNotifications(profile);
    });
  });
}

async function markAllRead() {
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('is_read', false);
  if (error) { toast(error.message, 'error'); return; }
  toast('All notifications marked read', 'success');
  const profile = JSON.parse(sessionStorage.getItem('mcut-last-profile') || '{}');
  await loadNotifications(profile);
  window.location.reload();
}

async function openComposeForm() {
  const { data: users } = await supabase.from('profiles').select('id, email, full_name, role').eq('is_active', true).order('email');
  openModal(`
    <div class="modal-header"><h3>Send Notification</h3></div>
    <div class="modal-body">
      <form id="notif-form">
        <div class="form-grid">
          <div class="field full"><label class="label">Recipient *</label>
            <select class="select" name="user_id" required>
              <option value="">— Select user —</option>
              ${(users || []).map(u => `<option value="${u.id}">${escapeHtml(u.full_name || u.email)} (${u.role})</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Type</label>
            <select class="select" name="type">
              ${['general','attendance','exam','result','fee','enrollment'].map(t => `<option value="${t}">${t}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Title *</label><input class="input" name="title" required /></div>
          <div class="field full"><label class="label">Message *</label><textarea class="textarea" name="body" rows="3" required></textarea></div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="notif-save">Send</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#notif-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#notif-form'));
      const payload = {
        user_id: fd.get('user_id'),
        type: fd.get('type'),
        title: (fd.get('title') || '').toString().trim(),
        body: (fd.get('body') || '').toString().trim(),
      };
      if (!payload.user_id || !payload.title || !payload.body) { toast('All fields required', 'error'); return; }
      const res = await supabase.from('notifications').insert(payload);
      if (res.error) { toast(res.error.message, 'error'); return; }
      closeModal(); toast('Notification sent', 'success');
      window.location.reload();
    });
  });
}
