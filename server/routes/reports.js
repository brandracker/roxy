// server/routes/reports.js — Role-Based Analytics, Shift Summary & Financial Reports
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const timeUtils = require('../utils/time');

const router = express.Router();

// Helper to calculate pure table revenue vs canteen revenue, and its paid vs udhaar breakdown
function evaluateEntryBreakdown(entry) {
  let tablePlayTotal = 0;
  let canteenTotal = 0;
  let singleCount = 0;
  let doubleCount = 0;
  let centuryMinutes = 0;
  let centuryCount = 0;
  const perTablePlays = {}; // table_id -> { single_frames, double_frames, century_minutes, subtotal }

  let parsed = null;
  try {
    if (entry.session_items_json) {
      parsed = typeof entry.session_items_json === 'string'
        ? JSON.parse(entry.session_items_json)
        : entry.session_items_json;
    }
  } catch(e) {}

  if (parsed && parsed.tables && parsed.tables.length > 0) {
    parsed.tables.forEach(tb => {
      const tid = tb.table_id || entry.table_id;
      const sFrames = tb.single_frames || 0;
      const dFrames = tb.double_frames || 0;
      const cMins = tb.century_minutes || 0;
      const sTotal = tb.single_total !== undefined ? tb.single_total : (sFrames * (tb.single_rate || 100));
      const dTotal = tb.double_total !== undefined ? tb.double_total : (dFrames * (tb.double_rate || 200));
      const cTotal = tb.century_total !== undefined ? tb.century_total : (cMins * (tb.century_rate || 10));
      
      const tSubtotal = sTotal + dTotal + cTotal;

      singleCount += sFrames;
      doubleCount += dFrames;
      centuryMinutes += cMins;
      if (cMins > 0) centuryCount += (tb.century_intervals?.length || 1);

      tablePlayTotal += tSubtotal;

      if (tid) {
        if (!perTablePlays[tid]) {
          perTablePlays[tid] = { single_frames: 0, double_frames: 0, century_count: 0, century_minutes: 0, subtotal: 0 };
        }
        perTablePlays[tid].single_frames += sFrames;
        perTablePlays[tid].double_frames += dFrames;
        perTablePlays[tid].century_minutes += cMins;
        if (cMins > 0) perTablePlays[tid].century_count += (tb.century_intervals?.length || 1);
        perTablePlays[tid].subtotal += tSubtotal;
      }
    });

    if (parsed.canteen_items && parsed.canteen_items.length > 0) {
      canteenTotal = parsed.canteen_items.reduce((acc, i) => acc + (i.total || (i.quantity * i.unit_price) || 0), 0);
    }
  } else {
    // Quick direct frame entries or legacy entries
    const tid = entry.table_id;
    if (entry.entry_type === 'single_frame') {
      singleCount = Math.max(1, entry.single_frames_count || 1);
      tablePlayTotal = entry.amount || 0;
    } else if (entry.entry_type === 'double_frame') {
      doubleCount = Math.max(1, entry.double_frames_count || 1);
      tablePlayTotal = entry.amount || 0;
    } else if (entry.entry_type === 'century') {
      centuryCount = 1;
      centuryMinutes = entry.century_minutes || 0;
      tablePlayTotal = entry.amount || 0;
    } else {
      singleCount = entry.single_frames_count || 0;
      doubleCount = entry.double_frames_count || 0;
      centuryMinutes = entry.century_minutes || 0;
      if (centuryMinutes > 0) centuryCount = 1;
      tablePlayTotal = entry.amount || 0;
    }

    if (tid) {
      perTablePlays[tid] = {
        single_frames: singleCount,
        double_frames: doubleCount,
        century_count: centuryCount,
        century_minutes: centuryMinutes,
        subtotal: tablePlayTotal
      };
    }
  }

  // Calculate Realized (Paid) vs Udhaar for Table and Canteen
  let tablePaid = 0;
  let tableUdhaar = 0;
  let canteenPaid = 0;
  let canteenUdhaar = 0;

  const totalBilled = tablePlayTotal + canteenTotal;
  const entryPaid = entry.paid_amount !== undefined ? entry.paid_amount : (entry.payment_method === 'cash' || entry.payment_method === 'online' ? (entry.amount || totalBilled) : 0);
  const entryUdhaar = entry.udhaar_amount !== undefined ? entry.udhaar_amount : (entry.payment_method === 'udhaar' ? (entry.amount || totalBilled) : 0);

  if (entry.payment_method === 'cash' || entry.payment_method === 'online') {
    tablePaid = tablePlayTotal;
    tableUdhaar = 0;
    canteenPaid = canteenTotal;
    canteenUdhaar = 0;
  } else if (entry.payment_method === 'udhaar') {
    tablePaid = 0;
    tableUdhaar = tablePlayTotal;
    canteenPaid = 0;
    canteenUdhaar = canteenTotal;
  } else if (entry.payment_method === 'partial') {
    if (totalBilled > 0) {
      const tableRatio = tablePlayTotal / totalBilled;
      tablePaid = Math.min(tablePlayTotal, Math.round(entryPaid * tableRatio));
      canteenPaid = Math.min(canteenTotal, entryPaid - tablePaid);
      tableUdhaar = tablePlayTotal - tablePaid;
      canteenUdhaar = canteenTotal - canteenPaid;
    } else {
      tablePaid = 0;
      tableUdhaar = 0;
      canteenPaid = 0;
      canteenUdhaar = 0;
    }
  }

  return {
    table_play_total: tablePlayTotal,
    table_paid: tablePaid,
    table_udhaar: tableUdhaar,
    canteen_total: canteenTotal,
    canteen_paid: canteenPaid,
    canteen_udhaar: canteenUdhaar,
    grand_total: entry.amount || totalBilled,
    single_count: singleCount,
    double_count: doubleCount,
    century_count: centuryCount,
    century_minutes: centuryMinutes,
    per_table_plays: perTablePlays,
    parsed_session: parsed
  };
}

