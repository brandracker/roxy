// public/js/payments.js
async function renderPayments() {
  const content = document.getElementById('pageContent');
  const user = getUser();
  document.getElementById('pageActions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="showAddPaymentModal()"><i class="fa-solid fa-plus" style="margin-right:4px;"></i> Record Payment</button>
  `;

  try {
    const today = new Date().toISOString().split('T')[0];
    const [paymentsRes, summaryRes] = await Promise.all([
      get(`/payments?date=${today}`),
      user?.role === 'admin' ? get('/payments/summary') : Promise.resolve(null),
    ]);

    const payments = paymentsRes.data || [];
    const summary  = summaryRes?.data || null;

    content.innerHTML = `
      ${summary ? `
        <div class="stats-grid" style="grid-template-columns:repeat(3,1fr)">
          <div class="stat-card gold">
            <div class="stat-icon"><i class="fa-solid fa-calendar-day"></i></div>
            <div class="stat-value">Rs.${parseFloat(summary.today).toLocaleString()}</div>
            <div class="stat-label">Today — آج</div>
          </div>
          <div class="stat-card cyan">
            <div class="stat-icon"><i class="fa-solid fa-calendar-week"></i></div>
            <div class="stat-value">Rs.${parseFloat(summary.week).toLocaleString()}</div>
            <div class="stat-label">This Week — اس ہفتے</div>
          </div>
          <div class="stat-card green">
            <div class="stat-icon"><i class="fa-solid fa-calendar-days"></i></div>
            <div class="stat-value">Rs.${parseFloat(summary.month).toLocaleString()}</div>
            <div class="stat-label">This Month — اس ماہ</div>
          </div>
        </div>
      ` : ''}

      <div class="card">
        <div class="card-header">
          <div class="card-title"><i class="fa-solid fa-money-bill-wave" style="color:var(--neon-gold);margin-right:6px;"></i> Today's Payments — آج کی ادائیگی</div>
          <div class="flex gap-2">
            <input type="date" id="payDateFilter" value="${today}" onchange="loadPayments()" style="width:auto">
            <select id="payCatFilter" onchange="loadPayments()" style="width:auto">
              <option value="">All Categories</option>
              <option value="session">Session</option>
              <option value="membership">Membership</option>
              <option value="rental">Rental</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <table class="data-table" id="paymentsTable">
            <thead>
              <tr>
                <th>Time</th>
                <th>Member / Guest</th>
                <th>Category</th>
                <th>Method</th>
                <th>Staff</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody id="paymentsTbody">
              ${renderPaymentRows(payments)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error: ${err.message}</p>`;
  }
}

function renderPaymentRows(payments) {
  if (!payments.length) return `
    <tr><td colspan="6">
      <div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-money-bill-wave"></i></div><p>No payments for this date</p></div>
    </td></tr>
  `;

  const total = payments.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);

  return payments.map(p => `
    <tr>
      <td>${formatDateTime(p.paid_at)}</td>
      <td>${p.member_name || '<span class="text-muted">Walk-in</span>'}</td>
      <td><span class="badge badge-info">${p.category}</span></td>
      <td>${p.payment_type || '—'}</td>
      <td>${p.staff_name || '—'}</td>
      <td><strong style="color:var(--neon-gold)">${formatCurrency(p.amount)}</strong></td>
    </tr>
  `).join('') + `
    <tr style="background:#141414">
      <td colspan="5" style="text-align:right;font-weight:600;color:var(--text-secondary)">Total</td>
      <td><strong style="color:var(--neon-gold);font-size:1.1rem">${formatCurrency(total)}</strong></td>
    </tr>
  `;
}

async function loadPayments() {
  const date = document.getElementById('payDateFilter')?.value;
  const cat  = document.getElementById('payCatFilter')?.value;
  let url = '/payments?';
  if (date) url += `date=${date}&`;
  if (cat)  url += `category=${cat}`;
  const res = await get(url);
  document.getElementById('paymentsTbody').innerHTML = renderPaymentRows(res.data || []);
}

async function showAddPaymentModal() {
  const [typesRes, membersRes] = await Promise.all([get('/payments/types'), get('/members?status=active')]);
  const types   = typesRes.data   || [];
  const members = membersRes.data || [];

  openModal('<i class="fa-solid fa-money-bill-wave" style="color:var(--neon-gold);margin-right:6px;"></i> Record Payment — ادائیگی', `
    <div class="form-row">
      <div class="form-group">
        <label>Category — قسم *</label>
        <select id="pCat">
          <option value="session">Table Session</option>
          <option value="membership">Membership Fee</option>
          <option value="rental">Equipment Rental</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div class="form-group">
        <label>Amount (Rs.) *</label>
        <input type="number" id="pAmount" placeholder="0" min="0">
      </div>
    </div>
    <div class="form-group">
      <label>Payment Method</label>
      <select id="pType">
        ${types.map(t => `<option value="${t.id}">${t.name}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>Member (optional)</label>
      <select id="pMember">
        <option value="">-- No member / Walk-in --</option>
        ${members.map(m => `<option value="${m.id}">${m.full_name}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>Description</label>
      <input type="text" id="pDesc" placeholder="Optional details...">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-success" onclick="recordPayment()"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Record Payment</button>
  `);
}

async function recordPayment() {
  const amount = document.getElementById('pAmount')?.value;
  if (!amount || amount <= 0) return toast('Enter a valid amount', 'warning');

  const data = await post('/payments', {
    category:        document.getElementById('pCat')?.value,
    amount:          amount,
    payment_type_id: document.getElementById('pType')?.value || null,
    member_id:       document.getElementById('pMember')?.value || null,
    description:     document.getElementById('pDesc')?.value || null,
  });

  if (data?.success) {
    toast('Payment recorded!', 'success');
    closeModal();
    renderPayments();
  } else {
    toast(data?.message || 'Error recording payment', 'error');
  }
}

