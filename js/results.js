// ============================================================
// MCUT University SMS — Results module
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, formatDate } from './common.js';

export async function renderResultsPage(contentEl, profile) {
  if (profile.role === 'student') {
    await renderStudentResults(contentEl, profile);
  } else {
    await renderAdminTeacherResults(contentEl, profile);
  }
}

async function renderStudentResults(contentEl, profile) {
  // Find student record
  const { data: student } = await supabase
    .from('students')
    .select('id, registration_number, first_name, last_name')
    .eq('profile_id', profile.id)
    .maybeSingle();

  if (!student) {
    contentEl.innerHTML = `<div class="empty-state">Your student record has not been linked yet. Contact admin.</div>`;
    return;
  }

  contentEl.innerHTML = `
    <div class="card">
      <div class="card-title">Published Results — ${escapeHtml(student.first_name)} ${escapeHtml(student.last_name)} (${escapeHtml(student.registration_number)})</div>
      <div id="results-list">Loading…</div>
    </div>`;

  const { data, error } = await supabase
    .from('results')
    .select(`id, marks, grade, percentage, published_at,
      examination:examinations(title, exam_type, exam_date, max_marks, offering:course_offerings(course:courses(code, title), term:academic_terms(academic_year, semester)))`)
    .eq('student_id', student.id)
    .eq('is_published', true)
    .order('published_at', { ascending: false });

  const el = document.getElementById('results-list');
  if (error) { el.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  if (!data.length) { el.innerHTML = `<div class="empty-state"><div class="icon">🏆</div><div>No published results yet.</div></div>`; return; }

  el.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Course</th><th>Exam</th><th>Date</th><th>Marks</th><th>%</th><th>Grade</th></tr></thead>
        <tbody>
          ${data.map(r => {
            const c = r.examination?.offering?.course;
            const t = r.examination?.offering?.term;
            return `
              <tr>
                <td>${c ? `${escapeHtml(c.code)} — ${escapeHtml(c.title)}` : '—'}${t ? `<div style="font-size:11px;color:var(--text-2);">${t.academic_year} Sem ${t.semester}</div>` : ''}</td>
                <td>${escapeHtml(r.examination?.title || '—')}<div style="font-size:11px;color:var(--text-2);">${escapeHtml(r.examination?.exam_type || '')}</div></td>
                <td>${formatDate(r.examination?.exam_date)}</td>
                <td>${r.marks ?? '—'} / ${r.examination?.max_marks ?? '—'}</td>
                <td>${r.percentage ?? '—'}%</td>
                <td><span class="badge ${gradeBadge(r.grade)}">${escapeHtml(r.grade || '—')}</span></td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function gradeBadge(g) {
  if (g === 'A') return 'badge-success';
  if (g === 'F') return 'badge-danger';
  return 'badge-warning';
}

async function renderAdminTeacherResults(contentEl, profile) {
  const isAdmin = profile.role === 'admin';

  let query = supabase
    .from('course_offerings')
    .select('id, section, course:courses(code, title), term:academic_terms(academic_year, semester)')
    .order('created_at', { ascending: false });

  if (!isAdmin) {
    const { data: t } = await supabase.from('teachers').select('id').eq('profile_id', profile.id).maybeSingle();
    if (t) query = query.eq('teacher_id', t.id);
  }

  const { data, error } = await query;
  if (error) { contentEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }

  contentEl.innerHTML = `
    <div class="toolbar">
      <select class="select" id="res-offering" style="max-width:480px;">
        <option value="">— Select course offering —</option>
        ${(data || []).map(o => {
          const c = o.course ? `${o.course.code} — ${o.course.title}` : 'Course';
          const t = o.term ? `${o.term.academic_year} Sem ${o.term.semester}` : 'Term';
          return `<option value="${o.id}">${escapeHtml(c)} · Sec ${escapeHtml(o.section)} · ${escapeHtml(t)}</option>`;
        }).join('')}
      </select>
    </div>
    <div class="card">
      <div class="card-title">Results Overview</div>
      <div id="res-list"><div class="empty-state">Select an offering to view its published/unpublished results.</div></div>
    </div>`;

  document.getElementById('res-offering').addEventListener('change', loadResults);
}

async function loadResults() {
  const offeringId = document.getElementById('res-offering').value;
  const el = document.getElementById('res-list');
  if (!offeringId) { el.innerHTML = `<div class="empty-state">Select an offering.</div>`; return; }
  el.innerHTML = `Loading…`;

  const { data, error } = await supabase
    .from('results')
    .select(`id, marks, grade, percentage, is_published,
      student:students!results_student_id_fkey(registration_number, first_name, last_name),
      examination:examinations!results_examination_id_fkey(title, exam_type, max_marks, status, offering_id)`)
    .eq('examinations.offering_id', offeringId);

  if (error) { el.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  if (!data.length) { el.innerHTML = `<div class="empty-state">No results entered yet. Go to Examinations → Enter Marks.</div>`; return; }

  el.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Student</th><th>Exam</th><th>Marks</th><th>%</th><th>Grade</th><th>Published</th></tr></thead>
        <tbody>
          ${data.map(r => `
            <tr>
              <td>${escapeHtml(r.student.first_name)} ${escapeHtml(r.student.last_name)}<div style="font-size:11px;color:var(--text-2);">${escapeHtml(r.student.registration_number)}</div></td>
              <td>${escapeHtml(r.examination.title)}<div style="font-size:11px;color:var(--text-2);">${escapeHtml(r.examination.exam_type)}</div></td>
              <td>${r.marks ?? '—'} / ${r.examination.max_marks}</td>
              <td>${r.percentage ?? '—'}%</td>
              <td><span class="badge ${gradeBadge(r.grade)}">${escapeHtml(r.grade || '—')}</span></td>
              <td>${r.is_published ? '<span class="badge badge-success">Yes</span>' : '<span class="badge badge-neutral">No</span>'}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}
