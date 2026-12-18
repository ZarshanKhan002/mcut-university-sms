// ============================================================
// MCUT University SMS — Reports module (CSV + print)
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast } from './common.js';

export async function renderReportsPage(contentEl) {
  contentEl.innerHTML = `
    <div class="toolbar">
      <select class="select" id="report-type" style="max-width:280px;">
        <option value="">— Select report —</option>
        <option value="students">Student Registration Report</option>
        <option value="teachers">Teacher Report</option>
        <option value="departments">Department-wise Students</option>
        <option value="courses">Course Enrollment Report</option>
        <option value="attendance">Attendance Report</option>
        <option value="results">Results Report</option>
        <option value="fees">Fee Collection Report</option>
        <option value="outstanding">Outstanding Fees Report</option>
      </select>
      <div class="toolbar-spacer"></div>
      <button class="btn btn-ghost" id="btn-csv" disabled>Export CSV</button>
      <button class="btn btn-primary" id="btn-print" disabled>Print / PDF</button>
    </div>
    <div class="card">
      <div class="card-title" id="report-title">Report</div>
      <div id="report-body"><div class="empty-state">Select a report type to generate it.</div></div>
    </div>`;

  document.getElementById('report-type').addEventListener('change', runReport);
  document.getElementById('btn-csv').addEventListener('click', () => exportCsv());
  document.getElementById('btn-print').addEventListener('click', () => window.print());
}

let currentRows = [];
let currentHeaders = [];

async function runReport() {
  const type = document.getElementById('report-type').value;
  const body = document.getElementById('report-body');
  const title = document.getElementById('report-title');
  const csvBtn = document.getElementById('btn-csv');
  const printBtn = document.getElementById('btn-print');

  currentRows = []; currentHeaders = [];
  csvBtn.disabled = true; printBtn.disabled = true;

  if (!type) { body.innerHTML = `<div class="empty-state">Select a report type.</div>`; return; }

  body.innerHTML = `Generating…`;

  try {
    switch (type) {
      case 'students': await reportStudents(); break;
      case 'teachers': await reportTeachers(); break;
      case 'departments': await reportDepartments(); break;
      case 'courses': await reportCourses(); break;
      case 'attendance': await reportAttendance(); break;
      case 'results': await reportResults(); break;
      case 'fees': await reportFees(); break;
      case 'outstanding': await reportOutstanding(); break;
    }
    csvBtn.disabled = !currentRows.length;
    printBtn.disabled = !currentRows.length;
  } catch (err) {
    body.innerHTML = `<div class="error-text show">${escapeHtml(err.message)}</div>`;
  }
}

function renderTable(titleText, headers, rows) {
  currentHeaders = headers;
  currentRows = rows;
  document.getElementById('report-title').textContent = titleText;

  const body = document.getElementById('report-body');
  if (!rows.length) { body.innerHTML = `<div class="empty-state">No data.</div>`; return; }

  body.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(String(c ?? '—'))}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

async function reportStudents() {
  const { data, error } = await supabase
    .from('students')
    .select('registration_number, first_name, last_name, current_semester, status, admission_date, department:departments!students_department_id_fkey(code, name)')
    .order('registration_number');
  if (error) throw new Error(error.message);
  renderTable('Student Registration Report',
    ['Reg #', 'First Name', 'Last Name', 'Department', 'Semester', 'Status', 'Admission'],
    (data || []).map(s => [s.registration_number, s.first_name, s.last_name, s.department ? s.department.code : '', s.current_semester, s.status, s.admission_date]));
}

async function reportTeachers() {
  const { data, error } = await supabase
    .from('teachers')
    .select('employee_number, first_name, last_name, designation, status, department:departments!teachers_department_id_fkey(code, name)')
    .order('employee_number');
  if (error) throw new Error(error.message);
  renderTable('Teacher Report',
    ['Emp #', 'First Name', 'Last Name', 'Department', 'Designation', 'Status'],
    (data || []).map(t => [t.employee_number, t.first_name, t.last_name, t.department ? t.department.code : '', t.designation, t.status]));
}

async function reportDepartments() {
  const { data, error } = await supabase
    .from('departments')
    .select('code, name, description');
  if (error) throw new Error(error.message);
  // Count students per dept
  const counts = {};
  const { data: studs } = await supabase.from('students').select('department_id');
  (studs || []).forEach(s => { counts[s.department_id] = (counts[s.department_id] || 0) + 1; });
  renderTable('Department-wise Student Report',
    ['Code', 'Name', 'Description'],
    (data || []).map(d => [d.code, d.name, d.description || '']));
}

