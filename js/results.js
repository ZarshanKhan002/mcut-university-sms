// ============================================================
// MCUT University SMS — Results (weighted, semester-wise, CGPA)
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast, openModal, closeModal, confirmDialog, formatDate } from './common.js';

export async function renderResultsPage(contentEl, profile) {
  if (profile.role === 'student') {
    await renderStudentTranscript(contentEl, profile);
  } else {
    await renderAdminTeacherResults(contentEl, profile);
  }
}

/* ============================================================
   STUDENT — Semester-wise transcript + CGPA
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

  const { data: semesters } = await supabase
    .from('enrollments')
    .select('offering:course_offerings!enrollments_offering_id_fkey(term_id, term:academic_terms!course_offerings_term_id_fkey(id, academic_year, semester, degree_program))')
    .eq('student_id', student.id)
    .eq('status', 'enrolled');

  const termIds = [...new Set((semesters || []).map(s => s.offering?.term_id).filter(Boolean))];

  if (!termIds.length) {
    document.getElementById('semesters-mount').innerHTML = `<div class="card"><div class="empty-state">No enrolled terms yet.</div></div>`;
    return;
  }

  const { data: terms } = await supabase
    .from('academic_terms')
    .select('id, academic_year, semester, degree_program, session_name')
    .in('id', termIds)
    .order('academic_year', { ascending: false })
    .order('semester', { ascending: false });

  let html = '';
  for (const t of (terms || [])) {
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
                    <td>${(c.points * c.credit_hours).toFixed(2)}</td>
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
   ADMIN / TEACHER — marks entry, publishing
   ============================================================ */
