// ============================================================
// MCUT University SMS — Global navbar search
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml } from './common.js';

let searchTimeout;
let searchProfile = null;

export function initGlobalSearch(profile) {
  searchProfile = profile;
  const input = document.getElementById('global-search');
  if (!input) return;

  // Create results dropdown next to the input
  const wrap = input.closest('.topbar-search');
  if (!wrap) return;

  let dropdown = wrap.querySelector('.search-dropdown');
  if (!dropdown) {
    dropdown = document.createElement('div');
    dropdown.className = 'search-dropdown';
    wrap.appendChild(dropdown);
  }

  input.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    const q = input.value.trim();
    if (q.length < 2) {
      dropdown.classList.remove('show');
      return;
    }
    searchTimeout = setTimeout(() => runSearch(q, dropdown), 250);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      dropdown.classList.remove('show');
      input.value = '';
    }
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) dropdown.classList.remove('show');
  });
}

async function runSearch(q, dropdown) {
  dropdown.innerHTML = `<div class="search-empty">Searching…</div>`;
  dropdown.classList.add('show');

  const role = searchProfile?.role || 'student';
  const results = [];

  try {
    if (role === 'admin' || role === 'teacher') {
      // Students
      const { data: students } = await supabase.from('students')
        .select('id, registration_number, first_name, last_name')
        .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,registration_number.ilike.%${q}%`)
        .limit(5);
      (students || []).forEach(s => results.push({
        group: 'Students',
        label: `${s.first_name} ${s.last_name}`,
        sub: s.registration_number,
        href: role === 'admin' ? 'students.html' : 'enrollments.html',
        icon: '🎓',
      }));

      // Teachers (admin only)
      if (role === 'admin') {
        const { data: teachers } = await supabase.from('teachers')
          .select('id, employee_number, first_name, last_name')
          .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,employee_number.ilike.%${q}%`)
          .limit(5);
        (teachers || []).forEach(t => results.push({
          group: 'Teachers',
          label: `${t.first_name} ${t.last_name}`,
          sub: t.employee_number,
          href: 'teachers.html',
          icon: '👨‍🏫',
        }));
      }

      // Courses
      const { data: courses } = await supabase.from('courses')
        .select('id, code, title')
        .or(`code.ilike.%${q}%,title.ilike.%${q}%`)
        .limit(5);
      (courses || []).forEach(c => results.push({
        group: 'Courses',
        label: `${c.code} — ${c.title}`,
        sub: '',
        href: 'courses.html',
        icon: '📚',
      }));

      // Departments (admin)
      if (role === 'admin') {
        const { data: depts } = await supabase.from('departments')
          .select('id, code, name')
          .or(`code.ilike.%${q}%,name.ilike.%${q}%`)
          .limit(5);
        (depts || []).forEach(d => results.push({
          group: 'Departments',
          label: `${d.code} — ${d.name}`,
          sub: '',
          href: 'departments.html',
          icon: '🏛️',
        }));
      }

      // Examinations (teacher or admin)
      const { data: exams } = await supabase.from('examinations')
        .select('id, title, exam_type')
        .ilike('title', `%${q}%`)
        .limit(5);
      (exams || []).forEach(x => results.push({
        group: 'Examinations',
        label: x.title,
        sub: x.exam_type,
        href: 'examinations.html',
        icon: '📋',
      }));
    }

    if (role === 'admin' || role === 'student') {
      // Invoices
      const { data: invoices } = await supabase.from('fee_invoices')
        .select('id, invoice_number, total_amount')
        .ilike('invoice_number', `%${q}%`)
        .limit(5);
      (invoices || []).forEach(i => results.push({
        group: 'Fee Invoices',
        label: i.invoice_number,
        sub: `Rs ${Number(i.total_amount).toLocaleString()}`,
        href: 'fees.html',
        icon: '💳',
      }));
    }

    if (role === 'student') {
      // Student's own courses / results
      const { data: profile } = await supabase.from('students')
        .select('id').eq('profile_id', searchProfile.id).maybeSingle();
      if (profile) {
        const { data: enrolls } = await supabase.from('enrollments')
          .select('id, offering:course_offerings!enrollments_offering_id_fkey(course:courses(code, title))')
          .eq('student_id', profile.id)
          .eq('status', 'enrolled');
        (enrolls || []).forEach(e => {
          const c = e.offering?.course;
          if (!c) return;
          const text = `${c.code} ${c.title}`.toLowerCase();
          if (text.includes(q.toLowerCase())) {
            results.push({
              group: 'My Courses',
              label: `${c.code} — ${c.title}`,
              sub: '',
              href: 'results.html',
              icon: '📚',
            });
          }
        });
      }
    }
  } catch (err) {
    console.error(err);
  }

  if (!results.length) {
    dropdown.innerHTML = `<div class="search-empty">No results for “${escapeHtml(q)}”</div>`;
    return;
  }

  // Group results by category
  const grouped = {};
  results.forEach(r => {
    grouped[r.group] = grouped[r.group] || [];
    grouped[r.group].push(r);
  });

  dropdown.innerHTML = Object.entries(grouped).map(([group, items]) => `
    <div class="search-group">
      <div class="search-group-title">${escapeHtml(group)}</div>
      ${items.map(r => `
        <a class="search-item" href="${r.href}">
          <span class="search-item-icon">${r.icon}</span>
          <span class="search-item-text">
            <span class="search-item-label">${escapeHtml(r.label)}</span>
            ${r.sub ? `<span class="search-item-sub">${escapeHtml(r.sub)}</span>` : ''}
          </span>
        </a>`).join('')}
    </div>`).join('');
}
