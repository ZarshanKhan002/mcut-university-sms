// ============================================================
// MCUT University SMS — Dashboard loaders for all 3 roles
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

  // Attendance summary
  const { data: summary } = await supabase
    .rpc('student_attendance_summary', { p_student_id: student.id });

  // Latest published results
  const { data: results } = await supabase
    .from('results')
    .select('marks, percentage, grade, published_at, examination:examinations!results_examination_id_fkey(title, exam_type, max_marks, offering:course_offerings(course:courses(code, title)))')
    .eq('student_id', student.id)
    .eq('is_published', true)
    .order('published_at', { ascending: false })
    .limit(5);

  // Fee summary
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

  // Enrolled courses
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
