// public/js/auth.js — Authentication UI & Session Handling
document.addEventListener('DOMContentLoaded', () => {
  const token = getToken();
  const user  = getUser();

  if (token && user) {
    showApp(user);
  } else {
    showLogin();
  }

  // Handle Login form submit
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('username').value.trim();
      const password = document.getElementById('password').value;
      const errEl    = document.getElementById('loginError');
      const btnText  = document.getElementById('loginBtnText');
      const spinner  = document.getElementById('loginSpinner');
      const btn      = document.getElementById('loginBtn');

      btnText.classList.add('hidden');
      spinner.classList.remove('hidden');
      btn.disabled = true;
      errEl.classList.add('hidden');

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (data && data.success) {
          setToken(data.token);
          setUser(data.user);
          toast(`Welcome, ${data.user.full_name}!`, 'success');
          showApp(data.user);
        } else {
          errEl.textContent = data.message || 'Login failed. Please check credentials.';
          errEl.classList.remove('hidden');
        }
      } catch (err) {
        errEl.textContent = 'Cannot connect to server. Please check your network.';
        errEl.classList.remove('hidden');
      } finally {
        btnText.classList.remove('hidden');
        spinner.classList.add('hidden');
        btn.disabled = false;
      }
    });
  }
});

function showLogin() {
  document.getElementById('loginPage').classList.remove('hidden');
  document.getElementById('appLayout').classList.add('hidden');
}

function showApp(user) {
  document.getElementById('loginPage').classList.add('hidden');
  document.getElementById('appLayout').classList.remove('hidden');

  // Sidebar profile info
  const nameEl = document.getElementById('sidebarUserName') || document.getElementById('userNameDisplay');
  const roleEl = document.getElementById('sidebarUserRole') || document.getElementById('userRoleDisplay');
  const avatarEl = document.getElementById('sidebarUserAvatar') || document.getElementById('userAvatar');
  const shiftTextEl = document.getElementById('sidebarShiftText');
  const shiftBadgeEl = document.getElementById('sidebarShiftBadge');

  if (nameEl) nameEl.textContent = user.full_name;
  if (roleEl) {
    if (user.role === 'admin') {
      roleEl.textContent = 'Club Owner (Admin)';
      if (avatarEl) {
        avatarEl.classList.add('admin');
        avatarEl.innerHTML = '<i class="fa-solid fa-crown"></i>';
      }
    } else {
      const shiftName = user.assigned_shift === 'night' ? 'Night Shift' : 'Day Shift';
      roleEl.textContent = `Staff (${shiftName})`;
      if (avatarEl) {
        avatarEl.classList.remove('admin');
        avatarEl.textContent = user.full_name.charAt(0).toUpperCase();
      }
    }
  }

  // Active shift badge
  const isNight = user.current_shift === 'night';
  if (shiftBadgeEl) {
    if (isNight) {
      shiftBadgeEl.className = 'shift-indicator night';
      shiftTextEl.innerHTML = '<i class="fa-solid fa-moon" style="margin-right:4px;"></i> Night Shift (8 PM - 4 AM)';
    } else {
      shiftBadgeEl.className = 'shift-indicator';
      shiftTextEl.innerHTML = '<i class="fa-solid fa-sun" style="margin-right:4px;"></i> Day Shift (8 AM - 8 PM)';
    }
  }

  // Show/Hide Admin-only links
  const adminElements = document.querySelectorAll('.admin-only');
  adminElements.forEach(el => {
    if (user.role === 'admin') {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });

  navigate('tables');
  updateRemindersBadge();
}

function logout() {
  clearAuth();
  showLogin();
  toast('Logged out successfully', 'info');
}
