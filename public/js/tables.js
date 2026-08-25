// public/js/tables.js — Live Active Sessions with Dynamic Century Stopwatch & Multi-Table POS
let currentTables = [];
let activeSessions = [];
let recentTableEntries = [];
let currentCanteenItems = [];
let selectedPaymentProofBase64 = null;
let sessionTimerInterval = null;

window.renderTables = renderTables;

// Helper to calculate elapsed minutes from an ISO timestamp
function getElapsedMinutes(startTime) {
  if (!startTime) return 0;
  try {
    const start = new Date(startTime).getTime();
    if (isNaN(start)) return 0;
    const diff = Math.floor((Date.now() - start) / 60000);
    return Math.max(0, diff);
  } catch(e) {
    return 0;
  }
}

// Session timer refresher
function startSessionTimers() {
  if (sessionTimerInterval) clearInterval(sessionTimerInterval);
  sessionTimerInterval = setInterval(() => {
    const activeEl = document.querySelector('[data-page="tables"].active');
    if (activeEl && typeof renderTables === 'function') {
      // Periodic timer tick
    }
  }, 30000);
}

// Helper to format ISO or HH:MM into 12-hour time (e.g. 7:30 PM)
function formatTime12h(isoOrTimeStr) {
  if (!isoOrTimeStr) return '';
  if (/^\d{1,2}:\d{2}$/.test(isoOrTimeStr)) {
    const [h, m] = isoOrTimeStr.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hr = h % 12 || 12;
    return `${hr}:${String(m).padStart(2, '0')} ${ampm}`;
  }
  try {
    const d = new Date(isoOrTimeStr);
    if (isNaN(d.getTime())) return isoOrTimeStr;
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
  } catch(e) {
    return isoOrTimeStr;
  }
}

let currentTableFilters = { date: '', shift: 'all', table_id: 'all' };

window.getElapsedMinutes = getElapsedMinutes;
window.startSessionTimers = startSessionTimers;

window.renderTables = renderTables;
window.filterTableEntries = filterTableEntries;
window.handleTableQuickDate = handleTableQuickDate;

function handleTableQuickDate(val) {
  const d = new Date();
  if (val === 'yesterday') {
    d.setDate(d.getDate() - 1);
  }
  const dateStr = d.toISOString().split('T')[0];
  const dateInput = document.getElementById('tableFilterDate');
  if (dateInput) {
    dateInput.value = dateStr;
    if (val === 'custom') {
      if (typeof dateInput.showPicker === 'function') dateInput.showPicker();
      else dateInput.focus();
    }
  }
  filterTableEntries();
}

async function filterTableEntries() {
  const date = document.getElementById('tableFilterDate')?.value || '';
  const shift = document.getElementById('tableFilterShift')?.value || 'all';
  const table_id = document.getElementById('tableFilterTable')?.value || 'all';
  currentTableFilters = { date, shift, table_id };
  renderTables(date, shift, table_id);
}

