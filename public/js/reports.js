// public/js/reports.js — Role-Based Shift Summary & Deep Financial Analytics Suite
let currentReportTab = 'overview';
let currentReportDate = new Date().toISOString().split('T')[0];
let currentTableFilter = 'all'; // 'all', 'table 1', 'table 2', 'table 3', 'table 4', 'lounge'
let currentTableViewMode = 'grouped'; // 'grouped' or 'timeline'

window.renderReports = renderReports;
window.setReportTab = setReportTab;
window.changeReportDate = changeReportDate;
window.setQuickReportDate = setQuickReportDate;
window.setTableFilter = setTableFilter;
window.setTableViewMode = setTableViewMode;
window.handleQuickDateDropdown = handleQuickDateDropdown;

function handleQuickDateDropdown(val) {
  if (val === 'today') {
    setQuickReportDate('today');
  } else if (val === 'yesterday') {
    setQuickReportDate('yesterday');
  } else if (val === 'custom') {
    const dateEl = document.getElementById('adminReportDate');
    if (dateEl) {
      if (typeof dateEl.showPicker === 'function') dateEl.showPicker();
      else dateEl.focus();
    }
  }
}

function setTableFilter(filterVal) {
  currentTableFilter = filterVal;
  // If user changed table filter, switch to tables tab if on overview or keep on tables
  if (currentReportTab !== 'tables' && filterVal !== 'all') {
    currentReportTab = 'tables';
  }
  renderReports(currentReportDate);
}

function setTableViewMode(modeVal) {
  currentTableViewMode = modeVal;
  renderReports(currentReportDate);
}

async function renderReports(dateStr = null) {
  const content = document.getElementById('pageContent');
  const user = getUser();
  const today = dateStr || currentReportDate || new Date().toISOString().split('T')[0];
  currentReportDate = today;

  renderAdminAnalytics(today);
}

function setReportTab(tabName) {
  currentReportTab = tabName;
  document.querySelectorAll('.report-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.report-tab-content').forEach(section => {
    section.style.display = section.id === `rep-tab-${tabName}` ? '' : 'none';
  });
  if (tabName === 'audit') {
    loadAuditLog();
  }
}

function changeReportDate(dateVal) {
  if (!dateVal) return;
  currentReportDate = dateVal;
  renderReports(dateVal);
}

function setQuickReportDate(type) {
  const d = new Date();
  if (type === 'yesterday') {
    d.setDate(d.getDate() - 1);
  }
  const dateStr = d.toISOString().split('T')[0];
  currentReportDate = dateStr;
  renderReports(dateStr);
}

// Helper to determine which tables/lounge an entry belongs to
function getEntryCategories(entry) {
  const cats = [];
  let parsed = null;
  try { if (entry.session_items_json) parsed = JSON.parse(entry.session_items_json); } catch(e){}

  if (parsed && parsed.tables && parsed.tables.length > 0) {
    parsed.tables.forEach(t => {
      if (t.table_number) cats.push(t.table_number.toLowerCase().trim());
    });
  }
  if (entry.table_number) {
    const tn = entry.table_number.toLowerCase().trim();
    if (!cats.includes(tn)) cats.push(tn);
  }
  if (cats.length === 0 || (!entry.table_id && (!parsed || !parsed.tables || parsed.tables.length === 0))) {
    cats.push('lounge');
  }
  return cats;
}

function computeEntryBreakdown(e) {
  let tablePlayTotal = 0;
  let canteenTotal = 0;
  let parsed = null;
  try { if (e.session_items_json) parsed = JSON.parse(e.session_items_json); } catch(err){}

  if (parsed && parsed.tables && parsed.tables.length > 0) {
    parsed.tables.forEach(tb => {
      const sTotal = tb.single_total !== undefined ? tb.single_total : ((tb.single_frames || 0) * (tb.single_rate || 100));
      const dTotal = tb.double_total !== undefined ? tb.double_total : ((tb.double_frames || 0) * (tb.double_rate || 200));
      const cTotal = tb.century_total !== undefined ? tb.century_total : ((tb.century_minutes || 0) * (tb.century_rate || 10));
      tablePlayTotal += (sTotal + dTotal + cTotal);
    });
    if (parsed.canteen_items && parsed.canteen_items.length > 0) {
      canteenTotal = parsed.canteen_items.reduce((acc, c) => acc + (c.total || (c.quantity * c.unit_price) || 0), 0);
    }
  } else {
    tablePlayTotal = e.amount || 0;
  }
  return { tablePlayTotal, canteenTotal, grandTotal: e.amount || (tablePlayTotal + canteenTotal) };
}

function getTablePureRevenue(entries, tableName) {
  let total = 0;
  entries.forEach(e => {
    let parsed = null;
    try { if (e.session_items_json) parsed = JSON.parse(e.session_items_json); } catch(err){}
    if (parsed && parsed.tables && parsed.tables.length > 0) {
      parsed.tables.forEach(tb => {
        if (!tableName || (tb.table_number && tb.table_number.toLowerCase().includes(tableName.toLowerCase()))) {
          const sTotal = tb.single_total !== undefined ? tb.single_total : ((tb.single_frames || 0) * (tb.single_rate || 100));
          const dTotal = tb.double_total !== undefined ? tb.double_total : ((tb.double_frames || 0) * (tb.double_rate || 200));
          const cTotal = tb.century_total !== undefined ? tb.century_total : ((tb.century_minutes || 0) * (tb.century_rate || 10));
          total += (sTotal + dTotal + cTotal);
        }
      });
    } else if (!tableName || (e.table_number && e.table_number.toLowerCase().includes(tableName.toLowerCase()))) {
      total += (e.amount || 0);
    }
  });
  return total;
}

