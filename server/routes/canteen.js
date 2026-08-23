// server/routes/canteen.js — Canteen Sales POS & Inventory Auto-Deduction
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/canteen/items — List all products with stock & price
router.get('/items', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM canteen_items WHERE is_active = 1 ORDER BY category ASC, name ASC'
    );
    const items = (result.results || []).map(item => {
      const itemObj = {
        id: item.id,
        name: item.name,
        name_ur: item.name_ur,
        category: item.category,
        sell_price: item.sell_price,
        stock_quantity: item.stock_quantity,
        unit: item.unit,
        low_stock_alert: item.low_stock_alert,
        is_low_stock: item.stock_quantity <= item.low_stock_alert
      };

      // Only show wholesale buy price and margins to Admin (Bilal Ahmad)
      if (req.user.role === 'admin') {
        itemObj.buy_price_pack = item.buy_price_pack;
        itemObj.pack_size = item.pack_size;
        itemObj.buy_price_unit = item.buy_price_unit;
        itemObj.profit_per_unit = item.sell_price - item.buy_price_unit;
      }

      return itemObj;
    });

    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/canteen/sell — Sell items (Auto-deducts stock)
router.post('/sell', authenticate, async (req, res) => {
  try {
    const {
      item_id,
      quantity = 1,
      payment_method = 'cash', // 'cash' | 'online' | 'udhaar'
      payment_proof_image,
      customer_name,
      credit_profile_id
    } = req.body;

    if (!item_id) {
      return res.status(400).json({ success: false, message: 'item_id is required' });
    }

    const qty = parseInt(quantity) || 1;

    // Check item and stock
    const itemRes = await db.query('SELECT * FROM canteen_items WHERE id = ?', [item_id]);
    const item = itemRes.results?.[0];
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    if (item.stock_quantity < qty) {
      return res.status(400).json({
        success: false,
        message: `Out of stock! Only ${item.stock_quantity} ${item.unit} available.`
      });
    }

    const total_amount = item.sell_price * qty;
    const shift = req.user.current_shift || 'day';
    const payment_status = payment_method === 'udhaar' ? 'pending_udhaar' : 'paid';

    // 1. Auto-deduct stock
    await db.query(
      'UPDATE canteen_items SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ?',
      [qty, item_id]
    );

    // 2. Record sale
    const saleRes = await db.query(
      `INSERT INTO canteen_sales (
        item_id, staff_id, shift, quantity, unit_price,
        total_amount, payment_method, payment_proof_image,
        customer_name, credit_profile_id, payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item_id,
        req.user.id,
        shift,
        qty,
        item.sell_price,
        total_amount,
        payment_method,
        payment_proof_image || null,
        customer_name || null,
        credit_profile_id || null,
        payment_status
      ]
    );

    const saleId = saleRes.meta?.last_row_id;

    // 3. Handle Udhaar
    if (payment_method === 'udhaar' && credit_profile_id) {
      await db.query(
        `INSERT INTO credit_transactions (credit_profile_id, staff_id, type, amount, source, reference_id, notes)
         VALUES (?, ?, 'udhaar', ?, 'canteen', ?, ?)`,
        [credit_profile_id, req.user.id, total_amount, saleId, `${qty}x ${item.name}`]
      );

      await db.query(
        `UPDATE credit_profiles 
         SET total_udhaar = total_udhaar + ?, 
             remaining_balance = remaining_balance + ?,
             status = 'pending',
             updated_at = datetime('now')
         WHERE id = ?`,
        [total_amount, total_amount, credit_profile_id]
      );
    }

    res.json({
      success: true,
      message: `Sold ${qty}x ${item.name}. Stock updated!`,
      data: {
        sale_id: saleId,
        item_name: item.name,
        quantity: qty,
        total_amount,
        remaining_stock: item.stock_quantity - qty
      }
    });
  } catch (err) {
    console.error('Canteen sale error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/canteen/restock — Restock inventory (Admin or Daily Expense log)
router.post('/restock', authenticate, async (req, res) => {
  try {
    const { item_id, quantity_to_add, cost_paid = 0, notes } = req.body;
    if (!item_id || !quantity_to_add) {
      return res.status(400).json({ success: false, message: 'item_id and quantity_to_add are required' });
    }

    const qty = parseInt(quantity_to_add);
    const itemRes = await db.query('SELECT * FROM canteen_items WHERE id = ?', [item_id]);
    const item = itemRes.results?.[0];
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    // Update stock
    await db.query(
      'UPDATE canteen_items SET stock_quantity = stock_quantity + ?, updated_at = datetime(\'now\') WHERE id = ?',
      [qty, item_id]
    );

    // If cost is specified, log as daily expense
    if (parseFloat(cost_paid) > 0) {
      await db.query(
        `INSERT INTO expenses (category, title, amount, staff_id, notes)
         VALUES ('daily_restock', ?, ?, ?, ?)`,
        [`Restock: ${qty}x ${item.name}`, parseFloat(cost_paid), req.user.id, notes || 'Canteen inventory purchase']
      );
    }

    res.json({
      success: true,
      message: `Restocked ${qty} ${item.unit} for ${item.name}.`,
      new_stock: item.stock_quantity + qty
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/canteen/sales — View recent canteen sales
router.get('/sales', authenticate, async (req, res) => {
  try {
    const { date, shift, category, limit = 100 } = req.query;
    let sql = `
      SELECT 
        s.*,
        i.name as item_name,
        i.name_ur as item_name_ur,
        i.category as item_category,
        i.unit as item_unit,
        u.full_name as staff_name,
        cp.full_name as credit_customer_name
      FROM canteen_sales s
      LEFT JOIN canteen_items i ON s.item_id = i.id
      LEFT JOIN users u ON s.staff_id = u.id
      LEFT JOIN credit_profiles cp ON s.credit_profile_id = cp.id
      WHERE 1=1
    `;
    const params = [];

    if (date && date !== 'all') {
      sql += ` AND date(s.created_at) = ?`;
      params.push(date);
    } else if (!date) {
      sql += ` AND date(s.created_at) = date('now')`;
    }

    if (shift && shift !== 'all') {
      sql += ` AND s.shift = ?`;
      params.push(shift);
    }

    if (category && category !== 'all') {
      sql += ` AND i.category = ?`;
      params.push(category);
    }

    sql += ` ORDER BY s.created_at DESC LIMIT ?`;
    params.push(parseInt(limit));

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/canteen/sales/:id — Edit a canteen sale (Staff limited to today only)
router.put('/sales/:id', authenticate, async (req, res) => {
  try {
    const { quantity, payment_method, customer_name, payment_proof_image } = req.body;

    const saleRes = await db.query('SELECT * FROM canteen_sales WHERE id = ?', [req.params.id]);
    const oldSale = saleRes.results?.[0];
    if (!oldSale) return res.status(404).json({ success: false, message: 'Sale not found' });

    // Restrict staff from modifying past day sales
    const today = new Date().toISOString().split('T')[0];
    const saleDate = oldSale.created_at ? oldSale.created_at.split(' ')[0] : '';
    if (req.user.role !== 'admin' && saleDate !== today) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Staff cannot modify past day sales. Only Admin (Owner) has permission to edit historical sales.'
      });
    }

    const newQty = quantity !== undefined ? parseInt(quantity) : oldSale.quantity;
    const diff = newQty - oldSale.quantity;

    if (diff !== 0) {
      const itemRes = await db.query('SELECT * FROM canteen_items WHERE id = ?', [oldSale.item_id]);
      const item = itemRes.results?.[0];
      if (item && diff > 0 && item.stock_quantity < diff) {
        return res.status(400).json({ success: false, message: `Only ${item.stock_quantity} in stock` });
      }
      await db.query('UPDATE canteen_items SET stock_quantity = stock_quantity - ? WHERE id = ?', [diff, oldSale.item_id]);
    }

    const total_amount = newQty * oldSale.unit_price;

    await db.query(
      `UPDATE canteen_sales SET
        quantity = ?,
        total_amount = ?,
        payment_method = COALESCE(?, payment_method),
        customer_name = COALESCE(?, customer_name),
        payment_proof_image = COALESCE(?, payment_proof_image)
       WHERE id = ?`,
      [newQty, total_amount, payment_method, customer_name, payment_proof_image, req.params.id]
    );

    res.json({ success: true, message: 'Sale updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/canteen/sales/:id — Delete a canteen sale and restore stock (Staff limited to today only)
router.delete('/sales/:id', authenticate, async (req, res) => {
  try {
    const saleRes = await db.query('SELECT * FROM canteen_sales WHERE id = ?', [req.params.id]);
    const sale = saleRes.results?.[0];
    if (!sale) return res.status(404).json({ success: false, message: 'Sale not found' });

    // Restrict staff from deleting past day sales
    const today = new Date().toISOString().split('T')[0];
    const saleDate = sale.created_at ? sale.created_at.split(' ')[0] : '';
    if (req.user.role !== 'admin' && saleDate !== today) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Staff cannot delete past day sales. Only Admin (Owner) has permission to delete historical sales.'
      });
    }

    // Restore stock
    await db.query('UPDATE canteen_items SET stock_quantity = stock_quantity + ? WHERE id = ?', [sale.quantity, sale.item_id]);
    await db.query('DELETE FROM canteen_sales WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Sale deleted and stock restored' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/canteen/items/:id — Admin Only (Update price / stock / alert)
router.put('/items/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { sell_price, buy_price_pack, pack_size, buy_price_unit, stock_quantity, low_stock_alert } = req.body;
    const updates = [];
    const params = [];

    if (sell_price !== undefined) { updates.push('sell_price = ?'); params.push(sell_price); }
    if (buy_price_pack !== undefined) { updates.push('buy_price_pack = ?'); params.push(buy_price_pack); }
    if (pack_size !== undefined) { updates.push('pack_size = ?'); params.push(pack_size); }
    if (buy_price_unit !== undefined) { updates.push('buy_price_unit = ?'); params.push(buy_price_unit); }
    if (stock_quantity !== undefined) { updates.push('stock_quantity = ?'); params.push(stock_quantity); }
    if (low_stock_alert !== undefined) { updates.push('low_stock_alert = ?'); params.push(low_stock_alert); }

    updates.push('updated_at = datetime(\'now\')');
    params.push(req.params.id);

    await db.query(`UPDATE canteen_items SET ${updates.join(', ')} WHERE id = ?`, params);
    res.json({ success: true, message: 'Item updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