async function renderTables(selectedDate = null, selectedShift = 'all', selectedTableId = 'all') {
  const content = document.getElementById('pageContent');
  const user = getUser();
  const dateVal = selectedDate !== null ? selectedDate : (currentTableFilters.date || new Date().toISOString().split('T')[0]);
  const isToday = dateVal === new Date().toISOString().split('T')[0];

  document.getElementById('pageActions').innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
      <!-- 1. Dropdown Calendar & Date Selector on Top -->
      <div style="display:flex;align-items:center;gap:6px;background:var(--bg-input);padding:4px 8px;border-radius:8px;border:1px solid var(--border);">
        <i class="fa-solid fa-calendar-day" style="color:var(--neon-cyan);font-size:0.9rem;"></i>
        <select id="tableQuickDateSelect" onchange="handleTableQuickDate(this.value)" style="background:transparent;border:none;color:var(--text-primary);font-size:0.85rem;font-weight:700;cursor:pointer;outline:none;">
          <option value="today" ${isToday ? 'selected' : ''}>Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="custom" ${!isToday ? 'selected' : ''}>Pick Date</option>
        </select>
        <input type="date" id="tableFilterDate" value="${dateVal}" onchange="filterTableEntries()" style="padding:2px 6px;font-size:0.85rem;border-radius:6px;background:var(--bg-input);color:var(--text-primary);border:1px solid var(--border);cursor:pointer;">
      </div>

      <!-- 2. Shift Dropdown Selector on Top -->
      <div style="display:flex;align-items:center;gap:6px;background:var(--bg-input);padding:4px 8px;border-radius:8px;border:1px solid var(--border);">
        <i class="fa-solid fa-clock" style="color:var(--neon-gold);font-size:0.9rem;"></i>
        <select id="tableFilterShift" onchange="filterTableEntries()" style="background:transparent;border:none;color:var(--text-primary);font-size:0.85rem;font-weight:700;cursor:pointer;outline:none;">
          <option value="all" ${selectedShift === 'all' ? 'selected' : ''}>All Shifts</option>
          <option value="day" ${selectedShift === 'day' ? 'selected' : ''}>Day Shift (8 AM - 8 PM)</option>
          <option value="night" ${selectedShift === 'night' ? 'selected' : ''}>Night Shift (8 PM - 4 AM)</option>
        </select>
      </div>

      <!-- 3. Table Dropdown Selector on Top -->
      <div style="display:flex;align-items:center;gap:6px;background:var(--bg-input);padding:4px 8px;border-radius:8px;border:1px solid var(--border);">
        <i class="fa-solid fa-gamepad" style="color:var(--neon-cyan);font-size:0.88rem;"></i>
        <select id="tableFilterTable" onchange="filterTableEntries()" style="background:transparent;border:none;color:var(--text-primary);font-size:0.85rem;font-weight:700;cursor:pointer;outline:none;">
          <option value="all" ${selectedTableId === 'all' ? 'selected' : ''}>All Tables & Lounge</option>
          <option value="1" ${selectedTableId == '1' ? 'selected' : ''}>Table 1</option>
          <option value="2" ${selectedTableId == '2' ? 'selected' : ''}>Table 2</option>
          <option value="3" ${selectedTableId == '3' ? 'selected' : ''}>Table 3</option>
          <option value="4" ${selectedTableId == '4' ? 'selected' : ''}>Table 4</option>
          <option value="lounge" ${selectedTableId === 'lounge' ? 'selected' : ''}>Lounge & Canteen Tabs</option>
        </select>
      </div>

      <!-- 4. Action Buttons -->
      <button class="btn btn-primary btn-sm" onclick="openAddShiftExpenseModal()" style="font-weight:700;">
        <i class="fa-solid fa-receipt" style="margin-right:4px;"></i> Shift Expense
      </button>
      <button class="btn btn-success btn-sm" onclick="openWasooliModal()" style="font-weight:700;">
        <i class="fa-solid fa-hand-holding-dollar" style="margin-right:4px;"></i> Receive Wasooli
      </button>
      <button class="btn btn-outline btn-sm" onclick="openMasterBillModal(1)">
        <i class="fa-solid fa-file-invoice" style="margin-right:4px;"></i> Instant Bill
      </button>
      <button class="btn btn-ghost btn-sm" onclick="renderTables()" title="Refresh"><i class="fa-solid fa-rotate-right"></i></button>
    </div>
  `;

  try {
    let entriesUrl = `/tables/entries?limit=100&date=${dateVal}`;
    if (selectedShift && selectedShift !== 'all') entriesUrl += `&shift=${selectedShift}`;
    if (selectedTableId && selectedTableId !== 'all') entriesUrl += `&table_id=${selectedTableId}`;

    let wasooliUrl = `/credit/transactions?type=wasooli&limit=100&date=${dateVal}`;

    let expUrl = `/expenses?date=${dateVal}`;
    if (selectedShift && selectedShift !== 'all') expUrl += `&shift=${selectedShift}`;

    const [tablesRes, sessionsRes, entriesRes, itemsRes, wasooliRes, expRes] = await Promise.all([
      get('/tables'),
      get('/sessions/active'),
      get(entriesUrl),
      get('/canteen/items'),
      get(wasooliUrl),
      get(expUrl)
    ]);

    currentTables = tablesRes?.data || [];
    activeSessions = sessionsRes?.data || [];
    recentTableEntries = entriesRes?.data || [];
    currentCanteenItems = itemsRes?.data || [];
    const recentWasooliEntries = wasooliRes?.data || [];
    const recentExpenses = expRes?.data || [];

    const tableToSessionMap = {};
    activeSessions.forEach(s => {
      const tids = s.table_ids || [s.table_id];
      tids.forEach(tid => { tableToSessionMap[tid] = s; });
    });

    content.innerHTML = `
      ${!isToday && user?.role !== 'admin' ? `
        <!-- Past Date Lock Alert Banner for Staff -->
        <div class="banner-past-date" style="background:rgba(255,140,0,0.12);border:1px solid var(--neon-orange);padding:14px 18px;border-radius:12px;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <i class="fa-solid fa-lock" style="color:var(--neon-orange);font-size:1.5rem;"></i>
            <div>
              <div style="font-weight:800;color:var(--neon-orange);font-size:0.95rem;">Past Date (Read-Only Mode)</div>
              <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:2px;">Staff cannot start new sessions or add bills on past dates. Switch back to <strong>Today</strong> to record live bills.</div>
            </div>
          </div>
          <button class="btn btn-sm btn-primary" onclick="handleTableQuickDate('today')" style="font-weight:700;">
            <i class="fa-solid fa-calendar-day" style="margin-right:4px;"></i> Switch to Today
          </button>
        </div>
      ` : ''}

      <!-- ── TABLE STATUS STRIP ─────────────────────────────── -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin-bottom:24px;">
        ${currentTables.map(t => {
          const session = tableToSessionMap[t.id];
          const isLive = !!session;
          const tPlay = session?.per_table_plays?.[t.id] || {};
          const isCentury = !!tPlay.century_is_running;
          const isPastAndStaff = !isToday && user?.role !== 'admin';

          return `
            <div style="
              background:var(--bg-card);
              border:1px solid ${isCentury ? 'var(--neon-gold)' : (isLive ? 'var(--neon-cyan)' : 'var(--border)')};
              border-radius:14px;padding:16px 18px;
              transition:all 0.2s ease;
              position:relative;
              overflow:hidden;
              box-shadow:var(--shadow);
            ">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <i class="fa-solid fa-gamepad" style="color:${isCentury ? 'var(--neon-gold)' : (isLive ? 'var(--neon-cyan)' : 'var(--text-muted)')};font-size:1.1rem;"></i>
                  <strong style="font-size:1.05rem;font-weight:800;color:var(--text-primary);letter-spacing:0.3px;">${t.table_number}</strong>
                </div>
                <span class="badge ${isLive ? (isCentury ? 'badge-warning' : 'badge-danger') : 'badge-success'}" style="font-size:0.72rem;${isCentury ? 'animation:pulse 1.2s infinite;' : ''}">
                  ${isCentury ? '<i class="fa-solid fa-stopwatch"></i> CENTURY' : (isLive ? '<i class="fa-solid fa-circle" style="font-size:0.55rem;margin-right:2px;color:var(--neon-red);"></i> LIVE' : '<i class="fa-solid fa-circle" style="font-size:0.55rem;margin-right:2px;color:var(--neon-green);"></i> FREE')}
                </span>
              </div>
              <div style="font-size:0.78rem;color:var(--text-secondary);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;">
                <span>${t.tier === 'premium' ? '<span style="color:var(--neon-cyan);font-weight:700;"><i class="fa-solid fa-star"></i> Premium</span>' : '<span style="color:var(--neon-green);font-weight:700;"><i class="fa-solid fa-circle-check"></i> Standard</span>'}</span>
                <span style="font-weight:600;color:var(--text-muted);">Rs.${t.single_frame_rate}/${t.double_frame_rate}</span>
              </div>
              ${isLive ? `
                <div style="font-size:0.88rem;color:var(--neon-cyan);font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:4px;padding:4px 8px;background:var(--bg-input);border-radius:6px;border:1px solid var(--border);">
                  ${session.match_type === 'vs' ? '<i class="fa-solid fa-crosshairs" style="color:var(--neon-gold);margin-right:4px;"></i>' : '<i class="fa-solid fa-user" style="margin-right:4px;"></i>'} ${session.customer_name}
                </div>
                <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">
                  ${tPlay.single_frames || 0}× Single · ${tPlay.double_frames || 0}× Double
                  ${(() => {
                    const liveTableCent = (tPlay.century_minutes || 0) + (isCentury && tPlay.century_started_at ? getElapsedMinutes(tPlay.century_started_at) : 0);
                    if (isCentury) {
                      return ` · <span style="color:var(--neon-gold);font-weight:800;"><i class="fa-solid fa-stopwatch"></i> ${liveTableCent}m</span>`;
                    }
                    return liveTableCent > 0 ? ` · <i class="fa-solid fa-stopwatch"></i> ${liveTableCent}m` : '';
                  })()}
                </div>
                <div style="display:flex;gap:6px;margin-top:10px;">
                  ${isCentury ? `
                    <button class="btn btn-sm" style="flex:1;padding:6px 4px;font-size:0.75rem;background:#ff3b5c;color:#fff;border:none;border-radius:6px;font-weight:800;cursor:pointer;animation:pulse 1.2s infinite;" onclick="toggleTableCenturyStopwatch(${session.id},${t.id},'stop')">
                      <i class="fa-solid fa-stop"></i> Stop Century
                    </button>
                  ` : `
                    <button class="btn btn-outline btn-sm" style="flex:1;padding:6px 4px;font-size:0.75rem;border-color:var(--neon-gold);color:var(--neon-gold);font-weight:800;" onclick="toggleTableCenturyStopwatch(${session.id},${t.id},'start')">
                      <i class="fa-solid fa-stopwatch"></i> Century
                    </button>
                  `}
                  <button class="btn btn-outline btn-sm" style="flex:1;padding:6px 4px;font-size:0.75rem;border-color:var(--neon-cyan);color:var(--neon-cyan);font-weight:800;" onclick="openCheckoutSessionModal(${session.id})">
                    <i class="fa-solid fa-receipt"></i> Checkout
                  </button>
                </div>
              ` : `
                <div style="display:flex;gap:6px;margin-top:8px;">
                  ${isPastAndStaff ? `
                    <button class="btn btn-ghost btn-sm" style="flex:1;padding:8px 4px;font-size:0.78rem;color:var(--text-muted);border:1px dashed var(--border);" onclick="toast('Past date is locked for staff. Switch to Today to record live sessions.','warning')">
                      <i class="fa-solid fa-lock" style="margin-right:3px;"></i> Past Locked
                    </button>
                  ` : `
                    <button class="btn-wizard-start" style="flex:1;padding:8px 4px;font-size:0.82rem;border-radius:6px;" onclick="openNewSessionModal(${t.id})">
                      <i class="fa-solid fa-play"></i> Start
                    </button>
                    <button class="btn btn-outline btn-sm" style="flex:1;padding:8px 4px;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);font-weight:800;border-radius:6px;" onclick="openNewSessionModalWithCentury(${t.id})">
                      <i class="fa-solid fa-stopwatch"></i> Century
                    </button>
                  `}
                </div>
              `}
            </div>
          `;
        }).join('')}
      </div>

      <!-- ── ACTIVE SESSIONS LIST ────────────────────────────── -->
      <div class="card" style="margin-bottom:24px;">
        <div class="card-header">
          <div class="card-title">
            <span><i class="fa-solid fa-circle-play" style="color:var(--neon-green);margin-right:8px;font-size:1.15rem;"></i> Live Active Sessions (${activeSessions.length})</span>
          </div>
        </div>

        ${activeSessions.length === 0 ? `
          <div style="padding:44px;text-align:center;color:var(--text-muted);">
            <div style="font-size:3rem;margin-bottom:12px;opacity:0.35;"><i class="fa-solid fa-gamepad"></i></div>
            <div style="font-size:0.95rem;font-weight:600;">No active sessions running right now.</div>
            <div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;">Click <strong>Start</strong> on any free table above to begin.</div>
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:0;">
            ${activeSessions.map((s, idx) => {
              const tableLabels = (s.table_ids && s.table_ids.length > 0)
                ? s.table_ids.map(id => currentTables.find(ct => ct.id == id)?.table_number || `T${id}`).join(', ')
                : 'Lounge / Counter Tab';

              const anycentury = Object.values(s.per_table_plays || {}).some(p => p.century_is_running);
              const elapsedMins = s.elapsed_minutes !== undefined ? s.elapsed_minutes : Math.max(getElapsedMinutes(s.start_time), s.total_century_minutes || 0);

              return `
                <div style="
                  padding:18px 22px;
                  border-bottom:${idx < activeSessions.length - 1 ? '1px solid var(--border)' : 'none'};
                  background:var(--bg-card);
                  transition:all 0.15s ease;
                " onmouseenter="this.style.background='var(--bg-card-hover)'" onmouseleave="this.style.background='var(--bg-card)'">

                  <!-- Row top: Name + table badges + timer + total -->
                  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                      <div style="font-weight:900;font-size:1.12rem;color:var(--text-primary);letter-spacing:0.3px;">
                        ${s.match_type === 'vs' ? '<i class="fa-solid fa-crosshairs" style="color:var(--accent-gold);margin-right:6px;"></i>' : (s.match_type === 'canteen_only' ? '<i class="fa-solid fa-mug-hot" style="color:var(--primary);margin-right:6px;"></i>' : (s.is_multi_table ? '<i class="fa-solid fa-users" style="color:var(--primary);margin-right:6px;"></i>' : '<i class="fa-solid fa-user" style="color:var(--primary);margin-right:6px;"></i>'))} ${s.customer_name}
                      </div>
                      <span style="font-size:0.78rem;font-weight:700;background:var(--bg-input);border:1px solid var(--border);color:var(--primary);padding:3px 10px;border-radius:20px;">
                        <i class="fa-solid fa-location-dot" style="margin-right:4px;"></i> ${tableLabels}
                      </span>
                      ${anycentury ? `<span class="badge badge-warning" style="animation:pulse 1.2s infinite;font-size:0.72rem;"><i class="fa-solid fa-stopwatch"></i> CENTURY RUNNING</span>` : ''}
                    </div>
                    <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
                      <span style="font-size:0.88rem;color:var(--text-secondary);font-weight:800;background:var(--bg-input);padding:4px 10px;border-radius:6px;border:1px solid var(--border);"><i class="fa-solid fa-clock" style="margin-right:4px;color:var(--primary);"></i> ${elapsedMins}m</span>
                      <strong style="color:var(--primary);font-size:1.35rem;font-weight:900;">Rs. ${s.grand_total || 0}</strong>
                    </div>
                  </div>

                  <!-- Per-table plays summary with Century Start/End timestamps -->
                  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
                    ${Object.values(s.per_table_plays || {}).map(p => {
                      const isCRun = p.century_is_running;
                      const liveCentMins = (p.century_minutes || 0) + (isCRun && p.century_started_at ? getElapsedMinutes(p.century_started_at) : 0);
                      const intvStrs = (p.century_intervals || []).map(iv => 
                        `${iv.minutes}m (${formatTime12h(iv.start_time)} ➔ ${formatTime12h(iv.end_time)})`
                      );
                      return `
                        <div style="font-size:0.8rem;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;padding:6px 12px;color:var(--text-secondary);">
                          <strong style="color:var(--text-primary);font-weight:800;">${p.table_number}:</strong>
                          ${p.single_frames > 0 ? `<span style="color:var(--text-primary);font-weight:700;"> ${p.single_frames}× Single</span>` : ''}
                          ${p.double_frames > 0 ? `<span style="color:var(--text-primary);font-weight:700;"> · ${p.double_frames}× Double</span>` : ''}
                          ${isCRun ? ` · <span style="color:var(--neon-gold);font-weight:800;"><i class="fa-solid fa-stopwatch"></i> Live Century: ${liveCentMins}m (Started at ${formatTime12h(p.century_started_at)})</span>` : ''}
                          ${!isCRun && (p.century_minutes > 0 || liveCentMins > 0) ? ` · <span style="color:var(--neon-gold);font-weight:700;"><i class="fa-solid fa-stopwatch"></i> Century: ${p.century_minutes || liveCentMins}m ${intvStrs.length > 0 ? `(${intvStrs.join(', ')})` : ''}</span>` : ''}
                          ${!p.single_frames && !p.double_frames && !p.century_minutes && !isCRun ? '— no plays yet' : ''}
                        </div>
                      `;
                    }).join('')}
                    ${s.canteen_items && s.canteen_items.length > 0 ? `
                      <div style="font-size:0.8rem;background:rgba(52, 211, 153, 0.12);border:1px solid rgba(52, 211, 153, 0.35);border-radius:6px;padding:6px 12px;color:var(--neon-green);font-weight:700;">
                        <i class="fa-solid fa-mug-hot" style="margin-right:5px;"></i> ${s.canteen_items.map(i => `${i.quantity}× ${i.name}`).join(', ')}
                      </div>
                    ` : ''}
                  </div>

                  <!-- Action buttons row -->
                  <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                    <!-- Per-table frame add buttons -->
                    ${(s.table_ids && s.table_ids.length > 0 ? s.table_ids : (s.table_id ? [s.table_id] : [])).map(tid => {
                      const tInfo = currentTables.find(ct => ct.id == tid) || {};
                      const p = s.per_table_plays?.[tid] || {};
                      const isCRun = p.century_is_running;
                      const label = tInfo.table_number || `T${tid}`;
                      return `
                        <button class="btn btn-outline btn-sm" onclick="addPlayToTableSession(${s.id},${tid},'single',1)" style="font-size:0.8rem;padding:6px 11px;">
                          <i class="fa-solid fa-plus"></i> 1 Single <span style="opacity:0.6">(${label})</span>
                        </button>
                        <button class="btn btn-outline btn-sm" onclick="addPlayToTableSession(${s.id},${tid},'double',1)" style="font-size:0.8rem;padding:6px 11px;">
                          <i class="fa-solid fa-plus"></i> 1 Double <span style="opacity:0.6">(${label})</span>
                        </button>
                        ${isCRun ? `
                          <button class="btn btn-sm" onclick="toggleTableCenturyStopwatch(${s.id},${tid},'stop')" style="font-size:0.8rem;padding:6px 12px;background:#ff3b5c;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:800;animation:pulse 1.2s infinite;">
                            <i class="fa-solid fa-stop"></i> Stop ⏱ (${label})
                          </button>
                        ` : `
                          <button class="btn btn-outline btn-sm" onclick="toggleTableCenturyStopwatch(${s.id},${tid},'start')" style="font-size:0.8rem;padding:6px 11px;border-color:var(--neon-gold);color:var(--neon-gold);font-weight:800;">
                            <i class="fa-solid fa-stopwatch"></i> Century (${label})
                          </button>
                        `}
                      `;
                    }).join('')}

                    <button class="btn btn-outline btn-sm" onclick="openEditSessionModal(${s.id})" style="font-size:0.8rem;padding:6px 11px;border-color:var(--neon-gold);color:var(--neon-gold);font-weight:800;" title="Edit player name, frames, century or canteen items">
                      <i class="fa-solid fa-pen-to-square"></i> Edit
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="openAddCanteenToSessionModal(${s.id},'${s.customer_name.replace(/'/g,'\\\'')}')" style="font-size:0.8rem;padding:6px 11px;border-color:var(--neon-green);color:var(--neon-green);font-weight:800;">
                      <i class="fa-solid fa-plus"></i> Canteen
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="openLinkTableModal(${s.id},'${s.customer_name.replace(/'/g,'\\\'')}')" style="font-size:0.8rem;padding:6px 11px;border-color:var(--neon-cyan);color:var(--neon-cyan);font-weight:800;">
                      <i class="fa-solid fa-link"></i> Link Table
                    </button>
                    ${((s.table_ids && s.table_ids.length > 0) || s.table_id) ? `
                      <button class="btn btn-outline btn-sm" onclick="openUnlinkTableModal(${s.id},'${s.customer_name.replace(/'/g,'\\\'')}',${JSON.stringify(s.table_ids || [s.table_id]).replace(/"/g, '&quot;')})" style="font-size:0.8rem;padding:6px 11px;border-color:var(--neon-red);color:var(--neon-red);font-weight:800;" title="Unlink and free up table">
                        <i class="fa-solid fa-link-slash"></i> Unlink Table
                      </button>
                    ` : ''}

                    <!-- Spacer -->
                    <span style="flex:1;"></span>

                    <!-- Checkout -->
                    <button onclick="openCheckoutSessionModal(${s.id})" style="padding:9px 20px;background:#00e5ff;color:#000;font-weight:900;font-size:0.9rem;border:none;border-radius:6px;cursor:pointer;transition:all 0.15s ease;letter-spacing:0.3px;" onmouseenter="this.style.background='#33ebff'" onmouseleave="this.style.background='#00e5ff'">
                      <i class="fa-solid fa-receipt" style="margin-right:6px;"></i> Checkout & Bill
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- ── TABLES BILLS, CANTEEN & WASOOLI HISTORY LOG ───────── -->
      <div class="card">
        <div class="card-header" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div class="card-title">
            <span><i class="fa-solid fa-list-check" style="color:var(--neon-cyan);margin-right:8px;"></i> Tables Counter Bills & Activity History (${recentTableEntries.length})</span>
          </div>
          <div style="font-size:0.85rem;color:var(--text-muted);">
            Viewing: <strong style="color:var(--neon-cyan);">${formatDate(dateVal)}</strong>
          </div>
        </div>

        ${(() => {
          const combinedActivities = [
            ...recentTableEntries.map(e => ({ ...e, _kind: 'table_entry' })),
            ...recentWasooliEntries.map(w => ({ ...w, _kind: 'wasooli' })),
            ...recentExpenses.map(exp => ({ ...exp, _kind: 'expense' }))
          ].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

          let tablePlaysTotal = 0;
          let canteenItemsTotal = 0;
          let combinedBillsTotal = 0;

          recentTableEntries.forEach(e => {
            combinedBillsTotal += (e.amount || 0);
            let parsed = null;
            try { if (e.session_items_json) parsed = JSON.parse(e.session_items_json); } catch(err){}
            if (parsed) {
              let tSub = 0;
              if (parsed.tables && parsed.tables.length > 0) {
                parsed.tables.forEach(tb => {
                  const sTotal = tb.single_total !== undefined ? tb.single_total : ((tb.single_frames || 0) * (tb.single_rate || 100));
                  const dTotal = tb.double_total !== undefined ? tb.double_total : ((tb.double_frames || 0) * (tb.double_rate || 200));
                  const cTotal = tb.century_total !== undefined ? tb.century_total : ((tb.century_minutes || 0) * (tb.century_rate || 10));
                  tSub += (sTotal + dTotal + cTotal);
                });
              }
              tablePlaysTotal += tSub;
              if (parsed.canteen_items && parsed.canteen_items.length > 0) {
                canteenItemsTotal += parsed.canteen_items.reduce((acc, c) => acc + (c.total || (c.quantity * c.unit_price) || 0), 0);
              }
            } else {
              tablePlaysTotal += (e.amount || 0);
            }
          });

          const wasooliTotal = recentWasooliEntries.reduce((acc, w) => acc + (w.amount || 0), 0);

          const totalCashCollected = recentTableEntries.filter(e => e.payment_method === 'cash').reduce((acc, e) => acc + (e.paid_amount || e.amount || 0), 0)
            + recentWasooliEntries.filter(w => w.payment_method === 'cash').reduce((acc, w) => acc + (w.amount || 0), 0)
            + recentTableEntries.filter(e => e.payment_method === 'partial').reduce((acc, e) => acc + (e.paid_amount || 0), 0);

          const totalOnlineCollected = recentTableEntries.filter(e => e.payment_method === 'online').reduce((acc, e) => acc + (e.paid_amount || e.amount || 0), 0)
            + recentWasooliEntries.filter(w => w.payment_method === 'online').reduce((acc, w) => acc + (w.amount || 0), 0);

          const totalUdhaarIssued = recentTableEntries.filter(e => e.payment_method === 'udhaar').reduce((acc, e) => acc + (e.udhaar_amount || e.amount || 0), 0)
            + recentTableEntries.filter(e => e.payment_method === 'partial').reduce((acc, e) => acc + (e.udhaar_amount || 0), 0);

          const totalCashExpenses = recentExpenses
            .filter(e => e.payment_source === 'cash_drawer' || !e.payment_source)
            .reduce((acc, e) => acc + (e.amount || 0), 0);

          const netCashInDrawer = Math.max(0, totalCashCollected - totalCashExpenses);

          return `
            <!-- Tables Entries Summary Bar -->
            ${combinedActivities.length > 0 ? `
              <div style="padding:12px 16px;background:var(--bg-input);border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:14px;align-items:center;font-size:0.85rem;">
                <span>Total Bills: <strong style="color:var(--text-primary);">${recentTableEntries.length}</strong></span>
                <span><i class="fa-solid fa-gamepad" style="color:var(--primary);margin-right:3px;"></i> Table Plays: <strong style="color:var(--text-primary);">${formatCurrency(tablePlaysTotal)}</strong></span>
                <span><i class="fa-solid fa-mug-hot" style="color:var(--primary);margin-right:3px;"></i> Canteen: <strong style="color:var(--text-primary);">${formatCurrency(canteenItemsTotal)}</strong></span>
                <span><i class="fa-solid fa-receipt" style="color:var(--primary);margin-right:3px;"></i> Total Billed: <strong style="color:var(--primary);font-size:1.02rem;">${formatCurrency(combinedBillsTotal)}</strong></span>
                <span><i class="fa-solid fa-hand-holding-dollar" style="color:var(--primary);margin-right:3px;"></i> Wasooli: <strong style="color:var(--primary);font-size:1.02rem;">+${formatCurrency(wasooliTotal)}</strong></span>
                <span><i class="fa-solid fa-money-bill-wave" style="color:var(--primary);margin-right:3px;"></i> Cash Recv: <strong style="color:var(--text-primary);">${formatCurrency(totalCashCollected)}</strong></span>
                ${totalCashExpenses > 0 ? `
                  <span><i class="fa-solid fa-receipt" style="color:var(--accent-red);margin-right:3px;"></i> Cash Expenses: <strong style="color:var(--accent-red);">-${formatCurrency(totalCashExpenses)}</strong></span>
                ` : ''}
                <span style="background:rgba(16,185,129,0.12);padding:2px 8px;border-radius:6px;border:1px solid rgba(16,185,129,0.35);"><i class="fa-solid fa-cash-register" style="color:var(--primary);margin-right:3px;"></i> Drawer Cash: <strong style="color:var(--primary);font-size:1.02rem;">${formatCurrency(netCashInDrawer)}</strong></span>
                <span><i class="fa-solid fa-mobile-screen" style="color:var(--primary);margin-right:3px;"></i> Online: <strong style="color:var(--text-primary);">${formatCurrency(totalOnlineCollected)}</strong></span>
                <span><i class="fa-solid fa-book-bookmark" style="color:var(--accent-red);margin-right:3px;"></i> Udhaar: <strong style="color:var(--accent-red);">${formatCurrency(totalUdhaarIssued)}</strong></span>
              </div>
            ` : ''}

            <!-- ── DESKTOP TABLE VIEW ───────────────────────── -->
            <div class="card-body table-responsive desktop-activity-table" style="padding:0">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="min-width:140px;">Exact Time</th>
                    <th>Activity / Table</th>
                    <th>Player / Customer</th>
                    <th>Session Breakdown / Details</th>
                    <th>Payment</th>
                    <th>Amount</th>
                    <th>Staff & Shift</th>
                    <th style="text-align:center;">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${combinedActivities.length === 0 ? `
                    <tr><td colspan="8"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-gamepad"></i></div><p>No activity recorded for this selection.</p></div></td></tr>
                  ` : combinedActivities.map(act => {
                    if (act._kind === 'expense') {
                      const isExpToday = act.created_at ? act.created_at.split(' ')[0] === new Date().toISOString().split('T')[0] : false;
                      const canDeleteExp = user?.role === 'admin' || isExpToday;
                      return `
                        <tr style="background:#1a1414;">
                          <td>${formatTimeBadge(act.created_at)}</td>
                          <td>
                            <span class="badge badge-danger" style="font-weight:700;font-size:0.75rem;padding:3px 8px;">
                              <i class="fa-solid fa-receipt" style="margin-right:4px;"></i> Expense
                            </span>
                          </td>
                          <td>
                            <div style="font-weight:700;color:var(--accent-red);"><i class="fa-solid fa-cart-shopping" style="margin-right:4px;"></i> ${act.title}</div>
                            <div style="font-size:0.72rem;color:var(--text-muted);text-transform:capitalize;">${(act.category || 'other').replace(/_/g, ' ')}</div>
                          </td>
                          <td>
                            <div style="font-size:0.85rem;color:var(--text-primary);">
                              ${act.notes || 'Counter petty cash deduction'}
                              ${act.restock_qty > 0 ? ` · <span class="badge badge-info" style="font-size:0.68rem;padding:1px 6px;">+${act.restock_qty} Stock Added</span>` : ''}
                            </div>
                          </td>
                          <td>
                            <span class="badge ${act.payment_source === 'online' ? 'badge-info' : 'badge-warning'}" style="font-size:0.75rem;">
                              ${act.payment_source === 'online' ? '<i class="fa-solid fa-mobile-screen" style="margin-right:4px;"></i> Online Fund' : '<i class="fa-solid fa-cash-register" style="margin-right:4px;"></i> 💵 Cash Drawer'}
                            </span>
                          </td>
                          <td><strong style="color:var(--accent-red);font-size:1.05rem;">-${formatCurrency(act.amount)}</strong></td>
                          <td>
                            <div style="font-size:0.8rem;color:var(--text-primary)">${act.logged_by_name || 'Staff'}</div>
                            <span class="badge ${act.shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.68rem;padding:1px 6px;">
                              ${act.shift === 'night' ? 'Night' : 'Day'}
                            </span>
                          </td>
                          <td style="text-align:center;">
                            <div class="flex gap-2 justify-center" style="align-items:center;">
                              ${act.receipt_image ? `
                                <button class="btn btn-ghost btn-sm" style="color:var(--neon-cyan);padding:4px 8px;font-size:0.78rem;" onclick="openLightbox('${act.receipt_image}', 'Expense Receipt: ${act.title}')" title="View Receipt">
                                  <i class="fa-solid fa-image" style="margin-right:3px;"></i> Proof
                                </button>
                              ` : ''}
                              ${canDeleteExp ? `
                                <button class="btn btn-outline btn-sm" style="color:var(--accent-red);padding:4px 8px;font-size:0.78rem;" onclick="deleteExpenseEntry(${act.id})" title="Delete Expense">
                                  <i class="fa-solid fa-trash-can"></i>
                                </button>
                              ` : ''}
                            </div>
                          </td>
                        </tr>
                      `;
                    }

                    if (act._kind === 'wasooli') {
                      return `
                        <tr style="background:#111914;">
                          <td>${formatTimeBadge(act.created_at)}</td>
                          <td>
                            <span class="badge badge-success" style="font-weight:700;font-size:0.75rem;padding:3px 8px;">
                              <i class="fa-solid fa-hand-holding-dollar" style="margin-right:4px;"></i> Wasooli
                            </span>
                          </td>
                          <td>
                            <div style="font-weight:700;color:var(--neon-green)"><i class="fa-solid fa-user" style="margin-right:4px;"></i> ${act.customer_name}</div>
                            ${act.customer_phone ? `<div style="font-size:0.72rem;color:var(--text-muted)">${act.customer_phone}</div>` : ''}
                          </td>
                          <td>
                            <div style="font-size:0.85rem;color:var(--text-primary);">
                              Udhaar Recovery · Remaining Due: <strong style="color:var(--neon-red);">Rs. ${act.customer_remaining_balance || 0}</strong>
                              ${act.notes ? `<div style="color:var(--text-muted);font-size:0.75rem;margin-top:2px;">Note: ${act.notes}</div>` : ''}
                            </div>
                          </td>
                          <td>
                            ${act.payment_method === 'online' ? `
                              <span class="badge badge-purple" style="cursor:pointer;" onclick="${act.payment_proof_image ? `openLightbox('${act.payment_proof_image}')` : 'toast(\'No receipt uploaded\',\'info\')'}">
                                <i class="fa-solid fa-mobile-screen" style="margin-right:4px;"></i> Online ${act.payment_proof_image ? '[Proof]' : ''}
                              </span>` :
                              '<span class="badge badge-success"><i class="fa-solid fa-money-bill-wave" style="margin-right:4px;"></i> Cash</span>'
                            }
                          </td>
                          <td><strong style="color:var(--neon-green);font-size:1.05rem;">+${formatCurrency(act.amount)}</strong></td>
                          <td>
                            <div style="font-size:0.8rem;color:var(--text-primary)">${act.staff_name || '—'}</div>
                            <span class="badge ${act.staff_shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.68rem;padding:1px 6px;">
                              ${act.staff_shift === 'night' ? 'Night' : 'Day'}
                            </span>
                          </td>
                          <td style="text-align:center;">
                            ${act.payment_proof_image ? `
                              <button class="btn btn-ghost btn-sm" style="color:var(--neon-cyan);padding:4px 8px;font-size:0.78rem;" onclick="openLightbox('${act.payment_proof_image}')">
                                <i class="fa-solid fa-image" style="margin-right:4px;"></i> Proof
                              </button>
                            ` : '—'}
                          </td>
                        </tr>
                      `;
                    }

                    // Table Entry Row
                    const e = act;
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
                            ? ` (${tb.century_intervals.map(iv => `${formatTime12h(iv.start_time)} ➔ ${formatTime12h(iv.end_time)}`).join(', ')})`
                            : (tb.century_start_time && tb.century_end_time ? ` (${formatTime12h(tb.century_start_time)} ➔ ${formatTime12h(tb.century_end_time)})` : '');
                          parts.push(`${tb.century_minutes}m Century${timeSpan}`);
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
                          ? ` (${formatTime12h(e.century_start_time)} ➔ ${formatTime12h(e.century_end_time)})`
                          : '';
                        tableLines.push(`${e.century_minutes}m Century${timeSpan}`);
                      }
                      rowTableTotal = e.amount || 0;
                    }

                    const canteenLines = [];
                    if (parsed && parsed.canteen_items && parsed.canteen_items.length > 0) {
                      rowCanteenTotal = parsed.canteen_items.reduce((acc, c) => acc + (c.total || (c.quantity * c.unit_price) || 0), 0);
                      const canteenStr = parsed.canteen_items.map(c => `${c.quantity}x ${c.name}`).join(', ');
                      canteenLines.push(`Canteen: ${canteenStr} (Rs.${rowCanteenTotal})`);
                    }

                    if (parsed && parsed.discount_amount > 0) {
                      canteenLines.push(`Discount: -Rs.${parsed.discount_amount}`);
                    }

                    return `
                      <tr>
                        <td>${formatTimeBadge(e.created_at)}</td>
                        <td><strong>${e.table_number || 'Lounge Tab'}</strong></td>
                        <td>
                          <div style="font-weight:700;color:var(--neon-cyan)">
                            <i class="fa-solid ${e.match_type === 'vs' ? 'fa-crosshairs' : (e.table_number ? 'fa-user' : 'fa-mug-hot')}" style="margin-right:4px;"></i>${e.customer_name || 'Walk-in'}
                          </div>
                        </td>
                        <td>
                          <div style="font-size:0.85rem;line-height:1.4;">
                            ${tableLines.length > 0 ? `<div><i class="fa-solid fa-gamepad" style="color:var(--neon-cyan);margin-right:4px;"></i>${tableLines.join(' | ')}</div>` : ''}
                            ${canteenLines.length > 0 ? `<div style="color:var(--neon-purple);margin-top:2px;"><i class="fa-solid fa-mug-hot" style="margin-right:4px;"></i>${canteenLines.join(' | ')}</div>` : ''}
                            ${tableLines.length === 0 && canteenLines.length === 0 ? (e.entry_type || 'Session') : ''}
                          </div>
                        </td>
                        <td>
                          ${e.payment_method === 'cash' ? '<span class="badge badge-success"><i class="fa-solid fa-money-bill-wave"></i> Cash</span>' :
                            e.payment_method === 'online' ? `
                              <span class="badge badge-purple" style="cursor:pointer;" onclick="${e.payment_proof_image ? `openLightbox('${e.payment_proof_image}', 'Payment Proof · ${e.customer_name || 'Customer'} (Rs.${e.amount})')` : 'toast(\'No screenshot uploaded for this payment\',\'info\')'}" title="${e.payment_proof_image ? 'Click to view screenshot' : 'No screenshot'}">
                                <i class="fa-solid fa-mobile-screen"></i> Online ${e.payment_proof_image ? '<i class="fa-solid fa-image" style="margin-left:3px;color:var(--primary);"></i>' : ''}
                              </span>` :
                            e.payment_method === 'partial' ? `
                              <span class="badge badge-warning">
                                Paid: Rs.${e.paid_amount || 0} + Udhaar: Rs.${e.udhaar_amount || 0}
                              </span>
                              ${e.credit_customer_name ? `<div style="font-size:0.72rem;color:var(--accent-red)">(${e.credit_customer_name})</div>` : ''}
                            ` :
                            `<span class="badge badge-danger"><i class="fa-solid fa-book-bookmark"></i> Udhaar (${e.credit_customer_name || 'Customer'})</span>`
                          }
                        </td>
                        <td>
                          <strong style="color:var(--text-primary);font-size:1.02rem;">${formatCurrency(e.amount)}</strong>
                          <div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;">
                            <span class="badge ${rowTableTotal > 0 ? 'badge-info' : 'badge-ghost'}" style="font-size:0.68rem;padding:1px 5px;">Table: Rs.${rowTableTotal}</span>
                            ${rowCanteenTotal > 0 ? `<span class="badge badge-purple" style="font-size:0.68rem;padding:1px 5px;">Canteen: Rs.${rowCanteenTotal}</span>` : ''}
                          </div>
                        </td>
                        <td>
                          <div style="font-size:0.8rem;color:var(--text-primary)">${e.staff_name || '—'}</div>
                          <span class="badge ${e.shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.68rem;padding:1px 6px;">
                            ${e.shift === 'night' ? 'Night' : 'Day'}
                          </span>
                        </td>
                        <td style="text-align:center;">
                          ${(() => {
                            const user = getUser();
                            const entryDate = e.created_at ? e.created_at.split(' ')[0] : '';
                            const isPastDate = entryDate !== new Date().toISOString().split('T')[0];
                            const canEditOrDelete = user?.role === 'admin' || !isPastDate;

                            return `
                              <div class="flex gap-2 justify-center" style="align-items:center;">
                                ${e.payment_proof_image ? `
                                  <button class="btn btn-ghost btn-sm" style="color:var(--primary);padding:4px 8px;font-size:0.78rem;" onclick="openLightbox('${e.payment_proof_image}', 'Payment Proof · ${e.customer_name || 'Customer'} (Rs.${e.amount})')" title="View Online Transfer Screenshot">
                                    <i class="fa-solid fa-image"></i> Proof
                                  </button>
                                ` : ''}
                                ${canEditOrDelete ? `
                                   <button class="btn btn-ghost btn-sm" style="color:var(--accent-gold);padding:4px 8px;font-size:0.78rem;" onclick="openEditTableEntryModal(${e.id})" title="Edit Bill Entry">
                                    <i class="fa-solid fa-pen-to-square"></i>
                                  </button>
                                ` : ''}
                                ${parsed ? `
                                  <button class="btn btn-ghost btn-sm" style="color:var(--primary);padding:4px 8px;font-size:0.78rem;" onclick="viewReceiptModal(${e.id})" title="View Invoice">
                                    <i class="fa-solid fa-receipt"></i>
                                  </button>
                                ` : ''}
                                ${canEditOrDelete ? `
                                  <button class="btn btn-outline btn-sm" style="padding:4px 8px;font-size:0.78rem;color:var(--accent-red);" onclick="deleteTableEntry(${e.id})" title="Delete Entry">
                                    <i class="fa-solid fa-trash"></i>
                                  </button>
                                ` : `
                                  <span class="badge badge-ghost" style="font-size:0.72rem;color:var(--text-muted);padding:2px 6px;" title="Past Day Records are Locked for Staff">
                                    <i class="fa-solid fa-lock" style="margin-right:2px;"></i> Locked
                                  </span>
                                `}
                              </div>
                            `;
                          })()}
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>

            <!-- ── MOBILE RESPONSIVE ACTIVITY LIST ──────────── -->
            <div class="mobile-activity-list">
              ${combinedActivities.length === 0 ? `
                <div class="empty-state" style="padding:30px;"><div class="empty-icon"><i class="fa-solid fa-gamepad"></i></div><p>No activity recorded for this selection.</p></div>
              ` : combinedActivities.map(act => {
                if (act._kind === 'expense') {
                  const isExpToday = act.created_at ? act.created_at.split(' ')[0] === new Date().toISOString().split('T')[0] : false;
                  const canDeleteExp = user?.role === 'admin' || isExpToday;
                  return `
                    <div class="mobile-activity-item" style="border-left:4px solid var(--accent-red);background:var(--bg-card);">
                      <div class="mobile-act-top">
                        <div style="display:flex;align-items:center;gap:6px;">
                          ${formatTimeBadge(act.created_at)}
                          <span class="badge badge-danger" style="font-size:0.72rem;padding:2px 6px;">
                            <i class="fa-solid fa-receipt"></i> Expense
                          </span>
                        </div>
                        <strong style="color:var(--accent-red);font-size:1.1rem;">-${formatCurrency(act.amount)}</strong>
                      </div>
                      <div class="mobile-act-middle">
                        <div>
                          <div style="font-weight:700;color:var(--accent-red);font-size:0.9rem;">
                            <i class="fa-solid fa-cart-shopping" style="margin-right:4px;"></i>${act.title}
                          </div>
                          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">
                            ${(act.category || 'other').replace(/_/g, ' ')}${act.restock_qty > 0 ? ` · <span class="badge badge-info" style="font-size:0.68rem;padding:1px 4px;">+${act.restock_qty} Stock</span>` : ''}
                          </div>
                          ${act.notes ? `<div style="font-size:0.72rem;color:var(--text-secondary);margin-top:2px;">Note: ${act.notes}</div>` : ''}
                        </div>
                        <div>
                          <span class="badge ${act.payment_source === 'online' ? 'badge-info' : 'badge-warning'}" style="font-size:0.72rem;">
                            ${act.payment_source === 'online' ? 'Online' : '💵 Drawer'}
                          </span>
                        </div>
                      </div>
                      <div class="mobile-act-bottom">
                        <div style="font-size:0.75rem;color:var(--text-muted);">
                          Staff: <strong style="color:var(--text-primary);">${act.logged_by_name || '—'}</strong> (${act.shift || 'day'})
                        </div>
                        <div class="flex gap-2" style="align-items:center;">
                          ${act.receipt_image ? `
                            <button class="btn btn-ghost btn-sm" style="color:var(--neon-cyan);padding:2px 8px;font-size:0.75rem;" onclick="openLightbox('${act.receipt_image}', 'Expense Receipt: ${act.title}')">
                              <i class="fa-solid fa-image"></i> Proof
                            </button>
                          ` : ''}
                          ${canDeleteExp ? `
                            <button class="btn btn-outline btn-sm" style="color:var(--accent-red);padding:2px 6px;font-size:0.75rem;" onclick="deleteExpenseEntry(${act.id})">
                              <i class="fa-solid fa-trash-can"></i>
                            </button>
                          ` : ''}
                        </div>
                      </div>
                    </div>
                  `;
                }

                if (act._kind === 'wasooli') {
                  return `
                    <div class="mobile-activity-item wasooli-item">
                      <div class="mobile-act-top">
                        <div style="display:flex;align-items:center;gap:6px;">
                          ${formatTimeBadge(act.created_at)}
                          <span class="badge badge-success" style="font-size:0.72rem;padding:2px 6px;">
                            <i class="fa-solid fa-hand-holding-dollar"></i> Wasooli
                          </span>
                        </div>
                        <strong style="color:var(--neon-green);font-size:1.1rem;">+${formatCurrency(act.amount)}</strong>
                      </div>
                      <div class="mobile-act-middle">
                        <div>
                          <div style="font-weight:700;color:var(--neon-green);font-size:0.9rem;">
                            <i class="fa-solid fa-user" style="margin-right:4px;"></i>${act.customer_name}
                          </div>
                          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">
                            Udhaar Recovery · Remaining Due: <strong style="color:var(--neon-red);">Rs. ${act.customer_remaining_balance || 0}</strong>
                          </div>
                          ${act.notes ? `<div style="font-size:0.72rem;color:var(--text-secondary);margin-top:2px;">Note: ${act.notes}</div>` : ''}
                        </div>
                        <div>
                          ${act.payment_method === 'online' ? `
                            <span class="badge badge-purple" style="font-size:0.72rem;padding:2px 6px;" onclick="${act.payment_proof_image ? `openLightbox('${act.payment_proof_image}')` : ''}">
                              <i class="fa-solid fa-mobile-screen"></i> Online
                            </span>` :
                            '<span class="badge badge-success" style="font-size:0.72rem;padding:2px 6px;"><i class="fa-solid fa-money-bill-wave"></i> Cash</span>'
                          }
                        </div>
                      </div>
                      <div class="mobile-act-bottom">
                        <div style="font-size:0.75rem;color:var(--text-muted);">
                          Staff: <strong style="color:var(--text-primary);">${act.staff_name || '—'}</strong> (${act.staff_shift || 'day'})
                        </div>
                        ${act.payment_proof_image ? `
                          <button class="btn btn-ghost btn-sm" style="color:var(--neon-cyan);padding:2px 8px;font-size:0.75rem;" onclick="openLightbox('${act.payment_proof_image}')">
                            <i class="fa-solid fa-image"></i> Receipt Proof
                          </button>
                        ` : ''}
                      </div>
                    </div>
                  `;
                }

                // Table entry mobile card
                const e = act;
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
                    if (tb.century_minutes > 0) parts.push(`${tb.century_minutes}m Century`);
                    const sTotal = tb.single_total !== undefined ? tb.single_total : ((tb.single_frames || 0) * (tb.single_rate || 100));
                    const dTotal = tb.double_total !== undefined ? tb.double_total : ((tb.double_frames || 0) * (tb.double_rate || 200));
                    const cTotal = tb.century_total !== undefined ? tb.century_total : ((tb.century_minutes || 0) * (tb.century_rate || 10));
                    const tSub = sTotal + dTotal + cTotal;
                    rowTableTotal += tSub;
                    if (parts.length > 0) tableLines.push(`${tb.table_number}: ${parts.join(', ')}`);
                  });
                } else {
                  if (e.single_frames_count > 0) tableLines.push(`${e.single_frames_count}x Single`);
                  if (e.double_frames_count > 0) tableLines.push(`${e.double_frames_count}x Double`);
                  if (e.century_minutes > 0) tableLines.push(`${e.century_minutes}m Century`);
                  rowTableTotal = e.amount || 0;
                }

                const canteenLines = [];
                if (parsed && parsed.canteen_items && parsed.canteen_items.length > 0) {
                  rowCanteenTotal = parsed.canteen_items.reduce((acc, c) => acc + (c.total || (c.quantity * c.unit_price) || 0), 0);
                  canteenLines.push(parsed.canteen_items.map(c => `${c.quantity}x ${c.name}`).join(', '));
                }

                const user = getUser();
                const entryDate = e.created_at ? e.created_at.split(' ')[0] : '';
                const isPastDate = entryDate !== new Date().toISOString().split('T')[0];
                const canEditOrDelete = user?.role === 'admin' || !isPastDate;

                return `
                  <div class="mobile-activity-item">
                    <div class="mobile-act-top">
                      <div style="display:flex;align-items:center;gap:6px;">
                        ${formatTimeBadge(e.created_at)}
                        <span class="badge badge-info" style="font-size:0.75rem;font-weight:700;">
                          ${e.table_number || 'Lounge Tab'}
                        </span>
                        ${e.payment_method === 'cash' ? '<span class="badge badge-success" style="font-size:0.7rem;padding:2px 6px;">Cash</span>' :
                          e.payment_method === 'online' ? '<span class="badge badge-purple" style="font-size:0.7rem;padding:2px 6px;">Online</span>' :
                          e.payment_method === 'partial' ? '<span class="badge badge-warning" style="font-size:0.7rem;padding:2px 6px;">Partial</span>' :
                          '<span class="badge badge-danger" style="font-size:0.7rem;padding:2px 6px;">Udhaar</span>'
                        }
                      </div>
                      <strong style="color:var(--neon-gold);font-size:1.15rem;">${formatCurrency(e.amount)}</strong>
                    </div>

                    <div class="mobile-act-middle">
                      <div>
                        <div style="font-weight:700;color:var(--neon-cyan);font-size:0.92rem;">
                          <i class="fa-solid ${e.table_number ? 'fa-user' : 'fa-mug-hot'}" style="margin-right:4px;"></i>${e.customer_name || 'Walk-in'}
                        </div>
                        ${tableLines.length > 0 ? `
                          <div style="font-size:0.8rem;color:var(--text-primary);margin-top:3px;">
                            <i class="fa-solid fa-gamepad" style="color:var(--neon-cyan);margin-right:4px;"></i>${tableLines.join(' | ')}
                          </div>
                        ` : ''}
                        ${canteenLines.length > 0 ? `
                          <div style="font-size:0.78rem;color:var(--neon-purple);margin-top:2px;">
                            <i class="fa-solid fa-mug-hot" style="margin-right:4px;"></i>${canteenLines.join(' | ')}
                          </div>
                        ` : ''}
                      </div>
                    </div>

                    <div class="mobile-act-bottom">
                      <div style="font-size:0.75rem;color:var(--text-muted);">
                        By: <strong style="color:var(--text-primary);">${e.staff_name || '—'}</strong> (${e.shift || 'day'})
                      </div>
                      <div style="display:flex;gap:6px;align-items:center;">
                        ${e.payment_proof_image ? `
                          <button class="btn btn-ghost btn-sm" style="color:var(--primary);padding:3px 8px;font-size:0.75rem;" onclick="openLightbox('${e.payment_proof_image}', 'Payment Proof · ${e.customer_name || 'Customer'} (Rs.${e.amount})')" title="View Screenshot">
                            <i class="fa-solid fa-image"></i> Proof
                          </button>
                        ` : ''}
                        ${canEditOrDelete ? `
                          <button class="btn btn-ghost btn-sm" style="color:var(--accent-gold);padding:3px 8px;font-size:0.75rem;" onclick="openEditTableEntryModal(${e.id})" title="Edit Bill">
                            <i class="fa-solid fa-pen-to-square"></i>
                          </button>
                        ` : ''}
                        ${parsed ? `
                          <button class="btn btn-ghost btn-sm" style="color:var(--primary);padding:3px 8px;font-size:0.75rem;" onclick="viewReceiptModal(${e.id})" title="Invoice">
                            <i class="fa-solid fa-receipt"></i> Bill
                          </button>
                        ` : ''}
                        ${canEditOrDelete ? `
                          <button class="btn btn-outline btn-sm" style="color:var(--neon-red);padding:3px 8px;font-size:0.75rem;" onclick="deleteTableEntry(${e.id})" title="Delete">
                            <i class="fa-solid fa-trash"></i>
                          </button>
                        ` : `
                          <span class="badge badge-ghost" style="font-size:0.68rem;padding:2px 5px;"><i class="fa-solid fa-lock"></i></span>
                        `}
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `;
        })()}
      </div>

      <!-- ── FLOATING + FAB BUTTON ──────────────────────────── -->
      <button id="fab-new-session" onclick="openNewSessionModal()" title="Start New Session" style="
        position:fixed;
        bottom:32px;
        right:32px;
        width:58px;
        height:58px;
        border-radius:50%;
        background:#00e5ff;
        border:none;
        color:#000;
        font-size:1.7rem;
        font-weight:900;
        cursor:pointer;
        box-shadow:0 4px 20px rgba(0,0,0,0.8);
        display:flex;
        align-items:center;
        justify-content:center;
        z-index:200;
        transition:all 0.15s ease;
        line-height:1;
      "
      onmouseenter="this.style.transform='scale(1.08)';this.style.background='#33ebff';"
      onmouseleave="this.style.transform='';this.style.background='#00e5ff';"
      >+</button>
    `;

    startSessionTimers();
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading counter: ${err.message}</p>`;
  }
}

