// public/js/users.js — Staff Accounts & Access Management (Admin Only)
window.renderUsers = renderUsers;
async function renderUsers() {
  const content = document.getElementById('pageContent');
  const user = getUser();

  if (user?.role !== 'admin') {
    content.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-lock"></i></div><p>Admin Access Only</p></div>`;
    return;
  }

  document.getElementById('pageActions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="openAddStaffModal()"><i class="fa-solid fa-user-plus" style="margin-right:4px;"></i> Add Staff Member</button>
  `;

  try {
    const res = await get('/auth/users');
    const users = res?.data || [];

    content.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title"><i class="fa-solid fa-users-gear" style="color:var(--neon-cyan);margin-right:6px;"></i> Club Staff & Admin Accounts — عملہ اکاؤنٹس</div>
        </div>
        <div class="card-body" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Full Name</th>
                <th>Username</th>
                <th>Role</th>
                <th>Shift Assigned</th>
                <th>Monthly Salary</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${users.map((u, i) => `
                <tr>
                  <td>${i + 1}</td>
                  <td><strong>${u.full_name}</strong></td>
                  <td><code style="color:var(--neon-cyan)">${u.username}</code></td>
                  <td>
                    ${u.role === 'admin' ? '<span class="badge badge-warning"><i class="fa-solid fa-shield-halved"></i> Admin</span>' : '<span class="badge badge-info"><i class="fa-solid fa-user-tie"></i> Staff</span>'}
                  </td>
                  <td>
                    ${u.shift === 'day' ? '<span class="badge badge-info">Day (8 AM - 8 PM)</span>' :
                      u.shift === 'night' ? '<span class="badge badge-purple">Night (8 PM - 4 AM)</span>' :
                      '<span class="badge badge-success">All Access</span>'}
                  </td>
                  <td>
                    <strong style="color:var(--neon-gold)">${u.monthly_salary > 0 ? formatCurrency(u.monthly_salary) : '—'}</strong>
                  </td>
                  <td>
                    <span class="badge ${u.is_active ? 'badge-success' : 'badge-danger'}">
                      ${u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <button class="btn btn-ghost btn-sm" onclick="openEditStaffModal(${u.id}, '${u.full_name}', '${u.role}', '${u.shift}', ${u.monthly_salary || 0}, ${u.is_active})">
                      <i class="fa-solid fa-pen-to-square" style="margin-right:4px;"></i> Edit
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading staff: ${err.message}</p>`;
  }
}

function openAddStaffModal() {
  openModal(`<i class="fa-solid fa-user-plus" style="color:var(--neon-cyan);margin-right:6px;"></i> Add New Staff Account`, `
    <div class="form-row">
      <div class="form-group">
        <label>Full Name *</label>
        <input type="text" id="newStaffName" placeholder="e.g. Zahid Anees">
      </div>
      <div class="form-group">
        <label>Username *</label>
        <input type="text" id="newStaffUser" placeholder="e.g. zahid">
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Password *</label>
        <input type="password" id="newStaffPass" placeholder="e.g. zahid123">
      </div>
      <div class="form-group">
        <label>Assigned Shift</label>
        <select id="newStaffShift">
          <option value="day">Day Shift (8:00 AM - 8:00 PM)</option>
          <option value="night">Night Shift (8:00 PM - 4:00 AM)</option>
          <option value="all">All Shifts</option>
        </select>
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Monthly Salary (Rs.)</label>
        <input type="number" id="newStaffSalary" placeholder="e.g. 25000">
      </div>
      <div class="form-group">
        <label>Role</label>
        <select id="newStaffRole">
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
      </div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitAddStaff()"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Create Account</button>
  `);
}

async function submitAddStaff() {
  const full_name = document.getElementById('newStaffName')?.value.trim();
  const username = document.getElementById('newStaffUser')?.value.trim();
  const password = document.getElementById('newStaffPass')?.value;
  const shift = document.getElementById('newStaffShift')?.value;
  const monthly_salary = document.getElementById('newStaffSalary')?.value || 0;
  const role = document.getElementById('newStaffRole')?.value;

  if (!full_name || !username || !password) {
    return toast('Full Name, Username, and Password are required', 'warning');
  }

  const res = await post('/auth/users', {
    full_name,
    username,
    password,
    shift,
    monthly_salary: parseFloat(monthly_salary),
    role
  });

  if (res?.success) {
    toast('Staff account created successfully', 'success');
    closeModal();
    renderUsers();
  } else {
    toast(res?.message || 'Error creating account', 'error');
  }
}

function openEditStaffModal(id, name, role, shift, salary, isActive) {
  openModal(`<i class="fa-solid fa-user-pen" style="color:var(--neon-gold);margin-right:6px;"></i> Edit Account — ${name}`, `
    <div class="form-row">
      <div class="form-group">
        <label>Full Name</label>
        <input type="text" id="editStaffName" value="${name}">
      </div>
      <div class="form-group">
        <label>Assigned Shift</label>
        <select id="editStaffShift">
          <option value="day" ${shift === 'day' ? 'selected' : ''}>Day Shift (8 AM - 8 PM)</option>
          <option value="night" ${shift === 'night' ? 'selected' : ''}>Night Shift (8 PM - 4 AM)</option>
          <option value="all" ${shift === 'all' ? 'selected' : ''}>All Shifts</option>
        </select>
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Monthly Salary (Rs.)</label>
        <input type="number" id="editStaffSalary" value="${salary}">
      </div>
      <div class="form-group">
        <label>Account Status</label>
        <select id="editStaffStatus">
          <option value="1" ${isActive ? 'selected' : ''}>Active</option>
          <option value="0" ${!isActive ? 'selected' : ''}>Inactive / Disabled</option>
        </select>
      </div>
    </div>

    <div class="form-group">
      <label>New Password (leave empty to keep current)</label>
      <input type="password" id="editStaffPass" placeholder="Enter new password to change">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitEditStaff(${id})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Changes</button>
  `);
}

async function submitEditStaff(id) {
  const full_name = document.getElementById('editStaffName')?.value.trim();
  const shift = document.getElementById('editStaffShift')?.value;
  const monthly_salary = document.getElementById('editStaffSalary')?.value;
  const is_active = parseInt(document.getElementById('editStaffStatus')?.value);
  const password = document.getElementById('editStaffPass')?.value || undefined;

  const res = await put(`/auth/users/${id}`, {
    full_name,
    shift,
    monthly_salary: parseFloat(monthly_salary) || 0,
    is_active,
    password
  });

  if (res?.success) {
    toast('Account updated successfully', 'success');
    closeModal();
    renderUsers();
  } else {
    toast(res?.message || 'Error updating account', 'error');
  }
}

