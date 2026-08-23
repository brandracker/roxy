// public/js/credit.js — Udhaar (Credit) & Wasooli (Recovery) Management
let allCreditProfiles = [];
let wasooliPaymentProof = null;
let currentCreditViewMode = 'list'; // 'list' or 'grid'
window.renderCredit = renderCredit;
window.setCreditViewMode = setCreditViewMode;

function setCreditViewMode(mode) {
  currentCreditViewMode = mode;
  filterCreditCards();
}

async function renderCredit() {
  const content = document.getElementById('pageContent');
  const user = getUser();

  document.getElementById('pageActions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="openNewProfileModal()"><i class="fa-solid fa-user-plus" style="margin-right:4px;"></i> New Customer Profile (نیا کھاتہ)</button>
  `;

  try {
    const res = await get('/credit/profiles');
    allCreditProfiles = res?.data || [];

    const totalOutstanding = allCreditProfiles.reduce((sum, p) => sum + p.remaining_balance, 0);
    const overdueCount = allCreditProfiles.filter(p => p.status === 'overdue').length;

    content.innerHTML = `
      <!-- Stats Overview -->
      <div class="stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));">
        <div class="stat-card red">
          <div class="stat-icon"><i class="fa-solid fa-hand-holding-dollar"></i></div>
          <div class="stat-value">${formatCurrency(totalOutstanding)}</div>
          <div class="stat-label">Total Udhaar Balance — کل ادھار رقم</div>
          <div class="stat-sub">Across all customer accounts</div>
        </div>
        <div class="stat-card gold">
          <div class="stat-icon"><i class="fa-solid fa-clock-rotate-left"></i></div>
          <div class="stat-value">${overdueCount}</div>
          <div class="stat-label">Overdue Customers — واجب الادا افراد</div>
          <div class="stat-sub">Past promised payment date</div>
        </div>
        <div class="stat-card green">
          <div class="stat-icon"><i class="fa-solid fa-users"></i></div>
          <div class="stat-value">${allCreditProfiles.length}</div>
          <div class="stat-label">Total Accounts — کل کھاتے</div>
          <div class="stat-sub">Registered credit profiles</div>
        </div>
      </div>

      <!-- Filter & View Mode Toolbar -->
      <div class="flex justify-between items-center gap-3 mb-4" style="flex-wrap:wrap;">
        <div class="flex gap-2" style="flex:1;min-width:240px;">
          <input type="text" id="creditSearch" placeholder="Search by customer name or phone..." oninput="filterCreditCards()">
        </div>
        <div class="flex items-center gap-2" style="flex-wrap:wrap;">
          <select id="creditStatusFilter" onchange="filterCreditCards()" style="width:auto">
            <option value="">All Status — تمام کھاتے</option>
            <option value="pending">Pending Balance (باقی رقم)</option>
            <option value="overdue">Overdue (تاخیر شدہ)</option>
            <option value="cleared">Cleared (بے باق)</option>
          </select>

          <!-- View Mode Toggle -->
          <div style="display:flex;align-items:center;background:var(--bg-input);padding:2px;border-radius:8px;border:1px solid var(--border);">
            <button class="btn btn-sm ${currentCreditViewMode === 'list' ? 'btn-success' : 'btn-ghost'}" onclick="setCreditViewMode('list')" style="padding:4px 12px;font-size:0.8rem;" title="Table / List View">
              <i class="fa-solid fa-list-ul" style="margin-right:4px;"></i> List View
            </button>
            <button class="btn btn-sm ${currentCreditViewMode === 'grid' ? 'btn-success' : 'btn-ghost'}" onclick="setCreditViewMode('grid')" style="padding:4px 12px;font-size:0.8rem;" title="Cards Grid View">
              <i class="fa-solid fa-table-cells-large" style="margin-right:4px;"></i> Cards View
            </button>
          </div>
        </div>
      </div>

      <!-- Profiles Container (List or Grid) -->
      <div id="creditCardsContainer">
        ${renderCreditProfiles(allCreditProfiles, user)}
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading credit profiles: ${err.message}</p>`;
  }
}

function renderCreditProfiles(profiles, user) {
  if (!profiles.length) {
    return `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-book-bookmark"></i></div><p>No credit customer profiles found.</p></div>`;
  }

  if (currentCreditViewMode === 'list') {
    return `
      <div class="card" style="padding:0;overflow:hidden;border:1px solid var(--border);">
        <div class="card-body table-responsive" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th style="min-width:180px;">Customer / Khata — کھاتے دار</th>
                <th>Status — حیثیت</th>
                <th>Remaining Due — بقایا رقم</th>
                <th>Total Udhaar — کل ادھار</th>
                <th>Total Wasooli — وصول شدہ</th>
                <th>Due Date — واپسی تاریخ</th>
                <th style="text-align:center;min-width:240px;">Quick Actions — ایکشن</th>
              </tr>
            </thead>
            <tbody>
              ${profiles.map(p => {
                const isOverdue = p.status === 'overdue';
                const isCleared = p.remaining_balance <= 0;

                return `
                  <tr style="${isOverdue ? 'background:rgba(255,59,92,0.06);' : (isCleared ? 'background:rgba(0,255,136,0.03);' : '')}">
                    <td>
                      <div style="font-size:1.05rem;font-weight:800;color:var(--text-primary);">
                        <i class="fa-solid fa-user" style="color:var(--neon-cyan);margin-right:6px;font-size:0.9rem;"></i>${p.full_name}
                      </div>
                      <div style="margin-top:2px;">
                        <a href="tel:${p.phone}" class="customer-phone-link" style="font-size:0.8rem;color:var(--neon-cyan);">
                          <i class="fa-solid fa-phone" style="margin-right:3px;"></i>${p.phone}
                        </a>
                      </div>
                      ${p.notes ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;"><i class="fa-solid fa-note-sticky" style="margin-right:3px;"></i>${p.notes}</div>` : ''}
                    </td>
                    <td>
                      ${isOverdue ? '<span class="badge badge-danger"><i class="fa-solid fa-triangle-exclamation"></i> Overdue</span>' :
                        isCleared ? '<span class="badge badge-success"><i class="fa-solid fa-check"></i> Cleared</span>' :
                        '<span class="badge badge-warning"><i class="fa-solid fa-clock"></i> Pending</span>'}
                    </td>
                    <td>
                      ${isCleared ? `
                        <span class="badge badge-success" style="font-size:0.85rem;font-weight:700;"><i class="fa-solid fa-check"></i> Rs. 0 (Cleared)</span>
                      ` : `
                        <strong style="font-size:1.2rem;color:${isOverdue ? 'var(--neon-red)' : 'var(--neon-gold)'};">
                          ${formatCurrency(p.remaining_balance)}
                        </strong>
                      `}
                    </td>
                    <td>
                      <span style="font-size:0.92rem;color:var(--text-secondary);font-weight:600;">${formatCurrency(p.total_udhaar)}</span>
                    </td>
                    <td>
                      <span style="font-size:0.92rem;color:var(--neon-green);font-weight:700;">+${formatCurrency(p.total_wasooli)}</span>
                    </td>
                    <td>
                      <div style="font-size:0.85rem;font-weight:600;color:${isOverdue ? 'var(--neon-red)' : 'var(--neon-cyan)'};">
                        <i class="fa-regular fa-calendar" style="margin-right:4px;"></i>${p.due_date ? formatDate(p.due_date) : 'Not specified'}
                      </div>
                      ${isOverdue ? '<div style="font-size:0.72rem;color:var(--neon-red);font-weight:700;">Payment Past Due!</div>' : ''}
                    </td>
                    <td style="text-align:center;">
                      <div class="flex gap-2 justify-center" style="flex-wrap:wrap;">
                        <button class="btn btn-success btn-sm" style="font-weight:700;padding:5px 10px;" onclick="openWasooliModal(${p.id}, '${p.full_name}', ${p.remaining_balance})" title="Receive Cash/Online Wasooli">
                          <i class="fa-solid fa-hand-holding-dollar" style="margin-right:3px;"></i> Wasooli (وصولی)
                        </button>
                        <button class="btn btn-outline btn-sm" style="padding:5px 10px;" onclick="openAddUdhaarModal(${p.id}, '${p.full_name}')" title="Add Manual Udhaar">
                          <i class="fa-solid fa-plus" style="margin-right:3px;"></i> +Udhaar
                        </button>
                        <button class="btn btn-ghost btn-sm" style="color:var(--neon-cyan);padding:5px 8px;" onclick="viewCustomerHistory(${p.id})" title="View Complete Ledger">
                          <i class="fa-solid fa-file-lines" style="margin-right:3px;"></i> Ledger
                        </button>
                        ${user?.role === 'admin' ? `
                          <button class="btn btn-ghost btn-sm" style="color:var(--neon-red);padding:5px 8px;" onclick="deleteCreditProfile(${p.id})" title="Delete Profile">
                            <i class="fa-solid fa-trash-can"></i>
                          </button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // Grid Cards View
  return `
    <div class="credit-grid">
      ${profiles.map(p => {
        const isOverdue = p.status === 'overdue';
        const isCleared = p.remaining_balance <= 0;

        return `
          <div class="credit-card ${isOverdue ? 'overdue' : (isCleared ? 'cleared' : '')}">
            <div class="flex justify-between items-center">
              <div>
                <h3 style="font-size:1.15rem;font-weight:800">${p.full_name}</h3>
                <a href="tel:${p.phone}" class="customer-phone-link"><i class="fa-solid fa-phone" style="margin-right:4px;"></i> ${p.phone}</a>
              </div>
              <div>
                ${isOverdue ? '<span class="badge badge-danger"><i class="fa-solid fa-triangle-exclamation"></i> Overdue</span>' :
                  isCleared ? '<span class="badge badge-success"><i class="fa-solid fa-check"></i> Cleared</span>' :
                  '<span class="badge badge-warning">Pending</span>'}
              </div>
            </div>

            <div class="credit-balance-display">
              ${formatCurrency(p.remaining_balance)}
            </div>
            <div style="font-size:0.78rem;color:var(--text-muted);display:flex;justify-content:space-between;">
              <span>Total: ${formatCurrency(p.total_udhaar)}</span>
              <span>Paid: ${formatCurrency(p.total_wasooli)}</span>
            </div>

            <div style="margin-top:10px;padding:8px;background:#141414;border-radius:8px;font-size:0.8rem;border:1px solid var(--border);">
              <div style="color:var(--text-secondary)">
                Due Date: <strong style="color:${isOverdue ? 'var(--neon-red)' : 'var(--neon-cyan)'}">${p.due_date ? formatDate(p.due_date) : 'Not specified'}</strong>
              </div>
              ${p.notes ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Notes: ${p.notes}</div>` : ''}
            </div>

            <!-- Action Buttons -->
            <div class="flex gap-2 mt-4" style="flex-wrap:wrap;">
              <button class="btn btn-success btn-sm" style="flex:1;min-width:120px;" onclick="openWasooliModal(${p.id}, '${p.full_name}', ${p.remaining_balance})">
                <i class="fa-solid fa-hand-holding-dollar" style="margin-right:4px;"></i> Wasooli (وصولی)
              </button>
              <button class="btn btn-outline btn-sm" onclick="openAddUdhaarModal(${p.id}, '${p.full_name}')">
                <i class="fa-solid fa-plus" style="margin-right:4px;"></i> Udhaar
              </button>
              <button class="btn btn-ghost btn-sm" onclick="viewCustomerHistory(${p.id})">
                <i class="fa-solid fa-file-lines" style="margin-right:4px;"></i> Ledger
              </button>
              ${user?.role === 'admin' ? `
                <button class="btn btn-ghost btn-sm" style="color:var(--neon-red)" onclick="deleteCreditProfile(${p.id})"><i class="fa-solid fa-trash-can"></i></button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function filterCreditCards() {
  const search = document.getElementById('creditSearch')?.value.toLowerCase() || '';
  const status = document.getElementById('creditStatusFilter')?.value || '';
  const user = getUser();

  const filtered = allCreditProfiles.filter(p => {
    const matchSearch = !search || p.full_name.toLowerCase().includes(search) || p.phone.includes(search);
    const matchStatus = !status || p.status === status;
    return matchSearch && matchStatus;
  });

  const container = document.getElementById('creditCardsContainer');
  if (container) container.innerHTML = renderCreditProfiles(filtered, user);
}

function updateWasooliBalanceDisplay(profId) {
  const sel = document.getElementById('wasooliProfileSelect');
  const opt = sel?.options[sel.selectedIndex];
  const bal = opt ? parseFloat(opt.dataset.bal || 0) : 0;
  const box = document.getElementById('wasooliDynamicBalBox');
  const valEl = document.getElementById('wasooliBalValue');
  const amtInp = document.getElementById('wasooliAmount');
  if (box && valEl) {
    box.style.display = profId ? '' : 'none';
    valEl.textContent = formatCurrency(bal);
  }
  if (amtInp && bal > 0) amtInp.value = bal;
}

// ── Open Wasooli (Payment Collection) Modal ────────────────
async function openWasooliModal(profileId = null, name = '', currentBalance = 0) {
  wasooliPaymentProof = null;
  let profiles = allCreditProfiles;
  if (!profiles || profiles.length === 0) {
    const res = await get('/credit/profiles');
    profiles = res?.data || [];
    allCreditProfiles = profiles;
  }

  const selectedProfile = profileId ? profiles.find(p => p.id == profileId) : null;
  const initialBal = selectedProfile ? selectedProfile.remaining_balance : (currentBalance || 0);

  openModal(`<i class="fa-solid fa-hand-holding-dollar" style="color:var(--neon-green);margin-right:6px;"></i> Record Wasooli — ادھار وصولی`, `
    ${!profileId ? `
      <div class="form-group mb-3">
        <label>Select Customer Profile — کھاتہ دار منتخب کریں *</label>
        <select id="wasooliProfileSelect" onchange="updateWasooliBalanceDisplay(this.value)">
          <option value="">-- Choose Customer --</option>
          ${profiles.filter(p => p.remaining_balance > 0).map(p => `
            <option value="${p.id}" data-bal="${p.remaining_balance}">${p.full_name} (${p.phone}) — Balance: Rs.${p.remaining_balance}</option>
          `).join('')}
        </select>
      </div>
    ` : `
      <input type="hidden" id="wasooliProfileSelect" value="${profileId}">
      <div style="text-align:center;padding:6px 0 16px;">
        <div style="font-weight:700;font-size:1.1rem;color:var(--neon-cyan);">${name}</div>
        <div class="text-muted text-sm">Remaining Due Balance:</div>
        <div style="font-size:2rem;font-weight:800;color:var(--neon-red);margin:4px 0;" id="wasooliBalDisplay">${formatCurrency(initialBal)}</div>
      </div>
    `}

    <div id="wasooliDynamicBalBox" style="${!profileId ? 'display:none;' : ''}text-align:center;padding:4px 0 12px;">
      <div class="text-muted text-sm">Current Balance Due:</div>
      <div style="font-size:1.8rem;font-weight:800;color:var(--neon-red);margin:2px 0;" id="wasooliBalValue">${formatCurrency(initialBal)}</div>
    </div>

    <div class="form-group">
      <label>Amount Received (Rs.) — موصول رقم *</label>
      <input type="number" id="wasooliAmount" value="${initialBal > 0 ? initialBal : ''}" placeholder="Enter amount received" min="1">
    </div>

    <!-- Payment Tabs -->
    <label>Payment Method — ادائیگی کا طریقہ</label>
    <div class="payment-methods-tabs">
      <div class="pm-tab active" id="wPmCash" onclick="selectWasooliPm('cash')"><i class="fa-solid fa-money-bill-wave" style="margin-right:4px;"></i> Cash</div>
      <div class="pm-tab" id="wPmOnline" onclick="selectWasooliPm('online')"><i class="fa-solid fa-mobile-screen" style="margin-right:4px;"></i> Online Transfer</div>
    </div>

    <div id="wasooliProofSection" class="hidden">
      <label>Upload Online Transfer Screenshot</label>
      <div class="screenshot-upload-box" onclick="document.getElementById('wasooliProofInput').click()">
        <input type="file" id="wasooliProofInput" accept="image/*" class="hidden" onchange="handleWasooliProofSelect(event)">
        <div id="wasooliProofPh"><i class="fa-solid fa-camera" style="font-size:1.8rem;color:var(--neon-cyan);"></i><p style="font-size:0.85rem;color:var(--neon-cyan);margin-top:4px;">Upload payment receipt</p></div>
        <img id="wasooliProofPreview" class="screenshot-preview-thumb hidden" src="">
      </div>
    </div>

    <div class="form-group mt-3">
      <label>Notes (Optional)</label>
      <input type="text" id="wasooliNotes" placeholder="e.g. Paid in full / partial recovery">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-success btn-lg" onclick="submitUniversalWasooli(${profileId || 'null'})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Wasooli (وصولی محفوظ کریں)</button>
  `);
}

let selectedWasooliPm = 'cash';
function selectWasooliPm(mode) {
  selectedWasooliPm = mode;
  document.getElementById('wPmCash')?.classList.toggle('active', mode === 'cash');
  document.getElementById('wPmOnline')?.classList.toggle('active', mode === 'online');
  document.getElementById('wasooliProofSection')?.classList.toggle('hidden', mode !== 'online');
}

async function handleWasooliProofSelect(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    wasooliPaymentProof = await fileToBase64(file);
    const imgEl = document.getElementById('wasooliProofPreview');
    const phEl = document.getElementById('wasooliProofPh');
    if (imgEl && phEl) {
      imgEl.src = wasooliPaymentProof;
      imgEl.classList.remove('hidden');
      phEl.classList.add('hidden');
    }
  } catch (err) {
    toast('Error reading screenshot', 'error');
  }
}

async function submitUniversalWasooli(defaultProfileId = null) {
  const profileId = defaultProfileId || document.getElementById('wasooliProfileSelect')?.value;
  const amount = parseFloat(document.getElementById('wasooliAmount')?.value || 0);
  const notes = document.getElementById('wasooliNotes')?.value.trim();

  if (!profileId) return toast('Please select a customer profile', 'warning');
  if (!amount || amount <= 0) return toast('Please enter a valid amount', 'warning');

  const res = await post('/credit/wasooli', {
    credit_profile_id: parseInt(profileId),
    amount,
    payment_method: selectedWasooliPm,
    payment_proof_image: wasooliPaymentProof,
    notes
  });

  if (res?.success) {
    toast(`Wasooli of ${formatCurrency(amount)} recorded!`, 'success');
    closeModal();
    if (typeof window.renderCredit === 'function') renderCredit();
    if (typeof window.renderTables === 'function') renderTables();
  } else {
    toast(res?.message || 'Error recording wasooli', 'error');
  }
}

// ── Open Add Udhaar Modal ──────────────────────────────────
function openAddUdhaarModal(profileId, name) {
  openModal(`<i class="fa-solid fa-plus" style="color:var(--neon-gold);margin-right:6px;"></i> Add Udhaar — ${name}`, `
    <div class="form-group">
      <label>Udhaar Amount (Rs.) — ادھار رقم *</label>
      <input type="number" id="addUdhaarAmount" placeholder="Enter amount" min="1">
    </div>

    <div class="form-group">
      <label>New Due Date — واپسی کی تاریخ</label>
      <input type="date" id="addUdhaarDueDate" value="${new Date(Date.now() + 7*86400000).toISOString().split('T')[0]}">
    </div>

    <div class="form-group">
      <label>Reason / Notes</label>
      <input type="text" id="addUdhaarNotes" placeholder="e.g. Played frames, borrowed amount">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitAddUdhaar(${profileId})"><i class="fa-solid fa-plus" style="margin-right:4px;"></i> Add Udhaar</button>
  `);
}

async function submitAddUdhaar(profileId) {
  const amount = document.getElementById('addUdhaarAmount')?.value;
  const due_date = document.getElementById('addUdhaarDueDate')?.value;
  const notes = document.getElementById('addUdhaarNotes')?.value;

  if (!amount || parseFloat(amount) <= 0) {
    return toast('Please enter a valid amount', 'warning');
  }

  const res = await post('/credit/add-udhaar', {
    credit_profile_id: profileId,
    amount: parseFloat(amount),
    due_date,
    notes
  });

  if (res?.success) {
    toast(res.message, 'success');
    closeModal();
    renderCredit();
  } else {
    toast(res?.message || 'Error adding udhaar', 'error');
  }
}

// ── Open New Customer Profile Modal ────────────────────────
function openNewProfileModal() {
  const nextWeek = new Date(Date.now() + 7*86400000).toISOString().split('T')[0];

  openModal(`<i class="fa-solid fa-user-plus" style="color:var(--neon-cyan);margin-right:6px;"></i> New Credit Profile (نیا کھاتہ)`, `
    <div class="form-row">
      <div class="form-group">
        <label>Customer Full Name *</label>
        <input type="text" id="newProfName" placeholder="e.g. Usman Malik">
      </div>
      <div class="form-group">
        <label>Phone Number *</label>
        <input type="text" id="newProfPhone" placeholder="e.g. 0300-1234567">
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Initial Opening Udhaar (Rs.)</label>
        <input type="number" id="newProfInitial" placeholder="0" min="0">
      </div>
      <div class="form-group">
        <label>Promised Due Date</label>
        <input type="date" id="newProfDueDate" value="${nextWeek}">
      </div>
    </div>

    <div class="form-group">
      <label>Notes / Address</label>
      <textarea id="newProfNotes" placeholder="Optional notes..."></textarea>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitNewProfile()"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Create Profile</button>
  `);
}

async function submitNewProfile() {
  const full_name = document.getElementById('newProfName')?.value.trim();
  const phone = document.getElementById('newProfPhone')?.value.trim();
  const initial_udhaar = document.getElementById('newProfInitial')?.value || 0;
  const due_date = document.getElementById('newProfDueDate')?.value;
  const notes = document.getElementById('newProfNotes')?.value;

  if (!full_name || !phone) {
    return toast('Full Name and Phone Number are required', 'warning');
  }

  const res = await post('/credit/profiles', {
    full_name,
    phone,
    initial_udhaar,
    due_date,
    notes
  });

  if (res?.success) {
    toast('Profile created successfully!', 'success');
    closeModal();
    renderCredit();
  } else {
    toast(res?.message || 'Error creating profile', 'error');
  }
}

// ── View Customer Ledger ───────────────────────────────────
async function viewCustomerHistory(profileId) {
  const res = await get(`/credit/profile/${profileId}`);
  if (!res?.success) return toast('Failed to load ledger', 'error');

  const p = res.data.profile;
  const txs = res.data.transactions || [];

  openModal(`<i class="fa-solid fa-file-lines" style="color:var(--neon-cyan);margin-right:6px;"></i> Customer Ledger (کھاتہ تفصیلات) — ${p.full_name}`, `
    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:10px;background:#141414;border:1px solid var(--border);border-radius:10px;padding:12px;text-align:center;margin-bottom:16px;">
      <div>
        <div class="text-muted text-sm">Total Udhaar Taken (کل ادھار)</div>
        <div style="font-weight:800;color:var(--text-primary);font-size:1.15rem;margin-top:2px;">${formatCurrency(p.total_udhaar)}</div>
      </div>
      <div>
        <div class="text-muted text-sm">Total Paid (کل وصول شدہ)</div>
        <div style="font-weight:800;color:var(--neon-green);font-size:1.15rem;margin-top:2px;">+${formatCurrency(p.total_wasooli)}</div>
      </div>
      <div>
        <div class="text-muted text-sm">Remaining Due (خالص بقایا)</div>
        <div style="font-weight:800;color:${p.remaining_balance > 0 ? 'var(--neon-red)' : 'var(--neon-green)'};font-size:1.25rem;margin-top:2px;">
          ${formatCurrency(p.remaining_balance)}
        </div>
      </div>
      <div>
        <div class="text-muted text-sm">Customer Phone</div>
        <div style="font-weight:700;color:var(--neon-cyan);font-size:0.95rem;margin-top:2px;">${p.phone}</div>
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <h4 style="font-size:0.95rem;font-weight:800;color:var(--neon-cyan);display:flex;align-items:center;gap:6px;">
        <i class="fa-solid fa-clock-rotate-left"></i> Complete Transaction & Purchase Timeline:
      </h4>
      <span class="badge badge-info" style="font-size:0.75rem;">${txs.length} Recorded Entries</span>
    </div>

    <div style="max-height:400px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;">
      ${txs.length === 0 ? '<div style="padding:24px;text-align:center;color:var(--text-muted);">No credit transactions recorded yet.</div>' : `
        <table class="data-table" style="margin:0;">
          <thead>
            <tr>
              <th style="min-width:130px;">Date & Time</th>
              <th>Type</th>
              <th style="min-width:240px;">Purchased Items / Bill Breakdown — تفصیلات و سامان</th>
              <th>Amount</th>
              <th>Method / Proof</th>
              <th>Staff / Cashier</th>
            </tr>
          </thead>
          <tbody>
            ${txs.map(t => {
              const isUdhaar = t.type === 'udhaar';
              return `
                <tr style="${isUdhaar ? 'background:rgba(255,59,92,0.03);' : 'background:rgba(0,255,136,0.03);'}">
                  <td>
                    <div style="font-weight:700;font-size:0.84rem;color:var(--text-primary);">
                      <i class="fa-regular fa-calendar" style="color:var(--neon-cyan);margin-right:4px;"></i>${formatDate(t.created_at)}
                    </div>
                    <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">
                      <i class="fa-regular fa-clock" style="margin-right:3px;"></i>${t.created_at ? (typeof formatTime12h === 'function' ? formatTime12h(t.created_at) : t.created_at.split(' ')[1] || '') : ''}
                    </div>
                  </td>
                  <td>
                    ${isUdhaar 
                      ? '<span class="badge badge-danger" style="font-weight:800;"><i class="fa-solid fa-arrow-trend-up"></i> +Udhaar</span>' 
                      : '<span class="badge badge-success" style="font-weight:800;"><i class="fa-solid fa-hand-holding-dollar"></i> ✓ Wasooli</span>'}
                  </td>
                  <td>
                    <div style="font-size:0.84rem;color:var(--text-primary);line-height:1.4;">
                      ${t.notes ? `
                        <div style="background:#181818;padding:6px 10px;border-radius:6px;border:1px solid #282828;color:var(--text-primary);">
                          ${t.notes}
                        </div>
                      ` : `<span style="color:var(--text-muted);font-size:0.8rem;">Direct manual entry</span>`}
                    </div>
                    ${t.source ? `<span class="badge badge-ghost" style="font-size:0.68rem;margin-top:4px;display:inline-block;">Source: ${t.source}</span>` : ''}
                  </td>
                  <td>
                    <strong style="font-size:1.15rem;color:${isUdhaar ? 'var(--neon-red)' : 'var(--neon-green)'};">
                      ${isUdhaar ? '+' : '-'}${formatCurrency(t.amount)}
                    </strong>
                  </td>
                  <td>
                    ${t.payment_method === 'online' ? `
                      <span class="badge badge-purple" style="cursor:pointer;" onclick="${t.payment_proof_image ? `openLightbox('${t.payment_proof_image}')` : 'toast(\'No screenshot attached\',\'info\')'}">
                        <i class="fa-solid fa-mobile-screen"></i> Online ${t.payment_proof_image ? '<i class="fa-solid fa-image" style="margin-left:2px;"></i>' : ''}
                      </span>
                    ` : (t.type === 'wasooli' ? '<span class="badge badge-success"><i class="fa-solid fa-money-bill-wave"></i> Cash</span>' : '<span class="badge badge-ghost">Credit Log</span>')}
                  </td>
                  <td>
                    <div style="font-size:0.82rem;font-weight:700;color:var(--text-primary);">${t.staff_name || 'Staff'}</div>
                    ${t.staff_shift ? `<span class="badge ${t.staff_shift === 'night' ? 'badge-purple' : 'badge-info'}" style="font-size:0.65rem;">${t.staff_shift} shift</span>` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `}
    </div>
  `, `<button class="btn btn-outline" onclick="closeModal()">Close</button>`);
}

async function deleteCreditProfile(id) {
  if (!confirm('Are you sure you want to delete this customer profile and its history?')) return;
  const res = await del(`/credit/profiles/${id}`);
  if (res?.success) {
    toast('Profile deleted', 'info');
    renderCredit();
  } else {
    toast(res?.message || 'Error', 'error');
  }
}