// ── CENTURY STOPWATCH CONTROLLER ───────────────────────────
window.openStartCenturyOptionsModal = openStartCenturyOptionsModal;
window.submitStartCenturyWithOptions = submitStartCenturyWithOptions;
window.submitStartCenturyWithCustomMinutes = submitStartCenturyWithCustomMinutes;
window.submitStartCenturyWithCustomTime = submitStartCenturyWithCustomTime;

async function toggleTableCenturyStopwatch(sessionId, tableId, action) {
  const tInfo = currentTables.find(ct => ct.id == tableId) || { table_number: `Table ${tableId}` };
  if (action === 'start') {
    openStartCenturyOptionsModal(sessionId, tableId, tInfo.table_number);
  } else {
    const res = await post(`/sessions/${sessionId}/stop-century`, { table_id: tableId });
    if (res?.success) {
      toast(res.message || 'Century stopped & added to tab!', 'success');
      renderTables();
    } else {
      toast(res?.message || 'Error stopping century', 'error');
    }
  }
}

function openStartCenturyOptionsModal(sessionId, tableId, tableName) {
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  openModal(`<i class="fa-solid fa-stopwatch" style="color:var(--neon-gold);margin-right:6px;"></i> Start Century Stopwatch — ${tableName}`, `
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;font-size:0.88rem;">
      Did the Century game just start, or did staff forget to press start earlier?<br>
      <span style="color:var(--neon-gold);font-weight:700;">Choose when the Century match actually began:</span>
    </div>

    <!-- Quick Backdate Delay Buttons -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:12px;">
      <button type="button" class="btn btn-primary" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 0)" style="padding:10px 6px;font-weight:800;font-size:0.85rem;">
        <i class="fa-solid fa-play" style="margin-right:4px;"></i> Start NOW
      </button>
      <button type="button" class="btn btn-outline" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 5)" style="padding:10px 6px;font-weight:700;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);">
        <i class="fa-solid fa-clock-rotate-left"></i> 5m Ago
      </button>
      <button type="button" class="btn btn-outline" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 10)" style="padding:10px 6px;font-weight:700;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);">
        <i class="fa-solid fa-clock-rotate-left"></i> 10m Ago
      </button>
      <button type="button" class="btn btn-outline" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 15)" style="padding:10px 6px;font-weight:700;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);">
        <i class="fa-solid fa-clock-rotate-left"></i> 15m Ago
      </button>
      <button type="button" class="btn btn-outline" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 20)" style="padding:10px 6px;font-weight:700;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);">
        <i class="fa-solid fa-clock-rotate-left"></i> 20m Ago
      </button>
      <button type="button" class="btn btn-outline" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 30)" style="padding:10px 6px;font-weight:700;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);">
        <i class="fa-solid fa-clock-rotate-left"></i> 30m Ago
      </button>
      <button type="button" class="btn btn-outline" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 45)" style="padding:10px 6px;font-weight:700;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);">
        <i class="fa-solid fa-clock-rotate-left"></i> 45m Ago
      </button>
      <button type="button" class="btn btn-outline" onclick="submitStartCenturyWithOptions(${sessionId}, ${tableId}, 60)" style="padding:10px 6px;font-weight:700;font-size:0.82rem;border-color:var(--neon-gold);color:var(--neon-gold);">
        <i class="fa-solid fa-clock-rotate-left"></i> 1 Hr Ago
      </button>
    </div>

    <!-- Direct Custom Minutes Ago Input -->
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:12px;">
      <div style="font-size:0.8rem;font-weight:700;color:var(--neon-gold);margin-bottom:8px;">
        <i class="fa-solid fa-hourglass-start" style="margin-right:4px;"></i> Custom Minutes Ago:
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <input type="number" id="startCenturyCustomMinsInput" min="1" max="720" placeholder="e.g. 10 or 25" style="flex:1;padding:8px 12px;font-size:1rem;background:var(--bg-input);border:1px solid var(--border);border-radius:8px;color:var(--neon-gold);font-weight:800;" onkeydown="if(event.key==='Enter') submitStartCenturyWithCustomMinutes(${sessionId}, ${tableId})">
        <button type="button" class="btn btn-warning btn-sm" onclick="submitStartCenturyWithCustomMinutes(${sessionId}, ${tableId})" style="padding:9px 16px;font-weight:800;">
          <i class="fa-solid fa-check" style="margin-right:4px;"></i> Start Backdated
        </button>
      </div>
    </div>

    <!-- Custom Past Clock Time Picker -->
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;">
      <div style="font-size:0.8rem;font-weight:700;color:var(--text-secondary);margin-bottom:8px;">
        <i class="fa-solid fa-clock" style="margin-right:4px;"></i> Type / Pick Exact Clock Time:
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <input type="time" id="startCenturyCustomTime" value="${timeStr}" style="flex:1;padding:8px 12px;font-size:1rem;background:var(--bg-input);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);">
        <button type="button" class="btn btn-success btn-sm" onclick="submitStartCenturyWithCustomTime(${sessionId}, ${tableId})" style="padding:9px 16px;font-weight:700;">
          <i class="fa-solid fa-check" style="margin-right:4px;"></i> Set Start Time
        </button>
      </div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
  `);
}

