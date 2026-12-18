// ============================================================
// MCUT University SMS — Fees module
// ============================================================

import { supabase } from './supabase-client.js';
import { escapeHtml, toast, openModal, closeModal, confirmDialog, formatDate } from './common.js';

let students = [];
let terms = [];
let departments = [];

export async function renderFeesPage(contentEl, profile) {
  if (profile.role === 'student') {
    await renderStudentFees(contentEl, profile);
    return;
  }

  // Admin: load lookups
  const [stRes, termRes, deptRes] = await Promise.all([
    supabase.from('students').select('id, registration_number, first_name, last_name').order('registration_number'),
    supabase.from('academic_terms').select('id, academic_year, semester').order('academic_year', { ascending: false }),
    supabase.from('departments').select('id, code, name').order('code'),
  ]);
  students = stRes.data || [];
  terms = termRes.data || [];
  departments = deptRes.data || [];

  contentEl.innerHTML = `
    <div class="toolbar">
      <button class="btn btn-primary" id="tab-invoices">Invoices</button>
      <button class="btn btn-ghost" id="tab-structures">Fee Structures</button>
      <div class="toolbar-spacer"></div>
      <button class="btn btn-primary" id="btn-new-invoice">+ New Invoice</button>
    </div>
    <div class="card" id="fees-card"><div id="fees-body">Loading…</div></div>`;

  document.getElementById('tab-invoices').addEventListener('click', () => {
    document.getElementById('btn-new-invoice').style.display = '';
    renderInvoices();
  });
  document.getElementById('tab-structures').addEventListener('click', () => {
    document.getElementById('btn-new-invoice').style.display = 'none';
    renderStructures();
  });
  document.getElementById('btn-new-invoice').addEventListener('click', openInvoiceForm);
  document.getElementById('fees-body').addEventListener('click', handleFeeClicks);

  await renderInvoices();
}

