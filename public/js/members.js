// public/js/members.js
let allMembers = [];

async function renderMembers() {
  const content = document.getElementById('pageContent');
  document.getElementById('pageActions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="showAddMemberModal()"><i class="fa-solid fa-user-plus" style="margin-right:4px;"></i> Register Member</button>
  `;

  try {
    const [membersRes, typesRes] = await Promise.all([get('/members'), get('/members/types')]);
    allMembers = membersRes.data || [];
    const types = typesRes.data || [];

    content.innerHTML = `
      <div class="toolbar">
        <div class="search-box">
          <span class="search-icon"><i class="fa-solid fa-magnifying-glass"></i></span>
          <input type="text" id="memberSearch" placeholder="Search by name or phone..." oninput="filterMembers()">
        </div>
        <select id="memberStatusFilter" onchange="filterMembers()">
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="suspended">Suspended</option>
        </select>
        <span style="color:var(--text-muted);font-size:0.85rem">${allMembers.length} members</span>
      </div>

      <div class="card">
        <div class="card-body" style="padding:0">
          <table class="data-table" id="membersTable">
            <thead>
              <tr>
                <th>#</th>
                <th>Name — نام</th>
                <th>Phone — فون</th>
                <th>Membership</th>
                <th>Expires — ختم</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="membersTbody">
              ${renderMemberRows(allMembers)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error: ${err.message}</p>`;
  }
}

function renderMemberRows(members) {
  if (!members.length) return `
    <tr><td colspan="7">
      <div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-users"></i></div><p>No members found</p></div>
    </td></tr>
  `;
  return members.map((m, i) => `
    <tr>
      <td>${i + 1}</td>
      <td><strong>${m.full_name}</strong></td>
      <td>${m.phone || '—'}</td>
      <td>${m.membership_type_name || '<span class="text-muted">None</span>'}</td>
      <td>${m.membership_end ? formatDate(m.membership_end) : '—'}</td>
      <td>
        <span class="badge ${m.status === 'active' ? 'badge-success' : m.status === 'expired' ? 'badge-warning' : 'badge-danger'}">
          ${m.status}
        </span>
      </td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="viewMember(${m.id})"><i class="fa-solid fa-eye" style="margin-right:2px;"></i> View</button>
        <button class="btn btn-outline btn-sm" onclick="showEditMemberModal(${m.id})"><i class="fa-solid fa-pen-to-square" style="margin-right:2px;"></i> Edit</button>
      </td>
    </tr>
  `).join('');
}

function filterMembers() {
  const search = document.getElementById('memberSearch')?.value.toLowerCase() || '';
  const status = document.getElementById('memberStatusFilter')?.value || '';
  const filtered = allMembers.filter(m => {
    const matchSearch = !search || m.full_name.toLowerCase().includes(search) || (m.phone || '').includes(search);
    const matchStatus = !status || m.status === status;
    return matchSearch && matchStatus;
  });
  document.getElementById('membersTbody').innerHTML = renderMemberRows(filtered);
}

async function showAddMemberModal() {
  const typesRes = await get('/members/types');
  const types = typesRes.data || [];

  openModal('<i class="fa-solid fa-user-plus" style="color:var(--neon-cyan);margin-right:6px;"></i> Register New Member — نیا ممبر', `
    <div class="form-row">
      <div class="form-group">
        <label>Full Name *</label>
        <input type="text" id="mName" placeholder="Full name">
      </div>
      <div class="form-group">
        <label>Phone</label>
        <input type="text" id="mPhone" placeholder="03XX-XXXXXXX">
      </div>
    </div>
    <div class="form-group">
      <label>CNIC (optional)</label>
      <input type="text" id="mCnic" placeholder="XXXXX-XXXXXXX-X">
    </div>
    <div class="form-group">
      <label>Membership Type</label>
      <select id="mType">
        <option value="">-- No Membership --</option>
        ${types.map(t => `<option value="${t.id}">${t.name} — Rs.${t.price} (${t.duration_days} days)</option>`).join('')}
      </select>
    </div>
    ${types.length === 0 ? `<p class="text-muted text-sm">No membership types configured. <a href="#" onclick="closeModal();showAddMemberTypeModal()" style="color:var(--neon-cyan)">Add one first →</a></p>` : ''}
    <div class="form-group">
      <label>Notes</label>
      <textarea id="mNotes" placeholder="Optional notes..."></textarea>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="addMember()"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Register</button>
  `);
}

async function addMember() {
  const body = {
    full_name: document.getElementById('mName')?.value.trim(),
    phone:     document.getElementById('mPhone')?.value.trim() || null,
    cnic:      document.getElementById('mCnic')?.value.trim() || null,
    membership_type_id: document.getElementById('mType')?.value || null,
    notes:     document.getElementById('mNotes')?.value || null,
  };
  if (!body.full_name) return toast('Full name is required', 'warning');

  const data = await post('/members', body);
  if (data?.success) {
    toast('Member registered successfully!', 'success');
    closeModal();
    renderMembers();
  } else {
    toast(data?.message || 'Error registering member', 'error');
  }
}

async function viewMember(id) {
  const res = await get(`/members/${id}`);
  const m = res.data;
  if (!m) return toast('Member not found', 'error');

  openModal(`<i class="fa-solid fa-user" style="color:var(--neon-cyan);margin-right:6px;"></i> ${m.full_name}`, `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
      <div>
        <div class="text-muted text-sm">Phone</div>
        <div>${m.phone || '—'}</div>
      </div>
      <div>
        <div class="text-muted text-sm">Status</div>
        <span class="badge ${m.status === 'active' ? 'badge-success' : 'badge-warning'}">${m.status}</span>
      </div>
      <div>
        <div class="text-muted text-sm">Membership</div>
        <div>${m.membership_type_name || 'None'}</div>
      </div>
      <div>
        <div class="text-muted text-sm">Expires</div>
        <div>${m.membership_end ? formatDate(m.membership_end) : '—'}</div>
      </div>
      <div>
        <div class="text-muted text-sm">CNIC</div>
        <div>${m.cnic || '—'}</div>
      </div>
      <div>
        <div class="text-muted text-sm">Joined</div>
        <div>${formatDate(m.created_at)}</div>
      </div>
    </div>
    <div class="section-divider"></div>
    <div class="card-title mb-4">Payment History — ادائیگی کی تاریخ</div>
    ${m.payments?.length ? `
      <table class="data-table">
        <thead><tr><th>Date</th><th>Category</th><th>Amount</th></tr></thead>
        <tbody>
          ${m.payments.map(p => `
            <tr>
              <td>${formatDate(p.paid_at)}</td>
              <td><span class="badge badge-info">${p.category}</span></td>
              <td><strong style="color:var(--neon-gold)">${formatCurrency(p.amount)}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : '<p class="text-muted text-sm">No payment records found</p>'}
  `, `<button class="btn btn-outline" onclick="closeModal()">Close</button>`);
}

async function showEditMemberModal(id) {
  const res = await get(`/members/${id}`);
  const m = res.data;
  const typesRes = await get('/members/types');
  const types = typesRes.data || [];

  openModal('<i class="fa-solid fa-pen-to-square" style="color:var(--neon-gold);margin-right:6px;"></i> Edit Member', `
    <div class="form-row">
      <div class="form-group">
        <label>Full Name</label>
        <input type="text" id="eMName" value="${m.full_name}">
      </div>
      <div class="form-group">
        <label>Phone</label>
        <input type="text" id="eMPhone" value="${m.phone || ''}">
      </div>
    </div>
    <div class="form-group">
      <label>Status</label>
      <select id="eMStatus">
        <option value="active" ${m.status==='active'?'selected':''}>Active</option>
        <option value="expired" ${m.status==='expired'?'selected':''}>Expired</option>
        <option value="suspended" ${m.status==='suspended'?'selected':''}>Suspended</option>
      </select>
    </div>
    <div class="form-group">
      <label>Membership Type</label>
      <select id="eMType">
        <option value="">-- No Membership --</option>
        ${types.map(t => `<option value="${t.id}" ${m.membership_type_id==t.id?'selected':''}>${t.name} (${t.duration_days}d)</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>Notes</label>
      <textarea id="eMNotes">${m.notes || ''}</textarea>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="updateMember(${id})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Changes</button>
  `);
}

async function updateMember(id) {
  const body = {
    full_name: document.getElementById('eMName')?.value.trim(),
    phone:     document.getElementById('eMPhone')?.value.trim(),
    status:    document.getElementById('eMStatus')?.value,
    membership_type_id: document.getElementById('eMType')?.value || null,
    notes:     document.getElementById('eMNotes')?.value,
  };
  const data = await put(`/members/${id}`, body);
  if (data?.success) {
    toast('Member updated successfully!', 'success');
    closeModal();
    renderMembers();
  } else {
    toast(data?.message || 'Error updating member', 'error');
  }
}

