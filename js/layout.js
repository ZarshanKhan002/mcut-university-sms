import { supabase } from './supabase-client.js';
import { signOut, dashboardPathForRole } from './auth.js';

const NAV_ITEMS = [
  { key: 'dashboard',     label: 'Dashboard',      icon: '📊', href: null,                  roles: ['admin','teacher','student'] },
  { key: 'students',      label: 'Students',       icon: '🎓', href: 'students.html',       roles: ['admin'] },
  { key: 'teachers',      label: 'Teachers',       icon: '👨‍🏫', href: 'teachers.html',       roles: ['admin'] },
  { key: 'departments',   label: 'Departments',    icon: '🏛️', href: 'departments.html',    roles: ['admin'] },
  { key: 'terms',         label: 'Academic Terms', icon: '📅', href: 'academic-terms.html', roles: ['admin'] },
  { key: 'courses',       label: 'Courses',        icon: '📚', href: 'courses.html',        roles: ['admin','teacher'] },
  { key: 'enrollments',   label: 'Enrollments',    icon: '📝', href: 'enrollments.html',    roles: ['admin','teacher'] },
  { key: 'attendance',    label: 'Attendance',     icon: '✅', href: 'attendance.html',     roles: ['admin','teacher'] },
  { key: 'exams',         label: 'Examinations',   icon: '📋', href: 'examinations.html',   roles: ['admin','teacher'] },
  { key: 'results',       label: 'Results',        icon: '🏆', href: 'results.html',        roles: ['admin','teacher','student'] },
  { key: 'fees',          label: 'Fees',           icon: '💳', href: 'fees.html',           roles: ['admin','student'] },
  { key: 'reports',       label: 'Reports',        icon: '📈', href: 'reports.html',        roles: ['admin','teacher'] },
  { key: 'notifications', label: 'Notifications',  icon: '🔔', href: 'notifications.html',  roles: ['admin','teacher','student'] },
  { key: 'activity',      label: 'Activity Logs',  icon: '📜', href: 'activity-logs.html',  roles: ['admin'] },
  { key: 'profile',       label: 'My Profile',     icon: '👤', href: 'profile.html',        roles: ['admin','teacher','student'] },
  { key: 'settings',      label: 'Settings',       icon: '⚙️', href: 'settings.html',       roles: ['admin'] },
];

const PAGE_KEY_FROM_FILE = (filename) => {
  const map = {
    'admin-dashboard.html': 'dashboard',
    'teacher-dashboard.html': 'dashboard',
    'student-dashboard.html': 'dashboard',
    'students.html': 'students',
    'teachers.html': 'teachers',
    'departments.html': 'departments',
    'academic-terms.html': 'terms',
    'courses.html': 'courses',
    'enrollments.html': 'enrollments',
    'attendance.html': 'attendance',
    'examinations.html': 'exams',
    'results.html': 'results',
    'fees.html': 'fees',
    'reports.html': 'reports',
    'notifications.html': 'notifications',
    'activity-logs.html': 'activity',
    'profile.html': 'profile',
    'settings.html': 'settings',
  };
  return map[filename] || 'dashboard';
};

