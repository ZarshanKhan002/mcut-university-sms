// ============================================================
// MCUT University SMS — Settings module
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast } from './common.js';

export async function renderSettingsPage(contentEl) {
  contentEl.innerHTML = `<div class="card"><div class="card-title">Settings</div><div id="settings-body">Loading…</div></div>`;
  await renderBody();
}

async function renderBody() {
  const body = document.getElementById('settings-body');

  const { data, error } = await supabase.from('university_settings').select('*').order('key');
  if (error) { body.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }

  const byKey = {};
  (data || []).forEach(r => { byKey[r.key] = r.value; });

  body.innerHTML = `
    <div class="form-grid">
      <div class="field full">
        <label class="label">University Name</label>
        <input class="input" id="set-uname" value="${escapeHtml(byKey.university_name || 'MCUT University')}" />
      </div>
      <div class="field">
        <label class="label">Academic Year</label>
        <input class="input" id="set-year" value="${escapeHtml(byKey.academic_year || '2026')}" />
      </div>
      <div class="field">
        <label class="label">Fee Currency</label>
        <input class="input" id="set-currency" value="${escapeHtml(byKey.fee_currency || 'PKR')}" />
      </div>
    </div>
    <div style="margin-top:16px;">
      <button class="btn btn-primary" id="save-basic">Save Basic Settings</button>
    </div>

    <hr style="border:none;border-top:1px solid var(--border);margin:24px 0;">

    <div class="card-title">Grading Scale</div>
    <div id="grading-body"></div>
    <div style="margin-top:12px;">
      <button class="btn btn-ghost" id="add-grade">+ Add Grade Band</button>
      <button class="btn btn-primary" id="save-grading">Save Grading Scale</button>
      <button class="btn btn-ghost" id="reset-grading">Reset to Default</button>
    </div>`;

  document.getElementById('save-basic').addEventListener('click', () => saveBasic());
  document.getElementById('save-grading').addEventListener('click', () => saveGrading());
  document.getElementById('add-grade').addEventListener('click', () => addGradeRow());
  document.getElementById('reset-grading').addEventListener('click', () => {
    renderGrading([
      { grade: 'A', min: 90 }, { grade: 'B', min: 80 }, { grade: 'C', min: 70 },
      { grade: 'D', min: 60 }, { grade: 'F', min: 0 }
    ]);
  });
  renderGrading(byKey.grading_scale || []);
}

function renderGrading(scale) {
  const el = document.getElementById('grading-body');
  el.innerHTML = scale.map((g, i) => gradeRowHtml(g, i)).join('');
}

function gradeRowHtml(g, i) {
  return `
    <div class="grade-row" data-index="${i}" style="display:flex;gap:12px;margin-bottom:8px;align-items:center;flex-wrap:wrap;">
      <input class="input" data-field="grade" value="${escapeHtml(g.grade || '')}" placeholder="A" style="max-width:80px;" />
      <input class="input" type="number" data-field="min" value="${g.min ?? 0}" placeholder="90" style="max-width:100px;" />
      <span style="font-size:12px;color:var(--text-2);">minimum %</span>
      <button class="btn btn-ghost btn-sm" onclick="this.parentElement.remove()">Remove</button>
    </div>`;
}

function addGradeRow() {
  const el = document.getElementById('grading-body');
  const div = document.createElement('div');
  div.innerHTML = gradeRowHtml({ grade: '', min: 0 }, el.children.length);
  el.appendChild(div.firstElementChild);
}

async function saveBasic() {
  const updates = [
    ['university_name', document.getElementById('set-uname').value.trim() || 'MCUT University'],
    ['academic_year',   document.getElementById('set-year').value.trim() || '2026'],
    ['fee_currency',    document.getElementById('set-currency').value.trim() || 'PKR'],
  ];
  for (const [key, val] of updates) {
    const { error } = await supabase.from('university_settings')
      .upsert({ key, value: val }, { onConflict: 'key' });
    if (error) { toast(error.message, 'error'); return; }
  }
  toast('Settings saved', 'success');
}

async function saveGrading() {
  const rows = document.querySelectorAll('#grading-body .grade-row');
  const scale = [];
  for (const r of rows) {
    const grade = r.querySelector('[data-field="grade"]').value.trim();
    const min = parseFloat(r.querySelector('[data-field="min"]').value);
    if (!grade || isNaN(min)) continue;
    scale.push({ grade, min });
  }
  scale.sort((a, b) => b.min - a.min);

  // Validate: minimum band must include 0
  if (scale.length === 0) { toast('Add at least one grade band', 'error'); return; }
  if (scale[scale.length - 1].min > 0) {
    toast('Add a bottom band with minimum 0 so every score gets a grade', 'error');
    return;
  }
  if (scale[0].min > 100) { toast('Top band minimum cannot exceed 100', 'error'); return; }

  const { error } = await supabase.from('university_settings')
    .upsert({ key: 'grading_scale', value: scale }, { onConflict: 'key' });
  if (error) { toast(error.message, 'error'); return; }
  toast('Grading scale saved', 'success');
}