async function reportCourses() {
  const { data, error } = await supabase
    .from('course_offerings')
    .select('id, section, capacity, course:courses(code, title), term:academic_terms(academic_year, semester), teacher:teachers!course_offerings_teacher_id_fkey(first_name, last_name)');
  if (error) throw new Error(error.message);
  const rows = [];
  for (const o of (data || [])) {
    const { count } = await supabase.from('enrollments').select('id', { count: 'exact', head: true }).eq('offering_id', o.id);
    rows.push([
      o.course?.code || '', o.course?.title || '',
      `${o.term?.academic_year || ''} Sem ${o.term?.semester || ''}`,
      o.section, o.teacher ? `${o.teacher.first_name} ${o.teacher.last_name}` : '',
      count ?? 0, o.capacity ?? ''
    ]);
  }
  renderTable('Course Enrollment Report',
    ['Code', 'Title', 'Term', 'Section', 'Teacher', 'Enrolled', 'Capacity'],
    rows);
}

async function reportAttendance() {
  const { data: enrolls, error } = await supabase
    .from('enrollments')
    .select('id, student:students!enrollments_student_id_fkey(registration_number, first_name, last_name), offering:course_offerings!enrollments_offering_id_fkey(course:courses(code, title), section)')
    .eq('status', 'enrolled');
  if (error) throw new Error(error.message);
  const rows = [];
  for (const e of (enrolls || [])) {
    const { data: atts } = await supabase.from('attendance').select('status').eq('enrollment_id', e.id);
    const total = (atts || []).length;
    const present = (atts || []).filter(a => a.status === 'present').length;
    const pct = total ? Math.round((present / total) * 100) : 0;
    rows.push([
      e.student.registration_number, `${e.student.first_name} ${e.student.last_name}`,
      e.offering?.course?.code || '', e.offering?.section || '',
      `${present}/${total}`, `${pct}%`
    ]);
  }
  renderTable('Attendance Report',
    ['Reg #', 'Student', 'Course', 'Section', 'Present/Total', '%'],
    rows);
}

async function reportResults() {
  const { data, error } = await supabase
    .from('results')
    .select('marks, percentage, grade, is_published, student:students!results_student_id_fkey(registration_number, first_name, last_name), examination:examinations!results_examination_id_fkey(title, exam_type, max_marks)');
  if (error) throw new Error(error.message);
  renderTable('Results Report',
    ['Reg #', 'Student', 'Exam', 'Type', 'Marks', '%', 'Grade', 'Published'],
    (data || []).map(r => [
      r.student.registration_number, `${r.student.first_name} ${r.student.last_name}`,
      r.examination.title, r.examination.exam_type,
      `${r.marks ?? '—'}/${r.examination.max_marks}`,
      r.percentage ? `${r.percentage}%` : '—', r.grade || '—', r.is_published ? 'Yes' : 'No'
    ]));
}

async function reportFees() {
  const { data, error } = await supabase
    .from('fee_payments')
    .select('amount, payment_date, method, invoice:fee_invoices!fee_payments_invoice_id_fkey(invoice_number, student:students!fee_invoices_student_id_fkey(registration_number, first_name, last_name))')
    .order('payment_date', { ascending: false });
  if (error) throw new Error(error.message);
  renderTable('Fee Collection Report',
    ['Date', 'Invoice', 'Student', 'Method', 'Amount'],
    (data || []).map(p => [
      p.payment_date, p.invoice?.invoice_number || '',
      p.invoice?.student ? `${p.invoice.student.first_name} ${p.invoice.student.last_name}` : '',
      p.method, `Rs ${Number(p.amount).toLocaleString()}`
    ]));
}

async function reportOutstanding() {
  const { data: invoices, error } = await supabase
    .from('fee_invoices')
    .select('id, invoice_number, total_amount, due_date, status, student:students!fee_invoices_student_id_fkey(registration_number, first_name, last_name)');
  if (error) throw new Error(error.message);
  const rows = [];
  for (const inv of (invoices || [])) {
    const { data: pays } = await supabase.from('fee_payments').select('amount').eq('invoice_id', inv.id);
    const paid = (pays || []).reduce((s, p) => s + Number(p.amount), 0);
    const bal = Number(inv.total_amount) - paid;
    if (bal > 0) {
      rows.push([
        inv.invoice_number,
        `${inv.student.first_name} ${inv.student.last_name}`,
        inv.student.registration_number,
        `Rs ${Number(inv.total_amount).toLocaleString()}`,
        `Rs ${paid.toLocaleString()}`,
        `Rs ${bal.toLocaleString()}`,
        inv.due_date || '—', inv.status
      ]);
    }
  }
  renderTable('Outstanding Fees Report',
    ['Invoice #', 'Student', 'Reg #', 'Total', 'Paid', 'Balance', 'Due', 'Status'],
    rows);
}

function exportCsv() {
  if (!currentRows.length) return;
  const esc = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = "'" + s;  // CSV injection guard
    if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const csv = [
    currentHeaders.map(esc).join(','),
    ...currentRows.map(r => r.map(esc).join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mcut-report-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV exported', 'success');
}
