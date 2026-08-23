// public/js/dashboard.js
async function renderDashboard() {
  const content = document.getElementById('pageContent');

  try {
    const [tables, members, paySum] = await Promise.all([
      get('/sessions/tables'),
      get('/members'),
      get('/payments/summary'),
    ]);

    const occupied = tables.data?.filter(t => t.status === 'occupied').length || 0;
    const free     = tables.data?.filter(t => t.status === 'free').length || 0;
    const totalTables = tables.data?.length || 0;
    const activeMembers = members.data?.filter(m => m.status === 'active').length || 0;
    const todayRevenue  = paySum.data?.today || 0;
    const monthRevenue  = paySum.data?.month || 0;

    // Active sessions list
    const activeSessions = tables.data?.filter(t => t.active_session_id) || [];

    content.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card green">
          <div class="stat-icon"><i class="fa-solid fa-circle-check"></i></div>
          <div class="stat-value">${free}</div>
          <div class="stat-label">Free Tables — خالی ٹیبل</div>
          <div class="stat-sub">${occupied} occupied right now</div>
        </div>
        <div class="stat-card red">
          <div class="stat-icon"><i class="fa-solid fa-gamepad"></i></div>
          <div class="stat-value">${occupied}</div>
          <div class="stat-label">Occupied Tables — مصروف ٹیبل</div>
          <div class="stat-sub">${totalTables} total tables</div>
        </div>
        <div class="stat-card cyan">
          <div class="stat-icon"><i class="fa-solid fa-users"></i></div>
          <div class="stat-value">${activeMembers}</div>
          <div class="stat-label">Active Members — فعال ممبر</div>
          <div class="stat-sub">Current active memberships</div>
        </div>
        <div class="stat-card gold">
          <div class="stat-icon"><i class="fa-solid fa-crown"></i></div>
          <div class="stat-value">Rs.${parseFloat(todayRevenue).toLocaleString()}</div>
          <div class="stat-label">Today's Revenue — آج کی آمدن</div>
          <div class="stat-sub">Month: Rs.${parseFloat(monthRevenue).toLocaleString()}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title"><i class="fa-solid fa-gamepad" style="color:var(--neon-green);margin-right:6px;"></i> Active Sessions — جاری سیشن</div>
          <button class="btn btn-primary btn-sm" onclick="navigate('tables')">Manage Tables</button>
        </div>
        <div class="card-body">
          ${activeSessions.length === 0 ? `
            <div class="empty-state">
              <div class="empty-icon"><i class="fa-solid fa-gamepad"></i></div>
              <p>No active sessions right now — کوئی سیشن جاری نہیں</p>
            </div>
          ` : `
            <table class="data-table">
              <thead>
                <tr>
                  <th>Table</th>
                  <th>Player</th>
                  <th>Started — شروع</th>
                  <th>Duration — وقت</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                ${activeSessions.map(s => `
                  <tr>
                    <td><strong>${s.table_number}</strong></td>
                    <td>${s.member_name || s.guest_name || '<span class="text-muted">Walk-in</span>'}</td>
                    <td>${formatDateTime(s.start_time)}</td>
                    <td><span data-session-start="${s.start_time}" style="color:var(--neon-orange);font-weight:600;"><i class="fa-solid fa-stopwatch" style="margin-right:3px;"></i> ${timeSince(s.start_time)}</span></td>
                    <td><button class="btn btn-danger btn-sm" onclick="endSessionFromDashboard(${s.table_id}, ${s.active_session_id})">End Session</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;

    startTimers();
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading dashboard: ${err.message}</p>`;
  }
}

async function endSessionFromDashboard(tableId, sessionId) {
  const data = await post(`/sessions/end/${sessionId}`);
  if (data?.success) {
    toast(`Session ended — ${data.duration_minutes}min — ${formatCurrency(data.amount_due)} due`, 'success');
    openModal('<i class="fa-solid fa-money-bill-wave" style="color:var(--neon-gold);margin-right:6px;"></i> Record Payment — ادائیگی', `
      <p style="margin-bottom:16px">Session ended. Amount due: <strong style="color:var(--neon-gold);font-size:1.2rem">${formatCurrency(data.amount_due)}</strong></p>
      <div class="form-group">
        <label>Payment Method</label>
        <select id="pmType">
          <option value="1">Cash — نقد</option>
          <option value="2">Card — کارڈ</option>
          <option value="3">Online Transfer — آن لائن</option>
        </select>
      </div>
      <div class="form-group">
        <label>Amount Received</label>
        <input type="number" id="pmAmount" value="${data.amount_due}">
      </div>
    `, `
      <button class="btn btn-outline" onclick="closeModal()">Skip Payment</button>
      <button class="btn btn-success" onclick="recordSessionPayment(${sessionId}, ${data.amount_due})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Record Payment</button>
    `);
    renderDashboard();
  } else {
    toast(data?.message || 'Failed to end session', 'error');
  }
}

async function recordSessionPayment(sessionId, amount) {
  const pmType = document.getElementById('pmType')?.value;
  const pmAmount = document.getElementById('pmAmount')?.value || amount;
  const data = await post('/payments', {
    session_id: sessionId,
    payment_type_id: pmType,
    category: 'session',
    amount: pmAmount,
    description: 'Table session fee'
  });
  if (data?.success) {
    toast('Payment recorded! — ادائیگی ریکارڈ ہوگئی', 'success');
    closeModal();
    renderDashboard();
  } else {
    toast(data?.message || 'Error recording payment', 'error');
  }
}