// Helper to render a table entry row
function renderTableEntryRow(e) {
  let parsed = null;
  try { if (e.session_items_json) parsed = JSON.parse(e.session_items_json); } catch(err){}
  
  const tableLines = [];
  let rowTableTotal = 0;
  let rowCanteenTotal = 0;

  if (parsed && parsed.tables && parsed.tables.length > 0) {
    parsed.tables.forEach(tb => {
      const parts = [];
      if (tb.single_frames > 0) parts.push(`${tb.single_frames}x Single`);
      if (tb.double_frames > 0) parts.push(`${tb.double_frames}x Double`);
      if (tb.century_minutes > 0) {
        const timeSpan = (tb.century_intervals && tb.century_intervals.length > 0)
          ? ` (${tb.century_intervals.map(iv => `${formatTime12h(iv.start_time)} to ${formatTime12h(iv.end_time)}`).join(', ')})`
          : (tb.century_start_time && tb.century_end_time ? ` (${formatTime12h(tb.century_start_time)} to ${formatTime12h(tb.century_end_time)})` : '');
        parts.push(`<i class="fa-solid fa-stopwatch" style="margin-right:2px;"></i> ${tb.century_minutes}m Century${timeSpan}`);
      }
      const sTotal = tb.single_total !== undefined ? tb.single_total : ((tb.single_frames || 0) * (tb.single_rate || 100));
      const dTotal = tb.double_total !== undefined ? tb.double_total : ((tb.double_frames || 0) * (tb.double_rate || 200));
      const cTotal = tb.century_total !== undefined ? tb.century_total : ((tb.century_minutes || 0) * (tb.century_rate || 10));
      const tSub = sTotal + dTotal + cTotal;
      rowTableTotal += tSub;

      if (parts.length > 0) {
        tableLines.push(`${tb.table_number}: ${parts.join(', ')} (Rs.${tSub})`);
      } else {
        tableLines.push(`${tb.table_number}: 0 Plays (Rs.0)`);
      }
    });
  } else {
    if (e.single_frames_count > 0) tableLines.push(`${e.single_frames_count}x Single`);
    if (e.double_frames_count > 0) tableLines.push(`${e.double_frames_count}x Double`);
    if (e.century_minutes > 0) {
      const timeSpan = (e.century_start_time && e.century_end_time)
        ? ` (${formatTime12h(e.century_start_time)} to ${formatTime12h(e.century_end_time)})`
        : '';
      tableLines.push(`<i class="fa-solid fa-stopwatch" style="margin-right:2px;"></i> ${e.century_minutes}m Century${timeSpan}`);
    }
    rowTableTotal = e.amount || 0;
  }

  const canteenLines = [];
  if (parsed && parsed.canteen_items && parsed.canteen_items.length > 0) {
    rowCanteenTotal = parsed.canteen_items.reduce((acc, c) => acc + (c.total || (c.quantity * c.unit_price) || 0), 0);
    const canteenStr = parsed.canteen_items.map(c => `${c.quantity}x ${c.name}`).join(', ');
    canteenLines.push(`<i class="fa-solid fa-mug-hot"></i> Canteen: ${canteenStr} (Rs.${rowCanteenTotal})`);
  }

  if (parsed && parsed.discount_amount > 0) {
    canteenLines.push(`Discount: -Rs.${parsed.discount_amount}`);
  }

  return `
    <tr>
      <td>${formatTimeBadge(e.created_at)}</td>
      <td><strong>${e.table_number || 'Lounge Tab'}</strong></td>
      <td>
        <div style="font-weight:700;color:var(--neon-cyan);">
          ${e.match_type === 'vs' ? '<i class="fa-solid fa-crosshairs" style="margin-right:4px;"></i>' : (e.table_number ? '<i class="fa-solid fa-user" style="margin-right:4px;"></i>' : '<i class="fa-solid fa-mug-hot" style="margin-right:4px;"></i>')}${e.customer_name || 'Walk-in'}
        </div>
      </td>
      <td>
        <div style="font-size:0.85rem;line-height:1.4;">
          ${tableLines.length > 0 ? `<div><i class="fa-solid fa-gamepad" style="color:var(--neon-cyan);margin-right:4px;"></i>${tableLines.join(' | ')}</div>` : ''}
          ${canteenLines.length > 0 ? `<div style="color:var(--neon-purple);margin-top:2px;">${canteenLines.join(' | ')}</div>` : ''}
          ${tableLines.length === 0 && canteenLines.length === 0 ? (e.entry_type || 'Session') : ''}
        </div>
      </td>
      <td>
        ${e.payment_method === 'cash' ? '<span class="badge badge-success"><i class="fa-solid fa-money-bill-wave" style="margin-right:3px;"></i> Cash</span>' :
          e.payment_method === 'online' ? `
            <span class="badge badge-purple" style="cursor:pointer;" onclick="${e.payment_proof_image ? `openLightbox('${e.payment_proof_image}')` : 'toast(\'No receipt uploaded\',\'info\')'}">
              <i class="fa-solid fa-mobile-screen" style="margin-right:3px;"></i> Online ${e.payment_proof_image ? '<i class="fa-solid fa-image" style="margin-left:3px;"></i>' : ''}
            </span>` :
          e.payment_method === 'partial' ? `
            <span class="badge badge-warning">Paid: Rs.${e.paid_amount || 0} + Udhaar: Rs.${e.udhaar_amount || 0}</span>
          ` :
          `<span class="badge badge-danger"><i class="fa-solid fa-book-bookmark" style="margin-right:3px;"></i> Udhaar (${e.credit_customer_name || 'Customer'})</span>`
        }
      </td>
      <td>
        <strong style="color:var(--neon-gold);font-size:1.02rem;">${formatCurrency(e.amount)}</strong>
        <div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;">
          <span class="badge ${rowTableTotal > 0 ? 'badge-info' : 'badge-ghost'}" style="font-size:0.68rem;padding:1px 5px;">Table: Rs.${rowTableTotal}</span>
          ${rowCanteenTotal > 0 ? `<span class="badge badge-purple" style="font-size:0.68rem;padding:1px 5px;">Canteen: Rs.${rowCanteenTotal}</span>` : ''}
        </div>
      </td>
      <td>
        <div style="font-size:0.8rem;color:var(--text-primary);">${e.staff_name || '—'}</div>
        <span class="badge ${e.shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.68rem;padding:1px 6px;">
          ${e.shift === 'night' ? '<i class="fa-solid fa-moon"></i> Night' : '<i class="fa-solid fa-sun"></i> Day'}
        </span>
      </td>
      <td style="text-align:center;">
        ${parsed ? `
          <button class="btn btn-ghost btn-sm" style="color:var(--neon-cyan);padding:4px 8px;font-size:0.78rem;" onclick="viewReceiptModal(${e.id})">
            <i class="fa-solid fa-receipt"></i> Receipt
          </button>
        ` : '—'}
      </td>
    </tr>
  `;
}

