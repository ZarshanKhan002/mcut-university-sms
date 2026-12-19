// ============================================================
// MCUT University SMS — Academic Calendar widget
// Uses predefined university-level yearly calendar
// Applies to every new batch automatically
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, formatDate } from './common.js';

export async function loadAcademicCalendar() {
  // Upcoming events across all terms (university wide)
  const { data: events } = await supabase.rpc('upcoming_events', { p_limit: 12 });

  // Current term for context
  const { data: term } = await supabase.from('academic_terms')
    .select('id, academic_year, semester, degree_program, session_name, start_date, end_date, is_current')
    .eq('is_current', true).maybeSingle();

  // The full semester pattern (Fall + Spring) from template
  const { data: template } = await supabase.from('academic_calendar_template')
    .select('semester_no, week_offset, event_type, title')
    .order('semester_no')
    .order('week_offset');

  return {
    events: events || [],
    term: term || null,
    template: template || []
  };
}

export function renderCalendarHtml(cal) {
  const events = cal.events;
  const term = cal.term;

  return `
    ${term ? `
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:14px;flex-wrap:wrap;">
        <span class="badge badge-success">${escapeHtml(term.degree_program || 'BS')} · ${term.academic_year} · Sem ${term.semester}</span>
        ${term.session_name ? `<span style="font-size:12px;color:var(--ink-soft);">${escapeHtml(term.session_name)}</span>` : ''}
      </div>
      <div style="font-size:12px;color:var(--ink-soft);margin-bottom:14px;">
        ${formatDate(term.start_date)} → ${formatDate(term.end_date)}
      </div>
    ` : ''}

    <div style="font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-soft);margin-bottom:8px;">
      Upcoming University Events
    </div>
    ${events.length ? events.map(e => {
      const daysAway = e.days_away;
      const whenLabel = daysAway === 0 ? 'Today' : daysAway === 1 ? 'Tomorrow' : `In ${daysAway} days`;
      return `
        <div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:12px;align-items:center;">
          <span style="color:var(--ink-soft);min-width:80px;">${formatDate(e.start_date)}</span>
          <span class="badge badge-${badgeForType(e.event_type)}" style="font-size:9px;flex-shrink:0;">${escapeHtml(e.event_type)}</span>
          <div style="flex:1;min-width:0;">
            <strong>${escapeHtml(e.title)}</strong>
            <div style="font-size:11px;color:var(--ink-soft);">${escapeHtml(e.degree_program || 'BS')} ${e.term_year} · Sem ${e.term_semester}</div>
          </div>
          <span style="font-size:10px;color:var(--ink-soft);flex-shrink:0;">${whenLabel}</span>
        </div>`;
    }).join('') :
      `<div class="empty-state" style="padding:16px;">No upcoming events in the next 60 days. The university calendar template is applied automatically per term.</div>`}
  `;
}

function badgeForType(t) {
  if (t === 'exam') return 'warning';
  if (t === 'result') return 'success';
  if (t === 'fee') return 'danger';
  return 'neutral';
}