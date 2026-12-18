// ============================================================
// MCUT University SMS — Examinations module (FIXED)
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast, openModal, closeModal, confirmDialog, formatDate } from './common.js';

let offerings = [];
let selectedOfferingId = '';

export async function renderExamsPage(contentEl, profile) {
  const isAdmin = profile.role === 'admin';

  let query = supabase
    .from('course_offerings')
    .select('id, section, course:courses(code, title), term:academic_terms(academic_year, semester)')
    .order('created_at', { ascending: false });

  if (!isAdmin) {
    const { data: t } = await supabase
      .from('teachers')
      .select('id')
      .eq('profile_id', profile.id)
      .maybeSingle();
    if (t) query = query.eq('teacher_id', t.id);
  }

  const { data, error } = await query;
  if (error) {
    contentEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`;
    return;
  }
  offerings = data || [];

  contentEl.innerHTML = `
    <div class="toolbar">
      <select class="select" id="exam-offering" style="max-width:480px;">
        <option value="">— Select course offering —</option>
        ${offerings.map(o => {
          const c = o.course ? `${o.course.code} — ${o.course.title}` : 'Course';
          const t = o.term ? `${o.term.academic_year} Sem ${o.term.semester}` : 'Term';
          return `<option value="${o.id}">${escapeHtml(c)} · Sec ${escapeHtml(o.section)} · ${escapeHtml(t)}</option>`;
        }).join('')}
      </select>
      <div class="toolbar-spacer"></div>
      <button class="btn btn-primary" id="btn-add-exam" disabled>+ Create Examination</button>
    </div>
    <div class="card">
      <div class="card-title">Examinations</div>
      <div id="exam-list"><div class="empty-state">Select an offering to view its examinations.</div></div>
    </div>`;

  const selectEl = document.getElementById('exam-offering');
  selectEl.addEventListener('change', () => {
    selectedOfferingId = selectEl.value || '';
    loadExams();
  });
  document.getElementById('btn-add-exam').addEventListener('click', () => openExamForm(null));
  document.getElementById('exam-list').addEventListener('click', handleExamClicks);
}

function isUuid(val) {
  return typeof val === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

async function loadExams() {
  const offeringId = selectedOfferingId || document.getElementById('exam-offering')?.value || '';
  const addBtn = document.getElementById('btn-add-exam');
  const listEl = document.getElementById('exam-list');

  addBtn.disabled = !offeringId;

  if (!offeringId || !isUuid(offeringId)) {
    listEl.innerHTML = `<div class="empty-state">Select an offering to view its examinations.</div>`;
    return;
  }

  listEl.innerHTML = `Loading…`;
  const { data, error } = await supabase
    .from('examinations')
    .select('*')
    .eq('offering_id', offeringId)
    .order('exam_date', { ascending: false });

  if (error) {
    listEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`;
    return;
  }
  if (!data.length) {
    listEl.innerHTML = `<div class="empty-state"><div class="icon">📋</div><div>No examinations yet. Click "+ Create Examination".</div></div>`;
    return;
  }

  listEl.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr>
          <th>Title</th><th>Type</th><th>Date</th><th>Max Marks</th><th>Passing</th><th>Status</th><th>Actions</th>
        </tr></thead>
        <tbody>
          ${data.map(x => `
            <tr>
              <td><strong>${escapeHtml(x.title)}</strong></td>
              <td>${escapeHtml(x.exam_type)}</td>
              <td>${formatDate(x.exam_date)}</td>
              <td>${x.max_marks}</td>
              <td>${x.passing_marks}</td>
              <td><span class="badge ${statusBadge(x.status)}">${escapeHtml(x.status)}</span></td>
              <td>
                <button class="btn btn-ghost btn-sm" data-action="enter-marks" data-id="${x.id}">Enter Marks</button>
                ${x.status !== 'published' ? `<button class="btn btn-ghost btn-sm" data-action="publish" data-id="${x.id}">Publish</button>` : ''}
                <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${x.id}">Edit</button>
                <button class="btn btn-danger btn-sm" data-action="delete" data-id="${x.id}">Delete</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function statusBadge(s) {
  if (s === 'published') return 'badge-success';
  if (s === 'completed' || s === 'scheduled') return 'badge-warning';
  return 'badge-neutral';
}

function handleExamClicks(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (!id) return;
  if (action === 'edit') editExam(id);
  if (action === 'delete') deleteExam(id);
  if (action === 'publish') publishExam(id);
  if (action === 'enter-marks') openMarksEntry(id);
}

function openExamForm(exam = null) {
  const isEdit = !!exam;

  // Determine offering_id safely
  const targetOfferingId = isEdit
    ? exam.offering_id
    : (selectedOfferingId || document.getElementById('exam-offering')?.value || '');

  if (!targetOfferingId || !isUuid(targetOfferingId)) {
    toast('Please select a valid course offering first', 'error');
    return;
  }

  openModal(`
    <div class="modal-header"><h3>${isEdit ? 'Edit' : 'Create'} Examination</h3></div>
    <div class="modal-body">
      <form id="exam-form">
        <div class="form-grid">
          <div class="field full">
            <label class="label">Title *</label>
            <input class="input" name="title" required value="${escapeHtml(exam?.title || '')}" placeholder="Midterm Examination" />
          </div>
          <div class="field">
            <label class="label">Type *</label>
            <select class="select" name="exam_type">
              ${['quiz','midterm','final','assignment','project'].map(t => `<option value="${t}" ${exam?.exam_type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="label">Date *</label>
            <input class="input" type="date" name="exam_date" required value="${exam?.exam_date || new Date().toISOString().slice(0,10)}" />
          </div>
          <div class="field">
            <label class="label">Max Marks *</label>
            <input class="input" type="number" step="0.01" min="1" name="max_marks" required value="${exam?.max_marks || 100}" />
          </div>
          <div class="field">
            <label class="label">Passing Marks *</label>
            <input class="input" type="number" step="0.01" min="1" name="passing_marks" required value="${exam?.passing_marks || 40}" />
          </div>
          <div class="field full">
            <label class="label">Status</label>
            <select class="select" name="status">
              ${['draft','scheduled','completed','published'].map(s => `<option value="${s}" ${exam?.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="exam-save">${isEdit ? 'Save Changes' : 'Create'}</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));

    wrap.querySelector('#exam-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#exam-form'));
      const payload = {
        title: (fd.get('title') || '').toString().trim(),
        exam_type: fd.get('exam_type'),
        exam_date: fd.get('exam_date'),
        max_marks: parseFloat(fd.get('max_marks')),
        passing_marks: parseFloat(fd.get('passing_marks')),
        status: fd.get('status'),
      };

      if (!payload.title) {
        toast('Title required', 'error');
        return;
      }
      if (isNaN(payload.max_marks) || payload.max_marks <= 0) {
        toast('Max marks must be greater than 0', 'error');
        return;
      }
      if (isNaN(payload.passing_marks) || payload.passing_marks <= 0) {
        toast('Passing marks must be greater than 0', 'error');
        return;
      }
      if (payload.passing_marks > payload.max_marks) {
        toast('Passing marks cannot exceed max marks', 'error');
        return;
      }

      let res;
      if (isEdit) {
        // Update ONLY — do not send offering_id (never changes)
        if (!isUuid(exam.id)) {
          toast('Invalid examination ID', 'error');
          return;
        }
        res = await supabase.from('examinations').update(payload).eq('id', exam.id);
      } else {
        // Create — attach offering_id (already validated above)
        payload.offering_id = targetOfferingId;
        res = await supabase.from('examinations').insert(payload);
      }

      if (res.error) {
        toast(res.error.message, 'error');
        return;
      }

      closeModal();
      toast(isEdit ? 'Examination updated' : 'Examination created', 'success');
      await loadExams();
    });
  });
}

