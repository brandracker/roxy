// public/js/app.js — Core Client Utilities for Roxy Snooker Club
const API = '/api';

// ── Theme Manager (Light Mode Default with 1-Click Toggle) ────────
function getTheme() {
  return localStorage.getItem('roxy_theme') || 'light';
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('roxy_theme', theme);
  updateThemeToggleUI(theme);
}

function toggleTheme() {
  const current = getTheme();
  const next = current === 'dark' ? 'light' : 'dark';
  setTheme(next);
  toast(`Switched to ${next === 'light' ? '☀️ Light Mode' : '🌙 Dark Mode'}`, 'info');
}

function updateThemeToggleUI(theme) {
  const icon = document.getElementById('themeToggleIcon');
  const text = document.getElementById('themeToggleText');
  if (icon) icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  if (text) text.textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';
}

function initTheme() {
  const saved = getTheme();
  setTheme(saved);
}

initTheme();
window.getTheme = getTheme;
window.setTheme = setTheme;
window.toggleTheme = toggleTheme;

// ── Auth Token & State ─────────────────────────────────────
function getToken()      { return localStorage.getItem('roxy_token'); }
function setToken(token) { localStorage.setItem('roxy_token', token); }
function getUser()       { return JSON.parse(localStorage.getItem('roxy_user') || 'null'); }
function setUser(user)   { localStorage.setItem('roxy_user', JSON.stringify(user)); }
function clearAuth()     { localStorage.removeItem('roxy_token'); localStorage.removeItem('roxy_user'); }

// ── HTTP Helper with Offline-First Fallback ────────────────
async function http(method, path, body = null) {
  // If explicitly offline via browser navigator, use local engine
  if (!navigator.onLine && window.RoxySyncEngine) {
    if (method === 'GET') {
      if (path.includes('/sessions/active')) return { success: true, data: window.RoxySyncEngine.getLocalActiveSessions() };
      if (path.includes('/tables/entries')) return { success: true, data: window.RoxySyncEngine.getLocalEntries() };
    } else {
      return window.RoxySyncEngine.handleOptimisticOffline(path, method, body);
    }
  }

  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(getToken() ? { 'Authorization': `Bearer ${getToken()}` } : {})
    }
  };
  if (body) opts.body = JSON.stringify(body);

  try {
    const res = await fetch(API + path, opts);
    const data = await res.json().catch(() => null);

    if (res.status === 401 || res.status === 403) {
      if (path !== '/auth/login') {
        clearAuth();
        showLogin();
        toast('Session expired. Please login again.', 'warning');
        return null;
      }
    }

    // Cache successful responses locally for offline resilience
    if (res.ok && data?.success && window.RoxySyncEngine) {
      if (method === 'GET') {
        if (path.includes('/sessions/active')) window.RoxySyncEngine.saveLocalActiveSessions(data.data);
        if (path.includes('/tables/entries')) window.RoxySyncEngine.saveLocalEntries(data.data);
      }
    }

    return data;
  } catch (err) {
    console.warn('Network request failed, falling back to offline engine:', err);
    if (window.RoxySyncEngine) {
      if (method === 'GET') {
        if (path.includes('/sessions/active')) return { success: true, data: window.RoxySyncEngine.getLocalActiveSessions() };
        if (path.includes('/tables/entries')) return { success: true, data: window.RoxySyncEngine.getLocalEntries() };
      } else {
        return window.RoxySyncEngine.handleOptimisticOffline(path, method, body);
      }
    }
    toast('Working in Offline Mode ⚡', 'warning');
    return null;
  }
}

const get  = (path)       => http('GET', path);
const post = (path, body) => http('POST', path, body);
const put  = (path, body) => http('PUT', path, body);
const del  = (path)       => http('DELETE', path);

