// public/js/expenses.js — Club Expenses, Petty Cash & Cigarette Restock Management
window.renderExpenses = renderExpenses;
window.filterExpensesMonth = filterExpensesMonth;
window.openAddExpenseModal = openAddExpenseModal;
window.submitExpense = submitExpense;
window.payStaffSalary = payStaffSalary;
window.deleteExpense = deleteExpense;

async function renderExpenses() {
  const content = document.getElementById('pageContent');
  const user = getUser();
  const isAdmin = user?.role === 'admin';

  document.getElementById('pageActions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="openAddExpenseModal()" style="font-weight:700;">
      <i class="fa-solid fa-plus" style="margin-right:4px;"></i> Record Expense / Restock
    </button>
  `;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const today = new Date().toISOString().split('T')[0];

  try {
    const promises = [
      get(`/expenses?month=${currentMonth}`),
      get(`/expenses?date=${today}`)
    ];
    if (isAdmin) {
      promises.push(get(`/expenses/salaries?month=${currentMonth}`));
    }

    const [expRes, todayExpRes, salRes] = await Promise.all(promises);

    const monthExpenses = expRes?.data || [];
    const todayExpenses = todayExpRes?.data || [];
    const salaries = salRes?.data || [];

    const totalMonthExpense = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
    const totalTodayExpense = todayExpenses.reduce((sum, e) => sum + e.amount, 0);
    const todayCashDrawerExpense = todayExpenses
      .filter(e => e.payment_source === 'cash_drawer' || !e.payment_source)
      .reduce((sum, e) => sum + e.amount, 0);

    content.innerHTML = `
      <!-- Top Overview KPI Cards -->
      <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));margin-bottom:20px;">
        <div class="stat-card red">
          <div class="stat-icon"><i class="fa-solid fa-cash-register"></i></div>
          <div class="stat-value">${formatCurrency(todayCashDrawerExpense)}</div>
          <div class="stat-label">Today's Cash Drawer Expenses</div>
          <div class="stat-sub">Deducted directly from daily counter cash</div>
        </div>

        <div class="stat-card" style="border-left:4px solid var(--primary);">
          <div class="stat-icon"><i class="fa-solid fa-smoking"></i></div>
          <div class="stat-value">${todayExpenses.filter(e => e.category === 'cigarette_restock').length} Restocks</div>
          <div class="stat-label">Today's Cigarette & Supply Restocks</div>
          <div class="stat-sub">Capstan, Gold Leaf & Daily Items</div>
        </div>

        <div class="stat-card gold">
          <div class="stat-icon"><i class="fa-solid fa-calendar-days"></i></div>
          <div class="stat-value">${formatCurrency(totalMonthExpense)}</div>
          <div class="stat-label">Total Month Expenses (${currentMonth})</div>
          <div class="stat-sub">Rent, Bills, Salaries & Restocks</div>
        </div>

        ${isAdmin ? `
          <div class="stat-card" style="border-left:4px solid var(--neon-cyan);">
            <div class="stat-icon"><i class="fa-solid fa-users-gear"></i></div>
            <div class="stat-value">${salaries.filter(s => s.is_paid).length} / ${salaries.length}</div>
            <div class="stat-label">Staff Salaries Paid</div>
            <div class="stat-sub">Zahid (Rs.25k) · Hussnain (Rs.9k)</div>
          </div>
        ` : ''}
      </div>

      <!-- Quick Counter Expense Action Card -->
      <div class="card mb-6" style="background:var(--bg-input);border:1px solid var(--border);">
        <div class="card-body" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <strong style="font-size:0.95rem;color:var(--text-primary);"><i class="fa-solid fa-receipt" style="color:var(--primary);margin-right:6px;"></i> Staff Shift Petty Cash & Counter Restock</strong>
            <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:2px;">
              Cigarettes (Capstan, Gold Leaf) restock karne ya daily chai/kharcha drawer cash se nikalne par yahan record karein taake counter cash match rahe.
            </div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="openAddExpenseModal()" style="font-weight:800;">
            <i class="fa-solid fa-plus"></i> Record Shift Expense / Restock
          </button>
        </div>
      </div>

      <!-- Staff Salaries Section (Admin Only) -->
      ${isAdmin ? `
        <div class="card mb-6">
          <div class="card-header">
            <div class="card-title">
              <span><i class="fa-solid fa-users-gear" style="color:var(--neon-gold);margin-right:6px;"></i> Staff Monthly Salaries (Admin Protected)</span>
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
                        <span class="badge badge-danger">Pending Payout</span>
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
      ` : ''}

      <!-- Expenses Log Section -->
      <div class="card">
        <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div class="card-title"><i class="fa-solid fa-list-check" style="color:var(--primary);margin-right:6px;"></i> Detailed Expenses & Restock Log</div>
          <div class="flex gap-2">
            <input type="month" id="expMonthFilter" value="${currentMonth}" onchange="filterExpensesMonth(this.value)" style="width:auto">
          </div>
        </div>
        <div class="card-body" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th>Date & Time</th>
                <th>Category</th>
                <th>Description / Restock</th>
                <th>Paid From</th>
                <th>Amount</th>
                <th>Logged By & Shift</th>
                <th style="text-align:center;">Action</th>
              </tr>
            </thead>
            <tbody id="expensesTbody">
              ${renderExpenseRows(monthExpenses)}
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
    return `<tr><td colspan="7"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-receipt"></i></div><p>No expenses recorded for this month.</p></div></td></tr>`;
  }

  const user = getUser();
  const today = new Date().toISOString().split('T')[0];

  return expenses.map(e => {
    const isToday = e.created_at ? e.created_at.split(' ')[0] === today : false;
    const canDelete = user?.role === 'admin' || isToday;

    let catBadge = 'badge-ghost';
    if (e.category === 'cigarette_restock') catBadge = 'badge-purple';
    else if (e.category === 'staff_tea_meal') catBadge = 'badge-info';
    else if (e.category === 'salary') catBadge = 'badge-warning';
    else if (e.category === 'supplies' || e.category === 'maintenance') catBadge = 'badge-warning';

    return `
      <tr>
        <td>
          <span style="color:var(--text-primary);font-size:0.82rem;font-weight:700;">${formatDate(e.created_at)}</span>
          <div style="font-size:0.72rem;color:var(--text-muted);">${formatExactTime(e.created_at)}</div>
        </td>
        <td>
          <span class="badge ${catBadge}" style="text-transform:capitalize;font-size:0.72rem;">
            ${(e.category || 'other').replace(/_/g, ' ')}
          </span>
        </td>
        <td>
          <strong style="color:var(--text-primary);font-size:0.9rem;">${e.title}</strong>
          ${e.restock_qty > 0 ? `<span class="badge badge-info" style="font-size:0.68rem;margin-left:4px;">+${e.restock_qty} Stock Added</span>` : ''}
          ${e.notes ? `<div style="font-size:0.75rem;color:var(--text-secondary);margin-top:2px;">${e.notes}</div>` : ''}
        </td>
        <td>
          <span class="badge ${e.payment_source === 'online' ? 'badge-info' : 'badge-warning'}" style="font-size:0.72rem;">
            ${e.payment_source === 'online' ? 'Online Fund' : '💵 Cash Drawer'}
          </span>
        </td>
        <td>
          <strong style="color:var(--accent-red);font-size:1.05rem;">-${formatCurrency(e.amount)}</strong>
        </td>
        <td>
          <div style="font-size:0.82rem;font-weight:700;color:var(--text-primary);">${e.logged_by_name || 'Staff'}</div>
          <span class="badge ${e.shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.68rem;padding:1px 6px;">
            ${e.shift === 'night' ? 'Night Shift' : 'Day Shift'}
          </span>
        </td>
        <td style="text-align:center;">
          <div class="flex gap-2 justify-center" style="align-items:center;">
            ${e.receipt_image ? `
              <button class="btn btn-ghost btn-sm" style="color:var(--primary);padding:3px 8px;" onclick="openLightbox('${e.receipt_image}', 'Expense Receipt: ${e.title}')" title="View Receipt Photo">
                <i class="fa-solid fa-image"></i>
              </button>
            ` : ''}
            ${canDelete ? `
              <button class="btn btn-outline btn-sm" style="color:var(--accent-red);padding:3px 8px;" onclick="deleteExpense(${e.id})" title="Delete Expense">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function filterExpensesMonth(monthVal) {
  const res = await get(`/expenses?month=${monthVal}`);
  const container = document.getElementById('expensesTbody');
  if (container) container.innerHTML = renderExpenseRows(res?.data || []);
}

function openAddExpenseModal() {
  if (typeof window.openAddShiftExpenseModal === 'function') {
    window.openAddShiftExpenseModal();
  }
}

async function submitExpense() {
  // Handled by submitShiftExpense
}

async function payStaffSalary(staffId, staffName, amount) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  if (!confirm(`Confirm salary payout of Rs. ${parseFloat(amount).toLocaleString()} to ${staffName} for ${currentMonth}?`)) return;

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
    toast('Expense record deleted', 'info');
    renderExpenses();
  } else {
    toast(res?.message || 'Error deleting expense', 'error');
  }
}