async function renderInvoices() {
  const body = document.getElementById('fees-body');
  body.innerHTML = `Loading…`;

  const { data, error } = await supabase
    .from('fee_invoices')
    .select('*, student:students!fee_invoices_student_id_fkey(registration_number, first_name, last_name), term:academic_terms(academic_year, semester)')
    .order('created_at', { ascending: false });

  if (error) { body.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  if (!data.length) {
    body.innerHTML = `<div class="empty-state"><div class="icon">💳</div><div>No invoices yet. Click "+ New Invoice".</div></div>`;
    return;
  }

  body.innerHTML = `
    <div class="table-wrap">
      <table class="table">
        <thead><tr>
          <th>Invoice #</th><th>Student</th><th>Term</th><th>Total</th><th>Status</th><th>Due</th><th>Actions</th>
        </tr></thead>
        <tbody>
          ${data.map(i => `
            <tr>
              <td><span class="badge badge-neutral">${escapeHtml(i.invoice_number)}</span></td>
              <td>${escapeHtml(i.student.first_name)} ${escapeHtml(i.student.last_name)}<div style="font-size:11px;color:var(--text-2);">${escapeHtml(i.student.registration_number)}</div></td>
              <td>${i.term ? `${i.term.academic_year} Sem ${i.term.semester}` : '—'}</td>
              <td>Rs ${Number(i.total_amount).toLocaleString()}</td>
              <td><span class="badge ${statusBadge(i.status)}">${escapeHtml(i.status.replace('_',' '))}</span></td>
              <td>${formatDate(i.due_date)}</td>
              <td>
                <button class="btn btn-ghost btn-sm" data-action="pay" data-id="${i.id}">Add Payment</button>
                <button class="btn btn-ghost btn-sm" data-action="view" data-id="${i.id}">View</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function statusBadge(s) {
  if (s === 'paid') return 'badge-success';
  if (s === 'partially_paid') return 'badge-warning';
  if (s === 'cancelled') return 'badge-neutral';
  return 'badge-danger';
}

async function renderStructures() {
  const body = document.getElementById('fees-body');
  body.innerHTML = `Loading…`;
  const { data, error } = await supabase
    .from('fee_structures')
    .select('*, term:academic_terms(academic_year, semester), department:departments(code, name)')
    .order('created_at', { ascending: false });

  if (error) { body.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }
  if (!data.length) {
    body.innerHTML = `<div class="empty-state"><div class="icon">💼</div><div>No fee structures defined yet.</div><div style="margin-top:12px;"><button class="btn btn-primary" id="btn-new-struct">+ Add Fee Structure</button></div></div>`;
    document.getElementById('btn-new-struct')?.addEventListener('click', openStructureForm);
    return;
  }

  body.innerHTML = `
    <div class="toolbar"><button class="btn btn-primary btn-sm" id="btn-new-struct">+ Add Fee Structure</button></div>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Name</th><th>Category</th><th>Term</th><th>Department</th><th>Amount</th><th>Due</th><th>Actions</th></tr></thead>
        <tbody>
          ${data.map(f => `
            <tr>
              <td><strong>${escapeHtml(f.name)}</strong></td>
              <td>${escapeHtml(f.category)}</td>
              <td>${f.term ? `${f.term.academic_year} Sem ${f.term.semester}` : '—'}</td>
              <td>${f.department ? `${escapeHtml(f.department.code)} — ${escapeHtml(f.department.name)}` : 'All'}</td>
              <td>Rs ${Number(f.amount).toLocaleString()}</td>
              <td>${formatDate(f.due_date)}</td>
              <td><button class="btn btn-danger btn-sm" data-action="del-struct" data-id="${f.id}">Delete</button></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  document.getElementById('btn-new-struct')?.addEventListener('click', openStructureForm);
}

function handleFeeClicks(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === 'pay') openPaymentForm(id);
  if (action === 'view') viewInvoice(id);
  if (action === 'del-struct') deleteStructure(id);
}

function openInvoiceForm() {
  if (!students.length) { toast('Create a student first', 'error'); return; }
  if (!terms.length) { toast('Create an academic term first', 'error'); return; }

  openModal(`
    <div class="modal-header"><h3>New Fee Invoice</h3></div>
    <div class="modal-body">
      <form id="invoice-form">
        <div class="form-grid">
          <div class="field full"><label class="label">Student *</label>
            <select class="select" name="student_id" required>
              <option value="">— Select —</option>
              ${students.map(s => `<option value="${s.id}">${escapeHtml(s.registration_number)} — ${escapeHtml(s.first_name)} ${escapeHtml(s.last_name)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Term *</label>
            <select class="select" name="term_id" required>
              <option value="">— Select —</option>
              ${terms.map(t => `<option value="${t.id}">${t.academic_year} Sem ${t.semester}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Total Amount *</label><input class="input" type="number" step="0.01" min="0" name="total_amount" required value="50000" /></div>
          <div class="field"><label class="label">Due Date</label><input class="input" type="date" name="due_date" /></div>
          <div class="field"><label class="label">Notes</label><input class="input" name="notes" /></div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="invoice-save">Create</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#invoice-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#invoice-form'));
      const payload = {
        student_id: fd.get('student_id'),
        term_id: fd.get('term_id'),
        total_amount: parseFloat(fd.get('total_amount')),
        due_date: fd.get('due_date') || null,
        notes: (fd.get('notes') || '').toString().trim() || null,
      };
      if (!payload.student_id || !payload.term_id) { toast('Student and Term required', 'error'); return; }
      if (isNaN(payload.total_amount) || payload.total_amount < 0) { toast('Invalid amount', 'error'); return; }
      const res = await supabase.from('fee_invoices').insert(payload).select().single();
      if (res.error) { toast(res.error.message, 'error'); return; }
      closeModal();
      toast(`Invoice created — ${res.data.invoice_number}`, 'success');
      await renderInvoices();
    });
  });
}

async function openPaymentForm(invoiceId) {
  const { data: inv, error } = await supabase.from('fee_invoices').select('*').eq('id', invoiceId).single();
  if (error) { toast(error.message, 'error'); return; }

  const { data: payments } = await supabase.from('fee_payments').select('*').eq('invoice_id', invoiceId).order('payment_date', { ascending: false });
  const paid = (payments || []).reduce((sum, p) => sum + Number(p.amount), 0);
  const balance = Math.max(0, Number(inv.total_amount) - paid);

  openModal(`
    <div class="modal-header"><h3>Add Payment — ${escapeHtml(inv.invoice_number)}</h3></div>
    <div class="modal-body">
      <div style="font-size:13px;margin-bottom:14px;">
        Total: <strong>Rs ${Number(inv.total_amount).toLocaleString()}</strong><br>
        Paid: <strong>Rs ${paid.toLocaleString()}</strong><br>
        Balance: <strong style="color:var(--danger);">Rs ${balance.toLocaleString()}</strong>
      </div>
      <form id="payment-form">
        <div class="form-grid">
          <div class="field"><label class="label">Amount *</label><input class="input" type="number" step="0.01" min="0.01" name="amount" required value="${balance}" /></div>
          <div class="field"><label class="label">Date *</label><input class="input" type="date" name="payment_date" required value="${new Date().toISOString().slice(0,10)}" /></div>
          <div class="field"><label class="label">Method</label>
            <select class="select" name="method">
              ${['cash','bank_transfer','cheque','other'].map(m => `<option value="${m}">${m}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Reference</label><input class="input" name="reference" placeholder="Receipt # or note" /></div>
        </div>
      </form>
      <div style="margin-top:16px;">
        <strong style="font-size:13px;">Payment History</strong>
        ${(payments || []).length ? `
          <table class="table" style="margin-top:8px;">
            <thead><tr><th>Date</th><th>Method</th><th>Amount</th><th>Reference</th></tr></thead>
            <tbody>
              ${payments.map(p => `
                <tr>
                  <td>${formatDate(p.payment_date)}</td>
                  <td>${escapeHtml(p.method)}</td>
                  <td>Rs ${Number(p.amount).toLocaleString()}</td>
                  <td>${escapeHtml(p.reference || '—')}</td>
                </tr>`).join('')}
            </tbody>
          </table>` : '<div style="color:var(--text-2);font-size:12px;margin-top:6px;">No payments recorded yet.</div>'}
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Close</button>
      <button class="btn btn-primary" id="payment-save">Record Payment</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#payment-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#payment-form'));
      const payload = {
        invoice_id: invoiceId,
        amount: parseFloat(fd.get('amount')),
        payment_date: fd.get('payment_date'),
        method: fd.get('method'),
        reference: (fd.get('reference') || '').toString().trim() || null,
      };
      if (isNaN(payload.amount) || payload.amount <= 0) { toast('Invalid amount', 'error'); return; }
      const res = await supabase.from('fee_payments').insert(payload);
      if (res.error) { toast(res.error.message, 'error'); return; }
      closeModal(); toast('Payment recorded', 'success');
      await renderInvoices();
    });
  });
}

async function viewInvoice(id) {
  const { data: inv, error } = await supabase
    .from('fee_invoices')
    .select('*, student:students!fee_invoices_student_id_fkey(registration_number, first_name, last_name), term:academic_terms(academic_year, semester)')
    .eq('id', id).single();
  if (error) { toast(error.message, 'error'); return; }

  const { data: payments } = await supabase
    .from('fee_payments').select('*').eq('invoice_id', id).order('payment_date', { ascending: false });
  const paid = (payments || []).reduce((s, p) => s + Number(p.amount), 0);
  const balance = Math.max(0, Number(inv.total_amount) - paid);

  openModal(`
    <div class="modal-header"><h3>Invoice ${escapeHtml(inv.invoice_number)}</h3></div>
    <div class="modal-body" id="receipt-body">
      <div style="font-family:var(--font-display);margin-bottom:12px;">
        <div style="font-weight:700;font-size:16px;">MCUT University</div>
        <div style="font-size:12px;color:var(--text-2);">Fee Receipt</div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:13px;">
        <div><strong>Student:</strong><br>${escapeHtml(inv.student.first_name)} ${escapeHtml(inv.student.last_name)}<br><span style="font-size:11px;color:var(--text-2);">${escapeHtml(inv.student.registration_number)}</span></div>
        <div><strong>Term:</strong><br>${inv.term ? `${inv.term.academic_year} Sem ${inv.term.semester}` : '—'}</div>
        <div><strong>Issued:</strong> ${formatDate(inv.issued_date)}</div>
        <div><strong>Due:</strong> ${formatDate(inv.due_date)}</div>
      </div>
      <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">
      <table class="table">
        <tbody>
          <tr><td>Total Amount</td><td style="text-align:right;">Rs ${Number(inv.total_amount).toLocaleString()}</td></tr>
          <tr><td>Paid</td><td style="text-align:right;">Rs ${paid.toLocaleString()}</td></tr>
          <tr><td><strong>Balance</strong></td><td style="text-align:right;"><strong>Rs ${balance.toLocaleString()}</strong></td></tr>
        </tbody>
      </table>
      ${(payments || []).length ? `
        <div style="margin-top:16px;">
          <strong style="font-size:13px;">Payments</strong>
          <table class="table" style="margin-top:8px;">
            <thead><tr><th>Date</th><th>Method</th><th>Amount</th><th>Ref</th></tr></thead>
            <tbody>
              ${payments.map(p => `
                <tr>
                  <td>${formatDate(p.payment_date)}</td>
                  <td>${escapeHtml(p.method)}</td>
                  <td>Rs ${Number(p.amount).toLocaleString()}</td>
                  <td>${escapeHtml(p.reference || '—')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : ''}
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Close</button>
      <button class="btn btn-primary" id="print-receipt">Print Receipt</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#print-receipt').addEventListener('click', () => window.print());
  });
}

function deleteStructure(id) {
  confirmDialog('Delete this fee structure?', async () => {
    const { error } = await supabase.from('fee_structures').delete().eq('id', id);
    if (error) { toast(error.message, 'error'); return; }
    toast('Fee structure deleted', 'success');
    await renderStructures();
  });
}

function openStructureForm() {
  if (!terms.length) { toast('Create an academic term first', 'error'); return; }
  openModal(`
    <div class="modal-header"><h3>New Fee Structure</h3></div>
    <div class="modal-body">
      <form id="struct-form">
        <div class="form-grid">
          <div class="field full"><label class="label">Name *</label><input class="input" name="name" required placeholder="Tuition Sem 1" /></div>
          <div class="field"><label class="label">Category *</label>
            <select class="select" name="category">
              ${['tuition','admission','examination','library','hostel','other'].map(c => `<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Amount *</label><input class="input" type="number" step="0.01" min="0" name="amount" required value="50000" /></div>
          <div class="field"><label class="label">Term *</label>
            <select class="select" name="term_id" required>
              <option value="">— Select —</option>
              ${terms.map(t => `<option value="${t.id}">${t.academic_year} Sem ${t.semester}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label class="label">Department</label>
            <select class="select" name="department_id">
              <option value="">All</option>
              ${departments.map(d => `<option value="${d.id}">${escapeHtml(d.code)} — ${escapeHtml(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field full"><label class="label">Due Date</label><input class="input" type="date" name="due_date" /></div>
        </div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" data-close>Cancel</button>
      <button class="btn btn-primary" id="struct-save">Create</button>
    </div>`, (wrap) => {
    wrap.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeModal));
    wrap.querySelector('#struct-save').addEventListener('click', async () => {
      const fd = new FormData(wrap.querySelector('#struct-form'));
      const payload = {
        name: (fd.get('name') || '').toString().trim(),
        category: fd.get('category'),
        amount: parseFloat(fd.get('amount')),
        term_id: fd.get('term_id'),
        department_id: fd.get('department_id') || null,
        due_date: fd.get('due_date') || null,
      };
      if (!payload.name || !payload.term_id) { toast('Name and Term required', 'error'); return; }
      if (isNaN(payload.amount) || payload.amount < 0) { toast('Invalid amount', 'error'); return; }
      const res = await supabase.from('fee_structures').insert(payload);
      if (res.error) { toast(res.error.message, 'error'); return; }
      closeModal(); toast('Fee structure added', 'success');
      await renderStructures();
    });
  });
}

async function renderStudentFees(contentEl, profile) {
  const { data: student } = await supabase
    .from('students').select('id, registration_number, first_name, last_name')
    .eq('profile_id', profile.id).maybeSingle();
  if (!student) {
    contentEl.innerHTML = `<div class="empty-state">Your student record is not linked yet. Contact admin.</div>`;
    return;
  }

  const { data: invoices, error } = await supabase
    .from('fee_invoices')
    .select('*, term:academic_terms(academic_year, semester)')
    .eq('student_id', student.id)
    .order('created_at', { ascending: false });

  if (error) { contentEl.innerHTML = `<div class="error-text show">${escapeHtml(error.message)}</div>`; return; }

  let totalBilled = 0, totalPaid = 0;

  const rows = await Promise.all((invoices || []).map(async inv => {
    const { data: pays } = await supabase.from('fee_payments').select('amount').eq('invoice_id', inv.id);
    const paid = (pays || []).reduce((s, p) => s + Number(p.amount), 0);
    totalBilled += Number(inv.total_amount);
    totalPaid += paid;
    const balance = Math.max(0, Number(inv.total_amount) - paid);
    return { inv, paid, balance };
  }));

  contentEl.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="stat-label">Total Billed</div><div class="stat-value">Rs ${totalBilled.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Total Paid</div><div class="stat-value" style="color:var(--success);">Rs ${totalPaid.toLocaleString()}</div></div>
      <div class="stat-card"><div class="stat-label">Outstanding</div><div class="stat-value" style="color:var(--danger);">Rs ${(totalBilled - totalPaid).toLocaleString()}</div></div>
    </div>
    <div class="card">
      <div class="card-title">My Fee Invoices</div>
      ${rows.length ? `
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Invoice #</th><th>Term</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Due</th></tr></thead>
            <tbody>
              ${rows.map(({ inv, paid, balance }) => `
                <tr>
                  <td><span class="badge badge-neutral">${escapeHtml(inv.invoice_number)}</span></td>
                  <td>${inv.term ? `${inv.term.academic_year} Sem ${inv.term.semester}` : '—'}</td>
                  <td>Rs ${Number(inv.total_amount).toLocaleString()}</td>
                  <td>Rs ${paid.toLocaleString()}</td>
                  <td><strong style="color:${balance > 0 ? 'var(--danger)' : 'var(--success)'};">Rs ${balance.toLocaleString()}</strong></td>
                  <td><span class="badge ${statusBadge(inv.status)}">${escapeHtml(inv.status.replace('_',' '))}</span></td>
                  <td>${formatDate(inv.due_date)}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : `<div class="empty-state"><div class="icon">💳</div><div>No invoices yet.</div></div>`}
    </div>`;
}