// ── Toast Notifications ───────────────────────────────────
function toast(msg, type = 'info') {
  const icons = {
    success: '<i class="fa-solid fa-circle-check" style="color:var(--neon-green)"></i>',
    error: '<i class="fa-solid fa-circle-xmark" style="color:var(--neon-red)"></i>',
    info: '<i class="fa-solid fa-circle-info" style="color:var(--neon-cyan)"></i>',
    warning: '<i class="fa-solid fa-triangle-exclamation" style="color:var(--neon-gold)"></i>'
  };
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `
    <span style="font-size:1.1rem">${icons[type] || '<i class="fa-solid fa-circle-info"></i>'}</span>
    <span style="flex:1;font-size:0.88rem;font-weight:600">${msg}</span>
  `;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(30px)';
    el.style.transition = 'all 0.3s';
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// ── Modal Helper ──────────────────────────────────────────
function openModal(title, bodyHTML, footerHTML = '') {
  document.getElementById('modalTitle').innerHTML = title;
  document.getElementById('modalBody').innerHTML = bodyHTML;
  document.getElementById('modalFooter').innerHTML = footerHTML;
  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal(e) {
  if (!e || e.target === document.getElementById('modalOverlay')) {
    document.getElementById('modalOverlay').classList.remove('open');
  }
}

// ── Image Lightbox (Admin & Staff Screenshot Preview) ─────
function openLightbox(imgSrc, title = 'Online Payment Screenshot Receipt') {
  if (!imgSrc) {
    return toast('No screenshot attached for this transaction', 'info');
  }
  const img = document.getElementById('lightboxImage') || document.getElementById('lightboxImg');
  if (img) img.src = imgSrc;
  const titleEl = document.getElementById('lightboxTitle');
  if (titleEl) titleEl.textContent = title;
  const dlBtn = document.getElementById('lightboxDownloadBtn');
  if (dlBtn) dlBtn.href = imgSrc;
  const box = document.getElementById('imageLightbox');
  if (box) box.classList.add('open');
}

function closeLightbox(e) {
  if (!e || e.target === document.getElementById('imageLightbox') || e.target.classList.contains('lightbox-close-btn') || e.target.tagName === 'BUTTON') {
    const box = document.getElementById('imageLightbox');
    if (box) box.classList.remove('open');
  }
}

// ── Image File to Base64 ──────────────────────────────────
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
  });
}

// ── Formatters ────────────────────────────────────────────
function formatCurrency(val) {
  return `Rs. ${parseFloat(val || 0).toLocaleString()}`;
}

function formatDate(str) {
  if (!str) return '—';
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const parts = str.split('T')[0].split(' ')[0].split('-');
    if (parts.length === 3) {
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      return `${parts[2]}-${months[parseInt(parts[1], 10) - 1]}-${parts[0]}`;
    }
  }
  return new Date(str).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(str) {
  if (!str) return '—';
  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return d.toLocaleString('en-PK', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });
  } catch(e) {
    return str;
  }
}

function formatExactTime(str) {
  if (!str) return '—';
  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return d.toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
  } catch(e) {
    return str;
  }
}

function formatTimeBadge(str) {
  if (!str) return '—';
  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    const time = d.toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
    const date = d.toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
    return `<div style="display:flex;flex-direction:column;gap:1px;line-height:1.2;">
      <span style="font-weight:700;color:var(--text-primary);font-family:monospace;font-size:0.84rem;"><i class="fa-solid fa-clock" style="margin-right:2px;font-size:0.75rem;color:var(--neon-cyan);"></i> ${time}</span>
      <span style="color:var(--text-muted);font-size:0.72rem;"><i class="fa-solid fa-calendar-days" style="margin-right:2px;font-size:0.68rem;"></i> ${date}</span>
    </div>`;
  } catch(e) {
    return str;
  }
}

