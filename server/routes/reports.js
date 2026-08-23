// server/routes/reports.js — Role-Based Analytics, Shift Summary & Financial Reports
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/reports/shift-summary — Available to both Staff and Admin
router.get('/shift-summary', authenticate, async (req, res) => {
  try {
    const today = req.query.date || new Date().toISOString().split('T')[0];
    const shift = req.query.shift || req.user.current_shift || 'day';

    // 1. Play counts per table (No revenue figures for staff)
    const playCountsRes = await db.query(
      `SELECT 
        t.table_number,
        t.tier,
        COUNT(CASE WHEN e.entry_type = 'single_frame' THEN 1 END) as single_frames,
        COUNT(CASE WHEN e.entry_type = 'double_frame' THEN 1 END) as double_frames,
        COUNT(CASE WHEN e.entry_type = 'century' THEN 1 END) as century_count,
        SUM(CASE WHEN e.entry_type = 'century' THEN e.century_minutes ELSE 0 END) as century_minutes,
        SUM(e.amount) as revenue
      FROM snooker_tables t
      LEFT JOIN table_entries e ON e.table_id = t.id AND date(e.created_at) = ?
      GROUP BY t.id
      ORDER BY t.id ASC`,
      [today]
    );

    const tablesSummary = (playCountsRes.results || []).map(t => {
      const obj = {
        table_number: t.table_number,
        tier: t.tier,
        single_frames: t.single_frames || 0,
        double_frames: t.double_frames || 0,
        century_count: t.century_count || 0,
        century_minutes: t.century_minutes || 0,
      };

      // Only show revenue to admin
      if (req.user.role === 'admin') {
        obj.revenue = t.revenue || 0;
      }
      return obj;
    });

    // 2. Shift collection (Cash vs Online vs Partial)
    const shiftTablesRes = await db.query(
      `SELECT 
        payment_method,
        SUM(CASE 
              WHEN payment_method = 'partial' THEN COALESCE(paid_amount, 0)
              WHEN payment_method = 'udhaar' THEN 0
              ELSE amount 
            END) as collected_amount,
        SUM(CASE 
              WHEN payment_method = 'partial' THEN COALESCE(udhaar_amount, 0)
              WHEN payment_method = 'udhaar' THEN amount
              ELSE 0 
            END) as credit_given_amount,
        COUNT(*) as count
      FROM table_entries
      WHERE date(created_at) = ? AND shift = ?
      GROUP BY payment_method`,
      [today, shift]
    );

    const shiftCanteenRes = await db.query(
      `SELECT 
        payment_method,
        SUM(CASE 
              WHEN payment_method = 'partial' THEN COALESCE(paid_amount, 0)
              WHEN payment_method = 'udhaar' THEN 0
              ELSE total_amount 
            END) as collected_amount,
        SUM(CASE 
              WHEN payment_method = 'partial' THEN COALESCE(udhaar_amount, 0)
              WHEN payment_method = 'udhaar' THEN total_amount
              ELSE 0 
            END) as credit_given_amount,
        COUNT(*) as count
      FROM canteen_sales
      WHERE date(created_at) = ? AND shift = ?
      GROUP BY payment_method`,
      [today, shift]
    );

    const shiftWasooliRes = await db.query(
      `SELECT 
        payment_method,
        SUM(amount) as collected_amount,
        0 as credit_given_amount,
        COUNT(*) as count
      FROM credit_transactions
      WHERE date(created_at) = ? AND type = 'wasooli' AND staff_id = ?
      GROUP BY payment_method`,
      [today, req.user.id]
    );

    // Compute totals
    let cashTotal = 0;
    let onlineTotal = 0;
    let udhaarTotal = 0;

    const processMap = (rows) => {
      (rows || []).forEach(r => {
        if (r.payment_method === 'cash' || r.payment_method === 'partial') cashTotal += (r.collected_amount || 0);
        else if (r.payment_method === 'online') onlineTotal += (r.collected_amount || 0);
        udhaarTotal += (r.credit_given_amount || 0);
      });
    };

    processMap(shiftTablesRes.results);
    processMap(shiftCanteenRes.results);
    processMap(shiftWasooliRes.results);

    // 3. Canteen items sold in this shift
    const canteenSalesRes = await db.query(
      `SELECT 
        i.name,
        i.name_ur,
        SUM(s.quantity) as total_qty,
        SUM(s.total_amount) as total_revenue
      FROM canteen_sales s
      JOIN canteen_items i ON s.item_id = i.id
      WHERE date(s.created_at) = ? AND s.shift = ?
      GROUP BY i.id
      ORDER BY total_qty DESC`,
      [today, shift]
    );

    // 4. Online transfer screenshots for this shift
    const onlineProofsRes = await db.query(
      `SELECT * FROM (
         SELECT id, 'table' as source, amount, payment_proof_image, created_at, customer_name FROM table_entries 
         WHERE date(created_at) = ? AND shift = ? AND payment_method = 'online' AND payment_proof_image IS NOT NULL
         UNION ALL
         SELECT id, 'canteen' as source, total_amount as amount, payment_proof_image, created_at, customer_name FROM canteen_sales 
         WHERE date(created_at) = ? AND shift = ? AND payment_method = 'online' AND payment_proof_image IS NOT NULL
       ) sub
       ORDER BY sub.created_at DESC`,
      [today, shift, today, shift]
    );

    res.json({
      success: true,
      data: {
        date: today,
        shift,
        tables_play_counts: tablesSummary,
        collection: {
          cash: cashTotal,
          online: onlineTotal,
          udhaar_given: udhaarTotal,
          total_collected: cashTotal + onlineTotal
        },
        canteen_sold: canteenSalesRes.results || [],
        online_proofs: onlineProofsRes.results || []
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/reports/admin-analytics — Detailed Daily & Financial Analytics Suite
router.get('/admin-analytics', authenticate, async (req, res) => {
  try {
    const today = req.query.date || new Date().toISOString().split('T')[0];
    const month = req.query.month || today.slice(0, 7);

    // 1. Fetch tables and all entries for the selected date
    const [tablesListRes, entriesForDayRes] = await Promise.all([
      db.query('SELECT * FROM snooker_tables ORDER BY id ASC'),
      db.query('SELECT * FROM table_entries WHERE date(created_at) = ? ORDER BY created_at ASC', [today])
    ]);

    const allTables = tablesListRes.results || [];
    const dayEntries = entriesForDayRes.results || [];

    // Initialize per-table stats
    const perTableMap = {};
    allTables.forEach(t => {
      perTableMap[t.id] = {
        id: t.id,
        table_number: t.table_number,
        tier: t.tier,
        single_frames: 0,
        double_frames: 0,
        century_count: 0,
        century_minutes: 0,
        total_revenue: 0,
        total_entries: 0
      };
    });

    let todayTableTotal = 0;

    // Accurately parse every entry
    dayEntries.forEach(e => {
      todayTableTotal += (e.amount || 0);

      let parsed = null;
      try { if (e.session_items_json) parsed = JSON.parse(e.session_items_json); } catch(err){}

      if (parsed && parsed.tables && parsed.tables.length > 0) {
        parsed.tables.forEach(tb => {
          const target = perTableMap[tb.table_id];
          if (target) {
            target.total_entries += 1;
            target.single_frames += (tb.single_frames || 0);
            target.double_frames += (tb.double_frames || 0);
            if (tb.century_minutes > 0) {
              target.century_count += (tb.century_intervals?.length || 1);
              target.century_minutes += (tb.century_minutes || 0);
            }
            target.total_revenue += (tb.subtotal || 0);
          }
        });
      } else if (e.table_id && perTableMap[e.table_id]) {
        const target = perTableMap[e.table_id];
        target.total_entries += 1;
        if (e.entry_type === 'single_frame') target.single_frames += Math.max(1, e.single_frames_count || 0);
        else if (e.entry_type === 'double_frame') target.double_frames += Math.max(1, e.double_frames_count || 0);
        else if (e.entry_type === 'century') {
          target.century_count += 1;
          target.century_minutes += (e.century_minutes || 0);
        } else {
          target.single_frames += (e.single_frames_count || 0);
          target.double_frames += (e.double_frames_count || 0);
          if (e.century_minutes > 0) {
            target.century_count += 1;
            target.century_minutes += e.century_minutes;
          }
        }
        target.total_revenue += (e.amount || 0);
      }
    });

    const perTableList = Object.values(perTableMap);

    // 2. Shift Comparison (Day: Zahid Anees vs Night: Hussnain Baloch)
    const shiftCompareRes = await db.query(
      `SELECT 
        e.shift,
        COUNT(e.id) as total_frames_century,
        COALESCE(SUM(e.amount), 0) as table_revenue
      FROM table_entries e
      WHERE date(e.created_at) = ?
      GROUP BY e.shift`,
      [today]
    );

    const shiftCanteenCompareRes = await db.query(
      `SELECT 
        s.shift,
        SUM(s.quantity) as total_items_sold,
        COALESCE(SUM(s.total_amount), 0) as canteen_revenue
      FROM canteen_sales s
      WHERE date(s.created_at) = ?
      GROUP BY s.shift`,
      [today]
    );

    const shiftData = {
      day: { staff: 'Zahid Anees', frames_century: 0, table_revenue: 0, canteen_revenue: 0, wasooli: 0, total: 0 },
      night: { staff: 'Hussnain Baloch', frames_century: 0, table_revenue: 0, canteen_revenue: 0, wasooli: 0, total: 0 }
    };

    (shiftCompareRes.results || []).forEach(r => {
      if (shiftData[r.shift]) {
        shiftData[r.shift].frames_century = r.total_frames_century || 0;
        shiftData[r.shift].table_revenue = r.table_revenue || 0;
      }
    });

    (shiftCanteenCompareRes.results || []).forEach(r => {
      if (shiftData[r.shift]) {
        shiftData[r.shift].canteen_revenue = r.canteen_revenue || 0;
      }
    });

    shiftData.day.total = shiftData.day.table_revenue + shiftData.day.canteen_revenue;
    shiftData.night.total = shiftData.night.table_revenue + shiftData.night.canteen_revenue;

    // 3. Daily Grand Total
    const todayCanteenTotal = (shiftData.day.canteen_revenue + shiftData.night.canteen_revenue);
    const todayGrossRevenue = todayTableTotal + todayCanteenTotal;

    // 4. Monthly Profit & Loss
    const monthTableRes = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM table_entries WHERE strftime(\'%Y-%m\', created_at) = ?', [month]);
    const monthCanteenRes = await db.query('SELECT COALESCE(SUM(total_amount), 0) as total FROM canteen_sales WHERE strftime(\'%Y-%m\', created_at) = ?', [month]);
    const monthExpensesRes = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE strftime(\'%Y-%m\', created_at) = ? OR month_year = ?', [month, month]);

    const monthTableRev = monthTableRes.results?.[0]?.total || 0;
    const monthCanteenRev = monthCanteenRes.results?.[0]?.total || 0;
    const monthGrossRevenue = monthTableRev + monthCanteenRev;
    const monthTotalExpenses = monthExpensesRes.results?.[0]?.total || 0;
    const monthNetProfit = monthGrossRevenue - monthTotalExpenses;

    // 5. Canteen Item Performance for the selected date
    const canteenPerfRes = await db.query(
      `SELECT 
        i.id,
        i.name,
        i.name_ur,
        i.category,
        i.sell_price,
        i.buy_price_unit,
        i.stock_quantity,
        i.unit,
        COALESCE(SUM(s.quantity), 0) as total_sold,
        COALESCE(SUM(s.total_amount), 0) as total_revenue,
        COALESCE(SUM(s.quantity * (i.sell_price - i.buy_price_unit)), 0) as total_profit
      FROM canteen_items i
      LEFT JOIN canteen_sales s ON s.item_id = i.id AND date(s.created_at) = ?
      GROUP BY i.id
      ORDER BY total_sold DESC, i.category ASC`,
      [today]
    );

    // 6. Detailed Table Entries Log for the date
    const detailedTablesRes = await db.query(
      `SELECT 
        e.*,
        t.table_number,
        t.tier,
        u.full_name as staff_name,
        cp.full_name as credit_customer_name
      FROM table_entries e
      LEFT JOIN snooker_tables t ON e.table_id = t.id
      LEFT JOIN users u ON e.staff_id = u.id
      LEFT JOIN credit_profiles cp ON e.credit_profile_id = cp.id
      WHERE date(e.created_at) = ?
      ORDER BY e.created_at DESC`,
      [today]
    );

    // 7. Detailed Canteen Sales Log for the date
    const detailedCanteenRes = await db.query(
      `SELECT 
        s.*,
        i.name as item_name,
        i.name_ur as item_name_ur,
        i.category as item_category,
        u.full_name as staff_name,
        cp.full_name as credit_customer_name
      FROM canteen_sales s
      LEFT JOIN canteen_items i ON s.item_id = i.id
      LEFT JOIN users u ON s.staff_id = u.id
      LEFT JOIN credit_profiles cp ON s.credit_profile_id = cp.id
      WHERE date(s.created_at) = ?
      ORDER BY s.created_at DESC`,
      [today]
    );

    // 8. Wasooli (Credit Recovery) Transactions for the date
    const wasooliRes = await db.query(
      `SELECT 
        ct.*,
        cp.full_name as customer_name,
        cp.phone as customer_phone,
        cp.remaining_balance as customer_remaining_balance,
        u.full_name as staff_name,
        u.shift as staff_shift
      FROM credit_transactions ct
      LEFT JOIN credit_profiles cp ON ct.credit_profile_id = cp.id
      LEFT JOIN users u ON ct.staff_id = u.id
      WHERE date(ct.created_at) = ? AND ct.type = 'wasooli'
      ORDER BY ct.created_at DESC`,
      [today]
    );

    let wasooliTotal = 0;
    let wasooliCash = 0;
    let wasooliOnline = 0;

    (wasooliRes.results || []).forEach(w => {
      wasooliTotal += (w.amount || 0);
      if (w.payment_method === 'online') wasooliOnline += (w.amount || 0);
      else wasooliCash += (w.amount || 0);

      // Attribute to shift
      const s = w.staff_shift || 'day';
      if (shiftData[s]) {
        shiftData[s].wasooli = (shiftData[s].wasooli || 0) + (w.amount || 0);
        shiftData[s].total += (w.amount || 0);
      }
    });

    // 9. Daily Payment Collections Breakdown
    const paymentBreakdown = {
      cash_collected: wasooliCash,
      online_collected: wasooliOnline,
      udhaar_issued: 0,
      wasooli_collected: wasooliTotal
    };

    (detailedTablesRes.results || []).forEach(e => {
      if (e.payment_method === 'cash') paymentBreakdown.cash_collected += (e.paid_amount || e.amount || 0);
      else if (e.payment_method === 'online') paymentBreakdown.online_collected += (e.paid_amount || e.amount || 0);
      else if (e.payment_method === 'partial') {
        paymentBreakdown.cash_collected += (e.paid_amount || 0);
        paymentBreakdown.udhaar_issued += (e.udhaar_amount || 0);
      } else if (e.payment_method === 'udhaar') {
        paymentBreakdown.udhaar_issued += (e.udhaar_amount || e.amount || 0);
      }
    });

    (detailedCanteenRes.results || []).forEach(s => {
      if (s.payment_method === 'cash') paymentBreakdown.cash_collected += (s.total_amount || 0);
      else if (s.payment_method === 'online') paymentBreakdown.online_collected += (s.total_amount || 0);
      else if (s.payment_method === 'udhaar') paymentBreakdown.udhaar_issued += (s.total_amount || 0);
    });

    // 10. All Online Transfer Proofs (Tables + Canteen + Wasooli)
    const allOnlineProofs = await db.query(
      `SELECT * FROM (
         SELECT e.id, 'Table Entry' as type, e.amount, e.payment_proof_image, e.created_at, e.customer_name, u.full_name as staff_name, t.table_number as detail
         FROM table_entries e
         LEFT JOIN users u ON e.staff_id = u.id
         LEFT JOIN snooker_tables t ON e.table_id = t.id
         WHERE e.payment_method = 'online' AND e.payment_proof_image IS NOT NULL
         UNION ALL
         SELECT s.id, 'Canteen Sale' as type, s.total_amount as amount, s.payment_proof_image, s.created_at, s.customer_name, u.full_name as staff_name, i.name as detail
         FROM canteen_sales s
         LEFT JOIN users u ON s.staff_id = u.id
         LEFT JOIN canteen_items i ON s.item_id = i.id
         WHERE s.payment_method = 'online' AND s.payment_proof_image IS NOT NULL
         UNION ALL
         SELECT ct.id, 'Wasooli Recovery' as type, ct.amount, ct.payment_proof_image, ct.created_at, cp.full_name as customer_name, u.full_name as staff_name, 'Wasooli' as detail
         FROM credit_transactions ct
         LEFT JOIN users u ON ct.staff_id = u.id
         LEFT JOIN credit_profiles cp ON ct.credit_profile_id = cp.id
         WHERE ct.type = 'wasooli' AND ct.payment_method = 'online' AND ct.payment_proof_image IS NOT NULL
       ) sub
       ORDER BY sub.created_at DESC LIMIT 50`
    );

    res.json({
      success: true,
      data: {
        date: today,
        month,
        per_table_revenue: perTableList,
        shift_comparison: shiftData,
        today_summary: {
          table_revenue: todayTableTotal,
          canteen_revenue: todayCanteenTotal,
          wasooli_revenue: wasooliTotal,
          gross_revenue: todayGrossRevenue + wasooliTotal,
          ...paymentBreakdown
        },
        canteen_performance: canteenPerfRes.results || [],
        detailed_table_entries: detailedTablesRes.results || [],
        detailed_canteen_sales: detailedCanteenRes.results || [],
        detailed_wasooli: wasooliRes.results || [],
        monthly_pnl: {
          month,
          table_revenue: monthTableRev,
          canteen_revenue: monthCanteenRev,
          gross_revenue: monthGrossRevenue,
          total_expenses_and_salaries: monthTotalExpenses,
          net_profit: monthNetProfit
        },
        online_proofs_gallery: allOnlineProofs.results || []
      }
    });
  } catch (err) {
    console.error('Admin analytics error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
