// ============================================================
// MCUT University SMS — Students module (final)
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast, openModal, closeModal, confirmDialog, formatDate, signPhotoUrl, brandingUrl } from './common.js';

let departments = [];
let profileEmailById = {};

export async function loadDepartments() {
  const { data } = await supabase.from('departments').select('id, code, name').order('code');
  departments = data || [];
}

export async function renderStudentsPage(contentEl) {
  contentEl.innerHTML = `
    <div class="toolbar">
      <input class="input" id="search" placeholder="Search by name or reg #" style="max-width:260px;" />
      <select class="select" id="filter-dept" style="max-width:220px;">
        <option value="">All Departments</option>
        ${departments.map(d => `<option value="${d.id}">${escapeHtml(d.code)} — ${escapeHtml(d.name)}</option>`).join('')}
      </select>
      <select class="select" id="filter-status" style="max-width:160px;">
        <option value="">All Status</option>
        <option value="active">active</option>
        <option value="graduated">graduated</option>
        <option value="suspended">suspended</option>
        <option value="archived">archived</option>
      </select>
      <div class="toolbar-spacer"></div>
      <button class="btn btn-primary" id="btn-add">+ Add Student</button>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Student</th><th>Reg #</th><th>Department</th><th>Program</th><th>Sem</th><th>Status</th><th>Login</th><th>Actions</th>
            </tr>
          </thead>
          <tbody id="students-tbody"><tr><td colspan="8">Loading…</td></tr></tbody>
        </table>
      </div>
    </div>`;

  document.getElementById('content').addEventListener('click', handleClicks);
  document.getElementById('search').addEventListener('input', debounce(renderList, 300));
  document.getElementById('filter-dept').addEventListener('change', renderList);
  document.getElementById('filter-status').addEventListener('change', renderList);

  await renderList();
}

