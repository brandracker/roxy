// server/routes/members.js — Member registration & management
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/members/types
router.get('/types', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM membership_types ORDER BY price');
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/members/types — Admin
router.post('/types', authenticate, requireAdmin, async (req, res) => {
  try {
    const { name, name_ur, duration_days, price } = req.body;
    await db.query(
      'INSERT INTO membership_types (name, name_ur, duration_days, price) VALUES (?, ?, ?, ?)',
      [name, name_ur || null, duration_days, price]
    );
    res.json({ success: true, message: 'Membership type created' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/members — list all members
router.get('/', authenticate, async (req, res) => {
  try {
    const { status, search } = req.query;
    let sql = `
      SELECT m.*, mt.name AS membership_type_name, mt.price AS membership_price
      FROM members m
      LEFT JOIN membership_types mt ON m.membership_type_id = mt.id
      WHERE 1=1
    `;
    const params = [];
    if (status) { sql += ' AND m.status = ?'; params.push(status); }
    if (search) { sql += ' AND (m.full_name LIKE ? OR m.phone LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
    sql += ' ORDER BY m.created_at DESC';

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/members/:id — single member
router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT m.*, mt.name AS membership_type_name
       FROM members m
       LEFT JOIN membership_types mt ON m.membership_type_id = mt.id
       WHERE m.id = ?`,
      [req.params.id]
    );
    const member = result.results?.[0];
    if (!member) return res.status(404).json({ success: false, message: 'Member not found' });

    // Get payment history
    const payments = await db.query(
      'SELECT * FROM payments WHERE member_id = ? ORDER BY paid_at DESC LIMIT 20',
      [req.params.id]
    );

    res.json({ success: true, data: { ...member, payments: payments.results } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/members — register new member
router.post('/', authenticate, async (req, res) => {
  try {
    const { full_name, phone, cnic, membership_type_id, notes } = req.body;
    if (!full_name) return res.status(400).json({ success: false, message: 'Full name required' });

    let start = null, end = null;
    if (membership_type_id) {
      const typeRes = await db.query('SELECT * FROM membership_types WHERE id = ?', [membership_type_id]);
      const mtype = typeRes.results?.[0];
      if (mtype) {
        start = new Date().toISOString().split('T')[0];
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + mtype.duration_days);
        end = endDate.toISOString().split('T')[0];
      }
    }

    await db.query(
      `INSERT INTO members (full_name, phone, cnic, membership_type_id, membership_start, membership_end, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [full_name, phone || null, cnic || null, membership_type_id || null, start, end, notes || null]
    );

    res.json({ success: true, message: 'Member registered' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/members/:id
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { full_name, phone, cnic, membership_type_id, status, notes } = req.body;
    await db.query(
      `UPDATE members SET full_name=?, phone=?, cnic=?, membership_type_id=?, status=?, notes=?, updated_at=datetime('now')
       WHERE id=?`,
      [full_name, phone || null, cnic || null, membership_type_id || null, status || 'active', notes || null, req.params.id]
    );
    res.json({ success: true, message: 'Member updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/members/:id — Admin only
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await db.query('DELETE FROM members WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Member deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
