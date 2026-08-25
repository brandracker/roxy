// server/routes/credit.js — Udhaar (Credit) & Wasooli (Recovery) Management
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const timeUtils = require('../utils/time');

const router = express.Router();

// GET /api/credit/profiles — List all customer credit profiles
router.get('/profiles', authenticate, async (req, res) => {
  try {
    const { status, search } = req.query;
    let sql = 'SELECT * FROM credit_profiles WHERE 1=1';
    const params = [];

    if (search) {
      sql += ' AND (full_name LIKE ? OR phone LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    sql += ' ORDER BY remaining_balance DESC, updated_at DESC';

    const result = await db.query(sql, params);
    const today = timeUtils.getClubDateString();

    const profiles = (result.results || []).map(p => {
      let currentStatus = p.status;
      if (p.remaining_balance <= 0) {
        currentStatus = 'cleared';
      } else if (p.due_date && p.due_date < today) {
        currentStatus = 'overdue';
      } else {
        currentStatus = 'pending';
      }

      return {
        ...p,
        status: currentStatus,
        is_overdue: currentStatus === 'overdue'
      };
    });

    if (status) {
      const filtered = profiles.filter(p => p.status === status);
      return res.json({ success: true, data: filtered });
    }

    res.json({ success: true, data: profiles });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/credit/reminders — List overdue customers needing call/contact
router.get('/reminders', authenticate, async (req, res) => {
  try {
    const today = timeUtils.getClubDateString();
    const sql = `
      SELECT * FROM credit_profiles 
      WHERE remaining_balance > 0 AND due_date IS NOT NULL AND due_date <= ?
      ORDER BY due_date ASC
    `;
    const result = await db.query(sql, [today]);
    res.json({ success: true, data: result.results || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/credit/profiles — Create a new customer credit profile
router.post('/profiles', authenticate, async (req, res) => {
  try {
    const { full_name, phone, initial_udhaar = 0, due_date, notes } = req.body;

    if (!full_name || !phone) {
      return res.status(400).json({ success: false, message: 'Customer name and phone number are required' });
    }

    const initAmt = parseFloat(initial_udhaar) || 0;

    const r = await db.query(
      `INSERT INTO credit_profiles (full_name, phone, total_udhaar, total_wasooli, remaining_balance, due_date, status, notes)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
      [full_name, phone, initAmt, initAmt, due_date || null, initAmt > 0 ? 'pending' : 'cleared', notes || null]
    );

    const profileId = r.meta?.last_row_id;

    // If initial udhaar > 0, log transaction
    if (initAmt > 0) {
      await db.query(
        `INSERT INTO credit_transactions (credit_profile_id, staff_id, type, amount, source, notes)
         VALUES (?, ?, 'udhaar', ?, 'direct', ?)`,
        [profileId, req.user.id, initAmt, notes || 'Initial opening credit']
      );
    }

    res.json({
      success: true,
      message: 'Credit profile created successfully',
      profile_id: profileId,
      data: { id: profileId, full_name, phone, remaining_balance: initAmt }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/credit/wasooli — Record recovery / payment from customer
router.post('/wasooli', authenticate, async (req, res) => {
  try {
    const {
      credit_profile_id,
      amount,
      payment_method = 'cash', // 'cash' | 'online'
      payment_proof_image,
      notes
    } = req.body;

    if (!credit_profile_id || !amount || parseFloat(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid profile and amount are required' });
    }

    const payAmt = parseFloat(amount);

    const profRes = await db.query('SELECT * FROM credit_profiles WHERE id = ?', [credit_profile_id]);
    const profile = profRes.results?.[0];
    if (!profile) return res.status(404).json({ success: false, message: 'Customer profile not found' });

    const newRemaining = Math.max(0, profile.remaining_balance - payAmt);
    const newStatus = newRemaining === 0 ? 'cleared' : profile.status;

    // 1. Update credit profile
    await db.query(
      `UPDATE credit_profiles 
       SET total_wasooli = total_wasooli + ?,
           remaining_balance = ?,
           status = ?,
           updated_at = datetime('now')
       WHERE id = ?`,
      [payAmt, newRemaining, newStatus, credit_profile_id]
    );

    // 2. Insert transaction
    const clubCreatedSqlite = timeUtils.getClubSqliteDateTime();
    await db.query(
      `INSERT INTO credit_transactions (
        credit_profile_id, staff_id, type, amount, source,
        payment_method, payment_proof_image, notes, created_at
      ) VALUES (?, ?, 'wasooli', ?, 'direct', ?, ?, ?, ?)`,
      [credit_profile_id, req.user.id, payAmt, payment_method, payment_proof_image || null, notes || 'Wasooli payment', clubCreatedSqlite]
    );

    res.json({
      success: true,
      message: `Wasooli of Rs. ${payAmt.toLocaleString()} recorded! Remaining: Rs. ${newRemaining.toLocaleString()}`,
      data: {
        remaining_balance: newRemaining,
        status: newStatus
      }
    });
  } catch (err) {
    console.error('Wasooli error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/credit/add-udhaar — Add additional credit to existing profile
router.post('/add-udhaar', authenticate, async (req, res) => {
  try {
    const { credit_profile_id, amount, due_date, notes } = req.body;

    if (!credit_profile_id || !amount || parseFloat(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid profile and amount required' });
    }

    const addAmt = parseFloat(amount);

    const profRes = await db.query('SELECT * FROM credit_profiles WHERE id = ?', [credit_profile_id]);
    const profile = profRes.results?.[0];
    if (!profile) return res.status(404).json({ success: false, message: 'Profile not found' });

    await db.query(
      `UPDATE credit_profiles 
       SET total_udhaar = total_udhaar + ?,
           remaining_balance = remaining_balance + ?,
           due_date = COALESCE(?, due_date),
           status = 'pending',
           updated_at = datetime('now')
       WHERE id = ?`,
      [addAmt, addAmt, due_date || null, credit_profile_id]
    );

    const clubCreatedSqlite = timeUtils.getClubSqliteDateTime();
    await db.query(
      `INSERT INTO credit_transactions (credit_profile_id, staff_id, type, amount, source, notes, created_at)
       VALUES (?, ?, 'udhaar', ?, 'direct', ?, ?)`,
      [credit_profile_id, req.user.id, addAmt, notes || 'Additional credit added', clubCreatedSqlite]
    );

    res.json({ success: true, message: `Udhaar of Rs. ${addAmt.toLocaleString()} added.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/credit/profile/:id — Full profile with transaction timeline
router.get('/profile/:id', authenticate, async (req, res) => {
  try {
    const profRes = await db.query('SELECT * FROM credit_profiles WHERE id = ?', [req.params.id]);
    const profile = profRes.results?.[0];
    if (!profile) return res.status(404).json({ success: false, message: 'Profile not found' });

    const txRes = await db.query(
      `SELECT ct.*, u.full_name as staff_name 
       FROM credit_transactions ct
       LEFT JOIN users u ON ct.staff_id = u.id
       WHERE ct.credit_profile_id = ?
       ORDER BY ct.created_at DESC`,
      [req.params.id]
    );

    res.json({
      success: true,
      data: {
        profile,
        transactions: txRes.results || []
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/credit/transactions — List transactions (e.g. wasooli / udhaar) filtered by date/type
router.get('/transactions', authenticate, async (req, res) => {
  try {
    const { date, type, limit = 100 } = req.query;
    let sql = `
      SELECT 
        ct.*,
        cp.full_name as customer_name,
        cp.phone as customer_phone,
        cp.remaining_balance as customer_remaining_balance,
        u.full_name as staff_name,
        u.shift as staff_shift
      FROM credit_transactions ct
      LEFT JOIN credit_profiles cp ON ct.credit_profile_id = cp.id
      LEFT JOIN users u ON ct.staff_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (date && date !== 'all') {
      sql += ` AND date(ct.created_at) = ?`;
      params.push(date);
    } else if (!date) {
      sql += ` AND date(ct.created_at) = ?`;
      params.push(timeUtils.getClubDateString());
    }

    if (type && type !== 'all') {
      sql += ` AND ct.type = ?`;
      params.push(type);
    }

    sql += ` ORDER BY ct.created_at DESC LIMIT ?`;
    params.push(parseInt(limit));

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/credit/profiles/:id — Admin Only
router.delete('/profiles/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await db.query('DELETE FROM credit_transactions WHERE credit_profile_id = ?', [req.params.id]);
    await db.query('DELETE FROM credit_profiles WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Profile and associated history deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
