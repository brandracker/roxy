// server/routes/expenses.js — Club Expenses & Staff Salary Management (Admin Only)
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/expenses — List expenses (Admin Only)
router.get('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { category, month, limit = 100 } = req.query;
    let sql = `
      SELECT e.*, u.full_name as logged_by_name
      FROM expenses e
      LEFT JOIN users u ON e.staff_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (category) {
      sql += ' AND e.category = ?';
      params.push(category);
    }

    if (month) {
      sql += ' AND (e.month_year = ? OR strftime(\'%Y-%m\', e.created_at) = ?)';
      params.push(month, month);
    }

    sql += ' ORDER BY e.created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/expenses — Record an expense (Admin Only)
router.post('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { category, title, amount, month_year, receipt_image, notes } = req.body;

    if (!category || !title || !amount || parseFloat(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Category, title, and valid amount are required' });
    }

    const currentMonth = month_year || new Date().toISOString().slice(0, 7);

    await db.query(
      `INSERT INTO expenses (category, title, amount, staff_id, month_year, receipt_image, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [category, title, parseFloat(amount), req.user.id, currentMonth, receipt_image || null, notes || null]
    );

    res.json({ success: true, message: 'Expense recorded successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/expenses/salaries — View staff salary status (Admin Only)
router.get('/salaries', authenticate, requireAdmin, async (req, res) => {
  try {
    const currentMonth = req.query.month || new Date().toISOString().slice(0, 7);

    // Get staff list
    const staffRes = await db.query('SELECT id, username, full_name, shift, monthly_salary FROM users WHERE role = \'staff\' ORDER BY id ASC');
    const staffList = staffRes.results || [];

    // Check paid salaries for this month
    const paidRes = await db.query(
      'SELECT staff_id, amount, created_at FROM expenses WHERE category = \'salary\' AND month_year = ?',
      [currentMonth]
    );
    const paidMap = {};
    (paidRes.results || []).forEach(p => {
      paidMap[p.staff_id] = p;
    });

    const enrichedSalaries = staffList.map(s => ({
      ...s,
      month: currentMonth,
      is_paid: !!paidMap[s.id],
      paid_amount: paidMap[s.id]?.amount || 0,
      paid_date: paidMap[s.id]?.created_at || null
    }));

    res.json({ success: true, month: currentMonth, data: enrichedSalaries });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/expenses/pay-salary — Record salary payout for staff (Admin Only)
router.post('/pay-salary', authenticate, requireAdmin, async (req, res) => {
  try {
    const { staff_id, month_year, notes } = req.body;
    if (!staff_id) return res.status(400).json({ success: false, message: 'staff_id is required' });

    const currentMonth = month_year || new Date().toISOString().slice(0, 7);

    // Fetch staff info
    const staffRes = await db.query('SELECT * FROM users WHERE id = ?', [staff_id]);
    const staff = staffRes.results?.[0];
    if (!staff) return res.status(404).json({ success: false, message: 'Staff member not found' });

    const salaryAmount = staff.monthly_salary || 0;

    await db.query(
      `INSERT INTO expenses (category, title, amount, staff_id, month_year, notes)
       VALUES ('salary', ?, ?, ?, ?, ?)`,
      [`Salary: ${staff.full_name} (${currentMonth})`, salaryAmount, staff_id, currentMonth, notes || `Monthly salary for ${currentMonth}`]
    );

    res.json({
      success: true,
      message: `Salary of Rs. ${salaryAmount.toLocaleString()} recorded for ${staff.full_name} for ${currentMonth}!`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/expenses/:id — Admin Only
router.delete('/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    await db.query('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