// ── Admin Full Deep Analytics & Detailed Report View ───────
async function renderAdminAnalytics(dateStr) {
  const content = document.getElementById('pageContent');

  try {
    const res = await get(`/reports/admin-analytics?date=${dateStr}`);
    const data = res?.data || {};

    const perTable = data.per_table_revenue || [];
    const shiftCompare = data.shift_comparison || {};
    const todaySummary = data.today_summary || {};
    const pnl = data.monthly_pnl || {};
    const onlineProofs = data.online_proofs_gallery || [];
    const canteenPerf = data.canteen_performance || [];
    const detailedTables = data.detailed_table_entries || [];
    const detailedCanteen = data.detailed_canteen_sales || [];
    const detailedWasooli = data.detailed_wasooli || [];

    // Filter tables & lounge entries
    const table1Entries = detailedTables.filter(e => getEntryCategories(e).includes('table 1'));
    const table2Entries = detailedTables.filter(e => getEntryCategories(e).includes('table 2'));
    const table3Entries = detailedTables.filter(e => getEntryCategories(e).includes('table 3'));
    const table4Entries = detailedTables.filter(e => getEntryCategories(e).includes('table 4'));
    const loungeEntries = detailedTables.filter(e => getEntryCategories(e).includes('lounge'));

    let activeFilteredEntries = detailedTables;
    if (currentTableFilter === 'table 1') activeFilteredEntries = table1Entries;
    else if (currentTableFilter === 'table 2') activeFilteredEntries = table2Entries;
    else if (currentTableFilter === 'table 3') activeFilteredEntries = table3Entries;
    else if (currentTableFilter === 'table 4') activeFilteredEntries = table4Entries;
    else if (currentTableFilter === 'lounge') activeFilteredEntries = loungeEntries;

    const isToday = dateStr === new Date().toISOString().split('T')[0];

    content.innerHTML = `
      <!-- ── TOP REPORT HEADER & CONTROLS TOOLBAR ───────────────── -->
      <div class="card mb-5" style="box-shadow:var(--shadow-lg);">
        <div class="card-body" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
          
          <!-- Title & Date Status -->
          <div>
            <h2 style="font-size:1.35rem;font-weight:900;color:var(--text-primary);margin:0;display:flex;align-items:center;gap:8px;">
              <span><i class="fa-solid fa-chart-line" style="color:var(--primary);margin-right:6px;"></i> Detailed Daily & Financial Report</span>
            </h2>
            <div style="font-size:0.85rem;color:var(--text-muted);margin-top:3px;">
              Report Date: <strong style="color:var(--primary);font-weight:800;">${formatDate(dateStr)}</strong> · Roxy Snooker Club
            </div>
          </div>

          <!-- Top Toolbar: Dropdown Calendar + Table Selector + Arrange + Actions -->
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            
            <!-- 1. Dropdown Calendar & Date Picker -->
            <div style="display:flex;align-items:center;gap:6px;background:var(--bg-input);padding:5px 10px;border-radius:8px;border:1px solid var(--border);">
              <i class="fa-solid fa-calendar-days" style="color:var(--neon-cyan);font-size:0.9rem;"></i>
              <select id="reportQuickDateSelect" onchange="handleQuickDateDropdown(this.value)" style="background:transparent;border:none;color:var(--text-primary);font-size:0.85rem;font-weight:700;cursor:pointer;outline:none;">
                <option value="today" ${isToday ? 'selected' : ''}>Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="custom" ${!isToday ? 'selected' : ''}>Pick Date</option>
              </select>
              <input type="date" id="adminReportDate" value="${dateStr}" onchange="changeReportDate(this.value)" style="padding:2px 6px;font-size:0.85rem;border-radius:6px;background:rgba(255,255,255,0.06);color:var(--text-primary);border:1px solid var(--border);cursor:pointer;">
            </div>

            <!-- 2. Table / Lounge Dropdown Selector -->
            <div style="display:flex;align-items:center;gap:6px;background:var(--bg-input);padding:5px 10px;border-radius:8px;border:1px solid var(--border);">
              <i class="fa-solid fa-gamepad" style="color:var(--neon-gold);font-size:0.9rem;"></i>
              <select id="reportTopTableSelect" onchange="setTableFilter(this.value)" style="background:transparent;border:none;color:var(--text-primary);font-size:0.85rem;font-weight:700;cursor:pointer;outline:none;">
                <option value="all" ${currentTableFilter === 'all' ? 'selected' : ''}>All Tables & Lounge (${detailedTables.length})</option>
                <option value="table 1" ${currentTableFilter === 'table 1' ? 'selected' : ''}>Table 1 (${table1Entries.length})</option>
                <option value="table 2" ${currentTableFilter === 'table 2' ? 'selected' : ''}>Table 2 (${table2Entries.length})</option>
                <option value="table 3" ${currentTableFilter === 'table 3' ? 'selected' : ''}>Table 3 (${table3Entries.length})</option>
                <option value="table 4" ${currentTableFilter === 'table 4' ? 'selected' : ''}>Table 4 (${table4Entries.length})</option>
                <option value="lounge" ${currentTableFilter === 'lounge' ? 'selected' : ''}>Lounge & Canteen Tabs (${loungeEntries.length})</option>
              </select>
            </div>

            <!-- 3. Arrange View Toggle -->
            <div style="display:flex;align-items:center;background:var(--bg-input);padding:2px;border-radius:8px;border:1px solid var(--border);">
              <button class="btn btn-sm ${currentTableViewMode === 'grouped' ? 'btn-success' : 'btn-ghost'}" onclick="setTableViewMode('grouped')" style="padding:4px 10px;font-size:0.78rem;" title="Group by Table & Lounge">
                <i class="fa-solid fa-table-cells-large"></i> Grouped
              </button>
              <button class="btn btn-sm ${currentTableViewMode === 'timeline' ? 'btn-success' : 'btn-ghost'}" onclick="setTableViewMode('timeline')" style="padding:4px 10px;font-size:0.78rem;" title="Single Timeline Stream">
                <i class="fa-solid fa-list-ul"></i> Timeline
              </button>
            </div>

            <!-- 4. Action Buttons -->
            <button class="btn btn-primary btn-sm" onclick="window.print()" title="Print / PDF Daily Report" style="padding:6px 14px;font-weight:700;">
              <i class="fa-solid fa-print"></i> Print Report
            </button>
            <button class="btn btn-ghost btn-sm" onclick="renderReports('${dateStr}')" title="Refresh Data" style="padding:6px 10px;">
              <i class="fa-solid fa-rotate-right"></i>
            </button>
          </div>
        </div>
      </div>

      <!-- Top Executive Revenue KPI Grid -->
      <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));margin-bottom:20px;">
        <div class="stat-card gold">
          <div class="stat-icon"><i class="fa-solid fa-crown"></i></div>
          <div class="stat-value">${formatCurrency(todaySummary.gross_revenue)}</div>
          <div class="stat-label">Daily Gross Revenue</div>
          <div class="stat-sub">Tables (${formatCurrency(todaySummary.table_revenue || 0)}) + Canteen (${formatCurrency(todaySummary.canteen_revenue || 0)}) + Wasooli (+${formatCurrency(todaySummary.wasooli_revenue || 0)})</div>
        </div>
        <div class="stat-card cyan">
          <div class="stat-icon"><i class="fa-solid fa-gamepad"></i></div>
          <div class="stat-value">${formatCurrency(todaySummary.table_revenue)}</div>
          <div class="stat-label">Tables Net Revenue</div>
          <div class="stat-sub">Billed: ${formatCurrency(todaySummary.table_revenue_billed || todaySummary.table_revenue)} | Udhaar: -${formatCurrency(todaySummary.table_udhaar || 0)}</div>
        </div>
        <div class="stat-card purple">
          <div class="stat-icon"><i class="fa-solid fa-mug-hot"></i></div>
          <div class="stat-value">${formatCurrency(todaySummary.canteen_revenue)}</div>
          <div class="stat-label">Canteen Net Revenue</div>
          <div class="stat-sub">Billed: ${formatCurrency(todaySummary.canteen_revenue_billed || todaySummary.canteen_revenue)} | Udhaar: -${formatCurrency(todaySummary.canteen_udhaar || 0)}</div>
        </div>
        <div class="stat-card green">
          <div class="stat-icon"><i class="fa-solid fa-hand-holding-dollar"></i></div>
          <div class="stat-value">${formatCurrency(todaySummary.wasooli_revenue || todaySummary.wasooli_collected || 0)}</div>
          <div class="stat-label">Wasooli Recovery</div>
          <div class="stat-sub">${detailedWasooli.length} credit recoveries recorded</div>
        </div>
        <div class="stat-card green">
          <div class="stat-icon"><i class="fa-solid fa-cash-register"></i></div>
          <div class="stat-value">${formatCurrency(todaySummary.net_cash_drawer !== undefined ? todaySummary.net_cash_drawer : (todaySummary.cash_collected || 0))}</div>
          <div class="stat-label">Net Physical Drawer Cash</div>
          <div class="stat-sub">Gross Cash (${formatCurrency(todaySummary.cash_collected || 0)}) - Expenses (${formatCurrency(todaySummary.cash_expenses || 0)})</div>
        </div>
        <div class="stat-card purple">
          <div class="stat-icon"><i class="fa-solid fa-mobile-screen"></i></div>
          <div class="stat-value">${formatCurrency(todaySummary.online_collected)}</div>
          <div class="stat-label">Online Transfers</div>
          <div class="stat-sub">Digital payments (Bank / JazzCash / EasyPaisa)</div>
        </div>
        <div class="stat-card red">
          <div class="stat-icon"><i class="fa-solid fa-book-bookmark"></i></div>
          <div class="stat-value">${formatCurrency(todaySummary.udhaar_issued)}</div>
          <div class="stat-label">New Udhaar Granted</div>
          <div class="stat-sub">Unpaid balances recorded today</div>
        </div>
      </div>

      <!-- Report Section Tabs -->
      <div style="display:flex;gap:8px;border-bottom:1px solid var(--border);margin-bottom:20px;overflow-x:auto;padding-bottom:2px;">
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'overview' ? 'active' : ''}" data-tab="overview" onclick="setReportTab('overview')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-chart-pie" style="margin-right:4px;"></i> Executive Summary & Shifts
        </button>
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'tables' ? 'active' : ''}" data-tab="tables" onclick="setReportTab('tables')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-gamepad" style="margin-right:4px;"></i> Tables & Lounge Detailed Log (${detailedTables.length})
        </button>
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'canteen' ? 'active' : ''}" data-tab="canteen" onclick="setReportTab('canteen')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-mug-hot" style="margin-right:4px;"></i> Canteen Items & Profit (${canteenPerf.length})
        </button>
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'expenses' ? 'active' : ''}" data-tab="expenses" onclick="setReportTab('expenses')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-receipt" style="margin-right:4px;"></i> Counter Expenses & Restock (${(data.detailed_expenses || []).length})
        </button>
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'wasooli' ? 'active' : ''}" data-tab="wasooli" onclick="setReportTab('wasooli')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-hand-holding-dollar" style="margin-right:4px;"></i> Wasooli (Recovery) Log (${detailedWasooli.length})
        </button>
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'receipts' ? 'active' : ''}" data-tab="receipts" onclick="setReportTab('receipts')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-image" style="margin-right:4px;"></i> Online Receipts Gallery (${onlineProofs.length})
        </button>
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'pnl' ? 'active' : ''}" data-tab="pnl" onclick="setReportTab('pnl')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-chart-line" style="margin-right:4px;"></i> Monthly P&L
        </button>
        <button class="btn btn-ghost btn-sm report-tab-btn ${currentReportTab === 'audit' ? 'active' : ''}" data-tab="audit" onclick="setReportTab('audit')" style="font-weight:700;padding:8px 16px;border-radius:8px 8px 0 0;">
          <i class="fa-solid fa-shield-halved" style="margin-right:4px;color:var(--neon-gold);"></i> Staff Activity & Audit Log
        </button>
      </div>

      <!-- ── TAB 1: EXECUTIVE SUMMARY & SHIFTS ──────────────────── -->
      <div class="report-tab-content" id="rep-tab-overview" style="${currentReportTab === 'overview' ? '' : 'display:none;'}">
        <!-- Section 1: Per-Table Revenue Breakdown -->
        <div class="card mb-6">
          <div class="card-header">
            <div class="card-title">
              <span><i class="fa-solid fa-gamepad" style="color:var(--neon-cyan);margin-right:6px;"></i> Per-Table Financial Performance</span>
            </div>
          </div>
          <div class="card-body" style="padding:0">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Table</th>
                  <th>Tier</th>
                  <th>Single Frames</th>
                  <th>Double Frames</th>
                  <th>Century Count</th>
                  <th>Total Century Mins</th>
                  <th>Total Revenue</th>
                </tr>
              </thead>
              <tbody>
                ${perTable.map(t => `
                  <tr>
                    <td><strong>${t.table_number}</strong></td>
                    <td><span class="badge ${t.tier === 'premium' ? 'badge-info' : t.tier === 'standard' ? 'badge-success' : 'badge-warning'}">${t.tier?.toUpperCase()}</span></td>
                    <td><span style="font-weight:700;color:var(--neon-cyan)">${t.single_frames}</span></td>
                    <td><span style="font-weight:700;color:var(--neon-green)">${t.double_frames}</span></td>
                    <td><span style="font-weight:700;color:var(--neon-gold)">${t.century_count}</span></td>
                    <td><span style="color:var(--text-secondary)">${t.century_minutes} mins</span></td>
                    <td>
                      ${(t.total_revenue || 0) > 0 ? `
                        <strong style="color:var(--neon-gold);font-size:1.05rem;">${formatCurrency(t.total_revenue)}</strong>
                      ` : `
                        <span style="color:var(--text-muted);font-weight:700;">Rs. 0</span>
                        <span class="badge badge-ghost" style="font-size:0.65rem;margin-left:4px;">0 Plays</span>
                      `}
                    </td>
                  </tr>
                `).join('')}
                <tr style="background:var(--bg-input);">
                  <td colspan="6" style="text-align:right;font-weight:800;">Total Table Revenue:</td>
                  <td><strong style="color:var(--neon-gold);font-size:1.15rem;">${formatCurrency(todaySummary.table_revenue)}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Section 2: Shift Comparison (Zahid Anees vs Hussnain Baloch) -->
        <div class="card mb-6">
          <div class="card-header">
            <div class="card-title">
              <span><i class="fa-solid fa-scale-balanced" style="color:var(--neon-gold);margin-right:6px;"></i> Shift Performance & Cash Handover</span>
            </div>
          </div>
          <div class="card-body">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px;">
              <!-- Day Shift (Zahid) -->
              <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-lg);padding:18px;">
                <div class="flex justify-between items-center mb-2">
                  <h3 style="font-size:1.1rem;font-weight:800;color:var(--text-primary);"><i class="fa-solid fa-sun" style="color:var(--accent-gold);margin-right:6px;"></i> Day Shift</h3>
                  <span class="badge badge-info">${shiftCompare.day?.staff || 'Zahid Anees'}</span>
                </div>
                <div class="text-sm text-muted mb-4">8:00 AM → 8:00 PM (12 Hours)</div>
                
                <div style="display:flex;flex-direction:column;gap:8px;">
                  <div class="flex justify-between">
                    <span class="text-secondary">Tables Played:</span>
                    <strong>${shiftCompare.day?.frames_century || 0} entries</strong>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-secondary">Table Revenue:</span>
                    <strong>${formatCurrency(shiftCompare.day?.table_revenue)}</strong>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-secondary">Canteen Revenue:</span>
                    <strong>${formatCurrency(shiftCompare.day?.canteen_revenue)}</strong>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-secondary">Wasooli Recovered:</span>
                    <strong style="color:var(--primary)">+${formatCurrency(shiftCompare.day?.wasooli || 0)}</strong>
                  </div>
                  <div class="flex justify-between" style="border-top:1px solid var(--border);padding-top:8px;margin-top:4px;">
                    <strong style="color:var(--text-primary)">Total Collection:</strong>
                    <strong style="color:var(--primary);font-size:1.15rem;">${formatCurrency(shiftCompare.day?.total)}</strong>
                  </div>
                </div>
              </div>

              <!-- Night Shift (Hussnain) -->
              <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-lg);padding:18px;">
                <div class="flex justify-between items-center mb-2">
                  <h3 style="font-size:1.1rem;font-weight:800;color:var(--text-primary);"><i class="fa-solid fa-moon" style="color:var(--primary);margin-right:6px;"></i> Night Shift</h3>
                  <span class="badge badge-info">${shiftCompare.night?.staff || 'Hussnain Baloch'}</span>
                </div>
                <div class="text-sm text-muted mb-4">8:00 PM → 4:00 AM (8 Hours)</div>

                <div style="display:flex;flex-direction:column;gap:8px;">
                  <div class="flex justify-between">
                    <span class="text-secondary">Tables Played:</span>
                    <strong>${shiftCompare.night?.frames_century || 0} entries</strong>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-secondary">Table Revenue:</span>
                    <strong>${formatCurrency(shiftCompare.night?.table_revenue)}</strong>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-secondary">Canteen Revenue:</span>
                    <strong>${formatCurrency(shiftCompare.night?.canteen_revenue)}</strong>
                  </div>
                  <div class="flex justify-between">
                    <span class="text-secondary">Wasooli Recovered:</span>
                    <strong style="color:var(--primary)">+${formatCurrency(shiftCompare.night?.wasooli || 0)}</strong>
                  </div>
                  <div class="flex justify-between" style="border-top:1px solid var(--border);padding-top:8px;margin-top:4px;">
                    <strong style="color:var(--text-primary)">Total Collection:</strong>
                    <strong style="color:var(--primary);font-size:1.15rem;">${formatCurrency(shiftCompare.night?.total)}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ── TAB 2: TABLES & LOUNGE DETAILED PLAY LOG ───────────── -->
      <div class="report-tab-content" id="rep-tab-tables" style="${currentReportTab === 'tables' ? '' : 'display:none;'}">

        ${currentTableViewMode === 'grouped' && currentTableFilter === 'all' ? `
          <!-- ── GROUPED VIEW (TABLE 1, TABLE 2, TABLE 3, TABLE 4, LOUNGE) ── -->
          
          <!-- 1. TABLE 1 CARD -->
          <div class="card mb-6" style="border-left:4px solid var(--neon-cyan);">
            <div class="card-header" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div class="card-title" style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:1.15rem;font-weight:900;color:var(--neon-cyan);">Table 1</span>
                <span class="badge badge-info">PREMIUM</span>
                <span class="badge badge-ghost">${table1Entries.length} Sessions</span>
              </div>
              <div style="font-size:0.9rem;">
                Game Revenue: <strong style="color:var(--neon-gold);font-size:1.1rem;">${formatCurrency(getTablePureRevenue(table1Entries, 'table 1'))}</strong>
              </div>
            </div>
            <div class="card-body" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="min-width:140px;">Exact Timestamp</th>
                    <th>Customer / Match</th>
                    <th>Plays & Century Interval</th>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>Staff & Shift</th>
                    <th style="text-align:center;">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  ${table1Entries.length === 0 ? `<tr><td colspan="7"><div class="empty-state"><p>No entries for Table 1.</p></div></td></tr>` : table1Entries.map(renderTableEntryRow).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 2. TABLE 2 CARD -->
          <div class="card mb-6" style="border-left:4px solid var(--neon-cyan);">
            <div class="card-header" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div class="card-title" style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:1.15rem;font-weight:900;color:var(--neon-cyan);">Table 2</span>
                <span class="badge badge-info">PREMIUM</span>
                <span class="badge badge-ghost">${table2Entries.length} Sessions</span>
              </div>
              <div style="font-size:0.9rem;">
                Game Revenue: <strong style="color:var(--neon-gold);font-size:1.1rem;">${formatCurrency(getTablePureRevenue(table2Entries, 'table 2'))}</strong>
              </div>
            </div>
            <div class="card-body" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="min-width:140px;">Exact Timestamp</th>
                    <th>Customer / Match</th>
                    <th>Plays & Century Interval</th>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>Staff & Shift</th>
                    <th style="text-align:center;">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  ${table2Entries.length === 0 ? `<tr><td colspan="7"><div class="empty-state"><p>No entries for Table 2.</p></div></td></tr>` : table2Entries.map(renderTableEntryRow).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 3. TABLE 3 CARD -->
          <div class="card mb-6" style="border-left:4px solid var(--neon-green);">
            <div class="card-header" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div class="card-title" style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:1.15rem;font-weight:900;color:var(--neon-green);">Table 3</span>
                <span class="badge badge-success">STANDARD</span>
                <span class="badge badge-ghost">${table3Entries.length} Sessions</span>
              </div>
              <div style="font-size:0.9rem;">
                Game Revenue: <strong style="color:var(--neon-gold);font-size:1.1rem;">${formatCurrency(getTablePureRevenue(table3Entries, 'table 3'))}</strong>
              </div>
            </div>
            <div class="card-body" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="min-width:140px;">Exact Timestamp</th>
                    <th>Customer / Match</th>
                    <th>Plays & Century Interval</th>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>Staff & Shift</th>
                    <th style="text-align:center;">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  ${table3Entries.length === 0 ? `<tr><td colspan="7"><div class="empty-state"><p>No entries for Table 3.</p></div></td></tr>` : table3Entries.map(renderTableEntryRow).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 4. TABLE 4 CARD -->
          <div class="card mb-6" style="border-left:4px solid var(--neon-green);">
            <div class="card-header" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div class="card-title" style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:1.15rem;font-weight:900;color:var(--neon-green);">Table 4</span>
                <span class="badge badge-success">STANDARD</span>
                <span class="badge badge-ghost">${table4Entries.length} Sessions</span>
              </div>
              <div style="font-size:0.9rem;">
                Game Revenue: <strong style="color:var(--neon-gold);font-size:1.1rem;">${formatCurrency(getTablePureRevenue(table4Entries, 'table 4'))}</strong>
              </div>
            </div>
            <div class="card-body" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="min-width:140px;">Exact Timestamp</th>
                    <th>Customer / Match</th>
                    <th>Plays & Century Interval</th>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>Staff & Shift</th>
                    <th style="text-align:center;">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  ${table4Entries.length === 0 ? `<tr><td colspan="7"><div class="empty-state"><p>No entries for Table 4.</p></div></td></tr>` : table4Entries.map(renderTableEntryRow).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 5. LOUNGE & CANTEEN TABS CARD -->
          <div class="card mb-6" style="border-left:4px solid var(--neon-purple);">
            <div class="card-header" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div class="card-title" style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:1.15rem;font-weight:900;color:var(--neon-purple);"><i class="fa-solid fa-couch" style="margin-right:4px;"></i> Lounge & Direct Canteen Tabs</span>
                <span class="badge badge-purple">CANTEEN & MULTI</span>
                <span class="badge badge-ghost">${loungeEntries.length} Tabs</span>
              </div>
              <div style="font-size:0.9rem;">
                Canteen Total: <strong style="color:var(--neon-gold);font-size:1.1rem;">${formatCurrency(loungeEntries.reduce((a, e) => a + (e.amount || 0), 0))}</strong>
              </div>
            </div>
            <div class="card-body" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="min-width:140px;">Exact Timestamp</th>
                    <th>Customer / Tab Name</th>
                    <th>Session Items / Orders</th>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>Staff & Shift</th>
                    <th style="text-align:center;">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  ${loungeEntries.length === 0 ? `<tr><td colspan="7"><div class="empty-state"><p>No direct lounge tabs recorded.</p></div></td></tr>` : loungeEntries.map(renderTableEntryRow).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <!-- ── TIMELINE / FILTERED VIEW ── -->
          <div class="card">
            <div class="card-header" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div class="card-title">
                <span>
                  ${currentTableFilter === 'all' ? 'All Tables & Lounge Plays' :
                    currentTableFilter === 'lounge' ? 'Lounge & Canteen Tabs' :
                    `${currentTableFilter.toUpperCase()} Plays Log`
                  } (${activeFilteredEntries.length} entries)
                </span>
              </div>
              <div style="font-size:0.9rem;">
                Total: <strong style="color:var(--neon-gold);font-size:1.1rem;">${formatCurrency(activeFilteredEntries.reduce((a, e) => a + (e.amount || 0), 0))}</strong>
              </div>
            </div>
            <div class="card-body" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="min-width:140px;">Exact Timestamp</th>
                    <th>Table(s)</th>
                    <th>Customer / Match</th>
                    <th>Plays & Exact Century Interval</th>
                    <th>Payment</th>
                    <th>Total Amount</th>
                    <th>Staff & Shift</th>
                    <th style="text-align:center;">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  ${activeFilteredEntries.length === 0 ? `
                    <tr><td colspan="8"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-gamepad"></i></div><p>No entries found for ${currentTableFilter}.</p></div></td></tr>
                  ` : activeFilteredEntries.map(renderTableEntryRow).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `}
      </div>

      <!-- ── TAB 3: CANTEEN ITEMS & PROFIT REPORT ───────────────── -->
      <div class="report-tab-content" id="rep-tab-canteen" style="${currentReportTab === 'canteen' ? '' : 'display:none;'}">
        <!-- Item by Item Profit Margin Table -->
        <div class="card mb-6">
          <div class="card-header">
            <div class="card-title">
              <span><i class="fa-solid fa-mug-hot" style="color:var(--neon-green);margin-right:6px;"></i> Canteen Product Sales, Cost & Profit Performance</span>
            </div>
          </div>
          <div class="card-body" style="padding:0">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Qty Sold</th>
                  <th>Sell Price</th>
                  <th>Wholesale Cost</th>
                  <th>Unit Profit</th>
                  <th>Total Profit Earned</th>
                  <th>Current Stock</th>
                </tr>
              </thead>
              <tbody>
                ${canteenPerf.map(c => {
                  const profitUnit = (c.sell_price || 0) - (c.buy_price_unit || 0);
                  const totalProfit = (c.total_sold || 0) * profitUnit;
                  return `
                    <tr>
                      <td>
                        <strong>${c.name}</strong>
                        ${c.name_ur ? `<span class="urdu text-sm" style="color:var(--text-muted)">(${c.name_ur})</span>` : ''}
                      </td>
                      <td><span class="badge ${c.category === 'cigarettes' ? 'badge-warning' : 'badge-info'}">${c.category === 'cigarettes' ? 'Cigarettes' : 'Drinks & Water'}</span></td>
                      <td><strong style="color:var(--neon-cyan);">${c.total_sold} ${c.unit}</strong></td>
                      <td>Rs. ${c.sell_price}</td>
                      <td>Rs. ${c.buy_price_unit}</td>
                      <td><strong style="color:var(--neon-green);">+Rs. ${profitUnit}</strong></td>
                      <td><strong style="color:var(--neon-gold);font-size:1.05rem;">+Rs. ${totalProfit.toLocaleString()}</strong></td>
                      <td><span class="badge ${c.stock_quantity <= 5 ? 'badge-danger' : 'badge-success'}">${c.stock_quantity} ${c.unit}</span></td>
                    </tr>
                  `;
                }).join('')}
                <tr style="background:var(--bg-input);">
                  <td colspan="6" style="text-align:right;font-weight:800;">Total Canteen Profit Earned Today:</td>
                  <td colspan="2"><strong style="color:var(--neon-green);font-size:1.15rem;">+Rs. ${canteenPerf.reduce((a, c) => a + (c.total_profit || 0), 0).toLocaleString()}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Chronological Canteen Sales Timeline -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">
              <span><i class="fa-solid fa-cart-shopping" style="color:var(--neon-cyan);margin-right:6px;"></i> Canteen Sales Timeline with Exact Timestamps (${detailedCanteen.length} sales)</span>
            </div>
          </div>
          <div class="card-body" style="padding:0">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="min-width:140px;">Exact Timestamp</th>
                  <th>Item</th>
                  <th>Rate & Qty</th>
                  <th>Customer / Tab</th>
                  <th>Payment</th>
                  <th>Total Amount</th>
                  <th>Staff & Shift</th>
                </tr>
              </thead>
              <tbody>
                ${detailedCanteen.length === 0 ? `
                  <tr><td colspan="7"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-mug-hot"></i></div><p>No canteen sales recorded for ${dateStr}.</p></div></td></tr>
                ` : detailedCanteen.map(s => `
                  <tr>
                    <td>${formatTimeBadge(s.created_at)}</td>
                    <td><strong>${s.item_name}</strong> ${s.item_name_ur ? `<span class="urdu text-sm">(${s.item_name_ur})</span>` : ''}</td>
                    <td>
                      <span style="font-weight:700;color:var(--neon-cyan);">${s.quantity}x</span>
                      <span style="font-size:0.75rem;color:var(--text-muted);">(@ Rs.${s.unit_price})</span>
                    </td>
                    <td>${s.customer_name || 'Walk-in Customer'}</td>
                    <td>
                      ${s.payment_method === 'cash' ? '<span class="badge badge-success"><i class="fa-solid fa-money-bill-wave" style="margin-right:3px;"></i> Cash</span>' :
                        s.payment_method === 'online' ? `
                          <span class="badge badge-purple" style="cursor:pointer;" onclick="${s.payment_proof_image ? `openLightbox('${s.payment_proof_image}')` : 'toast(\'No receipt\',\'info\')'}">
                            <i class="fa-solid fa-mobile-screen" style="margin-right:3px;"></i> Online ${s.payment_proof_image ? '<i class="fa-solid fa-image" style="margin-left:3px;"></i>' : ''}
                          </span>` :
                        `<span class="badge badge-danger"><i class="fa-solid fa-book-bookmark" style="margin-right:3px;"></i> Udhaar (${s.credit_customer_name || 'Customer'})</span>`
                      }
                    </td>
                    <td><strong style="color:var(--neon-gold);">${formatCurrency(s.total_amount)}</strong></td>
                    <td>
                      <div style="font-size:0.8rem;">${s.staff_name || '—'}</div>
                      <span class="badge ${s.shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.68rem;padding:1px 6px;">
                        ${s.shift === 'night' ? '<i class="fa-solid fa-moon"></i> Night' : '<i class="fa-solid fa-sun"></i> Day'}
                      </span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ── TAB 4: WASOOLI (RECOVERY) DETAILED LOG ─────────────── -->
      <div class="report-tab-content" id="rep-tab-wasooli" style="${currentReportTab === 'wasooli' ? '' : 'display:none;'}">
        <div class="card">
          <div class="card-header" style="justify-content:space-between;align-items:center;">
            <div class="card-title">
              <span><i class="fa-solid fa-hand-holding-dollar" style="color:var(--neon-green);margin-right:6px;"></i> Daily Wasooli (Credit Recovery) Transactions (${detailedWasooli.length})</span>
            </div>
            <button class="btn btn-success btn-sm" onclick="openWasooliModal()"><i class="fa-solid fa-plus" style="margin-right:4px;"></i> New Wasooli</button>
          </div>
          
          ${detailedWasooli.length > 0 ? `
            <div style="padding:12px 16px;background:var(--bg-input);border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:18px;align-items:center;font-size:0.85rem;">
              <span>Total Recoveries: <strong style="color:var(--neon-cyan);">${detailedWasooli.length}</strong></span>
              <span>Total Wasooli Amount: <strong style="color:var(--neon-green);font-size:1.15rem;">+${formatCurrency(detailedWasooli.reduce((a, w) => a + (w.amount || 0), 0))}</strong></span>
              <span>Cash Wasooli: <strong style="color:var(--neon-gold);">${formatCurrency(detailedWasooli.filter(w => w.payment_method === 'cash').reduce((a, w) => a + (w.amount || 0), 0))}</strong></span>
              <span>Online Wasooli: <strong style="color:var(--neon-purple);">${formatCurrency(detailedWasooli.filter(w => w.payment_method === 'online').reduce((a, w) => a + (w.amount || 0), 0))}</strong></span>
            </div>
          ` : ''}

          <div class="card-body" style="padding:0">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="min-width:140px;">Exact Timestamp</th>
                  <th>Customer Profile</th>
                  <th>Phone</th>
                  <th>Remaining Due</th>
                  <th>Payment Method</th>
                  <th>Amount Recovered</th>
                  <th>Staff & Shift</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                ${detailedWasooli.length === 0 ? `
                  <tr><td colspan="8"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-hand-holding-dollar"></i></div><p>No Wasooli recoveries recorded for ${dateStr}.</p></div></td></tr>
                ` : detailedWasooli.map(w => `
                  <tr>
                    <td>${formatTimeBadge(w.created_at)}</td>
                    <td><strong style="color:var(--neon-green);font-size:0.95rem;"><i class="fa-solid fa-user" style="margin-right:4px;"></i> ${w.customer_name}</strong></td>
                    <td><span style="color:var(--text-muted);font-size:0.85rem;">${w.customer_phone || '—'}</span></td>
                    <td><span style="color:var(--neon-red);font-weight:700;">Rs. ${w.customer_remaining_balance || 0}</span></td>
                    <td>
                      ${w.payment_method === 'online' ? `
                        <span class="badge badge-purple" style="cursor:pointer;" onclick="${w.payment_proof_image ? `openLightbox('${w.payment_proof_image}')` : 'toast(\'No receipt\',\'info\')'}">
                          <i class="fa-solid fa-mobile-screen" style="margin-right:3px;"></i> Online ${w.payment_proof_image ? '<i class="fa-solid fa-image" style="margin-left:3px;"></i>' : ''}
                        </span>` :
                        '<span class="badge badge-success"><i class="fa-solid fa-money-bill-wave" style="margin-right:3px;"></i> Cash</span>'
                      }
                    </td>
                    <td><strong style="color:var(--neon-green);font-size:1.05rem;">+${formatCurrency(w.amount)}</strong></td>
                    <td>
                      <div style="font-size:0.8rem;">${w.staff_name || '—'}</div>
                      <span class="badge ${w.staff_shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.68rem;padding:1px 6px;">
                        ${w.staff_shift === 'night' ? '<i class="fa-solid fa-moon"></i> Night' : '<i class="fa-solid fa-sun"></i> Day'}
                      </span>
                    </td>
                    <td><span style="font-size:0.8rem;color:var(--text-muted);">${w.notes || '—'}</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ── TAB 5: ONLINE RECEIPTS GALLERY ─────────────────────── -->
      <div class="report-tab-content" id="rep-tab-receipts" style="${currentReportTab === 'receipts' ? '' : 'display:none;'}">
        <div class="card">
          <div class="card-header">
            <div class="card-title">
              <span><i class="fa-solid fa-image" style="color:var(--primary);margin-right:6px;"></i> Digital Online Payment Receipts & Screenshots (${onlineProofs.length})</span>
            </div>
            <span class="badge badge-info">${onlineProofs.length} Uploaded Proofs</span>
          </div>
          <div class="card-body">
            ${onlineProofs.length === 0 ? `
              <div class="empty-state" style="padding:40px;">
                <div class="empty-icon"><i class="fa-solid fa-image"></i></div>
                <p>No online transfer screenshot receipts uploaded for this date.</p>
                <div style="font-size:0.8rem;color:var(--text-muted);margin-top:4px;">When staff checks out an Online bill with a screenshot, it will appear here automatically.</div>
              </div>
            ` : `
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:18px;">
                ${onlineProofs.map(p => `
                  <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius);padding:12px;display:flex;flex-direction:column;gap:8px;transition:all 0.2s;" onmouseenter="this.style.borderColor='var(--primary)'" onmouseleave="this.style.borderColor='var(--border)'">
                    <div style="position:relative;cursor:pointer;" onclick="openLightbox('${p.payment_proof_image}', 'Payment Screenshot · ${p.customer_name || 'Walk-in'} (${formatCurrency(p.amount)})')">
                      <img src="${p.payment_proof_image}" alt="Receipt Screenshot" style="width:100%;height:150px;object-fit:cover;border-radius:6px;border:1px solid var(--border);background:var(--bg-card);">
                      <span class="badge badge-purple" style="position:absolute;top:6px;right:6px;font-size:0.68rem;padding:2px 6px;box-shadow:var(--shadow);">
                        <i class="fa-solid fa-magnifying-glass-plus"></i> Zoom
                      </span>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <div style="font-weight:900;font-size:1.05rem;color:var(--primary);">${formatCurrency(p.amount)}</div>
                      <span class="badge badge-ghost" style="font-size:0.68rem;">${p.type || 'Bill'}</span>
                    </div>
                    <div style="font-size:0.82rem;font-weight:700;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      <i class="fa-solid fa-user" style="margin-right:4px;color:var(--primary);"></i> ${p.customer_name || 'Walk-in'}
                    </div>
                    <div style="font-size:0.75rem;color:var(--text-muted);display:flex;justify-content:space-between;align-items:center;">
                      <span><i class="fa-solid fa-clock" style="margin-right:3px;"></i> ${formatExactTime(p.created_at)}</span>
                      <span>${p.staff_name || 'Staff'}</span>
                    </div>
                    <button class="btn btn-outline btn-sm btn-full" style="padding:5px 8px;font-size:0.78rem;margin-top:4px;" onclick="openLightbox('${p.payment_proof_image}', 'Payment Screenshot · ${p.customer_name || 'Walk-in'} (${formatCurrency(p.amount)})')">
                      <i class="fa-solid fa-image" style="margin-right:4px;"></i> View Full Screenshot
                    </button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      <!-- ── TAB 5: DAILY EXPENSES & RESTOCK LOG ────────────── -->
      <div class="report-tab-content" id="rep-tab-expenses" style="${currentReportTab === 'expenses' ? '' : 'display:none;'}">
        <div class="card mb-6">
          <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div class="card-title">
              <span><i class="fa-solid fa-receipt" style="color:var(--accent-red);margin-right:6px;"></i> Daily Shift Petty Cash & Cigarette Restock Log</span>
            </div>
            <button class="btn btn-primary btn-sm" onclick="openAddShiftExpenseModal()" style="font-weight:700;">
              <i class="fa-solid fa-plus" style="margin-right:4px;"></i> Record Shift Expense
            </button>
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
                  <th>Logged By</th>
                  <th style="text-align:center;">Proof / Action</th>
                </tr>
              </thead>
              <tbody>
                ${(data.detailed_expenses || []).length === 0 ? `
                  <tr><td colspan="7"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-receipt"></i></div><p>No counter expenses or restocks recorded for this day.</p></div></td></tr>
                ` : (data.detailed_expenses || []).map(exp => `
                  <tr>
                    <td>
                      <span style="font-weight:700;color:var(--text-primary);font-size:0.84rem;">${formatDate(exp.created_at)}</span>
                      <div style="font-size:0.72rem;color:var(--text-muted);">${formatExactTime(exp.created_at)}</div>
                    </td>
                    <td>
                      <span class="badge ${exp.category === 'cigarette_restock' ? 'badge-purple' : 'badge-warning'}" style="text-transform:capitalize;font-size:0.72rem;">
                        ${(exp.category || 'other').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td>
                      <strong style="color:var(--text-primary);">${exp.title}</strong>
                      ${exp.restock_qty > 0 ? `<span class="badge badge-info" style="font-size:0.68rem;margin-left:4px;">+${exp.restock_qty} Stock Added</span>` : ''}
                      ${exp.notes ? `<div style="font-size:0.75rem;color:var(--text-secondary);margin-top:2px;">${exp.notes}</div>` : ''}
                    </td>
                    <td>
                      <span class="badge ${exp.payment_source === 'online' ? 'badge-info' : 'badge-warning'}" style="font-size:0.72rem;">
                        ${exp.payment_source === 'online' ? '<i class="fa-solid fa-mobile-screen" style="margin-right:3px;"></i> Online Fund' : '<i class="fa-solid fa-cash-register" style="margin-right:3px;"></i> 💵 Cash Drawer'}
                      </span>
                    </td>
                    <td>
                      <strong style="color:var(--accent-red);font-size:1.05rem;">-${formatCurrency(exp.amount)}</strong>
                    </td>
                    <td>
                      <div style="font-weight:700;font-size:0.82rem;">${exp.logged_by_name || 'Staff'}</div>
                      <span class="badge ${exp.shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.65rem;">
                        ${exp.shift === 'night' ? 'Night Shift' : 'Day Shift'}
                      </span>
                    </td>
                    <td style="text-align:center;">
                      <div class="flex gap-2 justify-center" style="align-items:center;">
                        ${exp.receipt_image ? `
                          <button class="btn btn-ghost btn-sm" style="color:var(--neon-cyan);padding:3px 8px;font-size:0.78rem;" onclick="openLightbox('${exp.receipt_image}', 'Receipt: ${exp.title}')" title="View Proof Photo">
                            <i class="fa-solid fa-image"></i> Proof
                          </button>
                        ` : '—'}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ── TAB 6: MONTHLY P&L ────────────────────────────────── -->
      <div class="report-tab-content" id="rep-tab-pnl" style="${currentReportTab === 'pnl' ? '' : 'display:none;'}">
        <div class="card mb-6">
          <div class="card-header">
            <div class="card-title">
              <span><i class="fa-solid fa-chart-line" style="color:var(--neon-green);margin-right:6px;"></i> Monthly Profit & Loss Overview (${pnl.month})</span>
            </div>
          </div>
          <div class="card-body">
            <div class="stats-grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));">
              <div class="stat-card gold">
                <div class="stat-value">${formatCurrency(pnl.gross_revenue)}</div>
                <div class="stat-label">Month Gross Revenue</div>
                <div class="stat-sub">Tables (Rs.${parseFloat(pnl.table_revenue).toLocaleString()}) + Canteen (Rs.${parseFloat(pnl.canteen_revenue).toLocaleString()})</div>
              </div>
              <div class="stat-card red">
                <div class="stat-value">${formatCurrency(pnl.total_expenses_and_salaries)}</div>
                <div class="stat-label">Total Expenses & Salaries</div>
                <div class="stat-sub">Daily restock + Electricity/Bills + Staff Wages</div>
              </div>
              <div class="stat-card green">
                <div class="stat-value" style="color:${pnl.net_profit >= 0 ? 'var(--neon-green)' : 'var(--neon-red)'}">
                  ${formatCurrency(pnl.net_profit)}
                </div>
                <div class="stat-label">Net Club Profit</div>
                <div class="stat-sub">Total gross income minus all operating costs</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ── TAB 7: STAFF ACTIVITY & AUDIT LOG ──────────────────── -->
      <div class="report-tab-content" id="rep-tab-audit" style="${currentReportTab === 'audit' ? '' : 'display:none;'}">
        <div class="card mb-6">
          <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div class="card-title">
              <span><i class="fa-solid fa-shield-halved" style="color:var(--neon-gold);margin-right:6px;"></i> Staff Activity & Audit Trail</span>
            </div>
            <button class="btn btn-ghost btn-sm" onclick="loadAuditLog()" style="color:var(--neon-cyan);padding:4px 10px;">
              <i class="fa-solid fa-rotate-right" style="margin-right:4px;"></i> Refresh Log
            </button>
          </div>
          <div class="card-body" style="padding:0">
            <div id="auditLogTableContainer">
              <div class="text-center" style="padding:40px;"><div class="spinner" style="margin:auto;"></div></div>
            </div>
          </div>
        </div>
      </div>
    `;

    if (currentReportTab === 'audit') {
      loadAuditLog();
    }
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading analytics: ${err.message}</p>`;
  }
}

async function loadAuditLog() {
  const container = document.getElementById('auditLogTableContainer');
  if (!container) return;
  try {
    const res = await get('/reports/audit-log');
    const logs = res?.data || [];
    if (logs.length === 0) {
      container.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted);"><i class="fa-solid fa-clipboard-check" style="font-size:2rem;margin-bottom:8px;display:block;opacity:0.4;"></i>No security activity logs recorded yet.</div>';
      return;
    }
    container.innerHTML = `
      <table class="data-table" style="margin:0;">
        <thead>
          <tr>
            <th style="min-width:140px;">Timestamp</th>
            <th>Staff / User</th>
            <th>Action Type</th>
            <th style="min-width:280px;">Activity Details</th>
          </tr>
        </thead>
        <tbody>
          ${logs.map(l => {
            const isDelete = l.action.includes('DELETE');
            const isEdit = l.action.includes('EDIT');
            return `
              <tr style="${isDelete ? 'background:rgba(255,59,92,0.04);' : (isEdit ? 'background:rgba(255,215,0,0.03);' : '')}">
                <td>
                  <div style="font-weight:700;font-size:0.84rem;color:var(--text-primary);">
                    <i class="fa-regular fa-calendar" style="color:var(--neon-cyan);margin-right:4px;"></i>${formatDate(l.created_at)}
                  </div>
                  <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">
                    <i class="fa-regular fa-clock" style="margin-right:3px;"></i>${l.created_at ? (typeof formatTime12h === 'function' ? formatTime12h(l.created_at) : l.created_at.split(' ')[1] || '') : ''}
                  </div>
                </td>
                <td>
                  <div style="font-weight:700;font-size:0.88rem;color:var(--text-primary);">${l.user_name || 'System'}</div>
                  <span class="badge ${l.user_shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.65rem;">
                    ${l.user_role === 'admin' ? 'Owner / Admin' : `${l.user_shift || 'day'} shift`}
                  </span>
                </td>
                <td>
                  <span class="badge ${isDelete ? 'badge-danger' : (isEdit ? 'badge-warning' : 'badge-success')}" style="font-weight:800;">
                    ${isDelete ? '<i class="fa-solid fa-trash-can"></i> ' : (isEdit ? '<i class="fa-solid fa-pen"></i> ' : '<i class="fa-solid fa-circle-check"></i> ')}${l.action}
                  </span>
                </td>
                <td>
                  <div style="font-size:0.85rem;color:var(--text-primary);line-height:1.4;background:var(--bg-input);padding:8px 12px;border-radius:6px;border:1px solid var(--border);">
                    ${l.details || '—'}
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  } catch(err) {
    container.innerHTML = `<div style="padding:20px;color:var(--neon-red);">Failed to load audit logs: ${err.message}</div>`;
  }
}