// GET /api/reports/shift-summary — Available to both Staff and Admin
router.get('/shift-summary', authenticate, async (req, res) => {
  try {
    const today = req.query.date || timeUtils.getClubDateString();
    const shift = req.query.shift || req.user.current_shift || 'day';

    // 1. Fetch tables, entries, canteen sales, wasooli, and expenses for the shift
    const [tablesRes, entriesRes, canteenSalesRes, wasooliRes, expensesRes] = await Promise.all([
      db.query('SELECT * FROM snooker_tables ORDER BY id ASC'),
      db.query('SELECT * FROM table_entries WHERE date(created_at) = ? AND shift = ? ORDER BY created_at ASC', [today, shift]),
      db.query(`
        SELECT 
          i.id,
          i.name,
          i.name_ur,
          i.category,
          SUM(s.quantity) as total_qty,
          SUM(s.total_amount) as total_revenue
        FROM canteen_sales s
        JOIN canteen_items i ON s.item_id = i.id
        WHERE date(s.created_at) = ? AND s.shift = ?
        GROUP BY i.id
        ORDER BY total_qty DESC`, [today, shift]),
      db.query(`
        SELECT * FROM credit_transactions
        WHERE date(created_at) = ? AND type = 'wasooli' AND staff_id = ?`, [today, req.user.id]),
      db.query(`
        SELECT * FROM expenses
        WHERE date(created_at) = ? AND shift = ?`, [today, shift])
    ]);

    const allTables = tablesRes.results || [];
    const entries = entriesRes.results || [];
    const canteenSales = canteenSalesRes.results || [];
    const wasooliEntries = wasooliRes.results || [];
    const shiftExpenses = expensesRes.results || [];

    const tableStatsMap = {};
    allTables.forEach(t => {
      tableStatsMap[t.id] = {
        table_id: t.id,
        table_number: t.table_number,
        tier: t.tier,
        single_frames: 0,
        double_frames: 0,
        century_count: 0,
        century_minutes: 0,
        table_revenue_billed: 0,
        table_revenue: 0
      };
    });

    let shiftTableBilled = 0;
    let shiftTableRealized = 0;
    let shiftTableUdhaar = 0;

    let shiftCanteenBilled = 0;
    let shiftCanteenRealized = 0;
    let shiftCanteenUdhaar = 0;

    let cashTotal = 0;
    let onlineTotal = 0;
    let udhaarTotal = 0;

    entries.forEach(e => {
      const evalData = evaluateEntryBreakdown(e);
      shiftTableBilled += evalData.table_play_total;
      shiftTableRealized += evalData.table_paid;
      shiftTableUdhaar += evalData.table_udhaar;

      shiftCanteenBilled += evalData.canteen_total;
      shiftCanteenRealized += evalData.canteen_paid;
      shiftCanteenUdhaar += evalData.canteen_udhaar;

      Object.entries(evalData.per_table_plays).forEach(([tid, stats]) => {
        if (tableStatsMap[tid]) {
          tableStatsMap[tid].single_frames += stats.single_frames;
          tableStatsMap[tid].double_frames += stats.double_frames;
          tableStatsMap[tid].century_count += stats.century_count;
          tableStatsMap[tid].century_minutes += stats.century_minutes;
          tableStatsMap[tid].table_revenue_billed += stats.subtotal;
          tableStatsMap[tid].table_revenue += stats.subtotal;
        }
      });

      if (e.payment_method === 'cash') cashTotal += (e.paid_amount !== undefined ? e.paid_amount : (e.amount || 0));
      else if (e.payment_method === 'online') onlineTotal += (e.paid_amount !== undefined ? e.paid_amount : (e.amount || 0));
      else if (e.payment_method === 'partial') {
        cashTotal += (e.paid_amount || 0);
        udhaarTotal += (e.udhaar_amount || 0);
      } else if (e.payment_method === 'udhaar') {
        udhaarTotal += (e.udhaar_amount !== undefined ? e.udhaar_amount : (e.amount || 0));
      }
    });

    let wasooliTotal = 0;
    wasooliEntries.forEach(w => {
      wasooliTotal += (w.amount || 0);
      if (w.payment_method === 'online') onlineTotal += (w.amount || 0);
      else cashTotal += (w.amount || 0);
    });

    const shiftCashExpenses = shiftExpenses
      .filter(e => e.payment_source === 'cash_drawer' || !e.payment_source)
      .reduce((acc, e) => acc + (e.amount || 0), 0);

    const netCashDrawer = Math.max(0, cashTotal - shiftCashExpenses);

    const tablesSummary = Object.values(tableStatsMap).map(t => {
      const obj = {
        table_id: t.table_id,
        table_number: t.table_number,
        tier: t.tier,
        single_frames: t.single_frames,
        double_frames: t.double_frames,
        century_count: t.century_count,
        century_minutes: t.century_minutes,
        table_revenue_billed: t.table_revenue_billed,
        table_revenue: t.table_revenue
      };
      return obj;
    });

    const shiftTableRevenue = shiftTableRealized;
    const shiftCanteenRevenue = shiftCanteenRealized;
    const shiftWasooliRevenue = wasooliTotal;
    const totalRealizedRevenue = shiftTableRevenue + shiftCanteenRevenue + shiftWasooliRevenue;

    res.json({
      success: true,
      data: {
        date: today,
        shift,
        tables_play_counts: tablesSummary,
        revenue_breakdown: {
          table_revenue_billed: shiftTableBilled,
          table_revenue: shiftTableRealized,
          table_udhaar: shiftTableUdhaar,
          canteen_revenue_billed: shiftCanteenBilled,
          canteen_revenue: shiftCanteenRealized,
          canteen_udhaar: shiftCanteenUdhaar,
          wasooli_revenue: shiftWasooliRevenue,
          total_revenue: totalRealizedRevenue
        },
        collection: {
          cash_gross: cashTotal,
          cash_expenses: shiftCashExpenses,
          cash_net_drawer: netCashDrawer,
          cash: netCashDrawer,
          online: onlineTotal,
          udhaar_given: udhaarTotal,
          total_collected: netCashDrawer + onlineTotal
        },
        shift_expenses: shiftExpenses,
        canteen_sold: canteenSales
      }
    });
  } catch (err) {
    console.error('Shift summary error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/reports/admin-analytics — Detailed Daily & Financial Analytics Suite
router.get('/admin-analytics', authenticate, async (req, res) => {
  try {
    const today = req.query.date || timeUtils.getClubDateString();
    const month = req.query.month || today.slice(0, 7) || timeUtils.getClubMonthString();

    // 1. Fetch tables, entries, canteen sales, wasooli, and expenses for the selected date
    const [tablesListRes, entriesForDayRes, canteenSalesRes, wasooliRes, dayExpensesRes] = await Promise.all([
      db.query('SELECT * FROM snooker_tables ORDER BY id ASC'),
      db.query(`
        SELECT e.*, t.table_number, t.tier, u.full_name as staff_name, cp.full_name as credit_customer_name
        FROM table_entries e
        LEFT JOIN snooker_tables t ON e.table_id = t.id
        LEFT JOIN users u ON e.staff_id = u.id
        LEFT JOIN credit_profiles cp ON e.credit_profile_id = cp.id
        WHERE date(e.created_at) = ?
        ORDER BY e.created_at DESC`, [today]),
      db.query(`
        SELECT s.*, i.name as item_name, i.name_ur as item_name_ur, i.category as item_category, u.full_name as staff_name, cp.full_name as credit_customer_name
        FROM canteen_sales s
        JOIN canteen_items i ON s.item_id = i.id
        LEFT JOIN users u ON s.staff_id = u.id
        LEFT JOIN credit_profiles cp ON s.credit_profile_id = cp.id
        WHERE date(s.created_at) = ?
        ORDER BY s.created_at DESC`, [today]),
      db.query(`
        SELECT ct.*, cp.full_name as customer_name, cp.phone as customer_phone, u.full_name as staff_name, u.shift as staff_shift
        FROM credit_transactions ct
        LEFT JOIN credit_profiles cp ON ct.credit_profile_id = cp.id
        LEFT JOIN users u ON ct.staff_id = u.id
        WHERE date(ct.created_at) = ? AND ct.type = 'wasooli'
        ORDER BY ct.created_at DESC`, [today]),
      db.query(`
        SELECT e.*, u.full_name as logged_by_name, ci.name as item_name
        FROM expenses e
        LEFT JOIN users u ON e.staff_id = u.id
        LEFT JOIN canteen_items ci ON e.item_id = ci.id
        WHERE date(e.created_at) = ?
        ORDER BY e.created_at DESC`, [today])
    ]);

    const allTables = tablesListRes.results || [];
    const dayEntries = entriesForDayRes.results || [];
    const dayCanteenSales = canteenSalesRes.results || [];
    const dayWasooli = wasooliRes.results || [];
    const dayExpenses = dayExpensesRes.results || [];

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
        total_revenue_billed: 0,
        total_revenue: 0,
        total_entries: 0
      };
    });

    let todayTableBilledTotal = 0;
    let todayTableRealizedTotal = 0;
    let todayTableUdhaarTotal = 0;

    let todayCanteenBilledTotal = 0;
    let todayCanteenRealizedTotal = 0;
    let todayCanteenUdhaarTotal = 0;

    const shiftData = {
      day:   { staff: 'Zahid Anees', frames_century: 0, table_revenue: 0, canteen_revenue: 0, wasooli: 0, total: 0 },
      night: { staff: 'Hussnain Baloch', frames_century: 0, table_revenue: 0, canteen_revenue: 0, wasooli: 0, total: 0 }
    };

    // Accurately parse every session bill and direct entry
    dayEntries.forEach(e => {
      const evalData = evaluateEntryBreakdown(e);
      todayTableBilledTotal += evalData.table_play_total;
      todayTableRealizedTotal += evalData.table_paid;
      todayTableUdhaarTotal += evalData.table_udhaar;

      todayCanteenBilledTotal += evalData.canteen_total;
      todayCanteenRealizedTotal += evalData.canteen_paid;
      todayCanteenUdhaarTotal += evalData.canteen_udhaar;

      const shiftKey = e.shift || 'day';
      if (shiftData[shiftKey]) {
        shiftData[shiftKey].frames_century += (evalData.single_count + evalData.double_count + (evalData.century_minutes > 0 ? 1 : 0));
        shiftData[shiftKey].table_revenue += evalData.table_paid;
        shiftData[shiftKey].canteen_revenue += evalData.canteen_paid;
      }

      Object.entries(evalData.per_table_plays).forEach(([tid, stats]) => {
        if (perTableMap[tid]) {
          perTableMap[tid].total_entries += (stats.single_frames > 0 || stats.double_frames > 0 || stats.century_minutes > 0 ? 1 : 0);
          perTableMap[tid].single_frames += stats.single_frames;
          perTableMap[tid].double_frames += stats.double_frames;
          perTableMap[tid].century_count += stats.century_count;
          perTableMap[tid].century_minutes += stats.century_minutes;
          perTableMap[tid].total_revenue_billed += stats.subtotal;
          perTableMap[tid].total_revenue += stats.subtotal;
        }
      });
    });

    // Wasooli breakdown & shift attribution
    let wasooliTotal = 0;
    let wasooliCash = 0;
    let wasooliOnline = 0;

    dayWasooli.forEach(w => {
      const amt = w.amount || 0;
      wasooliTotal += amt;
      if (w.payment_method === 'online') wasooliOnline += amt;
      else wasooliCash += amt;

      const s = w.staff_shift || 'day';
      if (shiftData[s]) {
        shiftData[s].wasooli += amt;
      }
    });

    shiftData.day.total = shiftData.day.table_revenue + shiftData.day.canteen_revenue + shiftData.day.wasooli;
    shiftData.night.total = shiftData.night.table_revenue + shiftData.night.canteen_revenue + shiftData.night.wasooli;

    // Payment collection breakdown
    let totalCashCollected = wasooliCash;
    let totalOnlineCollected = wasooliOnline;
    let totalUdhaarIssued = 0;

    dayEntries.forEach(e => {
      if (e.payment_method === 'cash') totalCashCollected += (e.paid_amount !== undefined ? e.paid_amount : (e.amount || 0));
      else if (e.payment_method === 'online') totalOnlineCollected += (e.paid_amount !== undefined ? e.paid_amount : (e.amount || 0));
      else if (e.payment_method === 'partial') {
        totalCashCollected += (e.paid_amount || 0);
        totalUdhaarIssued += (e.udhaar_amount || 0);
      } else if (e.payment_method === 'udhaar') {
        totalUdhaarIssued += (e.udhaar_amount !== undefined ? e.udhaar_amount : (e.amount || 0));
      }
    });

    // Day Cash Expenses deduction from drawer
    const dayCashExpenses = dayExpenses
      .filter(e => e.payment_source === 'cash_drawer' || !e.payment_source)
      .reduce((acc, e) => acc + (e.amount || 0), 0);

    const netDayDrawerCash = Math.max(0, totalCashCollected - dayCashExpenses);

    // Canteen Item Performance
    const canteenPerfRes = await db.query(`
      SELECT 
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
      ORDER BY total_sold DESC, i.category ASC`, [today]);

    // Monthly Profit & Loss
    const monthEntriesRes = await db.query('SELECT amount, session_items_json, payment_method, paid_amount, udhaar_amount FROM table_entries WHERE strftime(\'%Y-%m\', created_at) = ?', [month]);
    const monthExpensesRes = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE strftime(\'%Y-%m\', created_at) = ? OR month_year = ?', [month, month]);
    const monthWasooliRes = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM credit_transactions WHERE strftime(\'%Y-%m\', created_at) = ? AND type = \'wasooli\'', [month]);

    let monthTableRev = 0;
    let monthCanteenRev = 0;
    (monthEntriesRes.results || []).forEach(e => {
      const evalData = evaluateEntryBreakdown(e);
      monthTableRev += evalData.table_paid;
      monthCanteenRev += evalData.canteen_paid;
    });

    const monthWasooli = monthWasooliRes.results?.[0]?.total || 0;
    const monthGrossRevenue = monthTableRev + monthCanteenRev + monthWasooli;
    const monthTotalExpenses = monthExpensesRes.results?.[0]?.total || 0;
    const monthNetProfit = monthGrossRevenue - monthTotalExpenses;

    // All Online Transfer Proofs
    const allOnlineProofs = await db.query(`
      SELECT * FROM (
        SELECT e.id, 'Table / Session Bill' as type, e.amount, e.payment_proof_image, e.created_at, e.customer_name, u.full_name as staff_name, t.table_number as detail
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
      ORDER BY sub.created_at DESC LIMIT 50`);

    // Total Realized Revenue (Net Table Realized + Net Canteen Realized + Wasooli)
    const grossDayRevenue = todayTableRealizedTotal + todayCanteenRealizedTotal + wasooliTotal;

    res.json({
      success: true,
      data: {
        date: today,
        month,
        per_table_revenue: Object.values(perTableMap),
        shift_comparison: shiftData,
        today_summary: {
          table_revenue_billed: todayTableBilledTotal,
          table_revenue: todayTableRealizedTotal,
          table_udhaar: todayTableUdhaarTotal,
          canteen_revenue_billed: todayCanteenBilledTotal,
          canteen_revenue: todayCanteenRealizedTotal,
          canteen_udhaar: todayCanteenUdhaarTotal,
          wasooli_revenue: wasooliTotal,
          gross_revenue: grossDayRevenue,
          cash_collected: totalCashCollected,
          cash_expenses: dayCashExpenses,
          net_cash_drawer: netDayDrawerCash,
          online_collected: totalOnlineCollected,
          udhaar_issued: totalUdhaarIssued,
          wasooli_collected: wasooliTotal
        },
        canteen_performance: canteenPerfRes.results || [],
        detailed_table_entries: dayEntries,
        detailed_canteen_sales: dayCanteenSales,
        detailed_wasooli: dayWasooli,
        detailed_expenses: dayExpenses,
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

// GET /api/reports/audit-log — Staff activity and audit stream for Admin (Owner)
router.get('/audit-log', authenticate, requireAdmin, async (req, res) => {
  try {
    const { limit = 100 } = req.query;
    const logRes = await db.query(
      `SELECT a.*, u.full_name as user_name, u.role as user_role, u.shift as user_shift
       FROM audit_log a
       LEFT JOIN users u ON a.user_id = u.id
       ORDER BY a.created_at DESC
       LIMIT ?`,
      [parseInt(limit)]
    );
    res.json({ success: true, data: logRes.results || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