export function renderShell(profile, pageTitle) {
  const root = document.getElementById('app-shell');
  if (!root) return;

  const currentFile = window.location.pathname.split('/').pop();
  const activeKey = PAGE_KEY_FROM_FILE(currentFile);
  const dashboardHref = dashboardPathForRole(profile.role).replace('pages/', '');

  const visibleItems = NAV_ITEMS
    .filter(item => item.roles.includes(profile.role))
    .map(item => {
      const href = item.key === 'dashboard' ? dashboardHref : item.href;
      const active = item.key === activeKey ? 'active' : '';
      return `
        <a class="sidebar-item ${active}" href="${href}">
          <span class="sidebar-icon">${item.icon}</span>
          <span class="sidebar-label">${item.label}</span>
        </a>`;
    }).join('');

  const roleLabel = profile.role.charAt(0).toUpperCase() + profile.role.slice(1);
  const initials = (profile.full_name || profile.email || 'U')
    .split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();

  root.innerHTML = `
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-brand">
        <div class="brand-logo" id="brand-logo-slot">M</div>
        <div class="brand-text">
          <div class="brand-name" id="brand-name-slot">MCUT University</div>
          <div class="brand-sub">Student Management</div>
        </div>
      </div>
      <nav class="sidebar-nav">${visibleItems}</nav>
    </aside>

    <div class="main-area">
      <header class="topbar">
        <button class="hamburger" id="hamburger" aria-label="Toggle menu">☰</button>
        <div class="topbar-title">
          <h1>${pageTitle}</h1>
          <div class="breadcrumb">${roleLabel} / ${pageTitle}</div>
        </div>
        <div class="topbar-actions">
          <a href="notifications.html" class="icon-btn" id="notif-bell" title="Notifications" aria-label="Notifications" style="position:relative;">🔔</a>
          <div class="profile-menu">
            <div class="avatar" id="avatar-slot">${initials}</div>
            <div class="profile-info">
              <div class="profile-name">${profile.full_name || profile.email}</div>
              <div class="profile-role">${roleLabel}</div>
            </div>
            <button class="btn-ghost btn-sm" id="logout-btn">Logout</button>
          </div>
        </div>
      </header>
      <main class="content" id="content"></main>
    </div>

    <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
  `;

  // Mobile sidebar toggle
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  document.getElementById('hamburger')?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('open');
  });

  backdrop?.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  });

  // Close sidebar when a nav link is clicked (mobile friendly)
  sidebar?.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => {
      sidebar.classList.remove('open');
      backdrop.classList.remove('open');
    });
  });

  // Logout
  document.getElementById('logout-btn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      await signOut();
    } catch (err) {
      console.error('Logout error:', err);
    }
    history.replaceState(null, '', '../login.html');
    window.location.href = '../login.html';
  });

  // Unread notifications count badge
  supabase.from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', profile.id)
    .eq('is_read', false)
    .then(({ count }) => {
      if (count && count > 0) {
        const bell = document.getElementById('notif-bell');
        if (bell) {
          bell.innerHTML = `🔔 <span style="position:absolute;top:-2px;right:-2px;background:var(--danger);color:#fff;border-radius:999px;font-size:10px;font-weight:700;padding:1px 6px;min-width:16px;text-align:center;">${count}</span>`;
        }
      }
    })
    .catch(() => {});

  // Load university logo + name
  supabase.from('university_settings')
    .select('key, value')
    .in('key', ['logo_path', 'university_name'])
    .then(({ data }) => {
      if (!data) return;
      const map = {};
      data.forEach(r => { map[r.key] = r.value; });

      if (map.university_name) {
        const slot = document.getElementById('brand-name-slot');
        if (slot) slot.textContent = map.university_name;
      }
      if (map.logo_path && typeof map.logo_path === 'string') {
        const { data: pub } = supabase.storage.from('branding').getPublicUrl(map.logo_path);
        if (pub?.publicUrl) {
          const slot = document.getElementById('brand-logo-slot');
          if (slot) {
            slot.innerHTML = `<img src="${pub.publicUrl}?t=${Date.now()}" style="width:100%;height:100%;object-fit:contain;border-radius:8px;background:#fff;" />`;
          }
        }
      }
    })
    .catch(() => {});

  // Load profile photo (profiles first, then role-specific table)
  loadUserPhoto(profile).then(url => {
    if (!url) return;
    const slot = document.getElementById('avatar-slot');
    if (slot) {
      slot.innerHTML = `<img src="${url}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
    }
  }).catch(() => {});
}

async function loadUserPhoto(profile) {
  if (profile.photo_path) {
    const url = await signUrl(profile.photo_path);
    if (url) return url;
  }
  if (profile.role === 'student') {
    const { data: s } = await supabase.from('students')
      .select('photo_path').eq('profile_id', profile.id).maybeSingle();
    if (s?.photo_path) {
      const url = await signUrl(s.photo_path);
      if (url) return url;
    }
  }
  if (profile.role === 'teacher') {
    const { data: t } = await supabase.from('teachers')
      .select('photo_path').eq('profile_id', profile.id).maybeSingle();
    if (t?.photo_path) {
      const url = await signUrl(t.photo_path);
      if (url) return url;
    }
  }
  return null;
}

async function signUrl(path) {
  if (!path) return null;
  try {
    const { data, error } = await supabase.storage.from('photos').createSignedUrl(path, 3600);
    if (error) { console.warn('signUrl:', error.message); return null; }
    return data?.signedUrl || null;
  } catch (e) {
    return null;
  }
}