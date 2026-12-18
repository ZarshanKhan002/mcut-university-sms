// ============================================================
// MCUT University SMS — Attendance module
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast, formatDate } from './common.js';

let offerings = [];
let currentOfferingId = '';
let currentDate = new Date().toISOString().slice(0, 10);

export async function renderAttendancePage(contentEl, profile) {
  const isAdmin = profile.role === 'admin';

  // Load offerings: admin sees all; teacher sees own
  let query = supabase
    .from('course_offerings')
    .select('id, section, course:courses(code, title), term:academic_terms(academic_year, semester), teacher:teachers!course_offerings_teacher_id_fkey(first_name, last_name)')
    .order('created_at', { ascending: false });

  if (!isAdmin) {
    // teacher: filter by own teacher record
    const { data: t } = await supabase
      .from('teachers').select('id').eq('profile_id', profile.id).maybeSingle();
    if (t) query = query.eq('teacher_id', t.id);
  }

  const { data, error } = await query;
  if (error) { contentEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  offerings = data || [];

  contentEl.innerHTML = `
    <div class="toolbar">
      <select class="select" id="att-offering" style="max-width:480px;">
        <option value="">— Select course offering —</option>
        ${offerings.map(o => {
          const c = o.course ? `${o.course.code} — ${o.course.title}` : 'Course';
          const t = o.term ? `${o.term.academic_year} Sem ${o.term.semester}` : 'Term';
          return `<option value="${o.id}">${escapeHtml(c)} · Sec ${escapeHtml(o.section)} · ${escapeHtml(t)}</option>`;
        }).join('')}
      </select>
      <input class="input" type="date" id="att-date" value="${currentDate}" style="max-width:180px;" />
      <button class="btn btn-primary" id="att-save" disabled>Save Attendance</button>
    </div>
    <div class="card">
      <div class="card-title">Mark Attendance</div>
      <div id="att-roster"><div class="empty-state">Select an offering and date.</div></div>
    </div>`;

  document.getElementById('att-offering').addEventListener('change', loadRoster);
  document.getElementById('att-date').addEventListener('change', (e) => { currentDate = e.target.value; loadRoster(); });
  document.getElementById('att-save').addEventListener('click', saveAttendance);
}

async function loadRoster() {
  const sel = document.getElementById('att-offering');
  currentOfferingId = sel.value;
  const rosterEl = document.getElementById('att-roster');
  const saveBtn = document.getElementById('att-save');

  if (!currentOfferingId) {
    rosterEl.innerHTML = `<div class="empty-state">Select an offering and date.</div>`;
    saveBtn.disabled = true;
    return;
  }

  rosterEl.innerHTML = `Loading…`;
  saveBtn.disabled = true;

  const { data: enrolls, error } = await supabase
    .from('enrollments')
    .select('id, status, student:students!enrollments_student_id_fkey(registration_number, first_name, last_name)')
    .eq('offering_id', currentOfferingId)
    .eq('status', 'enrolled');

  if (error) { rosterEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  if (!enrolls.length) {
    rosterEl.innerHTML = `<div class="empty-state"><div class="icon">📭</div><div>No enrolled students in this offering.</div></div>`;
    return;
  }

  // Fetch existing attendance for this date
  const enrollmentIds = enrolls.map(e => e.id);
  const { data: existing } = await supabase
    .from('attendance')
    .select('enrollment_id, status, remarks')
    .in('enrollment_id', enrollmentIds)
    .eq('date', currentDate);

  const existingMap = {};
  (existing || []).forEach(a => { existingMap[a.enrollment_id] = a; });

  rosterEl.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Reg #</th><th>Student</th><th>Status</th><th>Remarks</th></tr></thead>
        <tbody>
          ${enrolls.map(e => {
            const att = existingMap[e.id];
            const status = att?.status || 'present';
            return `
              <tr data-enrollment="${e.id}">
                <td><span class="badge badge-neutral">${escapeHtml(e.student.registration_number)}</span></td>
                <td>${escapeHtml(e.student.first_name)} ${escapeHtml(e.student.last_name)}</td>
                <td>
                  <select class="select" data-role="status" style="max-width:140px;">
                    ${['present','absent','late','excused'].map(s => `<option value="${s}" ${status === s ? 'selected' : ''}>${s}</option>`).join('')}
                  </select>
                </td>
                <td><input class="input" data-role="remarks" value="${escapeHtml(att?.remarks || '')}" placeholder="—" /></td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  saveBtn.disabled = false;
}

async function saveAttendance() {
  const rows = document.querySelectorAll('#att-roster tbody tr');
  const records = [];
  rows.forEach(tr => {
    const enrollmentId = tr.dataset.enrollment;
    const status = tr.querySelector('select[data-role="status"]').value;
    const remarks = tr.querySelector('input[data-role="remarks"]').value.trim() || null;
    records.push({ enrollment_id: enrollmentId, date: currentDate, status, remarks });
  });

  if (!records.length) { toast('Nothing to save', 'error'); return; }

  const { error } = await supabase.from('attendance').upsert(records, {
    onConflict: 'enrollment_id,date',
  });
  if (error) { toast(error.message, 'error'); return; }
  toast(`Attendance saved for ${records.length} students`, 'success');
}