async function submitStartCenturyWithOptions(sessionId, tableId, delayMinutes) {
  const delay = Math.abs(parseInt(delayMinutes) || 0);
  const res = await post(`/sessions/${sessionId}/start-century`, { table_id: tableId, delay_minutes: delay });
  if (res?.success) {
    toast(res.message || 'Century stopwatch started! ⏱️', 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error starting century', 'error');
  }
}

async function submitStartCenturyWithCustomMinutes(sessionId, tableId) {
  const val = document.getElementById('startCenturyCustomMinsInput')?.value;
  const mins = Math.abs(parseInt(val) || 0);
  if (!mins || mins <= 0) return toast('Please enter valid minutes (e.g. 10)', 'warning');
  await submitStartCenturyWithOptions(sessionId, tableId, mins);
}

async function submitStartCenturyWithCustomTime(sessionId, tableId) {
  const timeVal = document.getElementById('startCenturyCustomTime')?.value;
  if (!timeVal) return toast('Please pick a start time', 'warning');

  const [hours, minutes] = timeVal.split(':').map(Number);
  const dateObj = new Date();
  dateObj.setHours(hours, minutes, 0, 0);

  if (dateObj.getTime() > Date.now()) {
    dateObj.setDate(dateObj.getDate() - 1);
  }

  const res = await post(`/sessions/${sessionId}/start-century`, { table_id: tableId, start_time: dateObj.toISOString() });
  if (res?.success) {
    toast(res.message || 'Century stopwatch started at custom time! ⏱️', 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error starting century', 'error');
  }
}

// ── NEW SESSION POPUP (FAB + Table strip) ──────────────────
window.openNewSessionModal = openNewSessionModal;
window.openNewSessionModalWithCentury = openNewSessionModalWithCentury;

function openNewSessionModalWithCentury(tableId) {
  openNewSessionModal(tableId, true);
}

async function openNewSessionModal(defaultTableId = null, autoStartCentury = false) {
  const user = getUser();
  const dateInput = document.getElementById('tableFilterDate')?.value;
  const today = new Date().toISOString().split('T')[0];
  if (dateInput && dateInput !== today && user?.role !== 'admin') {
    return toast('Past date is locked for staff. Please switch to Today to record live sessions.', 'warning');
  }

  // Always fetch fresh active sessions and tables to guarantee 100% accurate occupied status
  try {
    const [sessionsRes, tablesRes, itemsRes] = await Promise.all([
      get('/sessions/active'),
      get('/tables'),
      (!currentCanteenItems || currentCanteenItems.length === 0) ? get('/canteen/items') : Promise.resolve(null)
    ]);
    if (sessionsRes?.data) activeSessions = sessionsRes.data;
    if (tablesRes?.data) currentTables = tablesRes.data;
    if (itemsRes?.data) currentCanteenItems = itemsRes.data;
  } catch(e) {
    console.warn('Error refreshing session data:', e);
  }

  const occupiedIds = new Set();
  activeSessions.forEach(s => (s.table_ids || [s.table_id]).forEach(id => occupiedIds.add(id)));

  // Clear previous canteen selection tracker
  Object.keys(_nsmCanteen).forEach(k => delete _nsmCanteen[k]);

  const activeCanteen = (currentCanteenItems || []).filter(i => i.is_active !== 0 && (i.stock_quantity === undefined || i.stock_quantity > 0));
  const cigarettes    = activeCanteen.filter(i => i.category === 'cigarettes');
  const coldDrinks    = activeCanteen.filter(i => i.category === 'cold_drinks');
  const otherItems    = activeCanteen.filter(i => i.category !== 'cigarettes' && i.category !== 'cold_drinks');

  openModal(`<i class="fa-solid fa-gamepad" style="color:var(--neon-cyan);margin-right:6px;"></i> Start New Session`, `
    <!-- ── MATCH / SESSION TYPE ────────────────────────── -->
    <div style="margin-bottom:14px;">
      <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-muted);margin-bottom:8px;">Session Type</div>
      <div class="match-type-toggle" id="nsmMatchToggle" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">
        <label id="nsm-solo-lbl" class="active-pill" onclick="setNsmMatchType('solo')">
          <input type="radio" name="nsmMatchType" value="solo" checked style="display:none;">
          <span><i class="fa-solid fa-user" style="margin-right:4px;"></i> Solo / Group</span>
        </label>
        <label id="nsm-vs-lbl" onclick="setNsmMatchType('vs')">
          <input type="radio" name="nsmMatchType" value="vs" style="display:none;">
          <span><i class="fa-solid fa-crosshairs" style="margin-right:4px;"></i> VS Match</span>
        </label>
        <label id="nsm-canteen-lbl" onclick="setNsmMatchType('canteen_only')">
          <input type="radio" name="nsmMatchType" value="canteen_only" style="display:none;">
          <span><i class="fa-solid fa-cookie-bite" style="margin-right:4px;"></i> Canteen Only</span>
        </label>
      </div>
    </div>

    <!-- ── TABLE SELECTOR (OPTIONAL FOR CANTEEN ONLY) ── -->
    <div id="nsm-table-section" style="margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-muted);">
          Select Table(s) <span id="nsm-table-optional-hint" style="color:var(--neon-gold);display:none;">(Optional)</span>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;">
        ${currentTables.map(t => {
          const isOcc = occupiedIds.has(t.id);
          const autoCheck = defaultTableId == t.id && !isOcc;
          return `
            <label style="
              display:flex;flex-direction:column;gap:4px;
              padding:10px 12px;
              background:${isOcc ? 'rgba(248,113,113,0.08)' : (autoCheck ? 'rgba(56,189,248,0.12)' : 'var(--bg-input)')};
              border:1px solid ${isOcc ? 'rgba(248,113,113,0.3)' : (autoCheck ? 'var(--neon-cyan)' : 'var(--border)')};
              border-radius:10px;
              cursor:${isOcc ? 'not-allowed' : 'pointer'};
              opacity:${isOcc ? '0.45' : '1'};
              margin:0;transition:all 0.15s;position:relative;
            " id="nsm-table-lbl-${t.id}" ${!isOcc ? `onclick="toggleNsmTableCard(${t.id})"` : ''}>
              <input type="checkbox" name="nsmTableCheckbox" value="${t.id}" ${autoCheck ? 'checked' : ''} ${isOcc ? 'disabled' : ''} id="nsm-cb-${t.id}" style="display:none;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:0.92rem;">${t.table_number}</strong>
                <span style="font-size:0.68rem;padding:2px 6px;border-radius:10px;font-weight:700;background:${isOcc ? 'rgba(248,113,113,0.15)' : 'rgba(52,211,153,0.15)'};color:${isOcc ? 'var(--neon-red)' : 'var(--neon-green)'};">
                  ${isOcc ? 'BUSY' : 'FREE'}
                </span>
              </div>
              <div style="font-size:0.72rem;color:var(--text-muted);">
                ${t.tier === 'premium' ? 'Premium' : 'Standard'}<br>
                Rs.${t.single_frame_rate} / ${t.double_frame_rate}
              </div>
              <div id="nsm-check-${t.id}" style="
                position:absolute;top:8px;right:8px;width:18px;height:18px;
                border-radius:50%;background:var(--neon-cyan);
                display:${autoCheck ? 'flex' : 'none'};
                align-items:center;justify-content:center;font-size:0.7rem;color:#000;font-weight:900;">✓</div>
            </label>
          `;
        }).join('')}
      </div>
    </div>

    <!-- ── CUSTOMER / PLAYER NAMES ─────────────────────── -->
    <div id="nsm-solo-box" style="margin-bottom:16px;">
      <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-muted);margin-bottom:6px;">Customer / Group Name *</div>
      <input type="text" class="wizard-name-input" id="nsm-name" placeholder="e.g. Ahmed & Friends" onkeydown="if(event.key==='Enter') submitNewSessionModal()">
    </div>
    <div id="nsm-vs-box" style="display:none;margin-bottom:16px;">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div>
          <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-muted);margin-bottom:6px;">Player 1</div>
          <input type="text" class="wizard-name-input" id="nsm-p1" placeholder="e.g. Ahmed">
        </div>
        <div>
          <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-muted);margin-bottom:6px;">Player 2</div>
          <input type="text" class="wizard-name-input" id="nsm-p2" placeholder="e.g. Ali" onkeydown="if(event.key==='Enter') submitNewSessionModal()">
        </div>
      </div>
    </div>

    <!-- ── START CENTURY STOPWATCH OPTION ── -->
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:10px 14px;margin-bottom:14px;">
      <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:700;color:var(--neon-gold);font-size:0.9rem;margin:0;">
        <input type="checkbox" id="nsm-start-century-check" ${autoStartCentury ? 'checked' : ''} onchange="toggleNsmCenturyOptions()" style="width:18px;height:18px;cursor:pointer;accent-color:var(--neon-gold);">
        <span><i class="fa-solid fa-stopwatch" style="margin-right:4px;"></i> Start Century Stopwatch Immediately</span>
      </label>
      
      <div id="nsm-century-options-panel" style="${autoStartCentury ? '' : 'display:none;'}margin-top:10px;padding-top:10px;border-top:1px dashed var(--border);">
        <div style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);margin-bottom:6px;">
          Century Start Time:
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          <button type="button" class="btn btn-sm nsm-cent-pill active-pill" id="nsm-cpill-0" onclick="setNsmCenturyDelay(0)" style="padding:4px 9px;font-size:0.78rem;">Just Now</button>
          <button type="button" class="btn btn-sm nsm-cent-pill" id="nsm-cpill-5" onclick="setNsmCenturyDelay(5)" style="padding:4px 9px;font-size:0.78rem;">-5m</button>
          <button type="button" class="btn btn-sm nsm-cent-pill" id="nsm-cpill-10" onclick="setNsmCenturyDelay(10)" style="padding:4px 9px;font-size:0.78rem;">-10m</button>
          <button type="button" class="btn btn-sm nsm-cent-pill" id="nsm-cpill-15" onclick="setNsmCenturyDelay(15)" style="padding:4px 9px;font-size:0.78rem;">-15m</button>
          <button type="button" class="btn btn-sm nsm-cent-pill" id="nsm-cpill-30" onclick="setNsmCenturyDelay(30)" style="padding:4px 9px;font-size:0.78rem;">-30m</button>
          <input type="number" id="nsm-custom-delay-mins" min="0" max="600" placeholder="Custom Mins" oninput="setNsmCenturyDelay(this.value, true)" style="width:125px;padding:4px 8px;font-size:0.8rem;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--neon-gold);font-weight:800;">
        </div>
      </div>
    </div>

    <!-- ── CANTEEN SECTION (ALWAYS VISIBLE) ────────────── -->
    <div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:6px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div style="font-size:0.82rem;font-weight:800;text-transform:uppercase;letter-spacing:0.8px;color:var(--neon-cyan);">
          <i class="fa-solid fa-mug-hot" style="margin-right:4px;"></i> Add Canteen Items
        </div>
        <span id="nsm-canteen-total-badge" style="font-size:0.82rem;color:var(--neon-green);font-weight:800;display:none;"></span>
      </div>

      ${activeCanteen.length === 0 ? `
        <div style="font-size:0.8rem;color:var(--text-muted);padding:8px 0;">No active canteen stock available right now.</div>
      ` : `
        <!-- Cigarettes -->
        ${cigarettes.length > 0 ? `
          <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:6px;font-weight:700;">CIGARETTES</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
            ${cigarettes.map(item => `
              <div style="
                display:flex;align-items:center;gap:0;
                background:var(--bg-input);
                border:1px solid var(--border);
                border-radius:8px;overflow:hidden;
                font-size:0.8rem;
              " id="nsm-ci-wrap-${item.id}">
                <span style="padding:6px 10px;color:var(--text-secondary);border-right:1px solid var(--border);white-space:nowrap;">
                  ${item.name} <strong style="color:var(--neon-gold);margin-left:4px;">Rs.${item.sell_price}</strong>
                </span>
                <button type="button" onclick="nsmCanteenAdj(${item.id},-1,${item.sell_price})" style="padding:6px 9px;background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:1rem;font-weight:800;line-height:1;">−</button>
                <span id="nsm-ci-qty-${item.id}" style="min-width:22px;text-align:center;font-weight:800;color:var(--text-primary);font-size:0.88rem;">0</span>
                <button type="button" onclick="nsmCanteenAdj(${item.id},1,${item.sell_price},'${item.name.replace(/'/g,'\\\'')}')" style="padding:6px 9px;background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:1rem;font-weight:800;line-height:1;">+</button>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <!-- Cold Drinks -->
        ${coldDrinks.length > 0 ? `
          <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:6px;font-weight:700;">COLD DRINKS & WATER</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
            ${coldDrinks.map(item => `
              <div style="
                display:flex;align-items:center;gap:0;
                background:var(--bg-input);
                border:1px solid var(--border);
                border-radius:8px;overflow:hidden;
                font-size:0.8rem;
              " id="nsm-ci-wrap-${item.id}">
                <span style="padding:6px 10px;color:var(--text-secondary);border-right:1px solid var(--border);white-space:nowrap;">
                  ${item.name} <strong style="color:var(--neon-gold);margin-left:4px;">Rs.${item.sell_price}</strong>
                </span>
                <button type="button" onclick="nsmCanteenAdj(${item.id},-1,${item.sell_price})" style="padding:6px 9px;background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:1rem;font-weight:800;line-height:1;">−</button>
                <span id="nsm-ci-qty-${item.id}" style="min-width:22px;text-align:center;font-weight:800;color:var(--text-primary);font-size:0.88rem;">0</span>
                <button type="button" onclick="nsmCanteenAdj(${item.id},1,${item.sell_price},'${item.name.replace(/'/g,'\\\'')}')" style="padding:6px 9px;background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:1rem;font-weight:800;line-height:1;">+</button>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <!-- Other Items if any -->
        ${otherItems.length > 0 ? `
          <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:6px;font-weight:700;">OTHER ITEMS</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
            ${otherItems.map(item => `
              <div style="
                display:flex;align-items:center;gap:0;
                background:var(--bg-input);
                border:1px solid var(--border);
                border-radius:8px;overflow:hidden;
                font-size:0.8rem;
              " id="nsm-ci-wrap-${item.id}">
                <span style="padding:6px 10px;color:var(--text-secondary);border-right:1px solid var(--border);white-space:nowrap;">
                  ${item.name} <strong style="color:var(--neon-gold);margin-left:4px;">Rs.${item.sell_price}</strong>
                </span>
                <button type="button" onclick="nsmCanteenAdj(${item.id},-1,${item.sell_price})" style="padding:6px 9px;background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:1rem;font-weight:800;line-height:1;">−</button>
                <span id="nsm-ci-qty-${item.id}" style="min-width:22px;text-align:center;font-weight:800;color:var(--text-primary);font-size:0.88rem;">0</span>
                <button type="button" onclick="nsmCanteenAdj(${item.id},1,${item.sell_price},'${item.name.replace(/'/g,'\\\'')}')" style="padding:6px 9px;background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:1rem;font-weight:800;line-height:1;">+</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      `}

      <!-- Live summary chip -->
      <div id="nsm-canteen-summary" style="display:none;margin-top:8px;padding:8px 14px;background:rgba(52,211,153,0.12);border:1px solid rgba(52,211,153,0.35);border-radius:8px;font-size:0.84rem;color:var(--neon-green);"></div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary btn-lg" onclick="submitNewSessionModal()" id="nsm-submit-btn" style="padding:10px 24px;">
      <i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session
    </button>
  `);

  if (defaultTableId) setTimeout(() => applyNsmCardStyle(defaultTableId, true), 50);
  setTimeout(() => document.getElementById('nsm-name')?.focus(), 80);
}

// Track canteen quantities in the modal
const _nsmCanteen = {}; // { itemId: { qty, price, name } }

window.nsmCanteenAdj = nsmCanteenAdj;
window.toggleNsmTableCard = toggleNsmTableCard;
window.applyNsmCardStyle = applyNsmCardStyle;
window.setNsmMatchType = setNsmMatchType;
window.submitNewSessionModal = submitNewSessionModal;

function nsmCanteenAdj(itemId, delta, price, name) {
  if (!_nsmCanteen[itemId]) _nsmCanteen[itemId] = { qty: 0, price, name: name || '' };
  _nsmCanteen[itemId].qty = Math.max(0, (_nsmCanteen[itemId].qty || 0) + delta);

  const qtyEl = document.getElementById(`nsm-ci-qty-${itemId}`);
  const wrap   = document.getElementById(`nsm-ci-wrap-${itemId}`);
  if (qtyEl) {
    qtyEl.textContent = _nsmCanteen[itemId].qty;
    qtyEl.style.color = _nsmCanteen[itemId].qty > 0 ? 'var(--neon-green)' : 'var(--text-primary)';
  }
  if (wrap) {
    wrap.style.border = _nsmCanteen[itemId].qty > 0
      ? '1px solid rgba(52,211,153,0.4)' : '1px solid var(--border)';
    wrap.style.background = _nsmCanteen[itemId].qty > 0
      ? 'rgba(52,211,153,0.12)' : 'var(--bg-input)';
  }

  // Update summary row
  const selected = Object.entries(_nsmCanteen).filter(([, v]) => v.qty > 0);
  const total    = selected.reduce((s, [, v]) => s + v.qty * v.price, 0);
  const summaryEl = document.getElementById('nsm-canteen-summary');
  const badgeEl   = document.getElementById('nsm-canteen-total-badge');
  const submitBtn = document.getElementById('nsm-submit-btn');

  if (selected.length > 0) {
    const lines = selected.map(([, v]) => `${v.qty}× ${v.name}`).join(', ');
    if (summaryEl) { summaryEl.style.display = ''; summaryEl.innerHTML = `Selected: <strong>${lines}</strong> — Subtotal: <strong>Rs. ${total}</strong>`; }
    if (badgeEl)   { badgeEl.style.display = ''; badgeEl.textContent = `Rs. ${total}`; }
    if (submitBtn) submitBtn.innerHTML = `<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session + Rs.${total} Canteen`;
  } else {
    if (summaryEl) summaryEl.style.display = 'none';
    if (badgeEl)   badgeEl.style.display = 'none';
    if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session';
  }
}

function toggleNsmTableCard(tableId) {
  const cb = document.getElementById(`nsm-cb-${tableId}`);
  if (!cb) return;
  cb.checked = !cb.checked;
  applyNsmCardStyle(tableId, cb.checked);
}

function applyNsmCardStyle(tableId, isSelected) {
  const lbl   = document.getElementById(`nsm-table-lbl-${tableId}`);
  const check = document.getElementById(`nsm-check-${tableId}`);
  if (!lbl) return;
  lbl.style.border     = isSelected ? '1px solid var(--neon-cyan)' : '1px solid var(--border)';
  lbl.style.background = isSelected ? 'rgba(56,189,248,0.12)' : 'var(--bg-input)';
  if (check) check.style.display = isSelected ? 'flex' : 'none';
}

function setNsmMatchType(type) {
  const soloBox     = document.getElementById('nsm-solo-box');
  const vsBox       = document.getElementById('nsm-vs-box');
  const soloLbl     = document.getElementById('nsm-solo-lbl');
  const vsLbl       = document.getElementById('nsm-vs-lbl');
  const canteenLbl  = document.getElementById('nsm-canteen-lbl');
  const optionalHint = document.getElementById('nsm-table-optional-hint');

  // Reset classes
  if (soloLbl) soloLbl.className = '';
  if (vsLbl) vsLbl.className = '';
  if (canteenLbl) canteenLbl.className = '';

  if (type === 'solo') {
    if (soloBox) soloBox.style.display = '';
    if (vsBox) vsBox.style.display = 'none';
    if (soloLbl) soloLbl.className = 'active-pill';
    if (optionalHint) optionalHint.style.display = 'none';
    setTimeout(() => document.getElementById('nsm-name')?.focus(), 50);
  } else if (type === 'vs') {
    if (soloBox) soloBox.style.display = 'none';
    if (vsBox) vsBox.style.display = '';
    if (vsLbl) vsLbl.className = 'active-pill-vs';
    if (optionalHint) optionalHint.style.display = 'none';
    setTimeout(() => document.getElementById('nsm-p1')?.focus(), 50);
  } else if (type === 'canteen_only') {
    if (soloBox) soloBox.style.display = '';
    if (vsBox) vsBox.style.display = 'none';
    if (canteenLbl) canteenLbl.className = 'active-pill';
    if (optionalHint) optionalHint.style.display = 'inline';
    setTimeout(() => document.getElementById('nsm-name')?.focus(), 50);
  }
}

async function submitNewSessionModal() {
  const btn = document.getElementById('nsm-submit-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Starting…'; }

  const checkboxes = document.querySelectorAll('input[name="nsmTableCheckbox"]:checked');
  const selectedTableIds = Array.from(checkboxes).map(cb => parseInt(cb.value));

  // Collect canteen items with qty > 0
  const initial_canteen_items = Object.entries(_nsmCanteen)
    .filter(([, v]) => v.qty > 0)
    .map(([id, v]) => ({ item_id: parseInt(id), quantity: v.qty }));

  const vsBox = document.getElementById('nsm-vs-box');
  const isVs  = vsBox && vsBox.style.display !== 'none';
  const canteenLbl = document.getElementById('nsm-canteen-lbl');
  const isCanteenOnly = canteenLbl && canteenLbl.classList.contains('active-pill');

  let player1_name = '', player2_name = '', match_type = 'solo';

  if (isVs) {
    match_type   = 'vs';
    player1_name = (document.getElementById('nsm-p1')?.value || '').trim();
    player2_name = (document.getElementById('nsm-p2')?.value || '').trim();
    if (!player1_name || !player2_name) {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session'; }
      return toast('Enter both player names for VS match', 'warning');
    }
  } else if (isCanteenOnly) {
    match_type   = 'canteen_only';
    player1_name = (document.getElementById('nsm-name')?.value || '').trim();
    if (!player1_name) player1_name = 'Lounge Canteen Customer';
  } else {
    player1_name = (document.getElementById('nsm-name')?.value || '').trim();
    if (!player1_name) {
      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session'; }
      return toast('Enter customer or group name', 'warning');
    }
  }

  // Validate: either table selected OR canteen items selected
  if (selectedTableIds.length === 0 && initial_canteen_items.length === 0 && !isCanteenOnly) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session'; }
    return toast('Select at least one table or add canteen items to start tab', 'warning');
  }

  // Clear tracker for next open
  Object.keys(_nsmCanteen).forEach(k => delete _nsmCanteen[k]);

  const startCentury = document.getElementById('nsm-start-century-check')?.checked;
  const customer_name = match_type === 'vs' ? `${player1_name} vs ${player2_name}` : player1_name;
  const res = await post('/sessions/start', {
    table_ids: selectedTableIds,
    table_id: selectedTableIds.length > 0 ? selectedTableIds[0] : null,
    match_type,
    player1_name,
    player2_name: player2_name || null,
    customer_name,
    initial_canteen_items
  });

  if (res?.success) {
    if (startCentury && selectedTableIds.length > 0 && res.data?.id) {
      await post(`/sessions/${res.data.id}/start-century`, {
        table_id: selectedTableIds[0],
        delay_minutes: window._nsmCenturyDelay || 0
      });
    }
    toast(res.message || `Session started — ${customer_name}!`, 'success');
    closeModal();
    renderTables();
  } else {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session'; }
    toast(res?.message || 'Error starting session', 'error');
  }
}

let _nsmCenturyDelay = 0;
window._nsmCenturyDelay = _nsmCenturyDelay;
window.toggleNsmCenturyOptions = toggleNsmCenturyOptions;
window.setNsmCenturyDelay = setNsmCenturyDelay;

function toggleNsmCenturyOptions() {
  const cb = document.getElementById('nsm-start-century-check');
  const panel = document.getElementById('nsm-century-options-panel');
  if (cb && panel) {
    panel.style.display = cb.checked ? '' : 'none';
  }
}

function setNsmCenturyDelay(mins, isCustomInput = false) {
  window._nsmCenturyDelay = Math.max(0, parseInt(mins) || 0);
  document.querySelectorAll('.nsm-cent-pill').forEach(btn => btn.classList.remove('active-pill'));
  if (!isCustomInput) {
    const activeBtn = document.getElementById(`nsm-cpill-${window._nsmCenturyDelay}`);
    if (activeBtn) activeBtn.classList.add('active-pill');
    const customInp = document.getElementById('nsm-custom-delay-mins');
    if (customInp && window._nsmCenturyDelay > 0 && ![5,10,15,30].includes(window._nsmCenturyDelay)) customInp.value = window._nsmCenturyDelay;
    else if (customInp && [0,5,10,15,30].includes(window._nsmCenturyDelay)) customInp.value = '';
  }
}


// Keep old name as alias for any lingering references
const openStartSessionModal = openNewSessionModal;
function toggleStartMatchFields(val) {}
async function submitStartSession() {}

// ── INLINE SESSION WIZARD ───────────────────────────────────
function openInlineSessionWizard(tableId) {
  // If wizard already open, close it instead (toggle)
  const panel = document.getElementById(`wizard-panel-${tableId}`);
  if (!panel) return;
  if (panel.querySelector('.session-wizard-panel')) {
    closeInlineWizard(tableId);
    return;
  }

  // Get available tables to offer as extras (exclude current + occupied)
  const occupiedIds = new Set();
  activeSessions.forEach(s => {
    (s.table_ids || [s.table_id]).forEach(id => occupiedIds.add(id));
  });
  const extraTables = currentTables.filter(t => t.id !== tableId && !occupiedIds.has(t.id));

  const extraTableOptions = extraTables.length > 0 ? `
    <div style="margin-top:10px;border-top:1px dashed var(--border);padding-top:10px;">
      <label class="wizard-check-row" onclick="toggleWizardLinkTable(${tableId})">
        <input type="checkbox" id="wizard-link-check-${tableId}">
        <span><i class="fa-solid fa-link" style="margin-right:4px;"></i> Also occupy another table</span>
      </label>
      <div id="wizard-link-table-row-${tableId}" style="display:none;" class="wizard-link-table-row">
        <div class="wizard-label">Select Extra Table</div>
        <select class="wizard-link-table-select" id="wizard-link-table-sel-${tableId}">
          ${extraTables.map(t => `
            <option value="${t.id}">
              ${t.table_number} (${t.tier === 'premium' ? 'Premium Rs.150/300' : 'Standard Rs.100/200'})
            </option>
          `).join('')}
        </select>
      </div>
    </div>
  ` : '';

  panel.innerHTML = `
    <div class="session-wizard-panel" id="wizard-inner-${tableId}">
      <!-- Match Type Toggle -->
      <div class="wizard-label">Match Type</div>
      <div class="match-type-toggle" id="wizard-match-toggle-${tableId}">
        <label id="wizard-solo-label-${tableId}" class="active-pill" onclick="setWizardMatchType(${tableId}, 'solo')">
          <input type="radio" name="wizard-match-${tableId}" value="solo" checked>
          <span><i class="fa-solid fa-user" style="margin-right:4px;"></i> Solo / Group</span>
        </label>
        <label id="wizard-vs-label-${tableId}" onclick="setWizardMatchType(${tableId}, 'vs')">
          <input type="radio" name="wizard-match-${tableId}" value="vs">
          <span><i class="fa-solid fa-crosshairs" style="margin-right:4px;"></i> VS Match</span>
        </label>
      </div>

      <!-- Solo Name Field -->
      <div id="wizard-solo-box-${tableId}" style="margin-top:12px;">
        <div class="wizard-label">Customer / Group Name *</div>
        <input
          type="text"
          class="wizard-name-input"
          id="wizard-name-${tableId}"
          placeholder="e.g. Ahmed & Friends"
          onkeydown="if(event.key==='Enter') submitInlineSession(${tableId})"
          autofocus
        >
      </div>

      <!-- VS Fields (hidden by default) -->
      <div id="wizard-vs-box-${tableId}" style="display:none;margin-top:12px;">
        <div class="wizard-label">Player 1</div>
        <input
          type="text"
          class="wizard-name-input"
          id="wizard-p1-${tableId}"
          placeholder="e.g. Ahmed"
          style="margin-bottom:8px;"
        >
        <div class="wizard-label" style="margin-top:4px;">Player 2</div>
        <input
          type="text"
          class="wizard-name-input"
          id="wizard-p2-${tableId}"
          placeholder="e.g. Ali"
          onkeydown="if(event.key==='Enter') submitInlineSession(${tableId})"
        >
      </div>

      <!-- Optional: link another table -->
      ${extraTableOptions}

      <!-- Actions -->
      <div class="wizard-actions">
        <button class="btn-wizard-cancel" onclick="closeInlineWizard(${tableId})">✕ Cancel</button>
        <button class="btn-wizard-start" id="wizard-go-btn-${tableId}" onclick="submitInlineSession(${tableId})">
          <i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session
        </button>
      </div>
    </div>
  `;

  // Hide the main start button while wizard is open
  const startBtn = document.getElementById(`wizard-start-btn-${tableId}`);
  if (startBtn) startBtn.style.display = 'none';

  // Autofocus first input
  setTimeout(() => {
    const inp = document.getElementById(`wizard-name-${tableId}`);
    if (inp) inp.focus();
  }, 80);
}

function closeInlineWizard(tableId) {
  const inner = document.getElementById(`wizard-inner-${tableId}`);
  if (inner) {
    inner.classList.add('collapsing');
    setTimeout(() => {
      const panel = document.getElementById(`wizard-panel-${tableId}`);
      if (panel) panel.innerHTML = '';
    }, 250);
  }

  // Restore the start button
  const startBtn = document.getElementById(`wizard-start-btn-${tableId}`);
  if (startBtn) startBtn.style.display = '';
}

function setWizardMatchType(tableId, type) {
  const soloBox = document.getElementById(`wizard-solo-box-${tableId}`);
  const vsBox   = document.getElementById(`wizard-vs-box-${tableId}`);
  const soloLbl = document.getElementById(`wizard-solo-label-${tableId}`);
  const vsLbl   = document.getElementById(`wizard-vs-label-${tableId}`);

  if (type === 'solo') {
    soloBox.style.display = '';
    vsBox.style.display   = 'none';
    soloLbl.className = 'active-pill';
    vsLbl.className   = '';
    setTimeout(() => document.getElementById(`wizard-name-${tableId}`)?.focus(), 50);
  } else {
    soloBox.style.display = 'none';
    vsBox.style.display   = '';
    soloLbl.className = '';
    vsLbl.className   = 'active-pill-vs';
    setTimeout(() => document.getElementById(`wizard-p1-${tableId}`)?.focus(), 50);
  }
}

function toggleWizardLinkTable(tableId) {
  // Use setTimeout so the browser updates checkbox.checked before we read it
  setTimeout(() => {
    const cb  = document.getElementById(`wizard-link-check-${tableId}`);
    const row = document.getElementById(`wizard-link-table-row-${tableId}`);
    if (!cb || !row) return;
    row.style.display = cb.checked ? '' : 'none';
  }, 0);
}

async function submitInlineSession(tableId) {
  const goBtn = document.getElementById(`wizard-go-btn-${tableId}`);
  if (goBtn) { goBtn.disabled = true; goBtn.textContent = 'Starting…'; }

  // Determine match type
  const soloBox = document.getElementById(`wizard-solo-box-${tableId}`);
  const isVs    = soloBox && soloBox.style.display === 'none';

  let player1_name = '';
  let player2_name = '';
  let match_type   = 'solo';

  if (isVs) {
    match_type   = 'vs';
    player1_name = (document.getElementById(`wizard-p1-${tableId}`)?.value || '').trim();
    player2_name = (document.getElementById(`wizard-p2-${tableId}`)?.value || '').trim();
    if (!player1_name || !player2_name) {
      toast('Enter both player names for a VS match', 'warning');
      if (goBtn) { goBtn.disabled = false; goBtn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session'; }
      return;
    }
  } else {
    player1_name = (document.getElementById(`wizard-name-${tableId}`)?.value || '').trim();
    if (!player1_name) {
      toast('Please enter a customer or group name', 'warning');
      if (goBtn) { goBtn.disabled = false; goBtn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session'; }
      return;
    }
  }

  // Build table ids list
  const selectedTableIds = [tableId];
  const linkCb  = document.getElementById(`wizard-link-check-${tableId}`);
  const linkSel = document.getElementById(`wizard-link-table-sel-${tableId}`);
  if (linkCb && linkCb.checked && linkSel && linkSel.value) {
    selectedTableIds.push(parseInt(linkSel.value));
  }

  const customer_name = match_type === 'vs' ? `${player1_name} vs ${player2_name}` : player1_name;

  const res = await post('/sessions/start', {
    table_ids:     selectedTableIds,
    table_id:      selectedTableIds[0],
    match_type,
    player1_name,
    player2_name:  player2_name || null,
    customer_name
  });

  if (res?.success) {
    toast(`Session started — ${customer_name}!`, 'success');
    renderTables();
  } else {
    toast(res?.message || 'Error starting session', 'error');
    if (goBtn) { goBtn.disabled = false; goBtn.innerHTML = '<i class="fa-solid fa-play" style="margin-right:4px;"></i> Start Session'; }
  }
}

async function addPlayToTableSession(sessionId, tableId, playType, count) {
  const res = await post(`/sessions/${sessionId}/add-table-play`, {
    table_id: tableId,
    play_type: playType,
    count: count || 1
  });

  if (res?.success) {
    toast(`Added ${count} ${playType} frame(s)`, 'success');
    renderTables();
  } else {
    toast(res?.message || 'Error adding frame', 'error');
  }
}

// ── LINK EXTRA TABLE MODAL ─────────────────────────────────
function openLinkTableModal(sessionId, customerName) {
  const availableTables = currentTables.filter(t => !activeSessions.some(s => (s.table_ids || [s.table_id]).includes(t.id)));

  if (availableTables.length === 0) {
    return toast('All other tables are currently occupied!', 'warning');
  }

  openModal(`<i class="fa-solid fa-link" style="color:var(--neon-cyan);margin-right:6px;"></i> Link Extra Table — ${customerName}`, `
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;font-size:0.88rem;">
      Select another available table to occupy under <strong>${customerName}'s group tab</strong>.
    </div>

    <div class="form-group mb-3">
      <label>Select Table to Link *</label>
      <select id="linkExtraTableSelect">
        ${availableTables.map(t => `
          <option value="${t.id}">
            ${t.table_number} (${t.tier === 'premium' ? 'Premium Rs.150/300' : 'Standard Rs.100/200'})
          </option>
        `).join('')}
      </select>
    </div>

    <!-- Start Century option -->
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:8px;padding:10px;margin-top:12px;">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:700;color:var(--neon-gold);font-size:0.88rem;margin:0;">
        <input type="checkbox" id="linkTableStartCenturyCheck" style="width:18px;height:18px;cursor:pointer;accent-color:var(--neon-gold);">
        <span><i class="fa-solid fa-stopwatch" style="margin-right:4px;"></i> Start Century stopwatch on this linked table immediately</span>
      </label>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitLinkExtraTable(${sessionId})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Link Table</button>
  `);
}

async function submitLinkExtraTable(sessionId) {
  const table_id = document.getElementById('linkExtraTableSelect')?.value;
  const startCentury = document.getElementById('linkTableStartCenturyCheck')?.checked;
  if (!table_id) return toast('Please select a table', 'warning');

  const tid = parseInt(table_id);
  const res = await post(`/sessions/${sessionId}/link-table`, { table_id: tid });
  if (res?.success) {
    if (startCentury) {
      await post(`/sessions/${sessionId}/start-century`, { table_id: tid });
      toast(`Table linked & Century stopwatch started!`, 'success');
    } else {
      toast(res.message || 'Table linked to group session!', 'success');
    }
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error linking table', 'error');
  }
}

// ── UNLINK EXTRA TABLE MODAL ───────────────────────────────
window.openUnlinkTableModal = openUnlinkTableModal;
window.submitUnlinkTable = submitUnlinkTable;

function openUnlinkTableModal(sessionId, customerName, tableIds) {
  let ids = [];
  try {
    ids = typeof tableIds === 'string' ? JSON.parse(tableIds) : tableIds;
  } catch(e) {
    ids = tableIds || [];
  }

  const linked = currentTables.filter(t => ids.includes(t.id));
  if (linked.length === 0) {
    return toast('No table is currently linked to this session.', 'warning');
  }

  const isSingle = linked.length === 1;

  openModal(`<i class="fa-solid fa-link-slash" style="color:var(--neon-red);margin-right:6px;"></i> Unlink Table — ${customerName}`, `
    <div style="background:rgba(248,113,113,0.08);border:1px solid rgba(248,113,113,0.3);border-radius:10px;padding:12px;margin-bottom:14px;font-size:0.88rem;">
      ${isSingle ? `
        Unlinking <strong>${linked[0].table_number}</strong> will free up the table (<strong>FREE</strong>) immediately for new customers.<br>
        <span style="color:var(--neon-green);font-size:0.8rem;display:inline-block;margin-top:4px;">
          ✓ <strong>${customerName}'s</strong> tab will stay open as a Lounge Tab with all accumulated game charges & canteen items until final checkout.
        </span>
      ` : `
        Select which linked table you want to <strong>unlink and free up</strong> for other players.<br>
        <span style="color:var(--text-muted);font-size:0.8rem;">All frames and Century played on this table will remain safely recorded in <strong>${customerName}'s</strong> group tab.</span>
      `}
    </div>

    <div class="form-group mb-4">
      <label>Select Table to Unlink & Free Up *</label>
      <select id="unlinkTableSelect">
        ${linked.map(t => `
          <option value="${t.id}">${t.table_number} (${t.tier === 'premium' ? 'Premium' : 'Standard'})</option>
        `).join('')}
      </select>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-danger" onclick="submitUnlinkTable(${sessionId})" style="background:var(--neon-red);border:none;font-weight:700;color:#fff;">
      <i class="fa-solid fa-link-slash" style="margin-right:4px;"></i> Unlink & Free Up Table
    </button>
  `);
}

async function submitUnlinkTable(sessionId) {
  const table_id = document.getElementById('unlinkTableSelect')?.value;
  if (!table_id) return toast('Please select a table to unlink', 'warning');

  const tid = parseInt(table_id);
  const res = await post(`/sessions/${sessionId}/unlink-table`, { table_id: tid });
  if (res?.success) {
    toast(res.message || 'Table unlinked & freed up!', 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error unlinking table', 'error');
  }
}

// ── FULL SESSION EDITOR FOR STAFF & ADMIN ───────────────────
let _editingSession = null;

window.openEditSessionModal = openEditSessionModal;
window.submitEditSession = submitEditSession;
window.editSessionStepFrame = editSessionStepFrame;
window.editSessionSetFrame = editSessionSetFrame;
window.editSessionStepCentury = editSessionStepCentury;
window.editSessionSetCentury = editSessionSetCentury;
window.editSessionShiftStartTime = editSessionShiftStartTime;
window.editSessionSetStartTime = editSessionSetStartTime;
window.editSessionShiftCenturyStart = editSessionShiftCenturyStart;
window.editSessionSetCenturyStart = editSessionSetCenturyStart;
window.editSessionCanteenQty = editSessionCanteenQty;
window.editSessionAddCanteen = editSessionAddCanteen;
window.editSessionRemoveCanteen = editSessionRemoveCanteen;

function get24hTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function openEditSessionModal(sessionId) {
  let session = activeSessions.find(s => String(s.id) === String(sessionId) || s.id == sessionId);
  if (!session) {
    const res = await get('/sessions/active');
    if (res?.data) activeSessions = res.data;
    session = activeSessions.find(s => String(s.id) === String(sessionId) || s.id == sessionId);
  }
  if (!session) return toast('Session not found', 'error');

  // Deep clone session data for local editing
  _editingSession = {
    id: session.id,
    customer_name: session.customer_name || '',
    player1_name: session.player1_name || session.customer_name || '',
    player2_name: session.player2_name || '',
    match_type: session.match_type || 'solo',
    start_time: session.start_time || new Date().toISOString(),
    table_ids: [...(session.table_ids || (session.table_id ? [session.table_id] : []))],
    per_table_plays: JSON.parse(JSON.stringify(session.per_table_plays || {})),
    canteen_items: JSON.parse(JSON.stringify(session.canteen_items || []))
  };

  renderEditSessionModal();
}

function renderEditSessionModal() {
  if (!_editingSession) return;
  const s = _editingSession;

  const tableList = (s.table_ids && s.table_ids.length > 0)
    ? s.table_ids.map(tid => currentTables.find(t => t.id == tid) || { id: tid, table_number: `Table ${tid}` })
    : [];

  // Also include any tables in per_table_plays that might have been unlinked
  Object.keys(s.per_table_plays).forEach(rawTid => {
    const tid = parseInt(rawTid);
    if (!tableList.some(t => t.id === tid)) {
      const tObj = currentTables.find(t => t.id == tid) || { id: tid, table_number: `Table ${tid}` };
      tableList.push(tObj);
    }
  });

  openModal(`<i class="fa-solid fa-pen-to-square" style="color:var(--neon-gold);margin-right:6px;"></i> Edit Session — ${s.customer_name}`, `
    <div style="display:flex;flex-direction:column;gap:14px;">
      
      <!-- 1. Match Type & Names -->
      <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;">
        <div style="font-size:0.8rem;font-weight:700;color:var(--neon-cyan);margin-bottom:8px;text-transform:uppercase;">
          <i class="fa-solid fa-user" style="margin-right:4px;"></i> Customer & Match Details
        </div>
        <div class="form-row" style="margin-bottom:8px;">
          <div class="form-group" style="flex:1;">
            <label>Match Type</label>
            <select id="editSessionMatchType" onchange="_editingSession.match_type = this.value; renderEditSessionModal();" style="padding:6px 10px;font-size:0.88rem;background:var(--bg-input);border:1px solid var(--border);color:var(--text-primary);border-radius:6px;">
              <option value="solo" ${s.match_type === 'solo' ? 'selected' : ''}>Solo / Group</option>
              <option value="vs" ${s.match_type === 'vs' ? 'selected' : ''}>VS Match</option>
              <option value="canteen_only" ${s.match_type === 'canteen_only' ? 'selected' : ''}>Lounge / Canteen Only</option>
            </select>
          </div>
        </div>

        ${s.match_type === 'vs' ? `
          <div class="form-row">
            <div class="form-group" style="flex:1;">
              <label>Player 1</label>
              <input type="text" id="editSessionP1" value="${s.player1_name || ''}" oninput="_editingSession.player1_name = this.value" placeholder="e.g. Ahmed">
            </div>
            <div class="form-group" style="flex:1;">
              <label>Player 2</label>
              <input type="text" id="editSessionP2" value="${s.player2_name || ''}" oninput="_editingSession.player2_name = this.value" placeholder="e.g. Ali">
            </div>
          </div>
        ` : `
          <div class="form-group">
            <label>Customer / Tab Name</label>
            <input type="text" id="editSessionCustName" value="${s.customer_name || s.player1_name || ''}" oninput="_editingSession.customer_name = this.value; _editingSession.player1_name = this.value;" placeholder="e.g. Bilal & Friends">
          </div>
        `}
      </div>

      <!-- 2. TIME & DELAY MANAGEMENT (SESSION & CENTURY START TIMES) -->
      <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;">
        <div style="font-size:0.8rem;font-weight:700;color:var(--neon-gold);margin-bottom:10px;text-transform:uppercase;display:flex;align-items:center;gap:6px;">
          <i class="fa-solid fa-clock" style="margin-right:4px;"></i> Time & Delay Management
        </div>

        <!-- Session Overall Start Time -->
        <div style="margin-bottom:12px;background:var(--bg-card);padding:10px;border-radius:8px;border:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
            <span style="font-size:0.82rem;font-weight:700;color:var(--text-primary);">
              Session Started: <strong style="color:var(--neon-cyan);">${formatExactTime(s.start_time)}</strong>
              <span style="font-size:0.75rem;color:var(--text-muted);margin-left:4px;">(${getElapsedMinutes(s.start_time)} mins elapsed)</span>
            </span>
          </div>
          
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-size:0.75rem;color:var(--text-secondary);">Backdate Start:</span>
            <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftStartTime(-10)" style="padding:3px 8px;font-size:0.75rem;">-10m</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftStartTime(-15)" style="padding:3px 8px;font-size:0.75rem;">-15m</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftStartTime(-30)" style="padding:3px 8px;font-size:0.75rem;">-30m</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftStartTime(-60)" style="padding:3px 8px;font-size:0.75rem;">-1 Hour</button>
            <input type="time" id="editSessionStartTimeInput" value="${get24hTime(s.start_time)}" onchange="editSessionSetStartTime(this.value)" style="padding:4px 8px;font-size:0.85rem;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);">
          </div>
        </div>

        <!-- Per-Table Running Century Start Times -->
        ${tableList.filter(t => s.per_table_plays[t.id]?.century_is_running).map(t => {
          const tp = s.per_table_plays[t.id];
          return `
            <div style="background:var(--bg-card);padding:10px;border-radius:8px;border:1px solid var(--border);margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                <span style="font-size:0.82rem;font-weight:700;color:var(--neon-gold);">
                  <i class="fa-solid fa-stopwatch" style="margin-right:4px;"></i> Live Century on ${t.table_number}: Started at ${formatExactTime(tp.century_started_at)}
                  <span style="font-size:0.75rem;color:var(--text-muted);">(${getElapsedMinutes(tp.century_started_at)}m elapsed)</span>
                </span>
              </div>
              
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:0.75rem;color:var(--text-secondary);">Backdate Century:</span>
                <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftCenturyStart(${t.id}, -10)" style="padding:3px 8px;font-size:0.75rem;border-color:var(--neon-gold);color:var(--neon-gold);">-10m</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftCenturyStart(${t.id}, -15)" style="padding:3px 8px;font-size:0.75rem;border-color:var(--neon-gold);color:var(--neon-gold);">-15m</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftCenturyStart(${t.id}, -30)" style="padding:3px 8px;font-size:0.75rem;border-color:var(--neon-gold);color:var(--neon-gold);">-30m</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="editSessionShiftCenturyStart(${t.id}, -60)" style="padding:3px 8px;font-size:0.75rem;border-color:var(--neon-gold);color:var(--neon-gold);">-1 Hour</button>
                <input type="time" id="editSessionCenturyTimeInput_${t.id}" value="${get24hTime(tp.century_started_at)}" onchange="editSessionSetCenturyStart(${t.id}, this.value)" style="padding:4px 8px;font-size:0.85rem;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);">
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- 3. Per-Table Frames & Century Adjuster -->
      <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;">
        <div style="font-size:0.8rem;font-weight:700;color:var(--neon-gold);margin-bottom:10px;text-transform:uppercase;">
          <i class="fa-solid fa-gamepad" style="margin-right:4px;"></i> Frames & Century Plays Adjustment
        </div>

        ${tableList.length === 0 ? `
          <div style="font-size:0.82rem;color:var(--text-muted);">No snooker tables currently assigned to this session tab.</div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:12px;">
            ${tableList.map(t => {
              const tp = s.per_table_plays[t.id] || { single_frames: 0, double_frames: 0, century_minutes: 0 };
              return `
                <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <strong style="color:var(--neon-cyan);font-size:0.95rem;">${t.table_number || `Table ${t.id}`}</strong>
                    <span style="font-size:0.75rem;color:var(--text-muted);">${t.tier === 'premium' ? 'Premium' : 'Standard'}</span>
                  </div>

                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;">
                    <!-- Single Frames -->
                    <div style="background:var(--bg-input);padding:6px 8px;border-radius:6px;border:1px solid var(--border);">
                      <div style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:4px;">Single Frames</div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="editSessionStepFrame(${t.id}, 'single', -1)" style="padding:2px 8px;">-</button>
                        <input type="number" min="0" value="${tp.single_frames || 0}" onchange="editSessionSetFrame(${t.id}, 'single', this.value)" style="width:45px;text-align:center;padding:2px 4px;font-size:0.88rem;background:var(--bg-input);border:1px solid var(--border);border-radius:4px;color:var(--neon-cyan);font-weight:700;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="editSessionStepFrame(${t.id}, 'single', 1)" style="padding:2px 8px;">+</button>
                      </div>
                    </div>

                    <!-- Double Frames -->
                    <div style="background:var(--bg-input);padding:6px 8px;border-radius:6px;border:1px solid var(--border);">
                      <div style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:4px;">Double Frames</div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="editSessionStepFrame(${t.id}, 'double', -1)" style="padding:2px 8px;">-</button>
                        <input type="number" min="0" value="${tp.double_frames || 0}" onchange="editSessionSetFrame(${t.id}, 'double', this.value)" style="width:45px;text-align:center;padding:2px 4px;font-size:0.88rem;background:var(--bg-input);border:1px solid var(--border);border-radius:4px;color:var(--neon-green);font-weight:700;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="editSessionStepFrame(${t.id}, 'double', 1)" style="padding:2px 8px;">+</button>
                      </div>
                    </div>

                    <!-- Century Minutes -->
                    <div style="background:var(--bg-input);padding:6px 8px;border-radius:6px;border:1px solid var(--border);">
                      <div style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:4px;"><i class="fa-solid fa-stopwatch" style="margin-right:3px;"></i> Total Century Mins</div>
                      <div style="display:flex;align-items:center;gap:4px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="editSessionStepCentury(${t.id}, -5)" style="padding:2px 6px;font-size:0.75rem;" title="-5 mins">-5m</button>
                        <input type="number" min="0" value="${tp.century_minutes || 0}" onchange="editSessionSetCentury(${t.id}, this.value)" style="width:50px;text-align:center;padding:2px 4px;font-size:0.88rem;background:var(--bg-input);border:1px solid var(--border);border-radius:4px;color:var(--neon-gold);font-weight:700;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="editSessionStepCentury(${t.id}, 5)" style="padding:2px 6px;font-size:0.75rem;" title="+5 mins">+5m</button>
                      </div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- 4. Canteen Items Editor -->
      <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;">
        <div style="font-size:0.8rem;font-weight:700;color:var(--neon-green);margin-bottom:10px;text-transform:uppercase;">
          <i class="fa-solid fa-mug-hot" style="margin-right:4px;"></i> Canteen Items on Tab
        </div>

        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">
          ${s.canteen_items.length === 0 ? `
            <div style="font-size:0.82rem;color:var(--text-muted);">No canteen items currently added to this tab.</div>
          ` : s.canteen_items.map((item, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:6px 10px;">
              <div>
                <strong style="color:var(--text-primary);font-size:0.88rem;">${item.name}</strong>
                <span style="font-size:0.75rem;color:var(--text-muted);margin-left:6px;">@ Rs.${item.unit_price} = <strong style="color:var(--neon-gold)">Rs.${(item.quantity || 1) * item.unit_price}</strong></span>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="btn btn-outline btn-sm" onclick="editSessionCanteenQty(${idx}, -1)" style="padding:2px 8px;">-</button>
                <span style="font-weight:800;color:var(--neon-green);min-width:20px;text-align:center;">${item.quantity}</span>
                <button type="button" class="btn btn-outline btn-sm" onclick="editSessionCanteenQty(${idx}, 1)" style="padding:2px 8px;">+</button>
                <button type="button" class="btn btn-ghost btn-sm" onclick="editSessionRemoveCanteen(${idx})" style="color:var(--neon-red);padding:2px 6px;" title="Remove Item"><i class="fa-solid fa-trash-can"></i></button>
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Add Canteen Product Selector -->
        <div style="display:flex;gap:8px;align-items:center;border-top:1px dashed var(--border);padding-top:10px;">
          <select id="editSessionAddCanteenSelect" style="flex:2;padding:6px 8px;font-size:0.82rem;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);">
            <option value="">-- Add another product --</option>
            ${currentCanteenItems.map(ci => `
              <option value="${ci.id}">${ci.name} — Rs.${ci.sell_price} (Stock: ${ci.stock_quantity})</option>
            `).join('')}
          </select>
          <input type="number" id="editSessionAddCanteenQty" value="1" min="1" style="width:50px;padding:6px;text-align:center;font-size:0.82rem;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);">
          <button type="button" class="btn btn-success btn-sm" onclick="editSessionAddCanteen()" style="padding:6px 12px;font-size:0.82rem;">
            + Add
          </button>
        </div>
      </div>

    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitEditSession(${s.id})" style="font-weight:800;padding:8px 20px;">
      <i class="fa-solid fa-floppy-disk" style="margin-right:4px;"></i> Save Changes
    </button>
  `);
}

function editSessionShiftStartTime(deltaMinutes) {
  if (!_editingSession) return;
  const current = new Date(_editingSession.start_time || new Date());
  current.setMinutes(current.getMinutes() + deltaMinutes);
  _editingSession.start_time = current.toISOString();
  renderEditSessionModal();
}

function editSessionSetStartTime(timeStr) {
  if (!_editingSession || !timeStr) return;
  const [hours, minutes] = timeStr.split(':').map(Number);
  const current = new Date(_editingSession.start_time || new Date());
  current.setHours(hours, minutes, 0, 0);
  _editingSession.start_time = current.toISOString();
  renderEditSessionModal();
}

function editSessionShiftCenturyStart(tableId, deltaMinutes) {
  if (!_editingSession || !_editingSession.per_table_plays || !_editingSession.per_table_plays[tableId]) return;
  const tp = _editingSession.per_table_plays[tableId];
  const current = new Date(tp.century_started_at || new Date());
  current.setMinutes(current.getMinutes() + deltaMinutes);
  tp.century_started_at = current.toISOString();
  renderEditSessionModal();
}

function editSessionSetCenturyStart(tableId, timeStr) {
  if (!_editingSession || !_editingSession.per_table_plays || !_editingSession.per_table_plays[tableId] || !timeStr) return;
  const [hours, minutes] = timeStr.split(':').map(Number);
  const tp = _editingSession.per_table_plays[tableId];
  const current = new Date(tp.century_started_at || new Date());
  current.setHours(hours, minutes, 0, 0);
  tp.century_started_at = current.toISOString();
  renderEditSessionModal();
}

function editSessionStepFrame(tableId, type, delta) {
  if (!_editingSession || !_editingSession.per_table_plays) return;
  if (!_editingSession.per_table_plays[tableId]) _editingSession.per_table_plays[tableId] = { single_frames: 0, double_frames: 0, century_minutes: 0 };
  const field = type === 'double' ? 'double_frames' : 'single_frames';
  _editingSession.per_table_plays[tableId][field] = Math.max(0, (_editingSession.per_table_plays[tableId][field] || 0) + delta);
  renderEditSessionModal();
}

function editSessionSetFrame(tableId, type, val) {
  if (!_editingSession || !_editingSession.per_table_plays) return;
  if (!_editingSession.per_table_plays[tableId]) _editingSession.per_table_plays[tableId] = { single_frames: 0, double_frames: 0, century_minutes: 0 };
  const field = type === 'double' ? 'double_frames' : 'single_frames';
  _editingSession.per_table_plays[tableId][field] = Math.max(0, parseInt(val) || 0);
  renderEditSessionModal();
}

function editSessionStepCentury(tableId, deltaMins) {
  if (!_editingSession || !_editingSession.per_table_plays) return;
  if (!_editingSession.per_table_plays[tableId]) _editingSession.per_table_plays[tableId] = { single_frames: 0, double_frames: 0, century_minutes: 0 };
  _editingSession.per_table_plays[tableId].century_minutes = Math.max(0, (_editingSession.per_table_plays[tableId].century_minutes || 0) + deltaMins);
  renderEditSessionModal();
}

function editSessionSetCentury(tableId, val) {
  if (!_editingSession || !_editingSession.per_table_plays) return;
  if (!_editingSession.per_table_plays[tableId]) _editingSession.per_table_plays[tableId] = { single_frames: 0, double_frames: 0, century_minutes: 0 };
  _editingSession.per_table_plays[tableId].century_minutes = Math.max(0, parseInt(val) || 0);
  renderEditSessionModal();
}

function editSessionCanteenQty(index, delta) {
  if (!_editingSession || !_editingSession.canteen_items || !_editingSession.canteen_items[index]) return;
  const newQty = (_editingSession.canteen_items[index].quantity || 0) + delta;
  if (newQty <= 0) {
    _editingSession.canteen_items.splice(index, 1);
  } else {
    _editingSession.canteen_items[index].quantity = newQty;
    _editingSession.canteen_items[index].total = newQty * _editingSession.canteen_items[index].unit_price;
  }
  renderEditSessionModal();
}

function editSessionRemoveCanteen(index) {
  if (!_editingSession || !_editingSession.canteen_items) return;
  _editingSession.canteen_items.splice(index, 1);
  renderEditSessionModal();
}

function editSessionAddCanteen() {
  const select = document.getElementById('editSessionAddCanteenSelect');
  const qtyInput = document.getElementById('editSessionAddCanteenQty');
  if (!select || !select.value) return toast('Select a canteen item to add', 'warning');

  const itemId = parseInt(select.value);
  const qty = parseInt(qtyInput?.value) || 1;
  const item = currentCanteenItems.find(i => i.id === itemId);
  if (!item) return;

  const existing = _editingSession.canteen_items.find(i => i.id === itemId);
  if (existing) {
    existing.quantity += qty;
    existing.total = existing.quantity * item.sell_price;
  } else {
    _editingSession.canteen_items.push({
      id: item.id,
      name: item.name,
      unit_price: item.sell_price,
      quantity: qty,
      total: qty * item.sell_price
    });
  }
  renderEditSessionModal();
}

async function submitEditSession(sessionId) {
  if (!_editingSession) return;
  const s = _editingSession;

  let customerName = s.customer_name;
  if (s.match_type === 'vs') {
    const p1 = document.getElementById('editSessionP1')?.value || s.player1_name || '';
    const p2 = document.getElementById('editSessionP2')?.value || s.player2_name || '';
    s.player1_name = p1;
    s.player2_name = p2;
    customerName = `${p1} vs ${p2}`;
  } else {
    customerName = document.getElementById('editSessionCustName')?.value || s.customer_name || s.player1_name || '';
    s.player1_name = customerName;
  }

  const payload = {
    customer_name: customerName,
    player1_name: s.player1_name,
    player2_name: s.player2_name,
    match_type: s.match_type,
    start_time: s.start_time,
    per_table_plays: s.per_table_plays,
    canteen_items: s.canteen_items
  };

  const res = await put(`/sessions/${sessionId}/edit`, payload);
  if (res?.success) {
    toast(res.message || 'Session updated successfully!', 'success');
    closeModal();
    _editingSession = null;
    renderTables();
  } else {
    toast(res?.message || 'Error updating session', 'error');
  }
}

// ── ADD CANTEEN TO LIVE SESSION MODAL ──────────────────────
function openAddCanteenToSessionModal(sessionId, customerName) {
  openModal(`<i class="fa-solid fa-mug-hot" style="color:var(--neon-green);margin-right:6px;"></i> Add Drinks / Cigarettes — ${customerName}`, `
    <div class="form-row">
      <div class="form-group" style="flex:2;">
        <label>Select Canteen Item *</label>
        <select id="sessionCanteenItemSelect">
          <option value="">-- Choose Cigarette / Cold Drink --</option>
          <optgroup label="Cigarettes">
            ${currentCanteenItems.filter(i => i.category === 'cigarettes').map(i => `
              <option value="${i.id}">${i.name} — Rs.${i.sell_price} (Stock: ${i.stock_quantity})</option>
            `).join('')}
          </optgroup>
          <optgroup label="Cold Drinks & Water">
            ${currentCanteenItems.filter(i => i.category === 'cold_drinks').map(i => `
              <option value="${i.id}">${i.name} — Rs.${i.sell_price} (Stock: ${i.stock_quantity})</option>
            `).join('')}
          </optgroup>
        </select>
      </div>

      <div class="form-group" style="flex:1;">
        <label>Quantity</label>
        <input type="number" id="sessionCanteenQty" value="1" min="1" style="text-align:center;">
      </div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitAddCanteenToSession(${sessionId})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Add to Tab</button>
  `);
}

async function submitAddCanteenToSession(sessionId) {
  const item_id = document.getElementById('sessionCanteenItemSelect')?.value;
  const quantity = document.getElementById('sessionCanteenQty')?.value;

  if (!item_id) return toast('Please select an item', 'warning');

  const res = await post(`/sessions/${sessionId}/add-canteen`, {
    item_id: parseInt(item_id),
    quantity: parseInt(quantity) || 1
  });

  if (res?.success) {
    toast('Added to session tab & stock deducted!', 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error adding canteen item', 'error');
  }
}

// ── CHECKOUT ACTIVE SESSION MODAL ──────────────────────────
async function openCheckoutSessionModal(sessionId) {
  selectedPaymentProofBase64 = null;
  let session = activeSessions.find(s => String(s.id) === String(sessionId) || s.id == sessionId);
  if (!session) {
    const res = await get('/sessions/active');
    if (res?.data) activeSessions = res.data;
    session = activeSessions.find(s => String(s.id) === String(sessionId) || s.id == sessionId);
  }
  if (!session) return toast('Live session not found or already checked out', 'error');

  const profilesRes = await get('/credit/profiles');
  const creditProfiles = profilesRes?.data || [];

  openModal(`<i class="fa-solid fa-receipt" style="color:var(--neon-cyan);margin-right:6px;"></i> Group Checkout & Settle Bill — ${session.customer_name}`, `
    <!-- Summary Receipt Card -->
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:16px;margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <strong style="color:var(--neon-cyan);font-size:1.1rem;display:flex;align-items:center;gap:6px;">
          <i class="fa-solid ${session.match_type === 'vs' ? 'fa-crosshairs' : 'fa-users'}"></i>
          ${session.customer_name}
        </strong>
        <span class="badge badge-info"><i class="fa-solid fa-clock" style="margin-right:4px;"></i> ${getElapsedMinutes(session.start_time)} mins played</span>
      </div>

      <table style="width:100%;font-size:0.88rem;border-collapse:collapse;margin-bottom:12px;">
        <tbody>
          <!-- Plays per Linked Table -->
          ${Object.values(session.per_table_plays || {}).map(tp => `
            ${(tp.single_frames > 0 || tp.double_frames > 0 || tp.century_minutes > 0) ? `
              <tr style="border-bottom:1px solid var(--border);">
                <td style="padding:6px 0;">
                  <strong style="color:var(--text-primary);">${tp.table_number}:</strong>
                  ${tp.single_frames > 0 ? `<span style="color:var(--text-secondary);margin-left:4px;">${tp.single_frames}x Single (@ Rs.${tp.single_rate})</span>` : ''}
                  ${tp.double_frames > 0 ? `<span style="color:var(--text-secondary);margin-left:4px;">${tp.double_frames}x Double (@ Rs.${tp.double_rate})</span>` : ''}
                  ${tp.century_minutes > 0 ? `
                    <div style="color:var(--neon-gold);font-size:0.82rem;margin-top:2px;">
                      <i class="fa-solid fa-stopwatch" style="margin-right:3px;"></i> Century: ${tp.century_minutes}m (@ Rs.${tp.century_rate}/m)
                      ${(tp.century_intervals && tp.century_intervals.length > 0) ? `
                        <span style="color:var(--text-muted);margin-left:4px;">
                          (${tp.century_intervals.map(iv => `${formatTime12h(iv.start_time)} to ${formatTime12h(iv.end_time)}`).join(', ')})
                        </span>
                      ` : (tp.century_started_at ? `<span style="color:var(--text-muted);margin-left:4px;">(Started at ${formatTime12h(tp.century_started_at)})</span>` : '')}
                    </div>
                  ` : ''}
                </td>
                <td style="text-align:right;font-weight:700;color:var(--neon-cyan);vertical-align:top;padding-top:6px;">Rs. ${tp.subtotal}</td>
              </tr>
            ` : ''}
          `).join('') || ''}

          <!-- Canteen Items -->
          ${session.canteen_items && session.canteen_items.map(c => `
            <tr style="border-bottom:1px solid var(--border);">
              <td style="padding:6px 0;color:var(--text-secondary);">
                <i class="fa-solid fa-mug-hot" style="color:var(--neon-green);margin-right:6px;"></i> ${c.quantity}x ${c.name} (Rs.${c.unit_price} each)
              </td>
              <td style="text-align:right;font-weight:700;color:var(--neon-green);">Rs. ${c.total}</td>
            </tr>
          `).join('') || ''}
        </tbody>
      </table>

      <!-- ── EDIT BILL & DISCOUNT SECTION (Staff Empowerment) ──── -->
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:12px;">
        <div style="font-size:0.82rem;font-weight:800;color:var(--neon-gold);margin-bottom:8px;display:flex;align-items:center;gap:6px;">
          <i class="fa-solid fa-pen-to-square"></i> Staff Bill Customization & Discount
        </div>
        <div class="form-row" style="margin-bottom:8px;">
          <div class="form-group" style="margin:0;">
            <label style="font-size:0.78rem;">Discount / Waiver (Rs.)</label>
            <input type="number" id="chkDiscount" value="0" min="0" placeholder="0" oninput="updateCheckoutCalculations(${session.grand_total})" style="padding:8px 10px;font-size:0.88rem;background:var(--bg-input);border:1px solid var(--border);">
          </div>
          <div class="form-group" style="margin:0;">
            <label style="font-size:0.78rem;">Discount Reason / Staff Note</label>
            <input type="text" id="chkDiscountReason" placeholder="e.g. Regular Player / Deal" style="padding:8px 10px;font-size:0.88rem;background:var(--bg-input);border:1px solid var(--border);">
          </div>
        </div>
        <div class="form-group" style="margin:0;">
          <label style="font-size:0.78rem;">Final Settled Bill Amount (Rs.) *</label>
          <input type="number" id="chkGrandTotal" value="${session.grand_total}" min="0" oninput="updateCheckoutCalculationsManual(${session.grand_total})" style="padding:8px 10px;font-size:1.05rem;font-weight:900;color:var(--neon-gold);background:var(--bg-input);border:1px solid var(--border);">
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:10px;">
        <span style="font-weight:800;font-size:1rem;color:var(--text-secondary);">FINAL PAYABLE TOTAL:</span>
        <strong id="chkDisplayGrandTotal" style="color:var(--neon-gold);font-size:1.6rem;font-weight:900;">Rs. ${session.grand_total}</strong>
      </div>
    </div>

    <!-- Payment Switcher -->
    <label style="font-weight:700;font-size:0.84rem;margin-bottom:8px;display:block;">Payment Method</label>
    <div class="payment-methods-tabs" style="display:flex;gap:8px;margin-bottom:14px;">
      <div class="pm-tab active" id="chkPmCash" onclick="selectCheckoutPm('cash')"><i class="fa-solid fa-money-bill-wave" style="margin-right:4px;"></i> Cash</div>
      <div class="pm-tab" id="chkPmOnline" onclick="selectCheckoutPm('online')"><i class="fa-solid fa-mobile-screen" style="margin-right:4px;"></i> Online</div>
      <div class="pm-tab udhaar" id="chkPmUdhaar" onclick="selectCheckoutPm('udhaar')"><i class="fa-solid fa-book-bookmark" style="margin-right:4px;"></i> Full Udhaar</div>
      <div class="pm-tab" id="chkPmPartial" onclick="selectCheckoutPm('partial')"><i class="fa-solid fa-scale-balanced" style="margin-right:4px;"></i> Partial Split</div>
    </div>

    <!-- Partial Split -->
    <div id="chkPartialBox" class="hidden" style="background:var(--bg-input);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;">
      <div class="form-row">
        <div class="form-group" style="margin:0;">
          <label>Paid Cash Now (Rs.)</label>
          <input type="number" id="chkSplitPaid" value="${Math.floor(session.grand_total * 0.7)}" min="0" oninput="calcCheckoutSplit()">
        </div>
        <div class="form-group" style="margin:0;">
          <label>Remaining Udhaar (Rs.)</label>
          <input type="number" id="chkSplitUdhaar" value="${session.grand_total - Math.floor(session.grand_total * 0.7)}" readonly style="color:var(--neon-red);font-weight:800;background:var(--bg-input);">
        </div>
      </div>
    </div>

    <!-- Online Proof Upload -->
    <div id="chkOnlineProofBox" class="hidden">
      <label>Upload Screenshot Receipt</label>
      <div class="screenshot-upload-box" onclick="document.getElementById('chkProofFileInput').click()">
        <input type="file" id="chkProofFileInput" accept="image/*" class="hidden" onchange="handleCheckoutProofSelect(event)">
        <div id="chkProofPh"><i class="fa-solid fa-camera" style="font-size:1.8rem;color:var(--neon-cyan);"></i><p style="font-size:0.85rem;color:var(--neon-cyan);margin-top:4px;">Upload screenshot receipt</p></div>
        <img id="chkProofPreview" class="screenshot-preview-thumb hidden" src="">
      </div>
    </div>

    <!-- Udhaar Profile Select -->
    <div id="chkUdhaarBox" class="hidden">
      <div class="form-group">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <label style="margin:0;">Select Customer Profile to charge Udhaar *</label>
          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--neon-green);padding:2px 8px;font-size:0.8rem;border:1px solid var(--border);" onclick="toggleQuickCustomerForm('chkCreditProfileId')">
            <i class="fa-solid fa-user-plus" style="margin-right:4px;"></i> Quick New Customer
          </button>
        </div>

        <div id="quickCustomerBox" class="hidden" style="background:var(--bg-input);border:1px dashed var(--border);border-radius:10px;padding:12px;margin-bottom:12px;">
          <div style="font-size:0.85rem;font-weight:700;color:var(--neon-green);margin-bottom:8px;"><i class="fa-solid fa-user-plus" style="margin-right:4px;"></i> Create & Link New Customer Profile</div>
          <div class="form-row" style="margin-bottom:8px;">
            <input type="text" id="quickCustName" placeholder="Customer Name *" style="padding:6px 10px;font-size:0.85rem;">
            <input type="tel" id="quickCustPhone" placeholder="Phone Number *" style="padding:6px 10px;font-size:0.85rem;">
          </div>
          <div class="form-row" style="align-items:center;">
            <input type="date" id="quickCustDueDate" style="padding:6px 10px;font-size:0.85rem;" title="Payment Due Date">
            <button type="button" class="btn btn-success btn-sm" onclick="submitQuickCustomer('chkCreditProfileId')" style="white-space:nowrap;padding:7px 14px;">
              <i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Customer Profile
            </button>
          </div>
        </div>

        <select id="chkCreditProfileId">
          <option value="">-- Choose Credit Customer --</option>
          ${creditProfiles.map(p => `
            <option value="${p.id}">${p.full_name} (${p.phone}) — Balance: Rs.${p.remaining_balance}</option>
          `).join('')}
        </select>
      </div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-danger btn-sm" onclick="cancelActiveSession(${sessionId})">Cancel Session</button>
    <button class="btn btn-primary btn-lg" onclick="submitCheckoutSession(${sessionId})">
      <i class="fa-solid fa-check" style="margin-right:6px;"></i> Complete Group Checkout
    </button>
  `);
}

let checkoutSelectedPm = 'cash';
function selectCheckoutPm(mode) {
  checkoutSelectedPm = mode;
  document.getElementById('chkPmCash')?.classList.toggle('active', mode === 'cash');
  document.getElementById('chkPmOnline')?.classList.toggle('active', mode === 'online');
  document.getElementById('chkPmUdhaar')?.classList.toggle('active', mode === 'udhaar');
  document.getElementById('chkPmPartial')?.classList.toggle('active', mode === 'partial');

  document.getElementById('chkOnlineProofBox')?.classList.toggle('hidden', mode !== 'online');
  document.getElementById('chkUdhaarBox')?.classList.toggle('hidden', mode !== 'udhaar' && mode !== 'partial');
  document.getElementById('chkPartialBox')?.classList.toggle('hidden', mode !== 'partial');
}

function updateCheckoutCalculations(baseGrandTotal) {
  const discount = parseFloat(document.getElementById('chkDiscount')?.value || 0);
  const finalTotal = Math.max(0, baseGrandTotal - discount);
  const gtInput = document.getElementById('chkGrandTotal');
  const gtDisplay = document.getElementById('chkDisplayGrandTotal');
  if (gtInput) gtInput.value = finalTotal;
  if (gtDisplay) gtDisplay.textContent = `Rs. ${finalTotal}`;
  calcCheckoutSplit();
}

function updateCheckoutCalculationsManual(baseGrandTotal) {
  const customTotal = parseFloat(document.getElementById('chkGrandTotal')?.value || 0);
  const gtDisplay = document.getElementById('chkDisplayGrandTotal');
  if (gtDisplay) gtDisplay.textContent = `Rs. ${customTotal}`;
  const discInput = document.getElementById('chkDiscount');
  if (discInput && baseGrandTotal > customTotal) {
    discInput.value = baseGrandTotal - customTotal;
  }
  calcCheckoutSplit();
}

function calcCheckoutSplit() {
  const total = parseFloat(document.getElementById('chkGrandTotal')?.value || 0);
  const paid = parseFloat(document.getElementById('chkSplitPaid')?.value || 0);
  const remaining = Math.max(0, total - paid);
  const remEl = document.getElementById('chkSplitUdhaar');
  if (remEl) remEl.value = remaining;
}

async function handleCheckoutProofSelect(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    selectedPaymentProofBase64 = await fileToBase64(file);
    const imgEl = document.getElementById('chkProofPreview');
    const phEl = document.getElementById('chkProofPh');
    if (imgEl && phEl) {
      imgEl.src = selectedPaymentProofBase64;
      imgEl.classList.remove('hidden');
      phEl.classList.add('hidden');
    }
  } catch (err) {
    toast('Error reading screenshot', 'error');
  }
}

async function submitCheckoutSession(sessionId) {
  const credit_profile_id = document.getElementById('chkCreditProfileId')?.value;
  const custom_grand_total = parseFloat(document.getElementById('chkGrandTotal')?.value || 0);
  const discount_amount = parseFloat(document.getElementById('chkDiscount')?.value || 0);
  const discount_reason = document.getElementById('chkDiscountReason')?.value || '';

  let paid_amount = custom_grand_total;
  let udhaar_amount = 0;

  if (checkoutSelectedPm === 'udhaar') {
    if (!credit_profile_id) return toast('Please select an Udhaar customer', 'warning');
    paid_amount = 0;
    udhaar_amount = custom_grand_total;
  } else if (checkoutSelectedPm === 'partial') {
    paid_amount = parseFloat(document.getElementById('chkSplitPaid')?.value || 0);
    udhaar_amount = parseFloat(document.getElementById('chkSplitUdhaar')?.value || 0);
    if (!credit_profile_id) return toast('Please select an Udhaar customer for the remaining balance', 'warning');
  }

  const res = await post(`/sessions/${sessionId}/checkout`, {
    payment_method: checkoutSelectedPm,
    custom_grand_total,
    discount_amount,
    discount_reason,
    paid_amount,
    udhaar_amount,
    payment_proof_image: selectedPaymentProofBase64,
    credit_profile_id: credit_profile_id || null
  });

  if (res?.success) {
    toast(res.message || 'Session checkout complete!', 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error completing checkout', 'error');
  }
}

// ── EDIT PAST BILL ENTRY MODAL (Comprehensive Multi-Table, Frames, Century & Udhaar Editor) ──
window.openEditTableEntryModal = openEditTableEntryModal;
window.submitEditTableEntry = submitEditTableEntry;
window.changeEditTableFrames = changeEditTableFrames;
window.changeEditCenturyMinutes = changeEditCenturyMinutes;
window.setEditTableCustomMins = setEditTableCustomMins;
window.addTableToEditBill = addTableToEditBill;
window.removeTableFromEditBill = removeTableFromEditBill;
window.renderEditTablesList = renderEditTablesList;
window.renderEditCanteenList = renderEditCanteenList;
window.changeEditCanteenQty = changeEditCanteenQty;
window.removeEditCanteenItem = removeEditCanteenItem;
window.addCanteenItemToEditBill = addCanteenItemToEditBill;
window.recalcEditModalTotals = recalcEditModalTotals;
window.setEditPm = setEditPm;
window.calcEditSplit = calcEditSplit;
window.handleEditProofUpload = handleEditProofUpload;

let currentEditingEntry = null;
let currentEditingTables = [];
let currentEditingCanteen = [];
let editSelectedPm = 'cash';
let editSelectedProofBase64 = null;
let availableCreditProfiles = [];
let availableCanteenItems = [];

async function openEditTableEntryModal(entryId) {
  const entry = recentTableEntries.find(e => e.id === entryId);
  if (!entry) return toast('Entry not found', 'error');

  currentEditingEntry = entry;
  editSelectedPm = entry.payment_method || 'cash';
  editSelectedProofBase64 = entry.payment_proof_image || null;

  // 1. Fetch live customer profiles & canteen inventory
  try {
    const [profilesRes, itemsRes] = await Promise.all([
      get('/credit/profiles'),
      get('/canteen/items')
    ]);
    availableCreditProfiles = profilesRes?.data || [];
    availableCanteenItems = itemsRes?.data || [];
  } catch (err) {
    console.error('Error fetching auxiliary data for edit modal:', err);
  }

  // 2. Parse session breakdown JSON
  let parsed = null;
  try { if (entry.session_items_json) parsed = JSON.parse(entry.session_items_json); } catch(e){}

  // Normalize Tables & Frames Breakdown
  currentEditingTables = [];
  if (parsed && parsed.tables && parsed.tables.length > 0) {
    currentEditingTables = parsed.tables.map(t => ({
      table_id: t.table_id || entry.table_id || 1,
      table_number: t.table_number || `Table ${t.table_id || 1}`,
      single_frames: parseInt(t.single_frames) || 0,
      single_rate: parseFloat(t.single_rate) || 100,
      double_frames: parseInt(t.double_frames) || 0,
      double_rate: parseFloat(t.double_rate) || 200,
      century_minutes: parseInt(t.century_minutes) || 0,
      century_rate: parseFloat(t.century_rate) || 10
    }));
  } else {
    const tableId = entry.table_id || 1;
    const matchedTable = (currentTables || []).find(ct => ct.id == tableId) || {
      table_number: entry.table_number || 'Table 1',
      single_frame_rate: 100,
      double_frame_rate: 200,
      century_rate_per_min: 10
    };
    currentEditingTables = [{
      table_id: tableId,
      table_number: matchedTable.table_number || 'Table 1',
      single_frames: parseInt(entry.single_frames_count) || (entry.entry_type === 'single_frame' ? 1 : 0),
      single_rate: matchedTable.single_frame_rate || 100,
      double_frames: parseInt(entry.double_frames_count) || (entry.entry_type === 'double_frame' ? 1 : 0),
      double_rate: matchedTable.double_frame_rate || 200,
      century_minutes: parseInt(entry.century_minutes) || (entry.entry_type === 'century' ? (entry.century_minutes || 0) : 0),
      century_rate: matchedTable.century_rate_per_min || 10
    }];
  }

  // Normalize Canteen Items
  currentEditingCanteen = [];
  if (parsed && parsed.canteen_items && parsed.canteen_items.length > 0) {
    currentEditingCanteen = parsed.canteen_items.map(ci => ({
      id: ci.id || ci.item_id,
      item_id: ci.id || ci.item_id,
      name: ci.name,
      quantity: parseInt(ci.quantity) || 1,
      unit_price: parseFloat(ci.unit_price || ci.price || 0)
    }));
  }

  const discountAmount = parsed?.discount_amount || 0;
  const discountReason = parsed?.discount_reason || '';

  openModal(`<i class="fa-solid fa-pen-to-square" style="color:var(--primary);margin-right:6px;"></i> Edit Complete Bill #${entryId}`, `
    <div style="display:flex;flex-direction:column;gap:14px;">
      
      <!-- Top Meta: Customer, Match Type, Shift -->
      <div style="background:var(--bg-input);padding:14px;border-radius:var(--radius);border:1px solid var(--border);display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;">
        <div>
          <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Customer / Player 1 Name *</label>
          <input type="text" id="editEntryCustName" value="${entry.customer_name || ''}" placeholder="Customer name" style="font-weight:700;">
        </div>
        <div>
          <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Player 2 (Opponent / Optional)</label>
          <input type="text" id="editEntryPlayer2" value="${entry.player2_name || (parsed?.player2_name) || ''}" placeholder="Player 2 name">
        </div>
        <div>
          <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Shift</label>
          <select id="editEntryShift">
            <option value="day" ${entry.shift === 'day' ? 'selected' : ''}>Day Shift (Zahid)</option>
            <option value="night" ${entry.shift === 'night' ? 'selected' : ''}>Night Shift (Hussnain)</option>
          </select>
        </div>
      </div>

      <!-- Snooker Tables & Frames Breakdown Editor -->
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;">
        <div style="padding:10px 14px;background:var(--bg-secondary);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:0.88rem;color:var(--primary);"><i class="fa-solid fa-gamepad" style="margin-right:6px;"></i> Snooker Tables, Frames & Century Play</strong>
          <span id="editTablesSubtotalDisplay" style="font-size:0.92rem;font-weight:900;color:var(--primary);">Rs. 0</span>
        </div>
        <div id="editTablesListContainer" style="padding:12px;display:flex;flex-direction:column;gap:12px;">
          <!-- Dynamically rendered per-table controls -->
        </div>
        <div style="padding:8px 12px;background:var(--bg-input);border-top:1px solid var(--border);display:flex;gap:8px;align-items:center;">
          <select id="editAddTableSelect" style="flex:1;font-size:0.85rem;">
            <option value="">-- Add Another Table to this Bill --</option>
            ${(currentTables || []).map(t => `<option value="${t.id}" data-name="${t.table_number}" data-single="${t.single_frame_rate}" data-double="${t.double_frame_rate}" data-century="${t.century_rate_per_min}">${t.table_number} (${t.tier} · Rs.${t.single_frame_rate}/frame)</option>`).join('')}
          </select>
          <button type="button" class="btn btn-ghost btn-sm" onclick="addTableToEditBill()" style="color:var(--primary);font-weight:700;">
            <i class="fa-solid fa-plus"></i> Add Table
          </button>
        </div>
      </div>

      <!-- Canteen Items Editor -->
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;">
        <div style="padding:10px 14px;background:var(--bg-secondary);border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:0.88rem;color:var(--primary);"><i class="fa-solid fa-mug-hot" style="margin-right:6px;"></i> Canteen Items on Bill</strong>
          <span id="editCanteenSubtotalDisplay" style="font-size:0.92rem;font-weight:900;color:var(--primary);">Rs. 0</span>
        </div>
        <div style="padding:12px;">
          <div id="editCanteenListContainer" style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px;">
            <!-- Dynamically rendered canteen items -->
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <select id="editAddCanteenItemSelect" style="flex:1;font-size:0.85rem;">
              <option value="">-- Add Canteen Item to this Bill --</option>
              ${availableCanteenItems.map(ci => `<option value="${ci.id}" data-name="${ci.name}" data-price="${ci.sell_price}">${ci.name} (Rs.${ci.sell_price})</option>`).join('')}
            </select>
            <button type="button" class="btn btn-ghost btn-sm" onclick="addCanteenItemToEditBill()" style="color:var(--primary);font-weight:700;">
              <i class="fa-solid fa-plus"></i> Add Item
            </button>
          </div>
        </div>
      </div>

      <!-- Discount & Grand Total Recalculation -->
      <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius);padding:14px;">
        <div style="display:grid;grid-template-columns:1fr 1.5fr;gap:12px;margin-bottom:12px;">
          <div>
            <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Discount Amount (Rs.)</label>
            <input type="number" id="editDiscountAmount" value="${discountAmount}" min="0" oninput="recalcEditModalTotals()" placeholder="0" style="font-weight:800;">
          </div>
          <div>
            <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Discount Reason (Optional)</label>
            <input type="text" id="editDiscountReason" value="${discountReason}" placeholder="e.g. Courtesy concession">
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:1px dashed var(--border);">
          <span style="font-size:0.92rem;font-weight:800;color:var(--text-secondary);">Recalculated Bill Grand Total:</span>
          <strong id="editGrandTotalDisplay" style="font-size:1.5rem;font-weight:900;color:var(--primary);">Rs. ${entry.amount}</strong>
        </div>
      </div>

      <!-- Payment Method & Udhaar Customer Selection -->
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);padding:14px;">
        <label style="font-size:0.85rem;font-weight:800;color:var(--text-primary);display:block;margin-bottom:10px;">
          <i class="fa-solid fa-wallet" style="color:var(--primary);margin-right:6px;"></i> Payment Method & Udhaar Customer Selection
        </label>
        
        <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:8px;margin-bottom:12px;">
          <button type="button" class="btn ${editSelectedPm === 'cash' ? 'btn-primary' : 'btn-outline'}" id="editPmCash" onclick="setEditPm('cash')">
            <i class="fa-solid fa-money-bill-wave"></i> Cash
          </button>
          <button type="button" class="btn ${editSelectedPm === 'online' ? 'btn-primary' : 'btn-outline'}" id="editPmOnline" onclick="setEditPm('online')">
            <i class="fa-solid fa-mobile-screen"></i> Online
          </button>
          <button type="button" class="btn ${editSelectedPm === 'udhaar' ? 'btn-danger' : 'btn-outline'}" id="editPmUdhaar" onclick="setEditPm('udhaar')">
            <i class="fa-solid fa-book-bookmark"></i> Udhaar
          </button>
          <button type="button" class="btn ${editSelectedPm === 'partial' ? 'btn-warning' : 'btn-outline'}" id="editPmPartial" onclick="setEditPm('partial')">
            <i class="fa-solid fa-scale-balanced"></i> Partial
          </button>
        </div>

        <!-- Online Screenshot Box -->
        <div id="editOnlineBox" class="${editSelectedPm === 'online' ? '' : 'hidden'}" style="margin-top:10px;padding:12px;background:var(--bg-input);border-radius:var(--radius);border:1px solid var(--border);">
          <label style="font-size:0.78rem;font-weight:700;display:block;margin-bottom:6px;">
            <i class="fa-solid fa-image" style="color:var(--primary);"></i> Online Payment Screenshot / Receipt Proof
          </label>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
            <input type="file" id="editProofFileInput" accept="image/*" onchange="handleEditProofUpload(event)" style="font-size:0.82rem;">
            ${editSelectedProofBase64 ? `
              <button type="button" class="btn btn-ghost btn-sm" onclick="openLightbox('${editSelectedProofBase64}', 'Current Attached Receipt')">
                <i class="fa-solid fa-eye"></i> View Current Proof
              </button>
            ` : ''}
          </div>
          <div id="editProofPreviewContainer" style="margin-top:8px;${editSelectedProofBase64 ? '' : 'display:none;'}">
            <img id="editProofPreviewImg" src="${editSelectedProofBase64 || ''}" style="max-height:100px;border-radius:6px;border:1px solid var(--border);">
          </div>
        </div>

        <!-- Udhaar / Partial Customer Selector Box -->
        <div id="editUdhaarBox" class="${(editSelectedPm === 'udhaar' || editSelectedPm === 'partial') ? '' : 'hidden'}" style="margin-top:10px;padding:12px;background:var(--bg-input);border-radius:var(--radius);border:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <label style="font-size:0.82rem;font-weight:800;color:var(--accent-red);">
              <i class="fa-solid fa-user-tag" style="margin-right:4px;"></i> Select Udhaar Customer Profile *
            </label>
            <button type="button" class="btn btn-ghost btn-sm" style="font-size:0.75rem;color:var(--primary);" onclick="promptQuickAddCustomerForEdit()">
              <i class="fa-solid fa-user-plus"></i> + Quick Add New Customer
            </button>
          </div>
          
          <select id="editCreditProfileId" style="width:100%;font-weight:700;font-size:0.9rem;">
            <option value="">-- Choose Existing Udhaar Customer --</option>
            ${availableCreditProfiles.map(cp => `
              <option value="${cp.id}" ${entry.credit_profile_id == cp.id ? 'selected' : ''}>
                ${cp.full_name} (${cp.phone || 'No phone'}) · Current Udhaar: Rs.${cp.remaining_balance || 0}
              </option>
            `).join('')}
          </select>

          <!-- Partial Split Box -->
          <div id="editPartialSplitBox" class="${editSelectedPm === 'partial' ? '' : 'hidden'}" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;padding-top:10px;border-top:1px dashed var(--border);">
            <div>
              <label style="font-size:0.75rem;font-weight:700;color:var(--primary);">Paid Now (Cash / Online) Rs.</label>
              <input type="number" id="editSplitPaid" value="${entry.paid_amount || 0}" min="0" oninput="calcEditSplit()" style="font-weight:800;">
            </div>
            <div>
              <label style="font-size:0.75rem;font-weight:700;color:var(--accent-red);">Remaining Udhaar Rs.</label>
              <input type="number" id="editSplitUdhaar" value="${entry.udhaar_amount || 0}" min="0" readonly style="font-weight:800;color:var(--accent-red);">
            </div>
          </div>
        </div>

      </div>

    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitEditTableEntry(${entryId})">
      <i class="fa-solid fa-check" style="margin-right:4px;"></i> Save All Bill Changes
    </button>
  `);

  renderEditTablesList();
  renderEditCanteenList();
  recalcEditModalTotals();
}

function renderEditTablesList() {
  const container = document.getElementById('editTablesListContainer');
  if (!container) return;

  if (currentEditingTables.length === 0) {
    container.innerHTML = `<div class="text-muted text-sm" style="text-align:center;padding:10px;">No snooker table plays on this bill.</div>`;
    return;
  }

  container.innerHTML = currentEditingTables.map((t, idx) => {
    const singleTot = (t.single_frames || 0) * (t.single_rate || 100);
    const doubleTot = (t.double_frames || 0) * (t.double_rate || 200);
    const centTot = (t.century_minutes || 0) * (t.century_rate || 10);
    const tSub = singleTot + doubleTot + centTot;

    return `
      <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius);padding:10px 12px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:0.88rem;color:var(--text-primary);">
            <i class="fa-solid fa-table-tennis-paddle-ball" style="color:var(--primary);margin-right:4px;"></i> ${t.table_number}
          </strong>
          <div style="display:flex;align-items:center;gap:8px;">
            <strong style="font-size:0.92rem;color:var(--primary);">Subtotal: Rs. ${tSub}</strong>
            ${currentEditingTables.length > 1 ? `
              <button type="button" class="btn btn-ghost btn-sm" style="color:var(--accent-red);padding:2px 6px;font-size:0.75rem;" onclick="removeTableFromEditBill(${idx})" title="Remove Table">
                <i class="fa-solid fa-trash"></i>
              </button>
            ` : ''}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:10px;align-items:center;">
          
          <!-- Single Frames -->
          <div style="background:var(--bg-card);padding:8px 10px;border-radius:6px;border:1px solid var(--border);">
            <div style="font-size:0.72rem;font-weight:700;color:var(--text-secondary);margin-bottom:4px;">Single (@ Rs.${t.single_rate})</div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-weight:900;" onclick="changeEditTableFrames(${idx}, 'single', -1)">-</button>
              <span style="font-size:0.95rem;font-weight:900;color:var(--text-primary);min-width:24px;text-align:center;">${t.single_frames || 0}</span>
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-weight:900;" onclick="changeEditTableFrames(${idx}, 'single', 1)">+</button>
            </div>
            <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px;">= Rs.${singleTot}</div>
          </div>

          <!-- Double Frames -->
          <div style="background:var(--bg-card);padding:8px 10px;border-radius:6px;border:1px solid var(--border);">
            <div style="font-size:0.72rem;font-weight:700;color:var(--text-secondary);margin-bottom:4px;">Double (@ Rs.${t.double_rate})</div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-weight:900;" onclick="changeEditTableFrames(${idx}, 'double', -1)">-</button>
              <span style="font-size:0.95rem;font-weight:900;color:var(--text-primary);min-width:24px;text-align:center;">${t.double_frames || 0}</span>
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-weight:900;" onclick="changeEditTableFrames(${idx}, 'double', 1)">+</button>
            </div>
            <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px;">= Rs.${doubleTot}</div>
          </div>

          <!-- Century Minutes -->
          <div style="background:var(--bg-card);padding:8px 10px;border-radius:6px;border:1px solid var(--border);">
            <div style="font-size:0.72rem;font-weight:700;color:var(--text-secondary);margin-bottom:4px;">Century Time (@ Rs.${t.century_rate}/m)</div>
            <div style="display:flex;align-items:center;gap:4px;">
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;font-size:0.72rem;" onclick="changeEditCenturyMinutes(${idx}, -5)">-5m</button>
              <input type="number" value="${t.century_minutes || 0}" min="0" style="width:54px;padding:2px 4px;font-size:0.85rem;font-weight:800;text-align:center;" oninput="setEditTableCustomMins(${idx}, this.value)">
              <button type="button" class="btn btn-outline btn-sm" style="padding:2px 6px;font-size:0.72rem;" onclick="changeEditCenturyMinutes(${idx}, 5)">+5m</button>
            </div>
            <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px;">= Rs.${centTot}</div>
          </div>

        </div>
      </div>
    `;
  }).join('');
}

function changeEditTableFrames(tableIdx, type, delta) {
  if (!currentEditingTables[tableIdx]) return;
  if (type === 'single') {
    currentEditingTables[tableIdx].single_frames = Math.max(0, (currentEditingTables[tableIdx].single_frames || 0) + delta);
  } else if (type === 'double') {
    currentEditingTables[tableIdx].double_frames = Math.max(0, (currentEditingTables[tableIdx].double_frames || 0) + delta);
  }
  renderEditTablesList();
  recalcEditModalTotals();
}

function changeEditCenturyMinutes(tableIdx, delta) {
  if (!currentEditingTables[tableIdx]) return;
  currentEditingTables[tableIdx].century_minutes = Math.max(0, (currentEditingTables[tableIdx].century_minutes || 0) + delta);
  renderEditTablesList();
  recalcEditModalTotals();
}

function setEditTableCustomMins(tableIdx, val) {
  if (!currentEditingTables[tableIdx]) return;
  currentEditingTables[tableIdx].century_minutes = Math.max(0, parseInt(val) || 0);
  recalcEditModalTotals();
}

function addTableToEditBill() {
  const sel = document.getElementById('editAddTableSelect');
  if (!sel || !sel.value) return toast('Please select a table to add', 'warning');

  const opt = sel.options[sel.selectedIndex];
  const tableId = parseInt(sel.value);
  const tableName = opt.getAttribute('data-name') || `Table ${tableId}`;
  const sRate = parseFloat(opt.getAttribute('data-single')) || 100;
  const dRate = parseFloat(opt.getAttribute('data-double')) || 200;
  const cRate = parseFloat(opt.getAttribute('data-century')) || 10;

  // Check if table already exists
  const exists = currentEditingTables.find(t => t.table_id === tableId);
  if (exists) return toast(`${tableName} is already on this bill`, 'info');

  currentEditingTables.push({
    table_id: tableId,
    table_number: tableName,
    single_frames: 1,
    single_rate: sRate,
    double_frames: 0,
    double_rate: dRate,
    century_minutes: 0,
    century_rate: cRate
  });

  sel.value = '';
  renderEditTablesList();
  recalcEditModalTotals();
}

function removeTableFromEditBill(tableIdx) {
  if (currentEditingTables.length <= 1) return toast('A bill must have at least one table play or canteen item', 'info');
  currentEditingTables.splice(tableIdx, 1);
  renderEditTablesList();
  recalcEditModalTotals();
}

function renderEditCanteenList() {
  const container = document.getElementById('editCanteenListContainer');
  if (!container) return;

  if (currentEditingCanteen.length === 0) {
    container.innerHTML = `<div class="text-muted text-sm" style="text-align:center;padding:6px;">No canteen items on this bill.</div>`;
    return;
  }

  container.innerHTML = currentEditingCanteen.map((ci, idx) => {
    const itemTot = (ci.quantity || 1) * (ci.unit_price || 0);
    return `
      <div style="background:var(--bg-input);padding:6px 10px;border-radius:6px;border:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;">
        <div style="display:flex;align-items:center;gap:6px;">
          <strong style="font-size:0.85rem;color:var(--text-primary);">${ci.name}</strong>
          <span style="font-size:0.75rem;color:var(--text-muted);">(@ Rs.${ci.unit_price})</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="btn btn-outline btn-sm" style="padding:1px 6px;font-weight:900;" onclick="changeEditCanteenQty(${idx}, -1)">-</button>
            <span style="font-size:0.85rem;font-weight:800;min-width:20px;text-align:center;">${ci.quantity}</span>
            <button type="button" class="btn btn-outline btn-sm" style="padding:1px 6px;font-weight:900;" onclick="changeEditCanteenQty(${idx}, 1)">+</button>
          </div>
          <strong style="font-size:0.85rem;color:var(--primary);min-width:60px;text-align:right;">Rs. ${itemTot}</strong>
          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--accent-red);padding:2px 6px;" onclick="removeEditCanteenItem(${idx})">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function changeEditCanteenQty(idx, delta) {
  if (!currentEditingCanteen[idx]) return;
  const newQty = (currentEditingCanteen[idx].quantity || 1) + delta;
  if (newQty <= 0) {
    currentEditingCanteen.splice(idx, 1);
  } else {
    currentEditingCanteen[idx].quantity = newQty;
  }
  renderEditCanteenList();
  recalcEditModalTotals();
}

function removeEditCanteenItem(idx) {
  currentEditingCanteen.splice(idx, 1);
  renderEditCanteenList();
  recalcEditModalTotals();
}

function addCanteenItemToEditBill() {
  const sel = document.getElementById('editAddCanteenItemSelect');
  if (!sel || !sel.value) return toast('Please select an item to add', 'warning');

  const opt = sel.options[sel.selectedIndex];
  const itemId = parseInt(sel.value);
  const itemName = opt.getAttribute('data-name');
  const price = parseFloat(opt.getAttribute('data-price')) || 0;

  const existing = currentEditingCanteen.find(ci => ci.id === itemId || ci.item_id === itemId);
  if (existing) {
    existing.quantity = (existing.quantity || 1) + 1;
  } else {
    currentEditingCanteen.push({
      id: itemId,
      item_id: itemId,
      name: itemName,
      quantity: 1,
      unit_price: price
    });
  }

  sel.value = '';
  renderEditCanteenList();
  recalcEditModalTotals();
}

function recalcEditModalTotals() {
  let tablesTotal = 0;
  currentEditingTables.forEach(t => {
    const sTot = (t.single_frames || 0) * (t.single_rate || 100);
    const dTot = (t.double_frames || 0) * (t.double_rate || 200);
    const cTot = (t.century_minutes || 0) * (t.century_rate || 10);
    tablesTotal += (sTot + dTot + cTot);
  });

  let canteenTotal = 0;
  currentEditingCanteen.forEach(ci => {
    canteenTotal += (ci.quantity || 1) * (ci.unit_price || 0);
  });

  const discount = parseFloat(document.getElementById('editDiscountAmount')?.value || 0);
  const grandTotal = Math.max(0, (tablesTotal + canteenTotal) - discount);

  const tDisplay = document.getElementById('editTablesSubtotalDisplay');
  const cDisplay = document.getElementById('editCanteenSubtotalDisplay');
  const gtDisplay = document.getElementById('editGrandTotalDisplay');

  if (tDisplay) tDisplay.textContent = `Rs. ${tablesTotal.toLocaleString()}`;
  if (cDisplay) cDisplay.textContent = `Rs. ${canteenTotal.toLocaleString()}`;
  if (gtDisplay) gtDisplay.textContent = `Rs. ${grandTotal.toLocaleString()}`;

  calcEditSplit();
}

function setEditPm(mode) {
  editSelectedPm = mode;
  document.getElementById('editPmCash')?.classList.toggle('btn-primary', mode === 'cash');
  document.getElementById('editPmCash')?.classList.toggle('btn-outline', mode !== 'cash');

  document.getElementById('editPmOnline')?.classList.toggle('btn-primary', mode === 'online');
  document.getElementById('editPmOnline')?.classList.toggle('btn-outline', mode !== 'online');

  document.getElementById('editPmUdhaar')?.classList.toggle('btn-danger', mode === 'udhaar');
  document.getElementById('editPmUdhaar')?.classList.toggle('btn-outline', mode !== 'udhaar');

  document.getElementById('editPmPartial')?.classList.toggle('btn-warning', mode === 'partial');
  document.getElementById('editPmPartial')?.classList.toggle('btn-outline', mode !== 'partial');

  document.getElementById('editOnlineBox')?.classList.toggle('hidden', mode !== 'online');
  document.getElementById('editUdhaarBox')?.classList.toggle('hidden', mode !== 'udhaar' && mode !== 'partial');
  document.getElementById('editPartialSplitBox')?.classList.toggle('hidden', mode !== 'partial');

  calcEditSplit();
}

function calcEditSplit() {
  const gtDisplay = document.getElementById('editGrandTotalDisplay');
  let grandTotal = 0;
  if (gtDisplay) {
    grandTotal = parseFloat(gtDisplay.textContent.replace(/[^\d.]/g, '') || 0);
  }
  const paidInput = document.getElementById('editSplitPaid');
  const udhaarInput = document.getElementById('editSplitUdhaar');

  if (editSelectedPm === 'partial') {
    const paid = parseFloat(paidInput?.value || 0);
    const rem = Math.max(0, grandTotal - paid);
    if (udhaarInput) udhaarInput.value = rem;
  } else if (editSelectedPm === 'udhaar') {
    if (paidInput) paidInput.value = 0;
    if (udhaarInput) udhaarInput.value = grandTotal;
  } else {
    if (paidInput) paidInput.value = grandTotal;
    if (udhaarInput) udhaarInput.value = 0;
  }
}

async function handleEditProofUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    editSelectedProofBase64 = await fileToBase64(file);
    const prevImg = document.getElementById('editProofPreviewImg');
    const prevCont = document.getElementById('editProofPreviewContainer');
    if (prevImg) prevImg.src = editSelectedProofBase64;
    if (prevCont) prevCont.style.display = 'block';
    toast('Receipt screenshot attached', 'success');
  } catch (err) {
    toast('Error reading screenshot file', 'error');
  }
}

async function promptQuickAddCustomerForEdit() {
  const name = prompt('Enter New Customer Full Name:');
  if (!name || !name.trim()) return;
  const phone = prompt('Enter Customer Phone Number (Optional):') || '';

  const res = await post('/credit/profiles', { full_name: name.trim(), phone: phone.trim() });
  if (res?.success && res.data) {
    toast(`Customer "${name.trim()}" created!`, 'success');
    availableCreditProfiles.unshift(res.data);
    const sel = document.getElementById('editCreditProfileId');
    if (sel) {
      const opt = document.createElement('option');
      opt.value = res.data.id;
      opt.textContent = `${res.data.full_name} (${res.data.phone || 'No phone'}) · Current Udhaar: Rs.0`;
      opt.selected = true;
      sel.appendChild(opt);
    }
  } else {
    toast(res?.message || 'Error adding customer', 'error');
  }
}

async function submitEditTableEntry(entryId) {
  const customer_name = document.getElementById('editEntryCustName')?.value?.trim();
  if (!customer_name) return toast('Please enter a customer or player name', 'warning');

  const player2_name = document.getElementById('editEntryPlayer2')?.value?.trim() || null;
  const shift = document.getElementById('editEntryShift')?.value || 'day';
  const discount_amount = parseFloat(document.getElementById('editDiscountAmount')?.value || 0);
  const discount_reason = document.getElementById('editDiscountReason')?.value?.trim() || '';
  const credit_profile_id = document.getElementById('editCreditProfileId')?.value;

  if ((editSelectedPm === 'udhaar' || editSelectedPm === 'partial') && !credit_profile_id) {
    return toast('Please select an Udhaar customer profile from the dropdown', 'warning');
  }

  // Aggregate plays across tables
  let totalSingleFrames = 0;
  let totalDoubleFrames = 0;
  let totalCenturyMins = 0;
  let tablesTotal = 0;

  const finalTables = currentEditingTables.map(t => {
    const sTot = (t.single_frames || 0) * (t.single_rate || 100);
    const dTot = (t.double_frames || 0) * (t.double_rate || 200);
    const cTot = (t.century_minutes || 0) * (t.century_rate || 10);
    const sub = sTot + dTot + cTot;

    totalSingleFrames += (t.single_frames || 0);
    totalDoubleFrames += (t.double_frames || 0);
    totalCenturyMins += (t.century_minutes || 0);
    tablesTotal += sub;

    return {
      table_id: t.table_id,
      table_number: t.table_number,
      single_frames: t.single_frames || 0,
      single_rate: t.single_rate || 100,
      single_total: sTot,
      double_frames: t.double_frames || 0,
      double_rate: t.double_rate || 200,
      double_total: dTot,
      century_minutes: t.century_minutes || 0,
      century_rate: t.century_rate || 10,
      century_total: cTot,
      subtotal: sub
    };
  });

  let canteenTotal = 0;
  const finalCanteen = currentEditingCanteen.map(ci => {
    const cTot = (ci.quantity || 1) * (ci.unit_price || 0);
    canteenTotal += cTot;
    return {
      id: ci.id || ci.item_id,
      item_id: ci.id || ci.item_id,
      name: ci.name,
      quantity: ci.quantity || 1,
      unit_price: ci.unit_price || 0,
      total: cTot
    };
  });

  const calculatedTotal = tablesTotal + canteenTotal;
  const grandTotal = Math.max(0, calculatedTotal - discount_amount);

  let paid_amount = grandTotal;
  let udhaar_amount = 0;

  if (editSelectedPm === 'udhaar') {
    paid_amount = 0;
    udhaar_amount = grandTotal;
  } else if (editSelectedPm === 'partial') {
    paid_amount = parseFloat(document.getElementById('editSplitPaid')?.value || 0);
    udhaar_amount = Math.max(0, grandTotal - paid_amount);
  }

  // Construct structured session_items_json
  const sessionBreakdown = {
    table_number: finalTables.map(t => t.table_number).join(', '),
    table_ids: finalTables.map(t => t.table_id),
    player1_name: customer_name,
    player2_name: player2_name,
    tables: finalTables,
    canteen_items: finalCanteen,
    canteen_total: canteenTotal,
    calculated_total: calculatedTotal,
    discount_amount: discount_amount,
    discount_reason: discount_reason,
    grand_total: grandTotal,
    payment_method: editSelectedPm,
    paid_amount: paid_amount,
    udhaar_amount: udhaar_amount
  };

  const res = await put(`/tables/entries/${entryId}`, {
    customer_name,
    player2_name,
    amount: grandTotal,
    paid_amount,
    udhaar_amount,
    payment_method: editSelectedPm,
    payment_proof_image: editSelectedProofBase64,
    credit_profile_id: credit_profile_id || null,
    shift,
    single_frames_count: totalSingleFrames,
    double_frames_count: totalDoubleFrames,
    century_minutes: totalCenturyMins,
    session_items_json: JSON.stringify(sessionBreakdown)
  });

  if (res?.success) {
    toast('Bill updated and synced successfully!', 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error updating bill', 'error');
  }
}

async function cancelActiveSession(sessionId) {
  if (!confirm('Are you sure you want to cancel and void this session?')) return;
  const res = await post(`/sessions/${sessionId}/cancel`);
  if (res?.success) {
    toast('Session cancelled', 'info');
    closeModal();
    renderTables();
  }
}

// ── FAST 1-CLICK & CUSTOM BILL HELPERS ──────────────────────
async function openQuickEntryModal(tableId, tableName, type, amount) {
  selectedPaymentProofBase64 = null;
  const profilesRes = await get('/credit/profiles');
  const creditProfiles = profilesRes?.data || [];
  const typeTitle = type === 'single_frame' ? 'Single Frame' : 'Double Frame';

  openModal(`<i class="fa-solid fa-gamepad" style="color:var(--neon-cyan);margin-right:6px;"></i> Quick Entry — ${tableName}`, `
    <div style="text-align:center;padding:6px 0 16px;">
      <div style="font-size:1.1rem;color:var(--text-secondary);">${typeTitle}</div>
      <div style="font-size:2.4rem;font-weight:800;color:var(--neon-gold);margin:4px 0;">${formatCurrency(amount)}</div>
    </div>

    <label>Payment Method</label>
    <div class="payment-methods-tabs">
      <div class="pm-tab active" id="qPmCash" onclick="selectQuickPm('cash')"><i class="fa-solid fa-money-bill-wave" style="margin-right:4px;"></i> Cash</div>
      <div class="pm-tab" id="qPmOnline" onclick="selectQuickPm('online')"><i class="fa-solid fa-mobile-screen" style="margin-right:4px;"></i> Online</div>
      <div class="pm-tab udhaar" id="qPmUdhaar" onclick="selectQuickPm('udhaar')"><i class="fa-solid fa-book-bookmark" style="margin-right:4px;"></i> Udhaar</div>
    </div>

    <div id="qOnlineProofSection" class="hidden">
      <label>Upload Screenshot Receipt</label>
      <div class="screenshot-upload-box" onclick="document.getElementById('qProofFileInput').click()">
        <input type="file" id="qProofFileInput" accept="image/*" class="hidden" onchange="handleQuickProofSelect(event)">
        <div id="qProofPlaceholder"><i class="fa-solid fa-camera" style="font-size:1.8rem;color:var(--neon-cyan);"></i><p style="font-size:0.85rem;color:var(--neon-cyan);margin-top:4px;">Upload screenshot receipt</p></div>
        <img id="qProofPreviewImg" class="screenshot-preview-thumb hidden" src="">
      </div>
    </div>

    <div id="qUdhaarSection" class="hidden">
      <div class="form-group">
        <label>Select Customer Profile *</label>
        <select id="qCreditProfileId">
          <option value="">-- Choose Credit Customer --</option>
          ${creditProfiles.map(p => `
            <option value="${p.id}">${p.full_name} (${p.phone}) — Balance: Rs.${p.remaining_balance}</option>
          `).join('')}
        </select>
      </div>
    </div>

    <div class="form-group mt-3">
      <label>Player Name (Optional)</label>
      <input type="text" id="qCustomerName" placeholder="e.g. Ali Khan">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary btn-lg" onclick="submitQuickEntry(${tableId}, '${type}', ${amount})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Entry</button>
  `);
}

let quickSelectedPm = 'cash';
function selectQuickPm(mode) {
  quickSelectedPm = mode;
  document.getElementById('qPmCash')?.classList.toggle('active', mode === 'cash');
  document.getElementById('qPmOnline')?.classList.toggle('active', mode === 'online');
  document.getElementById('qPmUdhaar')?.classList.toggle('active', mode === 'udhaar');

  document.getElementById('qOnlineProofSection')?.classList.toggle('hidden', mode !== 'online');
  document.getElementById('qUdhaarSection')?.classList.toggle('hidden', mode !== 'udhaar');
}

async function handleQuickProofSelect(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    selectedPaymentProofBase64 = await fileToBase64(file);
    const imgEl = document.getElementById('qProofPreviewImg');
    const phEl = document.getElementById('qProofPlaceholder');
    if (imgEl && phEl) {
      imgEl.src = selectedPaymentProofBase64;
      imgEl.classList.remove('hidden');
      phEl.classList.add('hidden');
    }
  } catch (err) {
    toast('Error reading screenshot', 'error');
  }
}

async function submitQuickEntry(tableId, type, amount) {
  const customer_name = document.getElementById('qCustomerName')?.value.trim();
  const credit_profile_id = document.getElementById('qCreditProfileId')?.value;

  if (quickSelectedPm === 'udhaar' && !credit_profile_id) {
    return toast('Please select an Udhaar customer profile', 'warning');
  }

  const payload = {
    table_id: tableId,
    entry_type: type,
    payment_method: quickSelectedPm,
    payment_proof_image: selectedPaymentProofBase64,
    customer_name: customer_name || null,
    credit_profile_id: credit_profile_id || null
  };

  const res = await post('/tables/entry', payload);
  if (res?.success) {
    toast(`Entry added: ${res.data.table_number} (${formatCurrency(amount)})`, 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error recording entry', 'error');
  }
}

// ── Direct Canteen Sell Button Handler ─────────────────────
function handleDirectCanteenSale() {
  const sel = document.getElementById('directCanteenItemSelect');
  const itemId = sel?.value;
  const qty = parseInt(document.getElementById('directCanteenQty')?.value || 1);
  if (!itemId) return toast('Please select an item', 'warning');
  openMasterBillModal(null, itemId, qty);
}

// ── MASTER SESSION BILL GENERATOR MODAL ─────────────────────
let currentSessionBill = {
  table_id: 1,
  match_type: 'solo',
  player1_name: '',
  player2_name: '',
  single_frames: 1,
  double_frames: 0,
  has_century: false,
  century_start_time: '14:00',
  century_end_time: '14:45',
  canteen_cart: {},
  payment_method: 'cash'
};

async function openMasterBillModal(defaultTableId = 1, initialCanteenId = null, initialQty = 1) {
  selectedPaymentProofBase64 = null;
  const profilesRes = await get('/credit/profiles');
  const creditProfiles = profilesRes?.data || [];

  const now = new Date();
  const endH = String(now.getHours()).padStart(2, '0');
  const endM = String(now.getMinutes()).padStart(2, '0');
  const startObj = new Date(now.getTime() - 45 * 60000);
  const startH = String(startObj.getHours()).padStart(2, '0');
  const startM = String(startObj.getMinutes()).padStart(2, '0');

  currentSessionBill = {
    table_id: defaultTableId,
    match_type: 'solo',
    player1_name: '',
    player2_name: '',
    single_frames: defaultTableId ? 1 : 0,
    double_frames: 0,
    has_century: false,
    century_start_time: `${startH}:${startM}`,
    century_end_time: `${endH}:${endM}`,
    canteen_cart: {},
    payment_method: 'cash'
  };

  if (initialCanteenId) {
    currentSessionBill.canteen_cart[initialCanteenId] = initialQty || 1;
  }

  openModal(`<i class="fa-solid fa-file-invoice-dollar" style="color:var(--neon-cyan);margin-right:6px;"></i> Combined Bill Generator`, `
    <div class="form-row">
      <div class="form-group">
        <label>Customer / Player Name</label>
        <input type="text" id="billPlayer1Name" placeholder="e.g. Ahmed Khan">
      </div>
      <div class="form-group">
        <label>Table</label>
        <select id="billTableSelect" onchange="handleBillTableChange(this.value)">
          <option value="">-- No Table (Canteen Only) --</option>
          ${currentTables.map(t => `
            <option value="${t.id}" ${t.id == defaultTableId ? 'selected' : ''}>
              ${t.table_number} (${t.tier === 'premium' ? 'Premium Rs.150/300' : 'Standard Rs.100/200'})
            </option>
          `).join('')}
        </select>
      </div>
    </div>

    <!-- Games Steppers -->
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:12px;">
      <div class="form-row">
        <div class="form-group" style="flex:1;">
          <label>Single Frames: <strong id="billSingleCountDisplay">${currentSessionBill.single_frames}</strong></label>
          <div class="flex gap-2">
            <button type="button" class="btn btn-outline btn-sm" onclick="stepSingleFrames(-1)">-</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="stepSingleFrames(1)">+</button>
            <span id="billSingleSubtotal" style="font-weight:700;color:var(--neon-gold);align-self:center;">Rs. 150</span>
          </div>
        </div>
        <div class="form-group" style="flex:1;">
          <label>Double Frames: <strong id="billDoubleCountDisplay">${currentSessionBill.double_frames}</strong></label>
          <div class="flex gap-2">
            <button type="button" class="btn btn-outline btn-sm" onclick="stepDoubleFrames(-1)">-</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="stepDoubleFrames(1)">+</button>
            <span id="billDoubleSubtotal" style="font-weight:700;color:var(--neon-gold);align-self:center;">Rs. 0</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Canteen Selector -->
    <div style="background:var(--bg-input);border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:12px;">
      <div class="form-row" style="align-items:flex-end;">
        <div class="form-group" style="flex:2;">
          <label>Add Canteen Item</label>
          <select id="billCanteenItemSelect">
            <option value="">-- Choose Item --</option>
            ${currentCanteenItems.map(i => `
              <option value="${i.id}">${i.name} — Rs.${i.sell_price}</option>
            `).join('')}
          </select>
        </div>
        <div class="form-group" style="flex:1;">
          <label>Qty</label>
          <input type="number" id="billCanteenQtyInput" value="1" min="1" style="text-align:center;">
        </div>
        <div class="form-group" style="flex:1;">
          <button type="button" class="btn btn-success btn-full" onclick="addBillCanteenItem()">+ Add</button>
        </div>
      </div>
      <div id="billSelectedCanteenContainer"></div>
    </div>

    <!-- Bill Total -->
    <div style="text-align:center;padding:10px;background:var(--bg-input);border:1px solid var(--border);border-radius:10px;margin-bottom:12px;">
      <div class="text-muted text-sm">TOTAL AMOUNT:</div>
      <div style="font-size:2rem;font-weight:800;color:var(--neon-gold);" id="invGrandTotal">Rs. 150</div>
    </div>

    <!-- Payment Switcher -->
    <div class="payment-methods-tabs">
      <div class="pm-tab active" id="bPmCash" onclick="selectBillPm('cash')"><i class="fa-solid fa-money-bill-wave" style="margin-right:4px;"></i> Cash</div>
      <div class="pm-tab" id="bPmOnline" onclick="selectBillPm('online')"><i class="fa-solid fa-mobile-screen" style="margin-right:4px;"></i> Online</div>
      <div class="pm-tab udhaar" id="bPmUdhaar" onclick="selectBillPm('udhaar')"><i class="fa-solid fa-book-bookmark" style="margin-right:4px;"></i> Udhaar</div>
      <div class="pm-tab" id="bPmPartial" onclick="selectBillPm('partial')"><i class="fa-solid fa-scale-balanced" style="margin-right:4px;"></i> Partial</div>
    </div>

    <div id="bUdhaarBox" class="hidden">
      <div class="form-group">
        <label>Select Customer Profile</label>
        <select id="bCreditProfileId">
          <option value="">-- Choose Credit Customer --</option>
          ${creditProfiles.map(p => `
            <option value="${p.id}">${p.full_name} (${p.phone})</option>
          `).join('')}
        </select>
      </div>
    </div>

    <div id="bOnlineProofBox" class="hidden">
      <label>Upload Screenshot Receipt</label>
      <div class="screenshot-upload-box" onclick="document.getElementById('bProofFileInput').click()">
        <input type="file" id="bProofFileInput" accept="image/*" class="hidden" onchange="handleBillProofSelect(event)">
        <div id="bProofPh"><i class="fa-solid fa-camera" style="font-size:1.8rem;color:var(--neon-cyan);"></i><p style="font-size:0.85rem;color:var(--neon-cyan);margin-top:4px;">Upload screenshot receipt</p></div>
        <img id="bProofPreview" class="screenshot-preview-thumb hidden" src="">
      </div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary btn-lg" onclick="submitMasterSessionBill()"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Complete Bill</button>
  `);

  renderBillCanteenList();
  recalcMasterBill();
}

function handleBillTableChange(tableId) {
  currentSessionBill.table_id = tableId ? parseInt(tableId) : null;
  recalcMasterBill();
}

function stepSingleFrames(delta) {
  currentSessionBill.single_frames = Math.max(0, currentSessionBill.single_frames + delta);
  document.getElementById('billSingleCountDisplay').textContent = currentSessionBill.single_frames;
  recalcMasterBill();
}

function stepDoubleFrames(delta) {
  currentSessionBill.double_frames = Math.max(0, currentSessionBill.double_frames + delta);
  document.getElementById('billDoubleCountDisplay').textContent = currentSessionBill.double_frames;
  recalcMasterBill();
}

function addBillCanteenItem() {
  const sel = document.getElementById('billCanteenItemSelect');
  const itemId = sel?.value;
  const qty = parseInt(document.getElementById('billCanteenQtyInput')?.value || 1);
  if (!itemId || qty <= 0) return toast('Please select an item', 'warning');

  const cur = currentSessionBill.canteen_cart[itemId] || 0;
  currentSessionBill.canteen_cart[itemId] = cur + qty;

  renderBillCanteenList();
  recalcMasterBill();
  toast('Item added to bill', 'info');
}

function removeBillCanteenItem(itemId) {
  delete currentSessionBill.canteen_cart[itemId];
  renderBillCanteenList();
  recalcMasterBill();
}

function renderBillCanteenList() {
  const container = document.getElementById('billSelectedCanteenContainer');
  if (!container) return;

  const entries = Object.entries(currentSessionBill.canteen_cart).filter(([_, qty]) => qty > 0);
  if (entries.length === 0) {
    container.innerHTML = ``;
    return;
  }

  container.innerHTML = `
    <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:8px;margin-top:6px;">
      ${entries.map(([id, qty]) => {
        const item = currentCanteenItems.find(i => i.id == id);
        if (!item) return '';
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:3px 0;font-size:0.85rem;">
            <span>${qty}x ${item.name} (Rs.${qty * item.sell_price})</span>
            <button type="button" onclick="removeBillCanteenItem(${id})" style="background:none;border:none;color:var(--neon-red);cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function recalcMasterBill() {
  const tableId = currentSessionBill.table_id;
  const table = currentTables.find(t => t.id == tableId);

  const singleRate = table ? table.single_frame_rate : 100;
  const doubleRate = table ? table.double_frame_rate : 200;

  const sCount = currentSessionBill.single_frames || 0;
  const singleTotal = sCount * singleRate;
  const sSubEl = document.getElementById('billSingleSubtotal');
  if (sSubEl) sSubEl.textContent = formatCurrency(singleTotal);

  const dCount = currentSessionBill.double_frames || 0;
  const doubleTotal = dCount * doubleRate;
  const dSubEl = document.getElementById('billDoubleSubtotal');
  if (dSubEl) dSubEl.textContent = formatCurrency(doubleTotal);

  let canteenTotal = 0;
  for (const [id, qty] of Object.entries(currentSessionBill.canteen_cart)) {
    if (qty > 0) {
      const item = currentCanteenItems.find(i => i.id == id);
      if (item) canteenTotal += qty * item.sell_price;
    }
  }

  const grandTotal = singleTotal + doubleTotal + canteenTotal;
  const gtEl = document.getElementById('invGrandTotal');
  if (gtEl) gtEl.textContent = formatCurrency(grandTotal);
}

function selectBillPm(mode) {
  currentSessionBill.payment_method = mode;
  document.querySelectorAll('.payment-methods-tabs .pm-tab').forEach(t => t.classList.remove('active'));

  if (mode === 'cash') document.getElementById('bPmCash')?.classList.add('active');
  if (mode === 'online') document.getElementById('bPmOnline')?.classList.add('active');
  if (mode === 'udhaar') document.getElementById('bPmUdhaar')?.classList.add('active');
  if (mode === 'partial') document.getElementById('bPmPartial')?.classList.add('active');

  document.getElementById('bOnlineProofBox')?.classList.toggle('hidden', mode !== 'online');
  document.getElementById('bUdhaarBox')?.classList.toggle('hidden', mode !== 'udhaar' && mode !== 'partial');
}

async function handleBillProofSelect(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    selectedPaymentProofBase64 = await fileToBase64(file);
    const imgEl = document.getElementById('bProofPreview');
    const phEl = document.getElementById('bProofPh');
    if (imgEl && phEl) {
      imgEl.src = selectedPaymentProofBase64;
      imgEl.classList.remove('hidden');
      phEl.classList.add('hidden');
    }
  } catch (err) {
    toast('Error reading screenshot', 'error');
  }
}

async function submitMasterSessionBill() {
  const table_id = currentSessionBill.table_id;
  const customer_name = document.getElementById('billPlayer1Name')?.value.trim() || 'Walk-in';
  const credit_profile_id = document.getElementById('bCreditProfileId')?.value;

  const canteen_items = [];
  for (const [id, qty] of Object.entries(currentSessionBill.canteen_cart)) {
    if (qty > 0) canteen_items.push({ item_id: parseInt(id), quantity: qty });
  }

  const sCount = currentSessionBill.single_frames || 0;
  const dCount = currentSessionBill.double_frames || 0;

  if (sCount === 0 && dCount === 0 && canteen_items.length === 0) {
    return toast('Please add at least 1 frame or canteen item to the bill', 'warning');
  }

  const gTotalStr = document.getElementById('invGrandTotal')?.textContent || '0';
  const grandTotal = parseFloat(gTotalStr.replace(/[^0-9.]/g, '')) || 0;

  let paid_amount = grandTotal;
  let udhaar_amount = 0;

  if (currentSessionBill.payment_method === 'udhaar') {
    if (!credit_profile_id) return toast('Please select an Udhaar customer profile', 'warning');
    paid_amount = 0;
    udhaar_amount = grandTotal;
  }

  const payload = {
    table_id,
    match_type: 'solo',
    customer_name,
    single_frames_count: sCount,
    double_frames_count: dCount,
    canteen_items,
    payment_method: currentSessionBill.payment_method,
    paid_amount,
    udhaar_amount,
    payment_proof_image: selectedPaymentProofBase64,
    credit_profile_id: credit_profile_id || null
  };

  const res = await post('/tables/order', payload);
  if (res?.success) {
    toast(`Bill saved: ${formatCurrency(grandTotal)} (${customer_name})`, 'success');
    closeModal();
    renderTables();
  } else {
    toast(res?.message || 'Error saving bill', 'error');
  }
}

// ── View Printable Receipt Modal ───────────────────────────
function viewReceiptModal(entryId) {
  const entry = recentTableEntries.find(e => e.id === entryId);
  if (!entry || !entry.session_items_json) return toast('Receipt data not available', 'info');

  let b = null;
  try { b = JSON.parse(entry.session_items_json); } catch(e){ return; }

  openModal(`<i class="fa-solid fa-receipt" style="color:var(--neon-cyan);margin-right:6px;"></i> Invoice #${entry.id}`, `
    <div style="background:#fff;color:#111;padding:24px;border-radius:12px;font-family:monospace;max-width:440px;margin:auto;">
      <div style="text-align:center;border-bottom:2px dashed #333;padding-bottom:12px;margin-bottom:12px;">
        <img src="/assets/roxy_logo.jpg" alt="Roxy Snooker" style="max-width:140px;height:auto;border-radius:8px;margin-bottom:6px;object-fit:cover;">
        <h2 style="margin:0;font-size:1.3rem;font-weight:900;color:#000;letter-spacing:0.5px;">ROXY SNOOKER CLUB</h2>
        <div style="font-size:0.8rem;color:#555;">Official Session Bill & Receipt</div>
        <div style="font-size:0.75rem;color:#777;margin-top:4px;">${formatDateTime(entry.created_at)}</div>
      </div>

      <div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:6px;">
        <span><strong>Table(s):</strong> ${b.table_number || entry.table_number}</span>
        <span><strong>Staff:</strong> ${entry.staff_name || 'Staff'}</span>
      </div>

      <div style="font-size:0.85rem;margin-bottom:12px;padding-bottom:6px;border-bottom:1px solid #ddd;">
        <strong>Customer / Match:</strong> ${entry.customer_name || 'Walk-in'}
      </div>

      <!-- Line items -->
      <table style="width:100%;font-size:0.85rem;border-collapse:collapse;margin-bottom:12px;">
        <thead>
          <tr style="border-bottom:1px solid #333;text-align:left;">
            <th style="padding:4px 0;">Item / Table</th>
            <th style="text-align:center;">Qty/Mins</th>
            <th style="text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>
          <!-- Multi-Table Plays Breakdown -->
          ${b.tables && b.tables.map(tb => `
            ${tb.single_frames > 0 ? `
              <tr>
                <td style="padding:4px 0;">${tb.table_number}: Single Frame</td>
                <td style="text-align:center;">${tb.single_frames}x</td>
                <td style="text-align:right;">Rs. ${tb.single_total}</td>
              </tr>
            ` : ''}
            ${tb.double_frames > 0 ? `
              <tr>
                <td style="padding:4px 0;">${tb.table_number}: Double Frame</td>
                <td style="text-align:center;">${tb.double_frames}x</td>
                <td style="text-align:right;">Rs. ${tb.double_total}</td>
              </tr>
            ` : ''}
            ${tb.century_minutes > 0 ? `
              <tr>
                <td style="padding:4px 0;">
                  <div style="font-weight:700;">${tb.table_number}: Century Play</div>
                  ${(tb.century_intervals && tb.century_intervals.length > 0) ? `
                    <div style="font-size:0.75rem;color:#666;">
                      ${tb.century_intervals.map(iv => `From ${formatTime12h(iv.start_time)} to ${formatTime12h(iv.end_time)} (${iv.minutes}m)`).join('<br>')}
                    </div>
                  ` : (tb.century_start_time && tb.century_end_time ? `
                    <div style="font-size:0.75rem;color:#666;">
                      From ${formatTime12h(tb.century_start_time)} to ${formatTime12h(tb.century_end_time)}
                    </div>
                  ` : '')}
                </td>
                <td style="text-align:center;vertical-align:top;padding-top:4px;">${tb.century_minutes}m</td>
                <td style="text-align:right;vertical-align:top;padding-top:4px;">Rs. ${tb.century_total}</td>
              </tr>
            ` : ''}
          `).join('') || ''}

          <!-- Legacy single frames fallback -->
          ${(!b.tables || b.tables.length === 0) && b.single_frames && b.single_frames.count > 0 ? `
            <tr>
              <td style="padding:4px 0;">Single Frame</td>
              <td style="text-align:center;">${b.single_frames.count}x</td>
              <td style="text-align:right;">Rs. ${b.single_frames.total}</td>
            </tr>
          ` : ''}

          ${(!b.tables || b.tables.length === 0) && b.double_frames && b.double_frames.count > 0 ? `
            <tr>
              <td style="padding:4px 0;">Double Frame</td>
              <td style="text-align:center;">${b.double_frames.count}x</td>
              <td style="text-align:right;">Rs. ${b.double_frames.total}</td>
            </tr>
          ` : ''}

          ${(!b.tables || b.tables.length === 0) && b.century ? `
            <tr>
              <td style="padding:4px 0;">Century</td>
              <td style="text-align:center;">${b.century.minutes}m</td>
              <td style="text-align:right;">Rs. ${b.century.total}</td>
            </tr>
          ` : ''}

          ${b.canteen_items && b.canteen_items.map(c => `
            <tr>
              <td style="padding:4px 0;">${c.name}</td>
              <td style="text-align:center;">${c.quantity}x</td>
              <td style="text-align:right;">Rs. ${c.total}</td>
            </tr>
          `).join('') || ''}
        </tbody>
      </table>

      <div style="border-top:2px dashed #333;padding-top:8px;margin-top:8px;">
        <div style="display:flex;justify-content:space-between;font-size:1.15rem;font-weight:900;margin-bottom:4px;">
          <span>GRAND TOTAL:</span>
          <span>Rs. ${b.grand_total}</span>
        </div>

        <div style="display:flex;justify-content:space-between;font-size:0.85rem;color:#444;">
          <span>Payment Mode:</span>
          <span style="font-weight:700;text-transform:uppercase;">${entry.payment_method}</span>
        </div>
      </div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Close</button>
    <button class="btn btn-primary" onclick="window.print()"><i class="fa-solid fa-print" style="margin-right:4px;"></i> Print Receipt</button>
  `);
}

async function deleteTableEntry(id) {
  if (!confirm('Are you sure you want to delete this table entry?')) return;
  const res = await del(`/tables/entries/${id}`);
  if (res?.success) {
    toast('Entry deleted', 'info');
    renderTables();
  } else {
    toast(res?.message || 'Error deleting entry', 'error');
  }
}

// Window global bindings
window.openCheckoutSessionModal = openCheckoutSessionModal;
// ── SHIFT EXPENSE & CIGARETTE RESTOCK MODAL ─────────────────────────
let selectedExpenseReceiptBase64 = null;
let currentExpenseSelectedCat = 'cigarette_restock';

window.openAddShiftExpenseModal = openAddShiftExpenseModal;
window.selectExpensePresetCategory = selectExpensePresetCategory;
window.calcCigaretteRestockTotal = calcCigaretteRestockTotal;
window.handleExpenseReceiptUpload = handleExpenseReceiptUpload;
window.submitShiftExpense = submitShiftExpense;
window.deleteExpenseEntry = deleteExpenseEntry;

async function openAddShiftExpenseModal() {
  selectedExpenseReceiptBase64 = null;
  currentExpenseSelectedCat = 'cigarette_restock';

  const user = getUser();
  let cigaretteItems = [];
  try {
    const canteenRes = await get('/canteen/items');
    const items = canteenRes?.data || [];
    cigaretteItems = items.filter(i => (
      i.category === 'cigarettes' || 
      i.name.toLowerCase().includes('cap') || 
      i.name.toLowerCase().includes('gold') || 
      i.name.toLowerCase().includes('cigar')
    ));
    if (cigaretteItems.length === 0) cigaretteItems = items;
  } catch (err) {
    console.error('Error fetching canteen items for expense restock:', err);
  }

  const defaultShift = user?.current_shift === 'night' ? 'night' : 'day';

  openModal(`<i class="fa-solid fa-receipt" style="color:var(--primary);margin-right:6px;"></i> Record Shift Expense & Cigarette Restock`, `
    <div style="display:flex;flex-direction:column;gap:14px;">
      
      <!-- 1. Preset Category Buttons -->
      <div>
        <label style="font-size:0.8rem;font-weight:800;color:var(--text-secondary);display:block;margin-bottom:6px;">
          Expense Category *
        </label>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" id="expCatCigarette" onclick="selectExpensePresetCategory('cigarette_restock')" style="font-weight:700;">
            <i class="fa-solid fa-smoking" style="margin-right:4px;"></i> Cigarettes
          </button>
          <button type="button" class="btn btn-outline btn-sm" id="expCatTea" onclick="selectExpensePresetCategory('staff_tea_meal')" style="font-weight:700;">
            <i class="fa-solid fa-mug-hot" style="margin-right:4px;"></i> Tea & Food
          </button>
          <button type="button" class="btn btn-outline btn-sm" id="expCatSupplies" onclick="selectExpensePresetCategory('supplies')" style="font-weight:700;">
            <i class="fa-solid fa-broom" style="margin-right:4px;"></i> Supplies
          </button>
          <button type="button" class="btn btn-outline btn-sm" id="expCatOther" onclick="selectExpensePresetCategory('other')" style="font-weight:700;">
            <i class="fa-solid fa-box-open" style="margin-right:4px;"></i> Other
          </button>
        </div>
      </div>

      <!-- 2. Cigarette Restock Smart Box -->
      <div id="expCigaretteRestockBox" style="background:var(--bg-input);padding:12px;border-radius:var(--radius);border:1px solid var(--border);display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <label style="font-size:0.82rem;font-weight:800;color:var(--primary);">
            <i class="fa-solid fa-boxes-packing" style="margin-right:4px;"></i> Cigarette Brand & Restock Quantity
          </label>
          <span style="font-size:0.72rem;color:var(--text-muted);">Auto updates Canteen stock</span>
        </div>
        <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:10px;">
          <div>
            <label style="font-size:0.72rem;color:var(--text-muted);display:block;margin-bottom:3px;">Select Cigarette Brand</label>
            <select id="expCigaretteItemSelect" onchange="calcCigaretteRestockTotal()" style="width:100%;font-weight:700;">
              ${cigaretteItems.map(c => `
                <option value="${c.id}" data-name="${c.name}" data-buyprice="${c.buy_price_unit || 12.5}" data-sellprice="${c.sell_price || 20}">
                  ${c.name} (${c.name_ur || ''}) · Buy: Rs.${c.buy_price_unit || 12.5}
                </option>
              `).join('')}
              ${cigaretteItems.length === 0 ? '<option value="">Capstan / Gold Leaf</option>' : ''}
            </select>
          </div>
          <div>
            <label style="font-size:0.72rem;color:var(--text-muted);display:block;margin-bottom:3px;">Restock Quantity (Units/Packs)</label>
            <input type="number" id="expRestockQty" value="20" min="1" oninput="calcCigaretteRestockTotal()" style="font-weight:800;text-align:center;">
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:2px;">
          <input type="checkbox" id="expAutoUpdateStock" checked style="width:16px;height:16px;cursor:pointer;">
          <label for="expAutoUpdateStock" style="font-size:0.78rem;color:var(--text-secondary);cursor:pointer;">
            Automatically add restocked quantity into Canteen stock
          </label>
        </div>
      </div>

      <!-- 3. Title & Amount Paid -->
      <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:12px;">
        <div>
          <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Expense Title / Description *</label>
          <input type="text" id="expTitle" value="Capistan Restock (20 units)" placeholder="e.g. Capstan 20s restock" style="font-weight:700;">
        </div>
        <div>
          <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Amount Paid (Rs.) *</label>
          <input type="number" id="expAmount" value="250" min="1" step="any" placeholder="0" style="font-size:1.15rem;font-weight:900;color:var(--accent-red);">
        </div>
      </div>

      <!-- 4. Payment Source & Shift -->
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);padding:12px;display:grid;grid-template-columns:1.2fr 0.8fr;gap:12px;">
        <div>
          <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Paid From</label>
          <select id="expPaymentSource" style="font-weight:700;">
            <option value="cash_drawer" selected>💵 Cash Drawer (Deduct from Daily Cash)</option>
            <option value="online">📱 Online / Direct Club Funds</option>
          </select>
        </div>
        <div>
          <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Shift</label>
          <select id="expShift">
            <option value="day" ${defaultShift === 'day' ? 'selected' : ''}>Day Shift (Zahid)</option>
            <option value="night" ${defaultShift === 'night' ? 'selected' : ''}>Night Shift (Hussnain)</option>
          </select>
        </div>
      </div>

      <!-- 5. Optional Receipt / Bill Photo -->
      <div>
        <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">
          <i class="fa-solid fa-camera" style="margin-right:4px;"></i> Receipt / Bill Photo (Optional)
        </label>
        <input type="file" id="expReceiptInput" accept="image/*" onchange="handleExpenseReceiptUpload(event)" style="font-size:0.82rem;">
        <div id="expReceiptPreviewCont" style="display:none;margin-top:6px;">
          <img id="expReceiptPreviewImg" src="" style="max-height:90px;border-radius:6px;border:1px solid var(--border);">
        </div>
      </div>

      <!-- 6. Optional Notes -->
      <div>
        <label style="font-size:0.78rem;font-weight:700;color:var(--text-secondary);display:block;margin-bottom:4px;">Notes / Shop Name (Optional)</label>
        <input type="text" id="expNotes" placeholder="e.g. Purchased from local market shop">
      </div>

    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-danger" onclick="submitShiftExpense()" style="font-weight:800;">
      <i class="fa-solid fa-check" style="margin-right:4px;"></i> Save & Deduct from Cash
    </button>
  `);

  calcCigaretteRestockTotal();
}

function selectExpensePresetCategory(cat) {
  currentExpenseSelectedCat = cat;
  document.getElementById('expCatCigarette')?.classList.toggle('btn-primary', cat === 'cigarette_restock');
  document.getElementById('expCatCigarette')?.classList.toggle('btn-outline', cat !== 'cigarette_restock');
  document.getElementById('expCatTea')?.classList.toggle('btn-primary', cat === 'staff_tea_meal');
  document.getElementById('expCatTea')?.classList.toggle('btn-outline', cat !== 'staff_tea_meal');
  document.getElementById('expCatSupplies')?.classList.toggle('btn-primary', cat === 'supplies');
  document.getElementById('expCatSupplies')?.classList.toggle('btn-outline', cat !== 'supplies');
  document.getElementById('expCatOther')?.classList.toggle('btn-primary', cat === 'other');
  document.getElementById('expCatOther')?.classList.toggle('btn-outline', cat !== 'other');

  const cigBox = document.getElementById('expCigaretteRestockBox');
  const titleInput = document.getElementById('expTitle');
  const amtInput = document.getElementById('expAmount');

  if (cat === 'cigarette_restock') {
    if (cigBox) cigBox.style.display = 'flex';
    calcCigaretteRestockTotal();
  } else {
    if (cigBox) cigBox.style.display = 'none';
    if (cat === 'staff_tea_meal') {
      if (titleInput) titleInput.value = 'Staff Daily Tea & Meal';
      if (amtInput) amtInput.value = '150';
    } else if (cat === 'supplies') {
      if (titleInput) titleInput.value = 'Club Cleaning & Maintenance Supplies';
      if (amtInput) amtInput.value = '200';
    } else {
      if (titleInput) titleInput.value = '';
      if (amtInput) amtInput.value = '';
    }
  }
}

function calcCigaretteRestockTotal() {
  const sel = document.getElementById('expCigaretteItemSelect');
  const qtyInput = document.getElementById('expRestockQty');
  const titleInput = document.getElementById('expTitle');
  const amtInput = document.getElementById('expAmount');

  if (!sel) return;
  const opt = sel.options[sel.selectedIndex];
  const name = opt?.getAttribute('data-name') || 'Cigarettes';
  const buyPrice = parseFloat(opt?.getAttribute('data-buyprice')) || 12.5;
  const qty = parseInt(qtyInput?.value || 0);

  const totalCost = qty * buyPrice;
  if (titleInput) titleInput.value = `${name} Restock (${qty} units)`;
  if (amtInput) amtInput.value = totalCost > 0 ? totalCost : 250;
}

async function handleExpenseReceiptUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    selectedExpenseReceiptBase64 = await fileToBase64(file);
    const img = document.getElementById('expReceiptPreviewImg');
    const cont = document.getElementById('expReceiptPreviewCont');
    if (img) img.src = selectedExpenseReceiptBase64;
    if (cont) cont.style.display = 'block';
  } catch (err) {
    toast('Error reading receipt photo', 'error');
  }
}

async function submitShiftExpense() {
  const title = document.getElementById('expTitle')?.value?.trim();
  const amount = parseFloat(document.getElementById('expAmount')?.value || 0);
  const payment_source = document.getElementById('expPaymentSource')?.value || 'cash_drawer';
  const shift = document.getElementById('expShift')?.value || 'day';
  const notes = document.getElementById('expNotes')?.value?.trim() || '';

  if (!title) return toast('Please enter an expense title/description', 'warning');
  if (!amount || amount <= 0) return toast('Please enter a valid expense amount', 'warning');

  let item_id = null;
  let restock_qty = 0;

  if (currentExpenseSelectedCat === 'cigarette_restock') {
    const autoUpdate = document.getElementById('expAutoUpdateStock')?.checked;
    if (autoUpdate) {
      item_id = document.getElementById('expCigaretteItemSelect')?.value || null;
      restock_qty = parseInt(document.getElementById('expRestockQty')?.value || 0);
    }
  }

  const res = await post('/expenses', {
    category: currentExpenseSelectedCat,
    title,
    amount,
    shift,
    payment_source,
    item_id,
    restock_qty,
    receipt_image: selectedExpenseReceiptBase64,
    notes
  });

  if (res?.success) {
    toast(res.message || 'Expense recorded and deducted from cash drawer!', 'success');
    closeModal();
    if (typeof renderTables === 'function') renderTables();
    if (typeof renderExpenses === 'function') renderExpenses();
  } else {
    toast(res?.message || 'Error recording expense', 'error');
  }
}

async function deleteExpenseEntry(id) {
  if (!confirm('Are you sure you want to delete this expense record?')) return;
  const res = await del(`/expenses/${id}`);
  if (res?.success) {
    toast('Expense record deleted', 'info');
    if (typeof renderTables === 'function') renderTables();
    if (typeof renderExpenses === 'function') renderExpenses();
  } else {
    toast(res?.message || 'Error deleting expense', 'error');
  }
}

// Window global bindings
window.openCheckoutSessionModal = openCheckoutSessionModal;
window.openGroupCheckoutModal = openCheckoutSessionModal;
window.openEditSessionModal = openEditSessionModal;
window.deleteTableEntry = deleteTableEntry;
window.viewReceiptModal = viewReceiptModal;
window.openInlineSessionWizard = openInlineSessionWizard;
window.closeInlineWizard = closeInlineWizard;
window.setWizardMatchType = setWizardMatchType;
window.toggleWizardLinkTable = toggleWizardLinkTable;
window.submitInlineSession = submitInlineSession;
window.addPlayToTableSession = addPlayToTableSession;
window.toggleTableCenturyStopwatch = toggleTableCenturyStopwatch;
window.openAddCanteenToSessionModal = openAddCanteenToSessionModal;
window.submitAddCanteenToSession = submitAddCanteenToSession;
window.submitCheckoutSession = submitCheckoutSession;
window.selectCheckoutPm = selectCheckoutPm;
window.calcCheckoutSplit = calcCheckoutSplit;
window.handleCheckoutProofSelect = handleCheckoutProofSelect;
window.updateCheckoutCalculations = updateCheckoutCalculations;
window.updateCheckoutCalculationsManual = updateCheckoutCalculationsManual;
window.openEditTableEntryModal = openEditTableEntryModal;
window.submitEditTableEntry = submitEditTableEntry;
window.openMasterBillModal = openMasterBillModal;
window.submitMasterBill = submitMasterBill;
window.openWasooliModal = openWasooliModal;
window.submitWasooli = submitWasooli;
window.handleWasooliProofSelect = handleWasooliProofSelect;


