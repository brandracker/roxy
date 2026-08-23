// public/js/inventory.js — Inventory Stock & Snooker Equipment Overview
let allInventoryItems = [];
window.renderInventory = renderInventory;

async function renderInventory() {
  const content = document.getElementById('pageContent');
  const user = getUser();

  if (user?.role === 'admin') {
    document.getElementById('pageActions').innerHTML = `
      <button class="btn btn-primary btn-sm" onclick="openRestockModal()"><i class="fa-solid fa-boxes-packing" style="margin-right:4px;"></i> Restock Stock</button>
    `;
  }

  try {
    const res = await get('/canteen/items');
    allInventoryItems = res?.data || [];

    const lowStockItems = allInventoryItems.filter(i => i.is_low_stock);

    content.innerHTML = `
      ${lowStockItems.length > 0 ? `
        <div style="background:#1f1212;border:1px solid #4a1c1c;border-radius:var(--radius-lg);padding:14px 20px;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div class="flex items-center gap-2">
            <span style="font-size:1.3rem;color:var(--neon-red);"><i class="fa-solid fa-triangle-exclamation"></i></span>
            <span><strong style="color:var(--neon-red)">${lowStockItems.length} items</strong> are below low stock alert! — کم سٹاک انتباہ</span>
          </div>
          <span class="text-sm" style="color:var(--text-muted)">Please restock from wholesale dealer</span>
        </div>
      ` : ''}

      <div class="card">
        <div class="card-header">
          <div class="card-title"><i class="fa-solid fa-boxes-stacked" style="color:var(--neon-cyan);margin-right:6px;"></i> Club Inventory & Canteen Stock — سٹاک لسٹ</div>
          <span class="text-sm text-muted">
            ${user?.role === 'admin' ? '<i class="fa-solid fa-crown" style="color:var(--neon-gold);margin-right:3px;"></i> Admin Mode: Full Manage & Cost View' : '<i class="fa-solid fa-eye" style="margin-right:3px;"></i> Staff Mode: View-Only'}
          </span>
        </div>
        <div class="card-body" style="padding:0">
          <table class="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Item Name — نام</th>
                <th>Category</th>
                <th>Selling Price</th>
                ${user?.role === 'admin' ? '<th>Cost (Buy Price)</th><th>Unit Profit</th>' : ''}
                <th>Current Stock</th>
                <th>Alert Threshold</th>
                ${user?.role === 'admin' ? '<th>Action</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${allInventoryItems.map((item, i) => {
                const isOut = item.stock_quantity <= 0;
                const isLow = item.is_low_stock && !isOut;

                return `
                  <tr style="${isLow ? 'background:#1f1212' : ''}">
                    <td>${i + 1}</td>
                    <td>
                      <div><strong>${item.name}</strong></div>
                      ${item.name_ur ? `<div class="urdu text-sm" style="color:var(--text-muted)">${item.name_ur}</div>` : ''}
                    </td>
                    <td><span class="badge ${item.category === 'cigarettes' ? 'badge-warning' : 'badge-info'}">${item.category}</span></td>
                    <td><strong style="color:var(--neon-gold)">${formatCurrency(item.sell_price)}</strong></td>
                    ${user?.role === 'admin' ? `
                      <td><span style="color:var(--text-secondary)">${formatCurrency(item.buy_price_unit)}</span></td>
                      <td><strong style="color:var(--neon-green)">+${formatCurrency(item.profit_per_unit)}</strong></td>
                    ` : ''}
                    <td>
                      <span class="badge ${isOut ? 'badge-danger' : (isLow ? 'badge-danger' : 'badge-success')}">
                        ${isOut ? 'Out of Stock' : `${item.stock_quantity} ${item.unit}`}
                      </span>
                    </td>
                    <td><span style="color:var(--text-muted)">${item.low_stock_alert} ${item.unit}</span></td>
                    ${user?.role === 'admin' ? `
                      <td>
                        <button class="btn btn-ghost btn-sm" onclick="openEditItemModal(${item.id})"><i class="fa-solid fa-pen-to-square" style="margin-right:4px;"></i> Edit</button>
                      </td>
                    ` : ''}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<p class="text-muted">Error loading inventory: ${err.message}</p>`;
  }
}

function openEditItemModal(id) {
  const item = allInventoryItems.find(i => i.id === id);
  if (!item) return;

  openModal(`<i class="fa-solid fa-pen-to-square" style="color:var(--neon-gold);margin-right:6px;"></i> Edit Item — ${item.name}`, `
    <div class="form-row">
      <div class="form-group">
        <label>Selling Price (Rs.)</label>
        <input type="number" id="editSellPrice" value="${item.sell_price}">
      </div>
      <div class="form-group">
        <label>Stock Quantity</label>
        <input type="number" id="editStockQty" value="${item.stock_quantity}">
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label>Wholesale Cost (Unit Buy Price)</label>
        <input type="number" id="editBuyUnit" value="${item.buy_price_unit || 0}">
      </div>
      <div class="form-group">
        <label>Low Stock Alert Limit</label>
        <input type="number" id="editLowAlert" value="${item.low_stock_alert || 5}">
      </div>
    </div>
  `, `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" onclick="submitEditItem(${id})"><i class="fa-solid fa-check" style="margin-right:4px;"></i> Save Changes</button>
  `);
}

async function submitEditItem(id) {
  const sell_price = document.getElementById('editSellPrice')?.value;
  const stock_quantity = document.getElementById('editStockQty')?.value;
  const buy_price_unit = document.getElementById('editBuyUnit')?.value;
  const low_stock_alert = document.getElementById('editLowAlert')?.value;

  const res = await put(`/canteen/items/${id}`, {
    sell_price: parseFloat(sell_price),
    stock_quantity: parseInt(stock_quantity),
    buy_price_unit: parseFloat(buy_price_unit),
    low_stock_alert: parseInt(low_stock_alert)
  });

  if (res?.success) {
    toast('Item updated successfully', 'success');
    closeModal();
    renderInventory();
  } else {
    toast(res?.message || 'Error', 'error');
  }
}

