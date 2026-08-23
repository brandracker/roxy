// server/routes/inventory.js — Inventory CRUD
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/inventory/categories
router.get('/categories', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM inventory_categories ORDER BY name');
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/inventory/categories
router.post('/categories', authenticate, requireAdmin, async (req, res) => {
  try {
    const { name, name_ur } = req.body;
    await db.query('INSERT INTO inventory_categories (name, name_ur) VALUES (?, ?)', [name, name_ur || null]);
    res.json({ success: true, message: 'Category created' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/inventory/items — with optional low-stock filter
router.get('/items', authenticate, async (req, res) => {
  try {
    const { category_id, low_stock } = req.query;
    let sql = `
      SELECT i.*, c.name AS category_name, c.name_ur AS category_name_ur
      FROM inventory_items i
      LEFT JOIN inventory_categories c ON i.category_id = c.id
      WHERE 1=1
    `;
    const params = [];
    if (category_id) { sql += ' AND i.category_id = ?'; params.push(category_id); }
    if (low_stock === 'true') { sql += ' AND i.quantity <= i.low_stock_alert'; }
    sql += ' ORDER BY i.name';

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/inventory/items
router.post('/items', authenticate, async (req, res) => {
  try {
    const { category_id, name, name_ur, quantity, unit, condition, low_stock_alert, notes } = req.body;
    const r = await db.query(
      `INSERT INTO inventory_items (category_id, name, name_ur, quantity, unit, condition, low_stock_alert, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [category_id, name, name_ur || null, quantity || 0, unit || 'pcs', condition || 'good', low_stock_alert || 2, notes || null]
    );

    // Log history
    await db.query(
      'INSERT INTO inventory_history (item_id, user_id, change_type, quantity_change, new_value, notes) VALUES (?, ?, ?, ?, ?, ?)',
      [r.meta?.last_row_id, req.user.id, 'add', quantity || 0, JSON.stringify(req.body), 'Item created']
    );

    res.json({ success: true, message: 'Item added' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/inventory/items/:id
router.put('/items/:id', authenticate, async (req, res) => {
  try {
    const { name, name_ur, quantity, unit, condition, low_stock_alert, notes, category_id } = req.body;

    // Get old values for history
    const old = await db.query('SELECT * FROM inventory_items WHERE id = ?', [req.params.id]);
    const oldItem = old.results?.[0];

    await db.query(
      `UPDATE inventory_items SET
        name=?, name_ur=?, quantity=?, unit=?, condition=?, low_stock_alert=?, notes=?, category_id=?, updated_at=datetime('now')
       WHERE id=?`,
      [name, name_ur || null, quantity, unit, condition, low_stock_alert, notes || null, category_id, req.params.id]
    );

    const qtyChange = quantity - (oldItem?.quantity || 0);
    await db.query(
      'INSERT INTO inventory_history (item_id, user_id, change_type, quantity_change, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?)',
      [req.params.id, req.user.id, 'update', qtyChange, JSON.stringify(oldItem), JSON.stringify(req.body)]
    );

    res.json({ success: true, message: 'Item updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/inventory/items/:id — Admin only
router.delete('/items/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await db.query('DELETE FROM inventory_items WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Item deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/inventory/history/:itemId
router.get('/history/:itemId', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT h.*, u.full_name as changed_by
       FROM inventory_history h
       LEFT JOIN users u ON h.user_id = u.id
       WHERE h.item_id = ?
       ORDER BY h.created_at DESC`,
      [req.params.itemId]
    );
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
