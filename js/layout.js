import { supabase } from './supabase-client.js';
import { signOut, dashboardPathForRole, appRoot } from './auth.js';
import { icon } from './icons.js';
import { initGlobalSearch } from './search.js';

const NAV_ITEMS = [
  { key: 'dashboard',     label: 'Dashboard',      icon: 'dashboard',    href: null,                  roles: ['admin','teacher','student'] },
  { key: 'students',      label: 'Students',       icon: 'students',     href: 'students.html',       roles: ['admin'] },
  { key: 'teachers',      label: 'Teachers',       icon: 'teachers',     href: 'teachers.html',       roles: ['admin'] },
  { key: 'departments',   label: 'Departments',    icon: 'departments',  href: 'departments.html',    roles: ['admin'] },
  { key: 'calendar', label: 'Academic Calendar', icon: 'terms', href: 'academic-calendar.html', roles: ['admin','teacher','student'] },
  { key: 'programs', label: 'Degree Programs', icon: 'courses', href: 'programs.html', roles: ['admin'] },
  { key: 'batches', label: 'Batches', icon: 'students', href: 'batches.html', roles: ['admin'] },
  { key: 'terms',         label: 'Academic Terms', icon: 'terms',        href: 'academic-terms.html', roles: ['admin'] },
  { key: 'courses',       label: 'Courses',        icon: 'courses',      href: 'courses.html',        roles: ['admin','teacher'] },
  { key: 'enrollments',   label: 'Enrollments',    icon: 'enrollments',  href: 'enrollments.html',    roles: ['admin','teacher'] },
  { key: 'attendance',    label: 'Attendance',     icon: 'attendance',   href: 'attendance.html',     roles: ['admin','teacher'] },
  { key: 'exams',         label: 'Examinations',   icon: 'exams',        href: 'examinations.html',   roles: ['admin','teacher'] },
  { key: 'results',       label: 'Results',        icon: 'results',      href: 'results.html',        roles: ['admin','teacher','student'] },
  { key: 'fees',          label: 'Fees',           icon: 'fees',         href: 'fees.html',           roles: ['admin','student'] },
  { key: 'reports',       label: 'Reports',        icon: 'reports',      href: 'reports.html',        roles: ['admin','teacher'] },
  { key: 'notifications', label: 'Notifications',  icon: 'notifications',href: 'notifications.html',  roles: ['admin','teacher','student'] },
  { key: 'activity',      label: 'Activity Logs',  icon: 'activity',     href: 'activity-logs.html',  roles: ['admin'] },
  { key: 'profile',       label: 'My Profile',     icon: 'profile',      href: 'profile.html',        roles: ['admin','teacher','student'] },
  { key: 'settings',      label: 'Settings',       icon: 'settings',     href: 'settings.html',       roles: ['admin'] },
];

const PAGE_KEY_FROM_FILE = (filename) => {
  const map = {
    'admin-dashboard.html': 'dashboard', 'teacher-dashboard.html': 'dashboard', 'student-dashboard.html': 'dashboard',
    'students.html': 'students', 'teachers.html': 'teachers', 'departments.html': 'departments',
    'programs.html': 'programs', 'batches.html': 'batches', 'academic-calendar.html': 'calendar',
    'academic-terms.html': 'terms', 'courses.html': 'courses', 'enrollments.html': 'enrollments',
    'attendance.html': 'attendance', 'examinations.html': 'exams', 'results.html': 'results',
    'fees.html': 'fees', 'reports.html': 'reports', 'notifications.html': 'notifications',
    'activity-logs.html': 'activity', 'profile.html': 'profile', 'settings.html': 'settings',
  };
  return map[filename] || 'dashboard';
};

