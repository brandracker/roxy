// server/routes/payments.js — Record and query payments
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/payments/types
router.get('/types', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM payment_types');
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/payments — record a payment
router.post('/', authenticate, async (req, res) => {
  try {
    const { member_id, session_id, payment_type_id, category, amount, description } = req.body;
    if (!amount || !category)
      return res.status(400).json({ success: false, message: 'Amount and category required' });

    await db.query(
      `INSERT INTO payments (member_id, session_id, staff_id, payment_type_id, category, amount, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [member_id || null, session_id || null, req.user.id, payment_type_id || null, category, amount, description || null]
    );

    // If session payment, update amount_paid
    if (session_id) {
      await db.query('UPDATE sessions SET amount_paid = ? WHERE id = ?', [amount, session_id]);
    }

    res.json({ success: true, message: 'Payment recorded' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/payments — list payments with filters
router.get('/', authenticate, async (req, res) => {
  try {
    const { date, category, member_id } = req.query;
    let sql = `
      SELECT p.*, m.full_name AS member_name, u.full_name AS staff_name, pt.name AS payment_type
      FROM payments p
      LEFT JOIN members m ON p.member_id = m.id
      LEFT JOIN users u ON p.staff_id = u.id
      LEFT JOIN payment_types pt ON p.payment_type_id = pt.id
      WHERE 1=1
    `;
    const params = [];
    if (date)      { sql += ' AND date(p.paid_at) = ?'; params.push(date); }
    if (category)  { sql += ' AND p.category = ?';      params.push(category); }
    if (member_id) { sql += ' AND p.member_id = ?';     params.push(member_id); }
    sql += ' ORDER BY p.paid_at DESC LIMIT 200';

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/payments/summary — daily/weekly/monthly totals (Admin)
router.get('/summary', authenticate, requireAdmin, async (req, res) => {
  try {
    const [today, week, month] = await Promise.all([
      db.query("SELECT SUM(amount) as total FROM payments WHERE date(paid_at) = date('now')"),
      db.query("SELECT SUM(amount) as total FROM payments WHERE paid_at >= datetime('now', '-7 days')"),
      db.query("SELECT SUM(amount) as total FROM payments WHERE paid_at >= datetime('now', '-30 days')"),
    ]);

    res.json({
      success: true,
      data: {
        today:   today.results?.[0]?.total  || 0,
        week:    week.results?.[0]?.total   || 0,
        month:   month.results?.[0]?.total  || 0,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/payments/category-breakdown — Admin
router.get('/category-breakdown', authenticate, requireAdmin, async (req, res) => {
  try {
    const { from, to } = req.query;
    let sql = "SELECT category, SUM(amount) as total, COUNT(*) as count FROM payments WHERE 1=1";
    const params = [];
    if (from) { sql += ' AND date(paid_at) >= ?'; params.push(from); }
    if (to)   { sql += ' AND date(paid_at) <= ?'; params.push(to); }
    sql += ' GROUP BY category';
    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
