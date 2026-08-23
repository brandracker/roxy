// public/js/canteen.js — Canteen POS & Real-Time Stock Management
let canteenProducts = [];
let canteenPaymentProof = null;
let currentCanteenFilters = { date: '', shift: 'all', category: 'all' };

window.renderCanteen = renderCanteen;
window.filterCanteenSales = filterCanteenSales;

async function filterCanteenSales() {
  const date = document.getElementById('canteenFilterDate')?.value || '';
  const shift = document.getElementById('canteenFilterShift')?.value || 'all';
  const category = document.getElementById('canteenFilterCategory')?.value || 'all';
  currentCanteenFilters = { date, shift, category };
  renderCanteen(date, shift, category);
}

async function renderCanteen(selectedDate = null, selectedShift = 'all', selectedCategory = 'all') {
  const content = document.getElementById('pageContent');
  const user = getUser();
  const dateVal = selectedDate || currentCanteenFilters.date || new Date().toISOString().split('T')[0];

  document.getElementById('pageActions').innerHTML = `
    <button class="btn btn-primary btn-sm" onclick="openRestockModal()"><i class="fa-solid fa-boxes-packing" style="margin-right:4px;"></i> Restock / سامان شامل کریں</button>
  `;

  try {
    let salesUrl = `/canteen/sales?limit=100&date=${dateVal}`;
    if (selectedShift && selectedShift !== 'all') salesUrl += `&shift=${selectedShift}`;
    if (selectedCategory && selectedCategory !== 'all') salesUrl += `&category=${selectedCategory}`;

    const [itemsRes, salesRes] = await Promise.all([
      get('/canteen/items'),
      get(salesUrl)
    ]);

    canteenProducts = itemsRes?.data || [];
    const sales = salesRes?.data || [];

    const cigarettes = canteenProducts.filter(p => p.category === 'cigarettes');
    const drinks = canteenProducts.filter(p => p.category === 'cold_drinks');

    content.innerHTML = `
      <!-- Category 1: Cigarettes -->
      <div style="margin-bottom:24px;">
        <h2 style="font-size:1.15rem;font-weight:800;color:var(--neon-gold);margin-bottom:14px;display:flex;align-items:center;gap:8px;">
          <span><i class="fa-solid fa-smoking" style="margin-right:6px;"></i> Cigarettes — سگریٹ</span>
        </h2>
        <div class="canteen-grid">
          ${cigarettes.map(p => renderCanteenCard(p, user)).join('')}
        </div>
      </div>

      <!-- Category 2: Cold Drinks -->
      <div style="margin-bottom:28px;">
        <h2 style="font-size:1.15rem;font-weight:800;color:var(--neon-cyan);margin-bottom:14px;display:flex;align-items:center;gap:8px;">
          <span><i class="fa-solid fa-bottle-water" style="margin-right:6px;"></i> Cold Drinks & Water — کولڈ ڈرنکس و پانی</span>
        </h2>
        <div class="canteen-grid">
          ${drinks.map(p => renderCanteenCard(p, user)).join('')}
        </div>
      </div>

      <!-- Recent Sales History with Exact Timestamps -->
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;gap:10px;">
          <div class="card-title">
            <span><i class="fa-solid fa-cart-shopping" style="color:var(--neon-cyan);margin-right:6px;"></i> Canteen Sales History — کینٹین فروخت لاگ (${sales.length})</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="date" id="canteenFilterDate" value="${selectedDate || new Date().toISOString().split('T')[0]}" onchange="filterCanteenSales()" style="padding:4px 8px;font-size:0.85rem;border-radius:6px;background:var(--bg-input);color:var(--text-primary);border:1px solid var(--border);">
            <select id="canteenFilterShift" onchange="filterCanteenSales()" style="padding:4px 8px;font-size:0.85rem;border-radius:6px;background:var(--bg-input);color:var(--text-primary);border:1px solid var(--border);">
              <option value="all">All Shifts</option>
              <option value="day">Day Shift (8 AM - 8 PM)</option>
              <option value="night">Night Shift (8 PM - 4 AM)</option>
            </select>
            <select id="canteenFilterCategory" onchange="filterCanteenSales()" style="padding:4px 8px;font-size:0.85rem;border-radius:6px;background:var(--bg-input);color:var(--text-primary);border:1px solid var(--border);">
              <option value="all">All Categories</option>
              <option value="cigarettes">Cigarettes</option>
              <option value="cold_drinks">Cold Drinks & Water</option>
            </select>
            <button class="btn btn-ghost btn-sm" onclick="renderCanteen()"><i class="fa-solid fa-rotate-right"></i> Refresh</button>
          </div>
        </div>

        <!-- Canteen Sales Summary Bar -->
        ${sales.length > 0 ? `
          <div style="padding:10px 16px;background:rgba(0,229,255,0.03);border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:18px;align-items:center;font-size:0.85rem;">
            <span>Total Units Sold: <strong style="color:var(--neon-cyan);">${sales.reduce((acc, s) => acc + (s.quantity || 0), 0)} items</strong></span>
            <span>Total Revenue: <strong style="color:var(--neon-gold);font-size:1.05rem;">${formatCurrency(sales.reduce((acc, s) => acc + (s.total_amount || 0), 0))}</strong></span>
            <span>Cash: <strong style="color:var(--neon-green);">${formatCurrency(sales.filter(s => s.payment_method === 'cash').reduce((acc, s) => acc + (s.total_amount || 0), 0))}</strong></span>
            <span>Online: <strong style="color:var(--neon-purple);">${formatCurrency(sales.filter(s => s.payment_method === 'online').reduce((acc, s) => acc + (s.total_amount || 0), 0))}</strong></span>
            <span>Udhaar: <strong style="color:var(--neon-red);">${formatCurrency(sales.filter(s => s.payment_method === 'udhaar').reduce((acc, s) => acc + (s.total_amount || 0), 0))}</strong></span>
          </div>
        ` : ''}

        <div class="card-body table-responsive" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th style="min-width:140px;">Exact Time — وقت</th>
                <th>Item — سامان</th>
                <th>Rate & Qty</th>
                <th>Customer / Tab</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Staff & Shift</th>
              </tr>
            </thead>
            <tbody>
              ${sales.length === 0 ? `
                <tr><td colspan="7"><div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-mug-hot"></i></div><p>No canteen sales recorded for this selection.</p></div></td></tr>
              ` : sales.map(s => `
                <tr>
                  <td>${formatTimeBadge(s.created_at)}</td>
                  <td>
                    <strong>${s.item_name}</strong>
                    ${s.item_name_ur ? `<div class="urdu text-sm" style="color:var(--text-muted)">${s.item_name_ur}</div>` : ''}
                  </td>
                  <td>
                    <span style="font-weight:700;color:var(--neon-cyan);">${s.quantity}x</span>
                    <span style="font-size:0.75rem;color:var(--text-muted);">(@ Rs.${s.unit_price || (s.total_amount / (s.quantity || 1))})</span>
                  </td>
                  <td>
                    <div style="font-size:0.85rem;font-weight:600;color:var(--text-primary);">
                      ${s.customer_name || 'Walk-in Customer'}
                    </div>
                  </td>
                  <td>
                    ${s.payment_method === 'cash' ? '<span class="badge badge-success"><i class="fa-solid fa-money-bill-wave" style="margin-right:3px;"></i> Cash</span>' :
                      s.payment_method === 'online' ? `
                        <span class="badge badge-purple" style="cursor:pointer;" onclick="${s.payment_proof_image ? `openLightbox('${s.payment_proof_image}')` : 'toast(\'No receipt\',\'info\')'}">
                          <i class="fa-solid fa-mobile-screen" style="margin-right:3px;"></i> Online ${s.payment_proof_image ? '<i class="fa-solid fa-image" style="margin-left:3px;"></i>' : ''}
                        </span>` :
                      `<span class="badge badge-danger"><i class="fa-solid fa-book-bookmark" style="margin-right:3px;"></i> Udhaar (${s.credit_customer_name || 'Customer'})</span>`
                    }
                  </td>
                  <td><strong style="color:var(--neon-gold);font-size:1rem;">${formatCurrency(s.total_amount)}</strong></td>
                  <td>
                    <div style="font-size:0.8rem;color:var(--text-primary);">${s.staff_name || '—'}</div>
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
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading canteen: ${err.message}</p>`;
  }
}

function renderCanteenCard(p, user) {
  const isOut = p.stock_quantity <= 0;
  const isLow = p.is_low_stock && !isOut;
  const icon = p.category === 'cigarettes' 
    ? '<i class="fa-solid fa-smoking" style="color:var(--neon-gold);font-size:1.6rem;"></i>' 
    : (p.name.toLowerCase().includes('water') || p.name.toLowerCase().includes('pani') 
        ? '<i class="fa-solid fa-droplet" style="color:var(--neon-cyan);font-size:1.6rem;"></i>' 
        : '<i class="fa-solid fa-bottle-water" style="color:var(--neon-cyan);font-size:1.6rem;"></i>');

  return `
    <div class="canteen-card ${isLow ? 'low-stock' : ''}">
      <div>
        <div class="canteen-icon" style="margin-bottom:8px;">${icon}</div>
        <div class="canteen-name">${p.name}</div>
        ${p.name_ur ? `<div class="urdu" style="font-size:0.82rem;color:var(--text-secondary);">${p.name_ur}</div>` : ''}
        <div class="canteen-price">${formatCurrency(p.sell_price)}</div>
        
        <div class="canteen-stock-pill ${isOut ? 'low' : (isLow ? 'low' : '')}">
          <span>${isOut ? '<i class="fa-solid fa-ban" style="margin-right:3px;"></i> Out of Stock' : `<i class="fa-solid fa-boxes-stacked" style="margin-right:3px;"></i> Stock: ${p.stock_quantity} ${p.unit}`}</span>
        </div>

        ${user?.role === 'admin' && p.profit_per_unit !== undefined ? `
          <div style="font-size:0.75rem;color:var(--neon-green);margin-bottom:8px;">
            Profit: Rs.${p.profit_per_unit}/unit (Cost: Rs.${p.buy_price_unit})
          </div>
        ` : ''}
      </div>

      <button class="btn btn-primary btn-full ${isOut ? 'disabled' : ''}" ${isOut ? 'disabled' : ''} onclick="openSellModal(${p.id})">
        ${isOut ? 'Out of Stock' : '<i class="fa-solid fa-bolt" style="margin-right:4px;"></i> Quick Sell (فروخت)'}
      </button>
    </div>
  `;
}

// ── Sell Modal ─────────────────────────────────────────────
async function openSellModal(itemId) {
  canteenPaymentProof = null;
  const item = canteenProducts.find(p => p.id === itemId);
  if (!item) return;

  const profilesRes = await get('/credit/profiles');
  const creditProfiles = profilesRes?.data || [];

  openModal(`<i class="fa-solid fa-cart-shopping" style="color:var(--neon-cyan);margin-right:6px;"></i> Sell — ${item.name}`, `
    <div style="text-align:center;padding:6px 0 16px;">
      <div style="font-size:1.1rem;color:var(--text-secondary);">${item.name} (${item.name_ur || ''})</div>
      <div style="font-size:1.8rem;font-weight:800;color:var(--neon-gold);margin:4px 0;" id="sellTotalDisplay">${formatCurrency(item.sell_price)}</div>
      <div class="text-muted text-sm">Available in stock: <strong style="color:var(--neon-cyan)">${item.stock_quantity} ${item.unit}</strong></div>
    </div>

    <div class="form-group">
      <label>Quantity to Sell — تعداد</label>
      <div class="flex gap-2">
        <input type="number" id="sellQty" value="1" min="1" max="${item.stock_quantity}" oninput="calcSellTotal(${item.sell_price})" style="font-size:1.2rem;font-weight:700;text-align:center;">
        <button type="button" class="btn btn-outline" onclick="setSellQty(1, ${item.sell_price})">1</button>
        <button type="button" class="btn btn-outline" onclick="setSellQty(2, ${item.sell_price})">2</button>
        <button type="button" class="btn btn-outline" onclick="setSellQty(5, ${item.sell_price})">5</button>
      </div>
    </div>

    <!-- Payment Tabs -->
    <label>Payment Method — ادائیگی</label>
    <div class="payment-methods-tabs">
      <div class="pm-tab active" id="pmTabCash" onclick="selectPaymentMethod('cash')"><i class="fa-solid fa-money-bill-wave" style="margin-right:4px;"></i> Cash</div>
      <div class="pm-tab" id="pmTabOnline" onclick="selectPaymentMethod('online')"><i class="fa-solid fa-mobile-screen" style="margin-right:4px;"></i> Online</div>
      <div class="pm-tab udhaar" id="pmTabUdhaar" onclick="selectPaymentMethod('udhaar')"><i class="fa-solid fa-book-bookmark" style="margin-right:4px;"></i> Udhaar</div>
    </div>

    <div id="onlineProofSection" class="hidden">
      <label>Upload Transfer Screenshot</label>
      <div class="screenshot-upload-box" onclick="document.getElementById('canteenProofFileInput').click()">
        <input type="file" id="canteenProofFileInput" accept="image/*" class="hidden" onchange="handleCanteenProofSelect(event)">
        <div id="canteenProofPh"><i class="fa-solid fa-camera" style="font-size:1.8rem;color:var(--neon-cyan);"></i><p style="font-size:0.85rem;color:var(--neon-cyan);margin-top:4px;">Upload screenshot receipt</p></div>
        <img id="canteenProofPreview" class="screenshot-preview-thumb hidden" src="">
      </div>
    </div>

    <div id="udhaarSection" class="hidden">
      <div class="form-group">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <label style="margin:0;">Select Customer Profile</label>
          <button type="button" class="btn btn-ghost btn-sm" style="color:var(--neon-green);padding:2px 8px;font-size:0.8rem;border:1px solid #282828;" onclick="toggleCanteenQuickCustomer()">
            <i class="fa-solid fa-user-plus" style="margin-right:4px;"></i> Quick New Customer
          </button>
        </div>

        <div id="canteenQuickCustomerBox" class="hidden" style="background:#141414;border:1px dashed #282828;border-radius:10px;padding:12px;margin-bottom:12px;">
          <div style="font-size:0.85rem;font-weight:700;color:var(--neon-green);margin-bottom:8px;"><i class="fa-solid fa-user-plus" style="margin-right:4px;"></i> Create & Link New Customer</div>
          <div class="form-row" style="margin-bottom:8px;">
            <input type="text" id="canteenQuickCustName" placeholder="Customer Name *" style="padding:6px 10px;font-size:0.85rem;">
            <input type="tel" id="canteenQuickCustPhone" placeholder="Phone Number *" style="padding:6px 10px;font-size:0.85rem;">
          </div>
          <div class="form-row" style="align-items:center;">
            <input type="date" id="canteenQuickCustDueDate" style="padding:6px 10px;font-size:0.85rem;">
            <button type="button" class="btn btn-success btn-sm" onclick="submitCanteenQuickCustomer()" style="white-space:nowrap;padding:7px 14px;">
              <i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Customer Profile
            </button>
          </div>
        </div>

        <select id="canteenCreditProfileId">
          <option value="">-- Choose Credit Customer --</option>
          ${creditProfiles.map(p => `
            <option value="${p.id}">${p.full_name} (${p.phone}) — Rs.${p.remaining_balance}</option>
          `).join('')}
        </select>
      </div>
    </div>

    <div class="form-group mt-4">
      <label>Customer Name (Optional)</label>
      <input type="text" id="canteenCustomerName" placeholder="e.g. Bilal">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-success" onclick="submitCanteenSell(${item.id})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Confirm Sale</button>
  `);
}

function toggleCanteenQuickCustomer() {
  const box = document.getElementById('canteenQuickCustomerBox');
  if (box) box.classList.toggle('hidden');
}

async function submitCanteenQuickCustomer() {
  const name = document.getElementById('canteenQuickCustName')?.value.trim();
  const phone = document.getElementById('canteenQuickCustPhone')?.value.trim();
  const dueDate = document.getElementById('canteenQuickCustDueDate')?.value;

  if (!name) return toast('Please enter customer name', 'warning');
  if (!phone) return toast('Please enter customer phone', 'warning');

  const res = await post('/credit/profiles', {
    full_name: name,
    phone,
    due_date: dueDate || null,
    initial_udhaar: 0
  });

  if (res?.success && res.data) {
    toast(`Customer profile created for ${name}!`, 'success');
    const select = document.getElementById('canteenCreditProfileId');
    if (select) {
      const opt = document.createElement('option');
      opt.value = res.data.id;
      opt.textContent = `${name} (${phone}) — Balance: Rs.0`;
      opt.selected = true;
      select.appendChild(opt);
      select.value = res.data.id;
    }

    const nameInput = document.getElementById('canteenCustomerName');
    if (nameInput && !nameInput.value) {
      nameInput.value = name;
    }

    const box = document.getElementById('canteenQuickCustomerBox');
    if (box) box.classList.add('hidden');
  } else {
    toast(res?.message || 'Error creating profile', 'error');
  }
}

function setSellQty(qty, price) {
  const input = document.getElementById('sellQty');
  if (input) {
    input.value = qty;
    calcSellTotal(price);
  }
}

function calcSellTotal(unitPrice) {
  const qty = parseInt(document.getElementById('sellQty')?.value || 1);
  const total = qty * unitPrice;
  const disp = document.getElementById('sellTotalDisplay');
  if (disp) disp.textContent = formatCurrency(total);
}

async function handleCanteenProofSelect(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    canteenPaymentProof = await fileToBase64(file);
    const imgEl = document.getElementById('canteenProofPreview');
    const phEl = document.getElementById('canteenProofPh');
    if (imgEl && phEl) {
      imgEl.src = canteenPaymentProof;
      imgEl.classList.remove('hidden');
      phEl.classList.add('hidden');
    }
  } catch (err) {
    toast('Error loading image', 'error');
  }
}

async function submitCanteenSell(itemId) {
  const qty = parseInt(document.getElementById('sellQty')?.value || 1);
  const customer_name = document.getElementById('canteenCustomerName')?.value.trim();
  const credit_profile_id = document.getElementById('canteenCreditProfileId')?.value;

  if (selectedPaymentMethod === 'udhaar' && !credit_profile_id) {
    return toast('Please select customer profile for Udhaar', 'warning');
  }

  const payload = {
    item_id: itemId,
    quantity: qty,
    payment_method: selectedPaymentMethod,
    payment_proof_image: canteenPaymentProof,
    customer_name: customer_name || null,
    credit_profile_id: credit_profile_id || null
  };

  const res = await post('/canteen/sell', payload);
  if (res?.success) {
    toast(res.message, 'success');
    closeModal();
    renderCanteen();
  } else {
    toast(res?.message || 'Error completing sale', 'error');
  }
}

// ── Restock Modal ──────────────────────────────────────────
async function openRestockModal() {
  openModal(`<i class="fa-solid fa-boxes-packing" style="color:var(--neon-gold);margin-right:6px;"></i> Restock Canteen Items — سامان شامل کریں`, `
    <div class="form-group">
      <label>Select Item to Restock *</label>
      <select id="restockItemId" onchange="autoFillRestockCost()">
        <option value="">-- Choose Item --</option>
        ${canteenProducts.map(p => `
          <option value="${p.id}" data-buy-pack="${p.buy_price_pack || 0}" data-pack-size="${p.pack_size || 1}">
            ${p.name} (Current Stock: ${p.stock_quantity} ${p.unit})
          </option>
        `).join('')}
      </select>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Quantity to Add *</label>
        <input type="number" id="restockQty" placeholder="e.g. 20 (1 pack)" min="1">
      </div>
      <div class="form-group">
        <label>Cost Paid (Rs.) — خرچہ</label>
        <input type="number" id="restockCost" placeholder="e.g. 250" min="0">
      </div>
    </div>
    <p class="text-muted text-sm">Entering a cost will automatically log this as a daily purchase expense.</p>

    <div class="form-group mt-2">
      <label>Notes (Optional)</label>
      <input type="text" id="restockNotes" placeholder="e.g. Bought from wholesale shop">
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitRestock()"><i class="fa-solid fa-plus" style="margin-right:4px;"></i> Add to Stock</button>
  `);
}

function autoFillRestockCost() {
  const sel = document.getElementById('restockItemId');
  const opt = sel?.options[sel.selectedIndex];
  if (!opt) return;

  const buyPack = parseFloat(opt.dataset.buyPack || 0);
  const packSize = parseInt(opt.dataset.packSize || 1);

  if (buyPack > 0) {
    document.getElementById('restockQty').value = packSize;
    document.getElementById('restockCost').value = buyPack;
  }
}

async function submitRestock() {
  const item_id = document.getElementById('restockItemId')?.value;
  const qty = document.getElementById('restockQty')?.value;
  const cost = document.getElementById('restockCost')?.value || 0;
  const notes = document.getElementById('restockNotes')?.value;

  if (!item_id || !qty || parseInt(qty) <= 0) {
    return toast('Select item and enter quantity', 'warning');
  }

  const res = await post('/canteen/restock', {
    item_id,
    quantity_to_add: qty,
    cost_paid: cost,
    notes
  });

  if (res?.success) {
    toast(res.message, 'success');
    closeModal();
    renderCanteen();
  } else {
    toast(res?.message || 'Error restocking', 'error');
  }
}

