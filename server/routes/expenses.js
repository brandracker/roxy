// server/routes/expenses.js — Club Expenses, Staff Shift Petty Cash & Cigarette Restock
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const timeUtils = require('../utils/time');

const router = express.Router();

// GET /api/expenses — List expenses (Staff & Admin)
router.get('/', authenticate, async (req, res) => {
  try {
    const { category, month, date, shift, limit = 150 } = req.query;
    let sql = `
      SELECT 
        e.*,
        u.full_name as logged_by_name,
        u.role as logged_by_role,
        ci.name as item_name,
        ci.name_ur as item_name_ur
      FROM expenses e
      LEFT JOIN users u ON e.staff_id = u.id
      LEFT JOIN canteen_items ci ON e.item_id = ci.id
      WHERE 1=1
    `;
    const params = [];

    if (date && date !== 'all') {
      sql += ' AND date(e.created_at) = ?';
      params.push(date);
    } else if (!date && !month) {
      sql += ' AND date(e.created_at) = ?';
      params.push(timeUtils.getClubDateString());
    }

    if (month && month !== 'all') {
      sql += ' AND (e.month_year = ? OR strftime(\'%Y-%m\', e.created_at) = ?)';
      params.push(month, month);
    }

    if (category && category !== 'all') {
      sql += ' AND e.category = ?';
      params.push(category);
    }

    if (shift && shift !== 'all') {
      sql += ' AND e.shift = ?';
      params.push(shift);
    }

    sql += ' ORDER BY e.created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/expenses — Record an expense or cigarette restock (Staff & Admin)
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      category,
      title,
      amount,
      shift,
      payment_source,
      item_id,
      restock_qty,
      month_year,
      receipt_image,
      notes
    } = req.body;

    if (!title || !amount || parseFloat(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Title and valid amount are required' });
    }

    const finalCategory = category || 'other';
    const finalShift = shift || req.user.current_shift || 'day';
    const finalSource = payment_source || 'cash_drawer';
    const finalAmount = parseFloat(amount);
    const currentMonth = month_year || timeUtils.getClubMonthString();
    const finalItemId = item_id ? parseInt(item_id) : null;
    const finalRestockQty = restock_qty ? parseInt(restock_qty) : 0;
    const clubCreatedSqlite = timeUtils.getClubSqliteDateTime();

    // 1. If this is a cigarette / canteen restock and item_id & restock_qty provided, increment canteen stock!
    if (finalItemId && finalRestockQty > 0) {
      await db.query(
        'UPDATE canteen_items SET stock_quantity = stock_quantity + ? WHERE id = ?',
        [finalRestockQty, finalItemId]
      );
    }

    // 2. Insert expense record
    const result = await db.query(
      `INSERT INTO expenses (
        category, title, amount, staff_id, shift, payment_source,
        item_id, restock_qty, month_year, receipt_image, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        finalCategory,
        title,
        finalAmount,
        req.user.id,
        finalShift,
        finalSource,
        finalItemId,
        finalRestockQty,
        currentMonth,
        receipt_image || null,
        notes || null,
        clubCreatedSqlite
      ]
    );

    // 3. Record audit log
    await db.query(
      `INSERT INTO audit_log (user_id, action, details) VALUES (?, 'EXPENSE_RECORD', ?)`,
      [
        req.user.id,
        `Expense: "${title}" (Rs.${finalAmount}) logged by ${req.user.full_name} (${finalShift} shift) [Paid from: ${finalSource}]`
      ]
    );

    res.json({
      success: true,
      message: `Expense recorded: Rs. ${finalAmount.toLocaleString()} (${title})`,
      data: {
        id: result.meta?.last_row_id,
        amount: finalAmount,
        title,
        category: finalCategory,
        shift: finalShift,
        payment_source: finalSource
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/expenses/salaries — View staff salary status (Admin Only)
router.get('/salaries', authenticate, requireAdmin, async (req, res) => {
  try {
    const currentMonth = req.query.month || timeUtils.getClubMonthString();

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

    const currentMonth = month_year || timeUtils.getClubMonthString();
    const clubCreatedSqlite = timeUtils.getClubSqliteDateTime();

    // Fetch staff info
    const staffRes = await db.query('SELECT * FROM users WHERE id = ?', [staff_id]);
    const staff = staffRes.results?.[0];
    if (!staff) return res.status(404).json({ success: false, message: 'Staff member not found' });

    const salaryAmount = staff.monthly_salary || 0;

    await db.query(
      `INSERT INTO expenses (category, title, amount, staff_id, shift, payment_source, month_year, notes, created_at)
       VALUES ('salary', ?, ?, ?, 'all', 'club_funds', ?, ?, ?)`,
      [`Salary: ${staff.full_name} (${currentMonth})`, salaryAmount, staff_id, currentMonth, notes || `Monthly salary for ${currentMonth}`, clubCreatedSqlite]
    );

    res.json({
      success: true,
      message: `Salary of Rs. ${salaryAmount.toLocaleString()} recorded for ${staff.full_name} for ${currentMonth}!`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/expenses/:id — Delete an expense (Staff for today only, Admin anytime)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const expRes = await db.query('SELECT * FROM expenses WHERE id = ?', [req.params.id]);
    const exp = expRes.results?.[0];
    if (!exp) return res.status(404).json({ success: false, message: 'Expense not found' });

    const today = timeUtils.getClubDateString();
    const expDate = exp.created_at ? exp.created_at.split(' ')[0] : '';
    if (req.user.role !== 'admin' && expDate !== today) {
      return res.status(403).json({
        success: false,
        message: 'Staff can only delete expenses created today. Contact Admin for past records.'
      });
    }

    // If it was a restock, reverse stock addition
    if (exp.item_id && exp.restock_qty > 0) {
      await db.query(
        'UPDATE canteen_items SET stock_quantity = MAX(0, stock_quantity - ?) WHERE id = ?',
        [exp.restock_qty, exp.item_id]
      );
    }

    await db.query('DELETE FROM expenses WHERE id = ?', [req.params.id]);

    await db.query(
      `INSERT INTO audit_log (user_id, action, details) VALUES (?, 'EXPENSE_DELETE', ?)`,
      [req.user.id, `Deleted expense #${req.params.id} ("${exp.title}", Rs.${exp.amount})`]
    );

    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