export function renderShell(profile, pageTitle) {
  const root = document.getElementById('app-shell');
  if (!root) return;

  const currentFile = window.location.pathname.split('/').pop();
  const activeKey = PAGE_KEY_FROM_FILE(currentFile);
  const dashboardFile = profile.role === 'admin'
    ? 'admin-dashboard.html'
    : profile.role === 'teacher'
      ? 'teacher-dashboard.html'
      : 'student-dashboard.html';
  const dashboardHref = dashboardFile;

  const visibleItems = NAV_ITEMS
    .filter(item => item.roles.includes(profile.role))
    .map(item => {
      const href = item.key === 'dashboard' ? dashboardHref : item.href;
      const active = item.key === activeKey ? 'active' : '';
      return `
        <a class="sidebar-item ${active}" href="${href}">
          <span class="sidebar-icon">${icon(item.icon, 18)}</span>
          <span class="sidebar-label">${item.label}</span>
        </a>`;
    }).join('');

  const roleLabel = profile.role.charAt(0).toUpperCase() + profile.role.slice(1);
  const initials = (profile.full_name || profile.email || 'U').split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();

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

        <div class="topbar-search">
          <span class="topbar-search-icon">${icon('search', 16)}</span>
          <input type="text" id="global-search" placeholder="Search…" />
          <button class="topbar-mic" title="Voice search" aria-label="Voice search">🎤</button>
        </div>

        <div class="topbar-actions">
          <button class="icon-btn theme-toggle" title="Theme" aria-label="Toggle theme">☾</button>
          <a href="notifications.html" class="icon-btn" id="notif-bell" title="Notifications" style="position:relative;">${icon('bell', 18)}</a>
          <div class="profile-menu" id="profile-menu">
            <div class="avatar" id="avatar-slot">${initials}</div>
            <div class="profile-info">
              <div class="profile-name">${profile.full_name || profile.email}</div>
              <div class="profile-role">${roleLabel}</div>
            </div>
            <span class="profile-chevron">›</span>
            <div class="profile-dropdown" id="profile-dropdown" style="display:none;">
              <a href="profile.html" class="profile-dropdown-item">${icon('profile', 16)} My Profile</a>
              <button id="logout-btn" class="profile-dropdown-item logout">${icon('logout', 16)} Log out</button>
            </div>
          </div>
        </div>
      </header>
      <main class="content" id="content"></main>
    </div>

    <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
  `;

  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  document.getElementById('hamburger')?.addEventListener('click', () => {
    sidebar.classList.toggle('open'); backdrop.classList.toggle('open');
  });
  backdrop?.addEventListener('click', () => {
    sidebar.classList.remove('open'); backdrop.classList.remove('open');
  });
  sidebar?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
    sidebar.classList.remove('open'); backdrop.classList.remove('open');
  }));

  // Profile dropdown
  const menu = document.getElementById('profile-menu');
  const dropdown = document.getElementById('profile-dropdown');
  menu?.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
  });
  document.addEventListener('click', () => {
    if (dropdown) dropdown.style.display = 'none';
  });

  // LOGOUT — absolute path based on app root
  document.getElementById('logout-btn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await signOut(); } catch (err) { console.error('Logout error:', err); }
    const loginUrl = appRoot() + 'login.html';
    history.replaceState(null, '', loginUrl);
    window.location.href = loginUrl;
  });

  // Global search
  initGlobalSearch(profile);
  document.getElementById('global-search')?.addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll('.sidebar-item').forEach(a => {
      const txt = a.textContent.toLowerCase();
      a.style.display = !q || txt.includes(q) ? '' : 'none';
    });
  });

  // Theme toggle
  document.querySelector('.theme-toggle')?.addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    localStorage.setItem('mcut-theme', document.body.classList.contains('dark-mode') ? 'dark' : 'light');
  });
  if (localStorage.getItem('mcut-theme') === 'dark') document.body.classList.add('dark-mode');

  // Notifications badge
  supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).eq('is_read', false).then(({ count }) => {
    if (count && count > 0) {
      const bell = document.getElementById('notif-bell');
      if (bell) bell.innerHTML = `${icon('bell', 18)} <span style="position:absolute;top:-2px;right:-2px;background:var(--danger);color:#fff;border-radius:999px;font-size:10px;font-weight:700;padding:1px 6px;min-width:16px;text-align:center;">${count}</span>`;
    }
  }).catch(() => {});

  // Load university logo + name
  supabase.from('university_settings').select('key, value').in('key', ['logo_path', 'university_name']).then(({ data }) => {
    if (!data) return;
    const map = {}; data.forEach(r => { map[r.key] = r.value; });
    if (map.university_name) { const s = document.getElementById('brand-name-slot'); if (s) s.textContent = map.university_name; }
    if (map.logo_path && typeof map.logo_path === 'string') {
      const { data: pub } = supabase.storage.from('branding').getPublicUrl(map.logo_path);
      if (pub?.publicUrl) { const s = document.getElementById('brand-logo-slot'); if (s) s.innerHTML = `<img src="${pub.publicUrl}?t=${Date.now()}" style="width:100%;height:100%;object-fit:contain;border-radius:8px;background:#fff;" />`; }
    }
  }).catch(() => {});

  loadUserPhoto(profile).then(url => {
    if (!url) return;
    const slot = document.getElementById('avatar-slot');
    if (slot) slot.innerHTML = `<img src="${url}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
  }).catch(() => {});
}

async function loadUserPhoto(profile) {
  if (profile.photo_path) { const u = await signUrl(profile.photo_path); if (u) return u; }
  if (profile.role === 'student') {
    const { data: s } = await supabase.from('students').select('photo_path').eq('profile_id', profile.id).maybeSingle();
    if (s?.photo_path) { const u = await signUrl(s.photo_path); if (u) return u; }
  }
  if (profile.role === 'teacher') {
    const { data: t } = await supabase.from('teachers').select('photo_path').eq('profile_id', profile.id).maybeSingle();
    if (t?.photo_path) { const u = await signUrl(t.photo_path); if (u) return u; }
  }
  return null;
}
async function signUrl(path) {
  if (!path) return null;
  try { const { data } = await supabase.storage.from('photos').createSignedUrl(path, 3600); return data?.signedUrl || null; }
  catch { return null; }
}