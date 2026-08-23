// public/js/app.js — Core Client Utilities for Roxy Snooker Club
const API = '/api';

// ── Auth Token & State ─────────────────────────────────────
function getToken()      { return localStorage.getItem('roxy_token'); }
function setToken(token) { localStorage.setItem('roxy_token', token); }
function getUser()       { return JSON.parse(localStorage.getItem('roxy_user') || 'null'); }
function setUser(user)   { localStorage.setItem('roxy_user', JSON.stringify(user)); }
function clearAuth()     { localStorage.removeItem('roxy_token'); localStorage.removeItem('roxy_user'); }

// ── HTTP Helper ───────────────────────────────────────────
async function http(method, path, body = null) {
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
    const data = await res.json();

    if (res.status === 401 || res.status === 403) {
      if (path !== '/auth/login') {
        clearAuth();
        showLogin();
        toast('Session expired. Please login again.', 'warning');
        return null;
      }
    }
    return data;
  } catch (err) {
    console.error('Fetch error:', err);
    toast('Network connection error', 'error');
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

// ── Image Lightbox ────────────────────────────────────────
function openLightbox(imgSrc) {
  if (!imgSrc) return;
  document.getElementById('lightboxImg').src = imgSrc;
  document.getElementById('imageLightbox').classList.add('open');
}

function closeLightbox(e) {
  if (!e || e.target === document.getElementById('imageLightbox') || e.target.tagName === 'BUTTON') {
    document.getElementById('imageLightbox').classList.remove('open');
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
    title: 'Tables Counter — ٹیبل انٹری',
    subtitle: '1-click frame entry, double frame & century time calculator',
    render: () => typeof window.renderTables === 'function' && window.renderTables()
  },
  canteen: {
    title: 'Canteen POS — کینٹین و کولڈ ڈرنکس',
    subtitle: 'Sell cigarettes & cold drinks (auto-deducts inventory stock)',
    render: () => typeof window.renderCanteen === 'function' && window.renderCanteen()
  },
  credit: {
    title: 'Udhaar & Wasooli — ادھار و وصولی',
    subtitle: 'Customer credit profiles, payments and balance tracker',
    render: () => typeof window.renderCredit === 'function' && window.renderCredit()
  },
  reminders: {
    title: 'Overdue Reminders — ادھار یاد دہانی',
    subtitle: 'Customers with pending udhaar past due date (call/contact)',
    render: () => typeof window.renderReminders === 'function' && window.renderReminders()
  },
  inventory: {
    title: 'Inventory Stock — سامان و انوینٹری',
    subtitle: 'Live stock levels for canteen and club equipment',
    render: () => typeof window.renderInventory === 'function' && window.renderInventory()
  },
  reports: {
    title: 'Shift & Daily Reports — روزانہ رپورٹ',
    subtitle: 'Play counts, shift totals, and financial breakdown',
    render: () => typeof window.renderReports === 'function' && window.renderReports()
  },
  expenses: {
    title: 'Club Expenses & Salaries — اخراجات اور تنخواہیں',
    subtitle: 'Admin only: Daily restock purchases, monthly bills, and staff salaries',
    render: () => typeof window.renderExpenses === 'function' && window.renderExpenses()
  },
  users: {
    title: 'Staff Accounts — عملہ اکاؤنٹس',
    subtitle: 'Admin only: Manage staff logins and access',
    render: () => typeof window.renderUsers === 'function' && window.renderUsers()
  }
};

function navigate(pageName) {
  const p = pages[pageName];
  if (!p) return;

  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.querySelector(`[data-page="${pageName}"]`)?.classList.add('active');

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

// ── Quick Fill Helper for Login ───────────────────────────
function quickFill(user, pass) {
  document.getElementById('username').value = user;
  document.getElementById('password').value = pass;
}

