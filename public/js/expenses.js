// public/js/expenses.js — Club Expenses & Staff Salary Manager (Admin Only)
window.renderExpenses = renderExpenses;
async function renderExpenses() {
  const content = document.getElementById('pageContent');
  const user = getUser();

  if (user?.role !== 'admin') {
    content.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-lock"></i></div><p>Admin Access Only</p></div>`;
    return;
  }

  document.getElementById('pageActions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="openAddExpenseModal()"><i class="fa-solid fa-plus" style="margin-right:4px;"></i> Add Expense (خرچہ درج کریں)</button>
  `;

  const currentMonth = new Date().toISOString().slice(0, 7);

  try {
    const [expRes, salRes] = await Promise.all([
      get(`/expenses?month=${currentMonth}`),
      get(`/expenses/salaries?month=${currentMonth}`)
    ]);

    const expenses = expRes?.data || [];
    const salaries = salRes?.data || [];

    const totalExpense = expenses.reduce((sum, e) => sum + e.amount, 0);

    content.innerHTML = `
      <!-- Top Overview Cards -->
      <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
        <div class="stat-card red">
          <div class="stat-icon"><i class="fa-solid fa-wallet"></i></div>
          <div class="stat-value">${formatCurrency(totalExpense)}</div>
          <div class="stat-label">Total Expenses This Month (${currentMonth})</div>
          <div class="stat-sub">Bills, Restock, Salaries & Upkeep</div>
        </div>
        <div class="stat-card gold">
          <div class="stat-icon"><i class="fa-solid fa-users-gear"></i></div>
          <div class="stat-value">${salaries.filter(s => s.is_paid).length} / ${salaries.length}</div>
          <div class="stat-label">Salaries Paid This Month</div>
          <div class="stat-sub">Staff Salary Records</div>
        </div>
      </div>

      <!-- Staff Salaries Section -->
      <div class="card mb-6">
        <div class="card-header">
          <div class="card-title">
            <span><i class="fa-solid fa-users-gear" style="color:var(--neon-gold);margin-right:6px;"></i> Staff Monthly Salaries (Admin Only) — عملہ تنخواہیں</span>
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th>Staff Name</th>
                <th>Shift</th>
                <th>Monthly Salary</th>
                <th>Status (${currentMonth})</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${salaries.map(s => `
                <tr>
                  <td><strong>${s.full_name}</strong></td>
                  <td><span class="badge ${s.shift === 'day' ? 'badge-info' : 'badge-purple'}">${s.shift?.toUpperCase()} SHIFT</span></td>
                  <td><strong style="color:var(--neon-gold);font-size:1.05rem;">${formatCurrency(s.monthly_salary)}</strong></td>
                  <td>
                    ${s.is_paid ? `
                      <span class="badge badge-success"><i class="fa-solid fa-check" style="margin-right:3px;"></i> Paid (${formatDate(s.paid_date)})</span>
                    ` : `
                      <span class="badge badge-danger">Pending</span>
                    `}
                  </td>
                  <td>
                    ${s.is_paid ? `
                      <button class="btn btn-ghost btn-sm" disabled><i class="fa-solid fa-check" style="margin-right:3px;"></i> Paid</button>
                    ` : `
                      <button class="btn btn-success btn-sm" onclick="payStaffSalary(${s.id}, '${s.full_name}', ${s.monthly_salary})">
                        <i class="fa-solid fa-money-bill-wave" style="margin-right:4px;"></i> Pay Salary (Rs.${parseFloat(s.monthly_salary).toLocaleString()})
                      </button>
                    `}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Expenses Log Section -->
      <div class="card">
        <div class="card-header">
          <div class="card-title"><i class="fa-solid fa-list-check" style="color:var(--neon-cyan);margin-right:6px;"></i> Monthly Expenses Log — اخراجات لسٹ</div>
          <div class="flex gap-2">
            <input type="month" id="expMonthFilter" value="${currentMonth}" onchange="filterExpensesMonth(this.value)" style="width:auto">
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Title / Description</th>
                <th>Amount</th>
                <th>Logged By</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="expensesTbody">
              ${renderExpenseRows(expenses)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading expenses: ${err.message}</p>`;
  }
}

function renderExpenseRows(expenses) {
  if (!expenses.length) {
    return `<tr><td colspan="6"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-receipt"></i></div><p>No expenses recorded for this month.</p></div></td></tr>`;
  }

  return expenses.map(e => `
    <tr>
      <td><span style="color:var(--text-muted);font-size:0.8rem">${formatDate(e.created_at)}</span></td>
      <td><span class="badge badge-warning">${e.category?.toUpperCase()}</span></td>
      <td>
        <strong>${e.title}</strong>
        ${e.notes ? `<div style="font-size:0.75rem;color:var(--text-muted);">${e.notes}</div>` : ''}
      </td>
      <td><strong style="color:var(--neon-red);font-size:1rem;">${formatCurrency(e.amount)}</strong></td>
      <td><span style="font-size:0.8rem;color:var(--text-secondary);">${e.logged_by_name || '—'}</span></td>
      <td>
        <button class="btn btn-ghost btn-sm" style="color:var(--neon-red)" onclick="deleteExpense(${e.id})"><i class="fa-solid fa-trash-can"></i></button>
      </td>
    </tr>
  `).join('');
}

async function filterExpensesMonth(monthVal) {
  const res = await get(`/expenses?month=${monthVal}`);
  const container = document.getElementById('expensesTbody');
  if (container) container.innerHTML = renderExpenseRows(res?.data || []);
}

function openAddExpenseModal() {
  const currentMonth = new Date().toISOString().slice(0, 7);

  openModal(`<i class="fa-solid fa-wallet" style="color:var(--neon-gold);margin-right:6px;"></i> Add Club Expense (خرچہ درج کریں)`, `
    <div class="form-group">
      <label>Expense Category — قسم *</label>
      <select id="newExpCategory">
        <option value="electricity">Electricity Bill (بجلی کا بل)</option>
        <option value="rent">Club Rent (کرایہ)</option>
        <option value="supplies">Cleaning & Supplies (سامان و صفائی)</option>
        <option value="equipment">Snooker Equipment (کیو، گیند، چاک)</option>
        <option value="daily_restock">Canteen Restock (کینٹین خریداری)</option>
        <option value="other">Other Expense (دیگر)</option>
      </select>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Expense Title / Description *</label>
        <input type="text" id="newExpTitle" placeholder="e.g. Electricity Bill August">
      </div>
      <div class="form-group">
        <label>Amount (Rs.) *</label>
        <input type="number" id="newExpAmount" placeholder="e.g. 15000" min="1">
      </div>
    </div>

    <div class="form-group">
      <label>Month (for monthly bills)</label>
      <input type="month" id="newExpMonth" value="${currentMonth}">
    </div>

    <div class="form-group">
      <label>Notes (Optional)</label>
      <input type="text" id="newExpNotes" placeholder="Additional details...">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitExpense()"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Expense</button>
  `);
}

async function submitExpense() {
  const category = document.getElementById('newExpCategory')?.value;
  const title = document.getElementById('newExpTitle')?.value.trim();
  const amount = document.getElementById('newExpAmount')?.value;
  const month_year = document.getElementById('newExpMonth')?.value;
  const notes = document.getElementById('newExpNotes')?.value;

  if (!category || !title || !amount || parseFloat(amount) <= 0) {
    return toast('Category, title, and amount required', 'warning');
  }

  const res = await post('/expenses', {
    category,
    title,
    amount: parseFloat(amount),
    month_year,
    notes
  });

  if (res?.success) {
    toast('Expense recorded successfully', 'success');
    closeModal();
    renderExpenses();
  } else {
    toast(res?.message || 'Error saving expense', 'error');
  }
}

async function payStaffSalary(staffId, staffName, amount) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  if (!confirm(`Confirm salary payment of Rs. ${parseFloat(amount).toLocaleString()} to ${staffName} for ${currentMonth}?`)) return;

  const res = await post('/expenses/pay-salary', {
    staff_id: staffId,
    month_year: currentMonth
  });

  if (res?.success) {
    toast(res.message, 'success');
    renderExpenses();
  } else {
    toast(res?.message || 'Error processing salary', 'error');
  }
}

async function deleteExpense(id) {
  if (!confirm('Are you sure you want to delete this expense record?')) return;
  const res = await del(`/expenses/${id}`);
  if (res?.success) {
    toast('Expense deleted', 'info');
    renderExpenses();
  } else {
    toast(res?.message || 'Error', 'error');
  }
}
