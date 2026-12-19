// ============================================================
// MCUT University SMS — Academic Calendar widget
// Reads university-set calendar template events (auto-generated per term)
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, formatDate } from './common.js';

export async function loadAcademicCalendar() {
  const { data: term } = await supabase.from('academic_terms')
    .select('id, academic_year, semester, degree_program, session_name, start_date, end_date, exam_start_date, exam_end_date, is_current')
    .eq('is_current', true).maybeSingle();

  if (!term) return { term: null, events: [] };

  const { data: events } = await supabase.from('academic_events')
    .select('*')
    .eq('term_id', term.id)
    .gte('end_date', new Date(Date.now() - 30*24*60*60*1000).toISOString().slice(0,10))
    .order('start_date', { ascending: true })
    .limit(12);

  return { term, events: events || [] };
}

export function renderCalendarHtml(calendar) {
  if (!calendar.term) {
    return `<div class="empty-state">No active term set. Admin can configure in Academic Terms.</div>`;
  }

  const t = calendar.term;
  const events = calendar.events;

  return `
    <div style="display:flex;gap:12px;align-items:center;margin-bottom:12px;flex-wrap:wrap;">
      <span class="badge badge-success">${escapeHtml(t.degree_program || 'BS')} · ${t.academic_year} · Sem ${t.semester}</span>
      ${t.session_name ? `<span style="font-size:12px;color:var(--ink-soft);">${escapeHtml(t.session_name)}</span>` : ''}
    </div>
    <div style="font-size:12px;color:var(--ink-soft);margin-bottom:12px;">
      ${formatDate(t.start_date)} → ${formatDate(t.end_date)}
      ${t.exam_start_date ? ` · Exams ${formatDate(t.exam_start_date)} → ${formatDate(t.exam_end_date)}` : ''}
    </div>
    ${events.length ? events.map(e => `
      <div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:12px;align-items:center;">
        <span style="color:var(--ink-soft);min-width:70px;">${formatDate(e.start_date)}</span>
        <span class="badge badge-${badgeForType(e.event_type)}" style="flex-shrink:0;font-size:9px;">${escapeHtml(e.event_type)}</span>
        <span style="flex:1;"><strong>${escapeHtml(e.title)}</strong></span>
      </div>`).join('') :
      `<div class="empty-state" style="padding:16px;">No upcoming events. Admin can regenerate calendar from Academic Terms.</div>`}
  `;
}

function badgeForType(t) {
  if (t === 'exam') return 'warning';
  if (t === 'result') return 'success';
  if (t === 'fee') return 'danger';
  if (t === 'registration') return 'neutral';
  if (t === 'holiday') return 'neutral';
  return 'neutral';
}