// ── Page Router ───────────────────────────────────────────
const pages = {
  tables: {
    title: 'Tables Counter',
    subtitle: '1-click frame entry, double frame & century time calculator',
    render: () => typeof window.renderTables === 'function' && window.renderTables()
  },
  canteen: {
    title: 'Canteen POS',
    subtitle: 'Sell cigarettes & cold drinks (auto-deducts inventory stock)',
    render: () => typeof window.renderCanteen === 'function' && window.renderCanteen()
  },
  credit: {
    title: 'Udhaar & Wasooli',
    subtitle: 'Customer credit profiles, payments and balance tracker',
    render: () => typeof window.renderCredit === 'function' && window.renderCredit()
  },
  reminders: {
    title: 'Overdue Reminders',
    subtitle: 'Customers with pending udhaar past due date (call/contact)',
    render: () => typeof window.renderReminders === 'function' && window.renderReminders()
  },
  inventory: {
    title: 'Inventory Stock',
    subtitle: 'Live stock levels for canteen and club equipment',
    render: () => typeof window.renderInventory === 'function' && window.renderInventory()
  },
  reports: {
    title: 'Shift & Daily Reports',
    subtitle: 'Play counts, shift totals, and financial breakdown',
    render: () => typeof window.renderReports === 'function' && window.renderReports()
  },
  expenses: {
    title: 'Club Expenses & Salaries',
    subtitle: 'Admin only: Daily restock purchases, monthly bills, and staff salaries',
    render: () => typeof window.renderExpenses === 'function' && window.renderExpenses()
  },
  users: {
    title: 'Staff Accounts',
    subtitle: 'Admin only: Manage staff logins and access',
    render: () => typeof window.renderUsers === 'function' && window.renderUsers()
  }
};

function toggleMobileSidebar() {
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('sidebarBackdrop');
  if (!sb) return;
  const isOpen = sb.classList.toggle('open');
  if (bd) bd.classList.toggle('open', isOpen);
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebarBackdrop')?.classList.remove('open');
}

window.toggleMobileSidebar = toggleMobileSidebar;
window.closeMobileSidebar = closeMobileSidebar;

// Close on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeMobileSidebar();
    closeModal();
    closeLightbox();
  }
});

function navigate(pageName) {
  const p = pages[pageName];
  if (!p) return;

  closeMobileSidebar();

  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.querySelector(`.nav-item[data-page="${pageName}"]`)?.classList.add('active');

  document.querySelectorAll('.mobile-nav-btn').forEach(el => el.classList.remove('active'));
  document.querySelector(`.mobile-nav-btn[data-page="${pageName}"]`)?.classList.add('active');

  document.getElementById('pageTitle').textContent    = p.title;
  document.getElementById('pageSubtitle').textContent = p.subtitle;
  document.getElementById('pageActions').innerHTML    = '';

  const content = document.getElementById('pageContent');
  content.innerHTML = '<div class="text-center" style="padding:60px"><div class="spinner" style="margin:auto"></div></div>';
  content.className = 'page-enter';

  // Force re-animation
  void content.offsetWidth;
  if (typeof p.render === 'function') {
    p.render();
  }

  updateRemindersBadge();
}