async function renderAdminTeacherResults(contentEl, profile) {
  const isAdmin = profile.role === 'admin';

  let query = supabase.from('course_offerings')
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
      <select class="select" id="res-offering" style="max-width:520px;">
        <option value="">— Select course offering —</option>
        ${(data || []).map(o => {
          const c = o.course ? `${o.course.code} — ${o.course.title}` : 'Course';
          const t = o.term ? `${o.term.academic_year} · Sem ${o.term.semester}` : 'Term';
          return `<option value="${o.id}">${escapeHtml(c)} · Sec ${escapeHtml(o.section)} · ${escapeHtml(t)}</option>`;
        }).join('')}
      </select>
      <div class="toolbar-spacer"></div>
      <button class="btn btn-primary" id="btn-new-exam" disabled>+ New Examination</button>
    </div>
    <div id="exam-mount"><div class="card"><div class="empty-state">Select an offering to manage its examinations.</div></div></div>`;

  document.getElementById('res-offering').addEventListener('change', (e) => {
    const id = e.target.value;
    document.getElementById('btn-new-exam').disabled = !id;
    if (id) loadOfferingExams(id);
    else document.getElementById('exam-mount').innerHTML = `<div class="card"><div class="empty-state">Select an offering.</div></div>`;
  });

  document.getElementById('btn-new-exam').addEventListener('click', () => {
    const oid = document.getElementById('res-offering').value;
    if (oid) openCreateExam(oid);
  });

  document.getElementById('exam-mount').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'enter') openMarksGrid(id);
    if (action === 'publish') publishExam(id);
    if (action === 'delete') deleteExam(id);
  });
}

async function loadOfferingExams(offeringId) {
  const mount = document.getElementById('exam-mount');
  mount.innerHTML = `Loading…`;

  const { data: exams, error } = await supabase.from('examinations')
    .select('*').eq('offering_id', offeringId).order('exam_date', { ascending: false });

  if (error) { mount.innerHTML = `<div class="card"><div class="error-text show">${escapeHtml(error.message)}</div></div>`; return; }

  if (!exams?.length) {
    mount.innerHTML = `<div class="card"><div class="empty-state">No examinations yet. Click "+ New Examination".</div></div>`;
    return;
  }

  // Weight summary
  const totalWeight = exams.reduce((s, e) => s + Number(e.weight_pct || 0), 0);

  mount.innerHTML = `
    <div class="card">
      <div class="card-title">Examinations
        <span class="badge ${Math.abs(totalWeight - 100) < 1 ? 'badge-success' : 'badge-warning'}" style="margin-left:8px;">
          Total weight: ${totalWeight}% ${Math.abs(totalWeight - 100) >= 1 ? '(should = 100%)' : '✓'}
        </span>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr>
            <th>Title</th><th>Type</th><th>Date</th><th>Max</th><th>Pass</th><th>Weight</th><th>Status</th><th>Actions</th>
          </tr></thead>
          <tbody>
            ${exams.map(x => `
              <tr>
                <td><strong>${escapeHtml(x.title)}</strong></td>
                <td>${escapeHtml(x.exam_type)}</td>
                <td>${formatDate(x.exam_date)}</td>
                <td>${x.max_marks}</td>
                <td>${x.passing_marks}</td>
                <td><span class="badge badge-neutral">${x.weight_pct ?? 0}%</span></td>
                <td><span class="badge ${x.status === 'published' ? 'badge-success' : x.status === 'completed' ? 'badge-warning' : 'badge-neutral'}">${escapeHtml(x.status)}</span></td>
                <td>
                  <button class="btn btn-ghost btn-sm" data-action="enter" data-id="${x.id}">Enter Marks</button>
                  ${x.status !== 'published' ? `<button class="btn btn-ghost btn-sm" data-action="publish" data-id="${x.id}">Publish</button>` : ''}
                  <button class="btn btn-danger btn-sm" data-action="delete" data-id="${x.id}">Delete</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>`;
}

async function openCreateExam(offeringId) {
  openModal(`
    <div class="modal-header"><h3>Create Examination</h3></div>
    <div class="modal-body">
      <form id="exam-form">
        <div class="form-grid">
          <div class="field full"><label class="label">Title *</label><input class="input" name="title" required placeholder="Midterm Examination" /></div>
          <div class="field"><label class="label">Type *</label>
            <select class="select" name="exam_type">
              ${['quiz','assignment','midterm','final','project'].map(t => `<option value="${t}">${t}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Date *</label><input class="input" type="date" name="exam_date" required value="${new Date().toISOString().slice(0,10)}" /></div>
          <div class="field"><label class="label">Max Marks *</label><input class="input" type="number" step="0.01" min="1" name="max_marks" required value="100" /></div>
          <div class="field"><label class="label">Passing Marks *</label><input class="input" type="number" step="0.01" min="1" name="passing_marks" required value="40" /></div>
          <div class="field full"><label class="label">Status</label>
            <select class="select" name="status">
              ${['draft','scheduled','completed'].map(s => `<option value="${s}">${s}</option>`).join('')}
            </select>
          </div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="exam-save">Create</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#exam-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#exam-form'));
      const payload = {
        offering_id: offeringId,
        title: (fd.get('title') || '').toString().trim(),
        exam_type: fd.get('exam_type'),
        exam_date: fd.get('exam_date'),
        max_marks: parseFloat(fd.get('max_marks')),
        passing_marks: parseFloat(fd.get('passing_marks')),
        status: fd.get('status'),
      };
      if (!payload.title) { toast('Title required', 'error'); return; }
      const res = await supabase.from('examinations').insert(payload);
      if (res.error) { toast(res.error.message, 'error'); return; }
      closeModal(); toast('Examination created', 'success');
      await loadOfferingExams(offeringId);
    });
  });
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

    // Absent checkbox disables the marks input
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
            toast(`Invalid marks: 0 to ${exam.max_marks}`, 'error');
            return;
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
  confirmDialog('Publish this examination? Students will see their results and receive exam alerts.', async () => {
    const { error } = await supabase.from('examinations').update({ status: 'published' }).eq('id', examId);
    if (error) { toast(error.message, 'error'); return; }
    toast('Examination published — students notified', 'success');
    const offering = document.getElementById('res-offering')?.value;
    if (offering) await loadOfferingExams(offering);
  });
}

async function deleteExam(examId) {
  confirmDialog('Delete this examination? All its results will be removed.', async () => {
    const { error } = await supabase.from('examinations').delete().eq('id', examId);
    if (error) { toast(error.message, 'error'); return; }
    toast('Examination deleted', 'success');
    const offering = document.getElementById('res-offering')?.value;
    if (offering) await loadOfferingExams(offering);
  });
}