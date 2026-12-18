// ============================================================
// MCUT University SMS — Activity Logs module
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, formatDate } from './common.js';

export async function renderActivityLogsPage(contentEl) {
  contentEl.innerHTML = `
    <div class="toolbar">
      <input class="input" id="log-search" placeholder="Filter action or table" style="max-width:260px;" />
    </div>
    <div class="card">
      <div class="card-title">Recent Activity</div>
      <div id="logs-body">Loading…</div>
    </div>`;

  document.getElementById('log-search').addEventListener('input', (e) => loadLogs(e.target.value.trim()));
  await loadLogs('');
}

async function loadLogs(search) {
  const body = document.getElementById('logs-body');
  body.innerHTML = `Loading…`;

  let query = supabase
    .from('activity_logs')
    .select('*, actor:profiles!activity_logs_actor_id_fkey(email, full_name, role)')
    .order('created_at', { ascending: false })
    .limit(200);

  if (search) {
    query = query.or(`action.ilike.%${search}%,table_name.ilike.%${search}%`);
  }

  const { data, error } = await query;
  if (error) { body.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  if (!data.length) {
    body.innerHTML = `<div class="empty-state"><div class="icon">📜</div><div>No activity logged yet.</div></div>`;
    return;
  }

  body.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Table</th><th>Record</th></tr></thead>
        <tbody>
          ${data.map(l => `
            <tr>
              <td>${new Date(l.created_at).toLocaleString()}</td>
              <td>${l.actor ? `${escapeHtml(l.actor.full_name || l.actor.email)} <span style="font-size:11px;color:var(--text-2);">(${l.actor.role})</span>` : '—'}</td>
              <td><span class="badge badge-neutral">${escapeHtml(l.action)}</span></td>
              <td>${escapeHtml(l.table_name)}</td>
              <td style="font-size:11px;color:var(--text-2);">${l.record_id ? escapeHtml(l.record_id).slice(0, 8) + '…' : '—'}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}