async function renderList() {
  const search = (document.getElementById('search')?.value || '').trim();
  const deptFilter = document.getElementById('filter-dept')?.value || '';
  const statusFilter = document.getElementById('filter-status')?.value || '';

  let query = supabase
    .from('students')
    .select('*, department:departments!students_department_id_fkey(code, name)')
    .order('created_at', { ascending: false })
    .limit(200);

  if (deptFilter) query = query.eq('department_id', deptFilter);
  if (statusFilter) query = query.eq('status', statusFilter);
  if (search) query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,registration_number.ilike.%${search}%`);

  const { data, error } = await query;
  const tbody = document.getElementById('students-tbody');
  if (error) {
    tbody.innerHTML = `<tr><td colspan="8" class="error-text show">${escapeHtml(error.message)}</td></tr>`;
    return;
  }
  if (!data || !data.length) {
    tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><div class="icon">🎓</div><div>No students found.</div></div></td></tr>`;
    return;
  }

  // Profiles for emails
  profileEmailById = {};
  const profileIds = data.map(s => s.profile_id).filter(Boolean);
  if (profileIds.length) {
    const { data: profiles } = await supabase.from('profiles').select('id, email').in('id', profileIds);
    (profiles || []).forEach(p => { profileEmailById[p.id] = p; });
  }

  // Photos
  const photoUrlById = {};
  await Promise.all(data.map(async s => {
    if (s.photo_path) {
      const url = await signPhotoUrl(s.photo_path);
      if (url) photoUrlById[s.id] = url;
    }
  }));

  tbody.innerHTML = data.map(s => {
    const prof = s.profile_id ? profileEmailById[s.profile_id] : null;
    const photo = photoUrlById[s.id];
    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            ${photo
              ? `<img src="${photo}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;" />`
              : `<div style="width:36px;height:36px;border-radius:50%;background:var(--bg);display:grid;place-items:center;">👤</div>`}
            <div>
              <div style="font-weight:600;">${escapeHtml(s.first_name)} ${escapeHtml(s.last_name)}</div>
            </div>
          </div>
        </td>
        <td><span class="badge badge-neutral">${escapeHtml(s.registration_number)}</span></td>
        <td>${s.department ? `${escapeHtml(s.department.code)} — ${escapeHtml(s.department.name)}` : '—'}</td>
        <td><span class="badge badge-neutral">${escapeHtml(s.degree_program || 'BS')}</span></td>
        <td>${s.current_semester ?? '—'}</td>
        <td><span class="badge ${badgeForStatus(s.status)}">${escapeHtml(s.status)}</span></td>
        <td>${prof ? `<span class="badge badge-success">${escapeHtml(prof.email)}</span>` : `<span class="badge badge-warning">No login</span>`}</td>
        <td>
          ${prof ? '' : `<button class="btn btn-ghost btn-sm" data-action="create-login" data-id="${s.id}">Create Login</button>`}
          <button class="btn btn-ghost btn-sm" data-action="photo" data-id="${s.id}">Photo</button>
          <button class="btn btn-ghost btn-sm" data-action="idcard" data-id="${s.id}">ID Card</button>
          <button class="btn btn-ghost btn-sm" data-action="edit" data-id="${s.id}">Edit</button>
          <button class="btn btn-danger btn-sm" data-action="delete" data-id="${s.id}">Delete</button>
        </td>
      </tr>`;
  }).join('');
}

function badgeForStatus(status) {
  if (status === 'active') return 'badge-success';
  if (status === 'suspended') return 'badge-warning';
  return 'badge-neutral';
}

function handleClicks(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) {
    if (e.target.id === 'btn-add') openForm();
    return;
  }
  const { action, id } = btn.dataset;
  if (action === 'edit') editStudent(id);
  if (action === 'delete') deleteStudent(id);
  if (action === 'idcard') openIdCard(id);
  if (action === 'photo') openStudentPhotoUpload(id);
  if (action === 'create-login') openCreateLogin(id);
}

/* ============================================================
   Add / Edit Student Form (with degree program + batch year)
   ============================================================ */
function openForm(student = null) {
  const isEdit = !!student;
  const hasLogin = !!student?.profile_id;

  openModal(`
    <div class="modal-header"><h3>${isEdit ? 'Edit' : 'Add'} Student</h3></div>
    <div class="modal-body">
      <form id="student-form">
        <div class="form-grid">
          <div class="field"><label class="label">First Name *</label><input class="input" name="first_name" required value="${escapeHtml(student?.first_name || '')}" /></div>
          <div class="field"><label class="label">Last Name *</label><input class="input" name="last_name" required value="${escapeHtml(student?.last_name || '')}" /></div>
          <div class="field"><label class="label">Date of Birth</label><input class="input" type="date" name="date_of_birth" value="${student?.date_of_birth || ''}" /></div>
          <div class="field"><label class="label">Gender</label>
            <select class="select" name="gender">
              <option value="">—</option>
              ${['male','female','other'].map(g => `<option value="${g}" ${student?.gender === g ? 'selected' : ''}>${g}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Department</label>
            <select class="select" name="department_id">
              <option value="">— None —</option>
              ${departments.map(d => `<option value="${d.id}" ${student?.department_id === d.id ? 'selected' : ''}>${escapeHtml(d.code)} — ${escapeHtml(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Degree Program</label>
            <select class="select" name="degree_program">
              ${['BS','MS','PhD'].map(p => `<option value="${p}" ${student?.degree_program === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Batch Year</label>
            <input class="input" type="number" name="batch_year" min="2000" max="2100" value="${student?.batch_year || new Date().getFullYear()}" />
          </div>
          <div class="field"><label class="label">Current Semester</label><input class="input" type="number" min="1" max="12" name="current_semester" value="${student?.current_semester ?? 1}" /></div>
          <div class="field"><label class="label">Admission Date</label><input class="input" type="date" name="admission_date" value="${student?.admission_date || new Date().toISOString().slice(0,10)}" /></div>
          <div class="field"><label class="label">Status</label>
            <select class="select" name="status">
              ${['active','graduated','suspended','archived'].map(s => `<option value="${s}" ${student?.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Phone</label><input class="input" name="phone" value="${escapeHtml(student?.phone || '')}" /></div>
          <div class="field"><label class="label">Email</label><input class="input" type="email" name="email" value="${escapeHtml(student?.email || '')}" /></div>
        </div>
        ${hasLogin ? `<div style="margin-top:12px;font-size:13px;color:var(--success);">✓ Login linked: ${escapeHtml(profileEmailById[student.profile_id]?.email || 'yes')}</div>` : ''}
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="student-save">${isEdit ? 'Save Changes' : 'Create'}</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#student-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#student-form'));
      const payload = {
        first_name: (fd.get('first_name') || '').toString().trim(),
        last_name: (fd.get('last_name') || '').toString().trim(),
        date_of_birth: fd.get('date_of_birth') || null,
        gender: fd.get('gender') || null,
        department_id: fd.get('department_id') || null,
        degree_program: fd.get('degree_program') || 'BS',
        batch_year: parseInt(fd.get('batch_year'), 10) || null,
        current_semester: parseInt(fd.get('current_semester'), 10) || null,
        admission_date: fd.get('admission_date') || new Date().toISOString().slice(0,10),
        status: fd.get('status'),
        phone: (fd.get('phone') || '').toString().trim() || null,
        email: (fd.get('email') || '').toString().trim() || null,
      };
      if (!payload.first_name || !payload.last_name) { toast('First and Last name required', 'error'); return; }

      const res = isEdit
        ? await supabase.from('students').update(payload).eq('id', student.id).select().single()
        : await supabase.from('students').insert(payload).select().single();
      if (res.error) { toast(res.error.message, 'error'); return; }

      closeModal();
      toast(isEdit ? 'Student updated' : `Student created — ${res.data.registration_number}`, 'success');
      await renderList();
    });
  });
}

/* ============================================================
   Create Login (RPC — bypasses email rate limit)
   ============================================================ */
async function openCreateLogin(studentId) {
  const { data: student, error } = await supabase.from('students').select('*').eq('id', studentId).single();
  if (error) { toast(error.message, 'error'); return; }

  openModal(`
    <div class="modal-header"><h3>Create Login — ${escapeHtml(student.first_name)} ${escapeHtml(student.last_name)}</h3></div>
    <div class="modal-body">
      <div style="font-size:13px;color:var(--text-2);margin-bottom:14px;">
        Set the email and password this student will use to sign in.
      </div>
      <form id="login-form">
        <div class="form-grid">
          <div class="field full"><label class="label">Login Email *</label>
            <input class="input" type="email" name="login_email" required placeholder="student@mcut.edu.pk" value="${escapeHtml(student.email || '')}" />
          </div>
          <div class="field full"><label class="label">Password *</label>
            <input class="input" type="password" name="login_password" required minlength="6" placeholder="Min 6 characters" />
          </div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="login-save">Create Login</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#login-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#login-form'));
      const loginEmail = (fd.get('login_email') || '').toString().trim();
      const loginPassword = (fd.get('login_password') || '').toString();
      if (!loginEmail || !loginPassword) { toast('Email and password required', 'error'); return; }
      if (loginPassword.length < 6) { toast('Password must be at least 6 characters', 'error'); return; }

      const { data, error } = await supabase.rpc('create_student_login', {
        p_student_id: studentId,
        p_email: loginEmail,
        p_password: loginPassword,
        p_full_name: `${student.first_name} ${student.last_name}`,
      });
      if (error) { toast(error.message, 'error'); return; }
      if (!data?.ok) { toast(data?.message || 'Could not create login', 'error'); return; }
      closeModal();
      toast(`Login created — sign in as ${loginEmail}`, 'success');
      await renderList();
    });
  });
}

async function editStudent(id) {
  const { data, error } = await supabase.from('students').select('*').eq('id', id).single();
  if (error) { toast(error.message, 'error'); return; }
  openForm(data);
}

function deleteStudent(id) {
  confirmDialog('Delete this student record? This cannot be undone.', async () => {
    const { error } = await supabase.from('students').delete().eq('id', id);
    if (error) { toast(error.message, 'error'); return; }
    toast('Student deleted', 'success');
    await renderList();
  });
}

/* ============================================================
   Photo upload (admin → student)
   ============================================================ */
async function openStudentPhotoUpload(studentId) {
  const { data: student, error } = await supabase.from('students').select('*').eq('id', studentId).single();
  if (error) { toast(error.message, 'error'); return; }

  openModal(`
    <div class="modal-header"><h3>Upload Photo — ${escapeHtml(student.first_name)} ${escapeHtml(student.last_name)}</h3></div>
    <div class="modal-body">
      <div style="font-size:13px;color:var(--text-2);margin-bottom:14px;">JPG or PNG, max 2 MB.</div>
      <input type="file" id="student-photo-file" accept="image/png,image/jpeg,image/webp" />
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="student-photo-save" disabled>Upload</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    const input = wrap.querySelector('#student-photo-file');
    const saveBtn = wrap.querySelector('#student-photo-save');
    let chosenFile = null;
    input.addEventListener('change', (e) => { chosenFile = e.target.files[0]; saveBtn.disabled = !chosenFile; });
    saveBtn.addEventListener('click', async () => {
      if (!chosenFile) return;
      if (chosenFile.size > 2 * 1024 * 1024) { toast('Photo too large (max 2 MB)', 'error'); return; }
      if (!/^image\/(jpeg|png|webp)$/.test(chosenFile.type)) { toast('Only JPG, PNG, or WebP allowed', 'error'); return; }
      try {
        const ext = chosenFile.name.split('.').pop().toLowerCase();
        const path = `students/${studentId}/${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from('photos').upload(path, chosenFile, { upsert: true, cacheControl: '3600' });
        if (upErr) throw upErr;
        const { error: updErr } = await supabase.from('students').update({ photo_path: path }).eq('id', studentId);
        if (updErr) throw updErr;
        // Also update profiles.photo_path if profile exists
        if (student.profile_id) {
          await supabase.from('profiles').update({ photo_path: path }).eq('id', student.profile_id);
        }
        closeModal();
        toast('Photo uploaded', 'success');
        await renderList();
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

/* ============================================================
   ID Card (with logo, photo, QR with details, Print + Download PNG)
   ============================================================ */
async function openIdCard(id) {
  const { data: s, error } = await supabase
    .from('students')
    .select('*, department:departments!students_department_id_fkey(code, name)')
    .eq('id', id).single();
  if (error) { toast(error.message, 'error'); return; }

  const deptLabel = s.department ? `${s.department.code} — ${s.department.name}` : '—';

  // Auto progress
  let prog = { current_year: 1, current_semester: s.current_semester ?? 1, graduation_year: null };
  try {
    const { data: p } = await supabase.rpc('compute_student_academic_progress', {
      p_admission_date: s.admission_date,
      p_degree_program: s.degree_program || 'BS',
      p_start_semester: 1,
    });
    if (p && p[0]) prog = p[0];
  } catch (e) { /* ignore */ }

  // Logo
  let logoUrl = null;
  const { data: logoSetting } = await supabase.from('university_settings').select('value').eq('key','logo_path').maybeSingle();
  if (logoSetting?.value && typeof logoSetting.value === 'string') logoUrl = brandingUrl(logoSetting.value);

  // Photo
  let photoUrl = null;
  if (s.photo_path) photoUrl = await signPhotoUrl(s.photo_path);

  const qrPayload = [
    'MCUT University',
    'Student ID Card',
    `Name: ${s.first_name} ${s.last_name}`,
    `Reg No: ${s.registration_number}`,
    `Department: ${deptLabel}`,
    `Program: ${s.degree_program || 'BS'}`,
    `Year: ${prog.current_year}`,
    `Semester: ${prog.current_semester}`,
    `Admitted: ${s.admission_date || 'N/A'}`,
    `Graduates: ${prog.graduation_year || 'N/A'}`,
    `ID: ${s.id}`,
  ].join('\n');
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(qrPayload)}`;

  const logoHtml = logoUrl
    ? `<img src="${logoUrl}?t=${Date.now()}" crossorigin="anonymous" style="width:36px;height:36px;object-fit:contain;background:#fff;border-radius:6px;" />`
    : `<div class="brand-logo" style="width:36px;height:36px;font-size:18px;">M</div>`;

  const photoHtml = photoUrl
    ? `<img src="${photoUrl}" crossorigin="anonymous" style="width:100%;height:100%;object-fit:cover;" />`
    : `<div style="width:100%;height:100%;display:grid;place-items:center;color:var(--text-2);font-size:11px;text-align:center;padding:4px;">No photo</div>`;

  openModal(`
    <div class="modal-header"><h3>Student ID Card</h3></div>
    <div class="modal-body">
      <div id="id-card-export" class="id-card">
        <div class="id-card-header">
          ${logoHtml}
          <div>
            <div style="font-weight:700;font-size:14px;">MCUT University</div>
            <div style="font-size:11px;opacity:.8;">Student Identification Card</div>
          </div>
        </div>
        <div class="id-card-body">
          <div class="id-photo">${photoHtml}</div>
          <div class="id-info">
            <div class="id-name">${escapeHtml(s.first_name)} ${escapeHtml(s.last_name)}</div>
            <div class="id-row"><span>Reg #</span><strong>${escapeHtml(s.registration_number)}</strong></div>
            <div class="id-row"><span>Dept</span><strong>${escapeHtml(deptLabel)}</strong></div>
            <div class="id-row"><span>Program</span><strong>${escapeHtml(s.degree_program || 'BS')}</strong></div>
            <div class="id-row"><span>Year / Sem</span><strong>Year ${prog.current_year} · Sem ${prog.current_semester}</strong></div>
            <div class="id-row"><span>Graduates</span><strong>${prog.graduation_year || '—'}</strong></div>
          </div>
          <img class="id-qr" src="${qrUrl}" crossorigin="anonymous" alt="QR" />
        </div>
        <div class="id-card-footer">If found, please return to MCUT University Administration.</div>
      </div>
      <style>
        .id-card { background:#fff; border:1px solid var(--border); border-radius:12px; overflow:hidden; max-width:540px; margin:0 auto; }
        .id-card-header { background:linear-gradient(135deg,var(--navy-900),var(--navy-800)); color:#fff; padding:12px 16px; display:flex; align-items:center; gap:10px; }
        .id-card-body { padding:16px; display:flex; gap:14px; align-items:center; }
        .id-photo { width:84px; height:100px; border-radius:8px; background:var(--bg); display:grid; place-items:center; flex-shrink:0; overflow:hidden; border:1px solid var(--border); }
        .id-info { flex:1; min-width:0; }
        .id-name { font-weight:700; font-size:15px; margin-bottom:6px; }
        .id-row { display:flex; justify-content:space-between; font-size:12px; padding:3px 0; gap:6px; }
        .id-row span { color:var(--text-2); flex-shrink:0; }
        .id-row strong { text-align:right; }
        .id-qr { width:100px; height:100px; flex-shrink:0; }
        .id-card-footer { padding:8px 16px; font-size:10px; text-align:center; color:var(--text-2); border-top:1px solid var(--border); }
      </style>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Close</button>
      <button class="btn btn-ghost" id="download-id">Download PNG</button>
      <button class="btn btn-primary" id="print-id">Print</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#print-id').addEventListener('click', () => window.print());
    wrap.querySelector('#download-id').addEventListener('click', async () => {
      try {
        const domtoimage = await import('https://cdn.jsdelivr.net/npm/dom-to-image-more@3.2.0/dist/dom-to-image-more.min.js')
          .then(m => m.default || m);
        const dataUrl = await domtoimage.toPng(wrap.querySelector('#id-card-export'), { bgcolor: '#ffffff', scale: 2 });
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `mcut-id-card-${Date.now()}.png`;
        a.click();
        toast('ID card downloaded', 'success');
      } catch (err) {
        console.error(err);
        toast('PNG download failed — use Print instead', 'error');
      }
    });
  });
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}