// ============================================================
// MCUT University SMS — Results (weighted, semester-wise, CGPA)
// Teacher/Admin: marks entry + publish
// Student: semester transcript + CGPA
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast, openModal, closeModal, confirmDialog, formatDate } from './common.js';

export async function renderResultsPage(contentEl, profile) {
  if (profile.role === 'student') await renderStudentTranscript(contentEl, profile);
  else await renderTeacherAdminResults(contentEl, profile);
}

/* ============================================================
   STUDENT — Transcript + CGPA
   ============================================================ */
async function renderStudentTranscript(contentEl, profile) {
  const { data: student } = await supabase
    .from('students').select('id, first_name, last_name, registration_number, degree_program, batch_code')
    .eq('profile_id', profile.id).maybeSingle();

  if (!student) {
    contentEl.innerHTML = `<div class="card"><p>Your student record has not been linked. Contact admin.</p></div>`;
    return;
  }

  const { data: cgpa } = await supabase.rpc('result_cgpa', { p_student_id: student.id });

  contentEl.innerHTML = `
    <div class="dash-wrap">
      <div class="dash-hero">
        <div>
          <div class="eyebrow">${escapeHtml(student.degree_program || 'BS')} · Batch ${escapeHtml(student.batch_code || '—')}</div>
          <h2>${escapeHtml(student.first_name)} ${escapeHtml(student.last_name)}</h2>
          <div style="font-size:14px;opacity:.9;">Reg # ${escapeHtml(student.registration_number)}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:44px;font-weight:800;font-family:var(--font-display);">${(cgpa?.cgpa || 0).toFixed(2)}</div>
          <div style="font-size:12px;opacity:.9;">CGPA · ${cgpa?.total_credits || 0} credits</div>
        </div>
      </div>

      <div id="semesters-mount" style="margin-top:20px;">Loading…</div>
    </div>`;

  // List of terms in which this student enrolled
  const { data: enrolls } = await supabase
    .from('enrollments').select('offering_id')
    .eq('student_id', student.id).eq('status', 'enrolled');

  const offeringIds = (enrolls || []).map(e => e.offering_id).filter(Boolean);
  if (!offeringIds.length) {
    document.getElementById('semesters-mount').innerHTML = `<div class="card"><div class="empty-state">No enrolled terms yet.</div></div>`;
    return;
  }

  const { data: offs } = await supabase.from('course_offerings')
    .select('term_id, term:academic_terms!course_offerings_term_id_fkey(id, academic_year, semester, degree_program, session_name)')
    .in('id', offeringIds);

  const uniqueTerms = [];
  const seen = new Set();
  (offs || []).forEach(o => {
    if (o.term && !seen.has(o.term.id)) { seen.add(o.term.id); uniqueTerms.push(o.term); }
  });
  uniqueTerms.sort((a,b) => b.academic_year - a.academic_year || b.semester - a.semester);

  let html = '';
  for (const t of uniqueTerms) {
    const { data: sem } = await supabase.rpc('result_semester_final', { p_student_id: student.id, p_term_id: t.id });
    const courses = sem?.courses || [];

    html += `
      <div class="dash-card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
          <div>
            <strong>${t.degree_program || 'BS'} · ${t.academic_year} · Sem ${t.semester}</strong>
            ${t.session_name ? `<span style="font-size:12px;color:var(--ink-soft);margin-left:8px;">${escapeHtml(t.session_name)}</span>` : ''}
          </div>
          <div>
            <span class="badge badge-success" style="font-size:14px;">GPA ${(sem?.gpa || 0).toFixed(2)}</span>
            <span style="font-size:12px;color:var(--ink-soft);margin-left:8px;">${sem?.total_credits || 0} credits</span>
          </div>
        </div>
        ${courses.length ? `
          <div class="table-wrap">
            <table class="table" style="font-size:12px;">
              <thead><tr>
                <th>Course</th><th>Credits</th><th>Final %</th><th>Grade</th><th>Points</th><th>Weighted</th>
              </tr></thead>
              <tbody>
                ${courses.map(c => `
                  <tr>
                    <td><strong>${escapeHtml(c.course_code)}</strong> — ${escapeHtml(c.course_title)}</td>
                    <td>${c.credit_hours}</td>
                    <td>${c.final_pct}%</td>
                    <td><span class="badge ${gradeBadge(c.grade)}">${escapeHtml(c.grade)}</span></td>
                    <td>${c.points?.toFixed(2)}</td>
                    <td>${(c.weighted_points || 0).toFixed(2)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>` : `<div class="empty-state" style="padding:12px;">No published results for this term yet.</div>`}
      </div>`;
  }

  document.getElementById('semesters-mount').innerHTML = html;
}

function gradeBadge(g) {
  if (g === 'A' || g === 'A-') return 'badge-success';
  if (g === 'F') return 'badge-danger';
  return 'badge-warning';
}

/* ============================================================
   TEACHER / ADMIN — Marks entry + publish
   ============================================================ */
async function renderTeacherAdminResults(contentEl, profile) {
  const isAdmin = profile.role === 'admin';

  let query = supabase.from('course_offerings')
    .select('id, section, course:courses(code, title), term:academic_terms(academic_year, semester)')
    .order('created_at', { ascending: false });

  if (!isAdmin) {
    const { data: t } = await supabase.from('teachers').select('id').eq('profile_id', profile.id).maybeSingle();
    if (t) query = query.eq('teacher_id', t.id);
  }

  const { data: offerings, error } = await query;
  if (error) { contentEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }

  contentEl.innerHTML = `
    <div class="toolbar">
      <select class="select" id="res-offering" style="max-width:520px;">
        <option value="">— Select course offering —</option>
        ${(offerings || []).map(o => {
          const c = o.course ? `${o.course.code} — ${o.course.title}` : 'Course';
          const t = o.term ? `${o.term.academic_year} · Sem ${o.term.semester}` : 'Term';
          return `<option value="${o.id}">${escapeHtml(c)} · Sec ${escapeHtml(o.section)} · ${escapeHtml(t)}</option>`;
        }).join('')}
      </select>
    </div>
    <div id="exam-mount"><div class="card"><div class="empty-state">Select an offering to enter marks and publish results.</div></div></div>`;

  document.getElementById('res-offering').addEventListener('change', (e) => {
    const id = e.target.value;
    if (id) loadExams(id);
    else document.getElementById('exam-mount').innerHTML = `<div class="card"><div class="empty-state">Select an offering.</div></div>`;
  });

  document.getElementById('exam-mount').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'enter') openMarksGrid(id);
    if (action === 'publish') publishExam(id);
    if (action === 'unpublish') unpublishExam(id);
  });

  async function loadExams(offeringId) {
    const mount = document.getElementById('exam-mount');
    mount.innerHTML = 'Loading…';

    const { data: exams, error } = await supabase.from('examinations')
      .select('*').eq('offering_id', offeringId).order('exam_date', { ascending: false });

    if (error) { mount.innerHTML = `<div class="card"><div class="error-text show">${escapeHtml(error.message)}</div></div>`; return; }
    if (!exams?.length) {
      mount.innerHTML = `<div class="card"><div class="empty-state">No examinations yet. Create them in <a href="examinations.html">Examinations</a>.</div></div>`;
      return;
    }

    mount.innerHTML = `
      <div class="card">
        <div class="table-wrap">
          <table class="table">
            <thead><tr>
              <th>Title</th><th>Type</th><th>Date</th><th>Max</th><th>Weight</th><th>Status</th><th>Actions</th>
            </tr></thead>
            <tbody>
              ${exams.map(x => `
                <tr>
                  <td><strong>${escapeHtml(x.title)}</strong></td>
                  <td>${escapeHtml(x.exam_type)}</td>
                  <td>${formatDate(x.exam_date)}</td>
                  <td>${x.max_marks}</td>
                  <td><span class="badge badge-neutral">${x.weight_pct ?? 0}%</span></td>
                  <td><span class="badge ${x.status === 'published' ? 'badge-success' : 'badge-warning'}">${escapeHtml(x.status)}</span></td>
                  <td>
                    <button class="btn btn-primary btn-sm" data-action="enter" data-id="${x.id}">Enter Marks</button>
                    ${x.status === 'published'
                      ? `<button class="btn btn-ghost btn-sm" data-action="unpublish" data-id="${x.id}">Unpublish</button>`
                      : `<button class="btn btn-ghost btn-sm" data-action="publish" data-id="${x.id}">Publish</button>`}
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  async function openMarksGrid(examId) {
    const { data: exam, error } = await supabase.from('examinations').select('*').eq('id', examId).single();
    if (error) { toast(error.message, 'error'); return; }

    const { data: enrolls } = await supabase.from('enrollments')
      .select('student_id, student:students!enrollments_student_id_fkey(id, registration_number, first_name, last_name)')
      .eq('offering_id', exam.offering_id)
      .eq('status', 'enrolled');

    if (!enrolls?.length) { toast('No enrolled students', 'error'); return; }

    const studentIds = enrolls.map(e => e.student.id);
    const { data: existing } = await supabase.from('results').select('student_id, marks, is_absent')
      .eq('examination_id', examId).in('student_id', studentIds);

    const map = {};
    (existing || []).forEach(r => { map[r.student_id] = r; });

    openModal(`
      <div class="modal-header"><h3>Marks Entry — ${escapeHtml(exam.title)}</h3></div>
      <div class="modal-body">
        <div style="background:var(--sage-soft);border-radius:10px;padding:12px;margin-bottom:14px;font-size:12px;">
          <strong>${escapeHtml(exam.exam_type)}</strong> · Max ${exam.max_marks} · Passing ${exam.passing_marks} · Weight <strong>${exam.weight_pct}%</strong>
        </div>
        <div class="table-wrap" style="max-height:420px;overflow-y:auto;">
          <table class="table" style="font-size:13px;">
            <thead><tr><th>Reg #</th><th>Student</th><th>Marks</th><th>Absent</th></tr></thead>
            <tbody>
              ${enrolls.map(e => {
                const r = map[e.student.id];
                return `
                  <tr data-student="${e.student.id}">
                    <td><span class="badge badge-neutral">${escapeHtml(e.student.registration_number)}</span></td>
                    <td>${escapeHtml(e.student.first_name)} ${escapeHtml(e.student.last_name)}</td>
                    <td><input class="input" type="number" step="0.01" min="0" max="${exam.max_marks}" data-role="marks" value="${r?.marks ?? ''}" style="max-width:120px;" ${r?.is_absent ? 'disabled' : ''} /></td>
                    <td><input type="checkbox" data-role="absent" ${r?.is_absent ? 'checked' : ''} /></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" data-close>Cancel</button>
        <button class="btn btn-primary" id="marks-save">Save Marks</button>
      </div>`, (wrap) => {
      wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
      wrap.querySelectorAll('input[data-role="absent"]').forEach(cb => {
        cb.addEventListener('change', () => {
          const tr = cb.closest('tr');
          const marks = tr.querySelector('input[data-role="marks"]');
          marks.disabled = cb.checked;
          if (cb.checked) marks.value = '';
        });
      });

      wrap.querySelector('#marks-save').addEventListener('click', async () => {
        const rows = wrap.querySelectorAll('tbody tr');
        const payloads = [];
        for (const tr of rows) {
          const marksVal = tr.querySelector('input[data-role="marks"]').value.trim();
          const isAbsent = tr.querySelector('input[data-role="absent"]').checked;
          if (isAbsent) {
            payloads.push({ examination_id: examId, student_id: tr.dataset.student, marks: null, is_absent: true });
          } else if (marksVal !== '') {
            const marks = parseFloat(marksVal);
            if (isNaN(marks) || marks < 0 || marks > exam.max_marks) {
              toast(`Invalid marks: 0 to ${exam.max_marks}`, 'error'); return;
            }
            payloads.push({ examination_id: examId, student_id: tr.dataset.student, marks, is_absent: false });
          }
        }
        if (!payloads.length) { toast('No marks to save', 'error'); return; }
        const { error } = await supabase.from('results').upsert(payloads, { onConflict: 'examination_id,student_id' });
        if (error) { toast(error.message, 'error'); return; }
        closeModal(); toast(`Marks saved for ${payloads.length} students`, 'success');
      });
    });
  }

  async function publishExam(examId) {
    confirmDialog('Publish this exam? Students will see their marks and receive an alert.', async () => {
      const { error } = await supabase.from('examinations').update({ status: 'published' }).eq('id', examId);
      if (error) { toast(error.message, 'error'); return; }
      toast('Exam published — students notified', 'success');
      const oid = document.getElementById('res-offering')?.value;
      if (oid) await loadExams(oid);
    });
  }

  async function unpublishExam(examId) {
    confirmDialog('Unpublish this exam? Students will no longer see these marks.', async () => {
      const { error } = await supabase.from('examinations').update({ status: 'completed' }).eq('id', examId);
      if (error) { toast(error.message, 'error'); return; }
      toast('Exam unpublished', 'success');
      const oid = document.getElementById('res-offering')?.value;
      if (oid) await loadExams(oid);
    });
  }
}