async function editExam(id) {
  if (!isUuid(id)) {
    toast('Invalid examination ID', 'error');
    return;
  }
  const { data, error } = await supabase
    .from('examinations')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    toast(error?.message || 'Examination not found', 'error');
    return;
  }
  openExamForm(data);
}

function deleteExam(id) {
  if (!isUuid(id)) return;
  confirmDialog('Delete this examination and all its results?', async () => {
    const { error } = await supabase.from('examinations').delete().eq('id', id);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Examination deleted', 'success');
    await loadExams();
  });
}

function publishExam(id) {
  if (!isUuid(id)) return;
  confirmDialog('Publish this examination? All entered marks will become visible to students.', async () => {
    const { error } = await supabase
      .from('examinations')
      .update({ status: 'published' })
      .eq('id', id);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('Examination published', 'success');
    await loadExams();
  });
}

async function openMarksEntry(examId) {
  if (!isUuid(examId)) return;

  const { data: exam, error: eErr } = await supabase
    .from('examinations')
    .select('*')
    .eq('id', examId)
    .single();
  if (eErr || !exam) {
    toast(eErr?.message || 'Examination not found', 'error');
    return;
  }

  const { data: enrolls, error: enErr } = await supabase
    .from('enrollments')
    .select('student_id, student:students!enrollments_student_id_fkey(id, registration_number, first_name, last_name)')
    .eq('offering_id', exam.offering_id)
    .eq('status', 'enrolled');

  if (enErr) {
    toast(enErr.message, 'error');
    return;
  }
  if (!enrolls || !enrolls.length) {
    toast('No enrolled students in this offering', 'error');
    return;
  }

  const studentIds = enrolls.map(e => e.student.id);
  const { data: existing } = await supabase
    .from('results')
    .select('student_id, marks')
    .eq('examination_id', examId)
    .in('student_id', studentIds);

  const marksMap = {};
  (existing || []).forEach(r => { marksMap[r.student_id] = r.marks; });

  openModal(`
    <div class="modal-header"><h3>Enter Marks — ${escapeHtml(exam.title)}</h3></div>
    <div class="modal-body">
      <div style="font-size:12px;color:var(--text-2);margin-bottom:12px;">
        Max marks: <strong>${exam.max_marks}</strong> · Passing: <strong>${exam.passing_marks}</strong>
      </div>
      <div class="table-wrap" style="max-height:400px;overflow-y:auto;">
        <table class="table">
          <thead><tr><th>Reg #</th><th>Student</th><th>Marks</th></tr></thead>
          <tbody>
            ${enrolls.map(e => `
              <tr data-student="${e.student.id}">
                <td><span class="badge badge-neutral">${escapeHtml(e.student.registration_number)}</span></td>
                <td>${escapeHtml(e.student.first_name)} ${escapeHtml(e.student.last_name)}</td>
                <td><input class="input" type="number" step="0.01" min="0" max="${exam.max_marks}" data-role="marks" value="${marksMap[e.student.id] ?? ''}" style="max-width:120px;" /></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="marks-save">Save Marks</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#marks-save').addEventListener('click', async () => {
      const rows = wrap.querySelectorAll('tbody tr');
      const payloads = [];
      for (const tr of rows) {
        const val = tr.querySelector('input[data-role="marks"]').value.trim();
        if (val === '') continue;
        const marks = parseFloat(val);
        if (isNaN(marks) || marks < 0 || marks > exam.max_marks) {
          toast(`Invalid marks (must be between 0 and ${exam.max_marks})`, 'error');
          return;
        }
        payloads.push({
          examination_id: examId,
          student_id: tr.dataset.student,
          marks,
        });
      }
      if (!payloads.length) {
        toast('No marks to save', 'error');
        return;
      }
      const { error } = await supabase
        .from('results')
        .upsert(payloads, { onConflict: 'examination_id,student_id' });
      if (error) {
        toast(error.message, 'error');
        return;
      }
      closeModal();
      toast(`Marks saved for ${payloads.length} students`, 'success');
    });
  });
}