// ── Overdue Reminders Badge ───────────────────────────────
async function updateRemindersBadge() {
  try {
    const res = await get('/credit/reminders');
    const badge = document.getElementById('remindersCountBadge');
    if (!badge) return;
    if (res?.data?.length > 0) {
      badge.textContent = res.data.length;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  } catch (e) {}
}

// ── Quick New Customer Helper (Inside Checkout / Canteen Modals) ───────
window.toggleQuickCustomerForm = function(targetSelectId = 'chkCreditProfileId') {
  const box = document.getElementById('quickCustomerBox') || document.getElementById('canteenQuickCustomerBox');
  if (!box) return;
  const isHidden = box.classList.contains('hidden');
  if (isHidden) {
    box.classList.remove('hidden');
    // Pre-fill name if customer name is available in modal
    const custNameInput = document.getElementById('quickCustName') || document.getElementById('canteenQuickCustName');
    if (custNameInput && !custNameInput.value) {
      const activeCust = document.getElementById('chkCustomerName')?.value || '';
      if (activeCust) custNameInput.value = activeCust;
    }
    // Set default due date to 7 days from today
    const dueDateInput = document.getElementById('quickCustDueDate') || document.getElementById('canteenQuickCustDueDate');
    if (dueDateInput && !dueDateInput.value) {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      dueDateInput.value = d.toISOString().split('T')[0];
    }
    custNameInput?.focus();
  } else {
    box.classList.add('hidden');
  }
};

window.submitQuickCustomer = async function(targetSelectId = 'chkCreditProfileId') {
  const nameEl  = document.getElementById('quickCustName') || document.getElementById('canteenQuickCustName');
  const phoneEl = document.getElementById('quickCustPhone') || document.getElementById('canteenQuickCustPhone');
  const dueEl   = document.getElementById('quickCustDueDate') || document.getElementById('canteenQuickCustDueDate');

  const full_name = nameEl?.value.trim();
  const phone     = phoneEl?.value.trim();
  const due_date  = dueEl?.value;

  if (!full_name) {
    toast('Customer name is required', 'error');
    nameEl?.focus();
    return;
  }
  if (!phone) {
    toast('Phone number is required for Udhaar account', 'error');
    phoneEl?.focus();
    return;
  }

  try {
    const res = await post('/credit/profiles', {
      full_name,
      phone,
      due_date: due_date || null
    });

    if (res?.success) {
      toast(`Customer profile "${full_name}" created!`, 'success');

      const newProfile = res.data || { id: res.profile_id, full_name, phone, remaining_balance: 0 };
      
      // Update creditProfiles array in window/memory if present
      if (typeof creditProfiles !== 'undefined' && Array.isArray(creditProfiles)) {
        creditProfiles.unshift(newProfile);
      }

      // Add to target select dropdown and select it
      const selectIds = [targetSelectId, 'chkCreditProfileId', 'canteenCreditProfileId', 'directSaleCreditProfileId'];
      selectIds.forEach(id => {
        const sel = document.getElementById(id);
        if (sel) {
          const opt = document.createElement('option');
          opt.value = newProfile.id;
          opt.textContent = `${newProfile.full_name} (${newProfile.phone}) — Balance: Rs.${newProfile.remaining_balance || 0}`;
          sel.appendChild(opt);
          sel.value = newProfile.id;
        }
      });

      // Hide the quick box and reset inputs
      const box = document.getElementById('quickCustomerBox') || document.getElementById('canteenQuickCustomerBox');
      if (box) box.classList.add('hidden');
      if (nameEl) nameEl.value = '';
      if (phoneEl) phoneEl.value = '';
    } else {
      toast(res?.message || 'Failed to create customer profile', 'error');
    }
  } catch(err) {
    toast('Network error creating customer profile', 'error');
  }
};

window.toggleCanteenQuickCustomer = function() {
  window.toggleQuickCustomerForm('canteenCreditProfileId');
};

window.submitCanteenQuickCustomer = function() {
  window.submitQuickCustomer('canteenCreditProfileId');
};

// ── Club Operational Time Engine (Client Ticking Clock & Server Sync) ──
const RoxyClock = {
  offsetMs: 0,
  autoSync: true,
  timezone: 'Asia/Karachi',
  lastServerFetch: 0,

  init() {
    this.fetchStatus();
    setInterval(() => this.tick(), 1000);
    // Re-sync with server every 2 minutes
    setInterval(() => this.fetchStatus(), 120000);
  },

  async fetchStatus() {
    try {
      const res = await http('GET', '/settings/time');
      if (res?.success && res.data) {
        this.offsetMs = res.data.time_offset_ms || 0;
        this.autoSync = res.data.auto_sync;
        this.timezone = res.data.timezone || 'Asia/Karachi';
        this.lastServerFetch = Date.now();
        this.tick();
      }
    } catch (e) {
      console.warn('RoxyClock sync error:', e);
    }
  },

  // Returns Date object calibrated to Pakistan Club Time
  getNow() {
    const localUtc = Date.now();
    return new Date(localUtc + this.offsetMs);
  },

  getClubDateString() {
    const d = this.getNow();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(d);
    const year = parts.find(p => p.type === 'year')?.value;
    const month = parts.find(p => p.type === 'month')?.value;
    const day = parts.find(p => p.type === 'day')?.value;
    return `${year}-${month}-${day}`;
  },

  getClubTimeFormatted12h() {
    const d = this.getNow();
    return d.toLocaleTimeString('en-PK', {
      timeZone: 'Asia/Karachi',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  },

  getClubFullFormatted() {
    const d = this.getNow();
    const dateStr = d.toLocaleDateString('en-PK', {
      timeZone: 'Asia/Karachi',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const timeStr = this.getClubTimeFormatted12h();
    return `${dateStr} · ${timeStr}`;
  },

  getClubCompactFormatted() {
    const d = this.getNow();
    if (window.innerWidth < 480) {
      return this.getClubTimeFormatted12h();
    }
    const dateStr = d.toLocaleDateString('en-PK', {
      timeZone: 'Asia/Karachi',
      day: '2-digit',
      month: 'short'
    });
    const timeStr = this.getClubTimeFormatted12h();
    return `${dateStr} · ${timeStr}`;
  },

  getOperationalShift() {
    const d = this.getNow();
    const hr = parseInt(new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      hour: 'numeric',
      hour12: false
    }).format(d));
    return (hr >= 8 && hr < 20) ? 'day' : 'night';
  },

  tick() {
    const disp = document.getElementById('clubClockDisplay');
    const badge = document.getElementById('clubClockShiftBadge');
    const dot = document.getElementById('clubClockLiveDot');
    if (disp) {
      const isNarrow = window.innerWidth < 640;
      disp.textContent = isNarrow ? this.getClubCompactFormatted() : this.getClubFullFormatted();
    }
    const shift = this.getOperationalShift();
    if (badge) {
      badge.textContent = shift === 'day' ? '☀️ DAY' : '🌙 NIGHT';
      badge.style.color = shift === 'day' ? 'var(--neon-cyan)' : 'var(--neon-amber)';
    }
    if (dot) {
      dot.style.background = this.autoSync ? '#10b981' : '#f59e0b';
      dot.style.boxShadow = this.autoSync ? '0 0 6px #10b981' : '0 0 6px #f59e0b';
    }
  }
};

window.RoxyClock = RoxyClock;
RoxyClock.init();

// ── Admin Club Date & Time Calibration Modal ─────────────────
window.openClubTimeCalibrationModal = async function() {
  const user = getUser();
  const isAdmin = user && user.role === 'admin';

  let statusData = {
    timezone: 'Asia/Karachi (PKT)',
    time_offset_minutes: 0,
    auto_sync: true,
    live_club_time: RoxyClock.getClubFullFormatted(),
    live_club_date: RoxyClock.getClubDateString(),
    shift: RoxyClock.getOperationalShift()
  };

  try {
    const res = await http('GET', '/settings/time');
    if (res?.success && res.data) {
      statusData = res.data;
    }
  } catch(e){}

  const isAuto = statusData.auto_sync;
  const offsetMins = statusData.time_offset_minutes || 0;

  const bodyHtml = `
    <div style="display:flex;flex-direction:column;gap:18px;">
      <!-- Current Live Operational Status Card -->
      <div style="background:var(--card-bg);border:1px solid ${isAuto ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'};border-radius:12px;padding:16px;box-shadow:var(--shadow-sm);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${isAuto ? '#10b981' : '#f59e0b'};box-shadow:0 0 8px ${isAuto ? '#10b981' : '#f59e0b'};"></span>
            <span style="font-weight:800;font-size:0.95rem;color:var(--text-primary);">Club Operational Clock</span>
          </div>
          <span class="badge ${isAuto ? 'badge-success' : 'badge-warning'}" style="font-size:0.72rem;padding:3px 8px;">
            ${isAuto ? '🟢 Live PKT Sync' : '⚙️ Custom Calibrated'}
          </span>
        </div>

        <div style="font-family:monospace;font-size:1.35rem;font-weight:900;color:var(--neon-cyan);letter-spacing:0.5px;text-align:center;padding:12px 0;background:rgba(2,132,199,0.06);border-radius:10px;border:1px solid rgba(2,132,199,0.15);margin-bottom:10px;" id="modalLiveClockPreview">
          ${statusData.live_club_time}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:0.8rem;color:var(--text-muted);">
          <div><i class="fa-solid fa-earth-asia" style="color:var(--neon-cyan);margin-right:4px;"></i> Timezone: <strong style="color:var(--text-primary);">${statusData.timezone}</strong></div>
          <div><i class="fa-solid fa-business-time" style="color:var(--neon-cyan);margin-right:4px;"></i> Active Shift: <strong style="color:var(--neon-cyan);text-transform:uppercase;">${statusData.shift}</strong></div>
          <div><i class="fa-solid fa-sliders" style="color:var(--neon-cyan);margin-right:4px;"></i> Offset: <strong style="color:var(--text-primary);">${offsetMins > 0 ? '+' : ''}${offsetMins} mins</strong></div>
          <div><i class="fa-solid fa-calendar-day" style="color:var(--neon-cyan);margin-right:4px;"></i> System Date: <strong style="color:var(--text-primary);">${statusData.live_club_date}</strong></div>
        </div>
      </div>

      ${!isAdmin ? `
        <div class="alert alert-info" style="font-size:0.82rem;padding:10px 14px;border-radius:8px;">
          <i class="fa-solid fa-circle-info" style="margin-right:6px;"></i>
          <strong>Staff View Only:</strong> All bills, stopwatches, canteen sales and daily reports automatically synchronize with the Club Owner's calibrated time feed.
        </div>
      ` : `
        <!-- Admin Adjustment Controls -->
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <label style="font-weight:700;font-size:0.88rem;color:var(--text-primary);margin:0;">Quick Quick Shifts / Calibration</label>
            <button class="btn btn-sm btn-outline" onclick="applyTimeCalibration({ sync_live: true })" style="font-size:0.78rem;color:#10b981;border-color:rgba(16,185,129,0.3);padding:4px 10px;">
              <i class="fa-solid fa-rotate" style="margin-right:4px;"></i> Reset to Live PKT
            </button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button class="btn btn-sm btn-ghost" onclick="applyTimeCalibration({ adjust_minutes: -60 })" style="flex:1;min-width:70px;border:1px solid var(--border-color);font-size:0.78rem;">-1 Hour</button>
            <button class="btn btn-sm btn-ghost" onclick="applyTimeCalibration({ adjust_minutes: -15 })" style="flex:1;min-width:70px;border:1px solid var(--border-color);font-size:0.78rem;">-15 Mins</button>
            <button class="btn btn-sm btn-ghost" onclick="applyTimeCalibration({ adjust_minutes: 15 })" style="flex:1;min-width:70px;border:1px solid var(--border-color);font-size:0.78rem;">+15 Mins</button>
            <button class="btn btn-sm btn-ghost" onclick="applyTimeCalibration({ adjust_minutes: 60 })" style="flex:1;min-width:70px;border:1px solid var(--border-color);font-size:0.78rem;">+1 Hour</button>
            <button class="btn btn-sm btn-ghost" onclick="applyTimeCalibration({ adjust_minutes: 1440 })" style="flex:1;min-width:70px;border:1px solid var(--border-color);font-size:0.78rem;">+1 Day</button>
            <button class="btn btn-sm btn-ghost" onclick="applyTimeCalibration({ adjust_minutes: -1440 })" style="flex:1;min-width:70px;border:1px solid var(--border-color);font-size:0.78rem;">-1 Day</button>
          </div>

          <div style="border-top:1px dashed var(--border-color);padding-top:12px;margin-top:4px;">
            <label style="font-weight:700;font-size:0.88rem;color:var(--text-primary);display:block;margin-bottom:8px;">
              Set Custom Exact Date & Time (Ticking Onward)
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" style="font-size:0.78rem;margin-bottom:4px;">Target Date</label>
                <input type="date" id="calibCustomDate" class="form-control" value="${statusData.live_club_date}">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" style="font-size:0.78rem;margin-bottom:4px;">Target Time (24h or PKT)</label>
                <input type="time" id="calibCustomTime" class="form-control" step="1">
              </div>
            </div>
            <p style="font-size:0.72rem;color:var(--text-muted);margin-top:6px;line-height:1.3;">
              💡 <em>Setting a custom date/time adjusts the club operational clock. The clock will immediately start ticking second-by-second onward from this point for all staff & counter bills.</em>
            </p>
          </div>
        </div>
      `}
    </div>
  `;

  const footerHtml = isAdmin ? `
    <button class="btn btn-ghost" onclick="closeModal()">Close</button>
    <button class="btn btn-primary" onclick="submitCustomDateCalibration()">
      <i class="fa-solid fa-check" style="margin-right:6px;"></i> Apply & Sync Onward
    </button>
  ` : `
    <button class="btn btn-primary" onclick="closeModal()">OK</button>
  `;

  openModal('🕒 Club Date & Time Management', bodyHtml, footerHtml);
};

window.applyTimeCalibration = async function(payload) {
  try {
    const res = await http('POST', '/settings/time', payload);
    if (res?.success) {
      toast(res.message || 'Club time calibrated! 🕒✅', 'success');
      await RoxyClock.fetchStatus();
      window.openClubTimeCalibrationModal();
      // If current page is tables or reports, re-render
      const activeNav = document.querySelector('.nav-item.active')?.dataset.page;
      if (activeNav === 'tables' && typeof window.renderTables === 'function') window.renderTables();
      if (activeNav === 'reports' && typeof window.renderReports === 'function') window.renderReports();
    } else {
      toast(res?.message || 'Failed to update club time', 'error');
    }
  } catch(e) {
    toast('Network error updating club time', 'error');
  }
};

window.submitCustomDateCalibration = function() {
  const dateVal = document.getElementById('calibCustomDate')?.value;
  const timeVal = document.getElementById('calibCustomTime')?.value;

  if (!dateVal) {
    return toast('Please select a target date', 'warning');
  }

  const finalTime = timeVal || '12:00:00';
  const customDateTimeStr = `${dateVal}T${finalTime.length === 5 ? finalTime + ':00' : finalTime}`;

  window.applyTimeCalibration({ custom_datetime: customDateTimeStr });
};

// ── PWA Installation & Service Worker ─────────────────────────
let deferredPwaPrompt = null;

function checkPwaDisplayMode() {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || 
                       window.navigator.standalone === true ||
                       document.referrer.includes('android-app://') ||
                       window.location.search.includes('source=pwa');
  
  if (isStandalone) {
    document.body.classList.add('pwa-mode');
  } else {
    document.body.classList.remove('pwa-mode');
  }

  const pwaBtn = document.getElementById('pwaInstallBtn');
  if (pwaBtn) {
    pwaBtn.style.display = isStandalone ? 'none' : 'flex';
  }
}

// Run immediately and on DOM readiness
checkPwaDisplayMode();
document.addEventListener('DOMContentLoaded', checkPwaDisplayMode);

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPwaPrompt = e;
  checkPwaDisplayMode();
});

window.addEventListener('appinstalled', () => {
  deferredPwaPrompt = null;
  const pwaBtn = document.getElementById('pwaInstallBtn');
  if (pwaBtn) pwaBtn.style.display = 'none';
  toast('Roxy Snooker App installed successfully! 🎉📱', 'success');
});

window.installPwaApp = async function() {
  if (!deferredPwaPrompt) {
    return toast('App can be installed directly from your browser menu ("Add to Home screen" / "Install App")', 'info');
  }
  deferredPwaPrompt.prompt();
  const { outcome } = await deferredPwaPrompt.userChoice;
  if (outcome === 'accepted') {
    toast('Roxy Snooker App is being installed! 📱', 'success');
  }
  deferredPwaPrompt = null;
  const pwaBtn = document.getElementById('pwaInstallBtn');
  if (pwaBtn) pwaBtn.style.display = 'none';
};

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    checkPwaDisplayMode();
    navigator.serviceWorker.register('/sw.js?v=55.0').then(reg => {
      reg.update().catch(() => {});
    }).catch(err => {
      console.warn('PWA Service Worker Registration:', err);
    });
  });
}


