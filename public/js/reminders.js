// public/js/reminders.js — Overdue Udhaar Notifications & Follow-Up System
window.renderReminders = renderReminders;

async function renderReminders() {
  const content = document.getElementById('pageContent');

  try {
    const res = await get('/credit/reminders');
    const reminders = res?.data || [];

    const today = new Date();

    content.innerHTML = `
      <div style="background:rgba(248,113,113,0.08);border:1px solid rgba(248,113,113,0.3);border-radius:var(--radius-lg);padding:18px 24px;margin-bottom:24px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div class="flex items-center gap-3">
          <span style="font-size:1.8rem;color:var(--neon-red);"><i class="fa-solid fa-bell"></i></span>
          <div>
            <h3 style="font-size:1.15rem;font-weight:800;color:var(--neon-red);">
              ${reminders.length} Overdue Udhaar Accounts
            </h3>
            <p class="text-sm" style="color:var(--text-secondary);">
              Please call or contact these customers to collect payment.
            </p>
          </div>
        </div>
        <button class="btn btn-outline btn-sm" onclick="renderReminders()"><i class="fa-solid fa-rotate-right"></i> Refresh</button>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title"><i class="fa-solid fa-phone-volume" style="color:var(--neon-gold);margin-right:6px;"></i> Overdue Contact List</div>
        </div>
        <div class="card-body" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th>Customer Name</th>
                <th>Phone Number</th>
                <th>Promised Due Date</th>
                <th>Days Overdue</th>
                <th>Remaining Due Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${reminders.length === 0 ? `
                <tr><td colspan="6">
                  <div class="empty-state">
                    <div class="empty-icon"><i class="fa-solid fa-circle-check" style="color:var(--neon-green);"></i></div>
                    <p>No overdue udhaar reminders! All accounts are up-to-date.</p>
                  </div>
                </td></tr>
              ` : reminders.map(r => {
                const dueDate = new Date(r.due_date);
                const diffDays = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));

                return `
                  <tr style="background:rgba(248,113,113,0.04);">
                    <td><strong>${r.full_name}</strong></td>
                    <td>
                      <a href="tel:${r.phone}" class="customer-phone-link" style="font-size:0.95rem;">
                        <i class="fa-solid fa-phone" style="margin-right:4px;"></i> ${r.phone}
                      </a>
                    </td>
                    <td><span style="color:var(--neon-gold)">${formatDate(r.due_date)}</span></td>
                    <td>
                      <span class="badge badge-danger">
                        ${diffDays <= 0 ? 'Due Today' : `${diffDays} days late`}
                      </span>
                    </td>
                    <td><strong style="color:var(--neon-red);font-size:1.05rem;">${formatCurrency(r.remaining_balance)}</strong></td>
                    <td>
                      <button class="btn btn-success btn-sm" onclick="openWasooliModal(${r.id}, '${r.full_name}', ${r.remaining_balance})">
                        <i class="fa-solid fa-hand-holding-dollar" style="margin-right:4px;"></i> Record Wasooli
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading reminders: ${err.message}</p>`;
  }
}

