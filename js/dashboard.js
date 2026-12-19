// ============================================================
// MCUT University SMS — Dashboard loaders (all roles)
// ============================================================

import { supabase } from './supabase-client.js';

export async function loadAdminStats() {
  const [s, t, d, c] = await Promise.all([
    supabase.from('students').select('id', { count: 'exact', head: true }),
    supabase.from('teachers').select('id', { count: 'exact', head: true }),
    supabase.from('departments').select('id', { count: 'exact', head: true }),
    supabase.from('courses').select('id', { count: 'exact', head: true }),
  ]);
  return {
    students: s.count ?? 0,
    teachers: t.count ?? 0,
    departments: d.count ?? 0,
    courses: c.count ?? 0,
  };
}

export async function loadAdminDashboardExtras() {
  // Attendance rate (present / total)
  const { data: att } = await supabase.from('attendance').select('status');
  const totalAtt = (att || []).length;
  const presentAtt = (att || []).filter(a => a.status === 'present').length;
  const attendanceRate = totalAtt ? Math.round((presentAtt / totalAtt) * 100) : 0;

  // Fee totals
  const { data: invoices } = await supabase.from('fee_invoices').select('total_amount');
  const { data: payments } = await supabase.from('fee_payments').select('amount');
  const billed = (invoices || []).reduce((s, i) => s + Number(i.total_amount), 0);
  const paid = (payments || []).reduce((s, p) => s + Number(p.amount), 0);
  const outstanding = Math.max(0, billed - paid);

  // Recent students (for table)
  const { data: recentStudents } = await supabase
    .from('students')
    .select('id, registration_number, first_name, last_name, degree_program, status, current_semester, department:departments!students_department_id_fkey(code)')
    .order('created_at', { ascending: false })
    .limit(5);

  // Department-wise student count (for chart)
  const { data: students } = await supabase.from('students').select('department_id, department:departments!students_department_id_fkey(code, name)');
  const deptCounts = {};
  (students || []).forEach(s => {
    const code = s.department?.code || 'N/A';
    deptCounts[code] = (deptCounts[code] || 0) + 1;
  });

  // Attendance per month (last 6 months) for chart
  const { data: attendanceRecords } = await supabase
    .from('attendance')
    .select('date, status')
    .order('date', { ascending: false })
    .limit(500);
  const byMonth = {};
  (attendanceRecords || []).forEach(r => {
    const d = new Date(r.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    byMonth[key] = byMonth[key] || { present: 0, absent: 0, total: 0 };
    byMonth[key].total++;
    if (r.status === 'present') byMonth[key].present++;
    else byMonth[key].absent++;
  });

  return {
    attendanceRate,
    totalAtt, presentAtt,
    billed, paid, outstanding,
    recentStudents: recentStudents || [],
    deptCounts,
    byMonth,
  };
}

export async function loadTeacherDashboard(profile) {
  const { data: teacher } = await supabase
    .from('teachers')
    .select('id, employee_number, first_name, last_name, designation')
    .eq('profile_id', profile.id)
    .maybeSingle();

  if (!teacher) return { teacher: null, offerings: [] };

  const { data: offerings } = await supabase
    .from('course_offerings')
    .select('id, section, course:courses(code, title), term:academic_terms(academic_year, semester)')
    .eq('teacher_id', teacher.id);

  const enriched = await Promise.all((offerings || []).map(async o => {
    const { count } = await supabase
      .from('enrollments')
      .select('id', { count: 'exact', head: true })
      .eq('offering_id', o.id)
      .eq('status', 'enrolled');
    return { ...o, student_count: count ?? 0 };
  }));

  return { teacher, offerings: enriched };
}

export async function loadStudentDashboard(profile) {
  const { data: student } = await supabase
    .from('students')
    .select('*, department:departments!students_department_id_fkey(code, name)')
    .eq('profile_id', profile.id)
    .maybeSingle();

  if (!student) return { student: null };

  const { data: summary } = await supabase.rpc('student_attendance_summary', { p_student_id: student.id });

  const { data: results } = await supabase
    .from('results')
    .select('marks, percentage, grade, published_at, examination:examinations!results_examination_id_fkey(title, exam_type, max_marks, offering:course_offerings(course:courses(code, title)))')
    .eq('student_id', student.id)
    .eq('is_published', true)
    .order('published_at', { ascending: false })
    .limit(5);

  const { data: invoices } = await supabase
    .from('fee_invoices')
    .select('total_amount, status')
    .eq('student_id', student.id);

  let totalBilled = 0, totalPaid = 0;
  for (const inv of (invoices || [])) {
    totalBilled += Number(inv.total_amount);
    const { data: pays } = await supabase.from('fee_payments').select('amount').eq('invoice_id', inv.id);
    totalPaid += (pays || []).reduce((s, p) => s + Number(p.amount), 0);
  }

  const { data: enrollments } = await supabase
    .from('enrollments')
    .select('id, status, offering:course_offerings!enrollments_offering_id_fkey(section, course:courses(code, title), term:academic_terms(academic_year, semester))')
    .eq('student_id', student.id)
    .eq('status', 'enrolled');

  return {
    student,
    attendance: summary?.[0] || { total_records: 0, present_count: 0, attendance_pct: 0 },
    results: results || [],
    fees: { billed: totalBilled, paid: totalPaid, balance: Math.max(0, totalBilled - totalPaid) },
    enrollments: enrollments || [],
  };
}
