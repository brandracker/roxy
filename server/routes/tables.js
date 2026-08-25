// server/routes/tables.js — Snooker Tables Counter & Master Session Bill Management
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const timeUtils = require('../utils/time');

const router = express.Router();

// GET /api/tables — List 4 tables with current rates & today's play stats
router.get('/', authenticate, async (req, res) => {
  try {
    const tablesRes = await db.query('SELECT * FROM snooker_tables WHERE id > 0 ORDER BY id ASC');
    const tables = tablesRes.results || [];
    const clubToday = timeUtils.getClubDateString();

    // Fetch today's play counts for each table
    const statsRes = await db.query(`
      SELECT 
        table_id,
        SUM(CASE 
              WHEN single_frames_count > 0 THEN single_frames_count 
              WHEN entry_type = 'single_frame' THEN 1 
              ELSE 0 
            END) as single_frames_count,
        SUM(CASE 
              WHEN double_frames_count > 0 THEN double_frames_count 
              WHEN entry_type = 'double_frame' THEN 1 
              ELSE 0 
            END) as double_frames_count,
        COUNT(CASE WHEN entry_type = 'century' OR century_minutes > 0 THEN 1 END) as century_count,
        SUM(CASE WHEN century_minutes > 0 THEN century_minutes ELSE 0 END) as total_century_minutes,
        SUM(amount) as total_amount
      FROM table_entries
      WHERE date(created_at) = ?
      GROUP BY table_id
    `, [clubToday]);

    const statsMap = {};
    (statsRes.results || []).forEach(s => {
      statsMap[s.table_id] = s;
    });

    const enrichedTables = tables.map(t => {
      const s = statsMap[t.id] || {};
      const tableObj = {
        ...t,
        today_single_frames: s.single_frames_count || 0,
        today_double_frames: s.double_frames_count || 0,
        today_century_count: s.century_count || 0,
        today_century_minutes: s.total_century_minutes || 0,
      };

      // Only show revenue to admin (Bilal Ahmad)
      if (req.user.role === 'admin') {
        tableObj.today_revenue = s.total_amount || 0;
      }

      return tableObj;
    });

    res.json({ success: true, data: enrichedTables });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/tables/entry — Quick Table Entry (Single Frame, Double Frame, Century)
router.post('/entry', authenticate, async (req, res) => {
  try {
    const {
      table_id,
      entry_type, // 'single_frame' | 'double_frame' | 'century'
      century_start_time,
      century_end_time,
      century_minutes: customMinutes,
      amount: customAmount,
      payment_method = 'cash', // 'cash' | 'online' | 'udhaar'
      payment_proof_image,
      customer_name,
      credit_profile_id
    } = req.body;

    if (!table_id || !entry_type) {
      return res.status(400).json({ success: false, message: 'Table ID and entry type required' });
    }

    const tableRes = await db.query('SELECT * FROM snooker_tables WHERE id = ?', [table_id]);
    const table = tableRes.results?.[0];
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    let calculatedAmount = 0;
    let minutes = 0;

    if (entry_type === 'single_frame') {
      calculatedAmount = customAmount !== undefined ? parseFloat(customAmount) : table.single_frame_rate;
    } else if (entry_type === 'double_frame') {
      calculatedAmount = customAmount !== undefined ? parseFloat(customAmount) : table.double_frame_rate;
    } else if (entry_type === 'century') {
      if (customMinutes && customMinutes > 0) {
        minutes = parseInt(customMinutes);
      } else if (century_start_time && century_end_time) {
        const [sh, sm] = century_start_time.split(':').map(Number);
        const [eh, em] = century_end_time.split(':').map(Number);
        let startTotal = sh * 60 + sm;
        let endTotal = eh * 60 + em;
        if (endTotal < startTotal) endTotal += 24 * 60;
        minutes = Math.max(1, endTotal - startTotal);
      }
      calculatedAmount = customAmount !== undefined ? parseFloat(customAmount) : minutes * table.century_rate_per_min;
    }

    const shift = req.user.current_shift || 'day';
    const payment_status = payment_method === 'udhaar' ? 'pending_udhaar' : 'paid';

    const insertRes = await db.query(
      `INSERT INTO table_entries (
        table_id, staff_id, shift, entry_type,
        century_start_time, century_end_time, century_minutes,
        amount, payment_method, payment_proof_image,
        customer_name, credit_profile_id, payment_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        table_id,
        req.user.id,
        shift,
        entry_type,
        minutes > 0 ? (century_start_time || null) : null,
        minutes > 0 ? (century_end_time || null) : null,
        minutes,
        calculatedAmount,
        payment_method,
        payment_proof_image || null,
        customer_name || null,
        credit_profile_id || null,
        payment_status
      ]
    );

    const entryId = insertRes.meta?.last_row_id;

    // Handle Udhaar if applicable
    if (payment_method === 'udhaar' && credit_profile_id) {
      const typeLabel = entry_type === 'single_frame' ? 'Single Frame' : (entry_type === 'double_frame' ? 'Double Frame' : `Century (${minutes}m)`);
      const notes = `${table.table_number}: ${typeLabel} (Rs.${calculatedAmount})`;

      await db.query(
        `INSERT INTO credit_transactions (credit_profile_id, staff_id, type, amount, source, reference_id, notes)
         VALUES (?, ?, 'udhaar', ?, 'table_play', ?, ?)`,
        [credit_profile_id, req.user.id, calculatedAmount, entryId, notes]
      );

      await db.query(
        `UPDATE credit_profiles 
         SET total_udhaar = total_udhaar + ?, 
             remaining_balance = remaining_balance + ?,
             status = 'pending',
             updated_at = datetime('now')
         WHERE id = ?`,
        [calculatedAmount, calculatedAmount, credit_profile_id]
      );
    }

    res.json({
      success: true,
      message: `Entry recorded for ${table.table_number}`,
      data: {
        id: entryId,
        table_id,
        table_number: table.table_number,
        entry_type,
        minutes,
        amount: calculatedAmount,
        payment_method,
        shift
      }
    });
  } catch (err) {
    console.error('Table entry error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/tables/order — Master Session Bill Generator
// Handles: Solo/VS match + Multiple Single Frames + Multiple Double Frames + Century Minutes + Multiple Canteen Items in 1 bill
router.post('/order', authenticate, async (req, res) => {
  try {
    const {
      table_id,
      match_type = 'solo', // 'solo' | 'vs'
      player1_name,
      player2_name,
      customer_name,
      single_frames_count = 0,
      double_frames_count = 0,
      has_century = false,
      century_start_time,
      century_end_time,
      century_minutes: customMinutes,
      canteen_items = [], // [{ item_id, quantity }]
      payment_method = 'cash', // 'cash' | 'online' | 'udhaar' | 'partial'
      paid_amount,
      udhaar_amount,
      payment_proof_image,
      credit_profile_id,
      notes
    } = req.body;

    const shift = req.user.current_shift || 'day';

    // 1. Resolve Table & Rates
    let table = null;
    let singleRate = 100;
    let doubleRate = 200;
    let centuryRate = 10;

    if (table_id) {
      const tableRes = await db.query('SELECT * FROM snooker_tables WHERE id = ?', [table_id]);
      table = tableRes.results?.[0];
      if (table) {
        singleRate = table.single_frame_rate;
        doubleRate = table.double_frame_rate;
        centuryRate = table.century_rate_per_min;
      }
    }

    // 2. Compute Snooker Plays
    const sCount = parseInt(single_frames_count) || 0;
    const dCount = parseInt(double_frames_count) || 0;
    const singleTotal = sCount * singleRate;
    const doubleTotal = dCount * doubleRate;

    let centMins = 0;
    let centTotal = 0;
    if (has_century || customMinutes || (century_start_time && century_end_time)) {
      if (customMinutes && customMinutes > 0) {
        centMins = parseInt(customMinutes);
      } else if (century_start_time && century_end_time) {
        const [sh, sm] = century_start_time.split(':').map(Number);
        const [eh, em] = century_end_time.split(':').map(Number);
        let startTotal = sh * 60 + sm;
        let endTotal = eh * 60 + em;
        if (endTotal < startTotal) endTotal += 24 * 60;
        centMins = Math.max(1, endTotal - startTotal);
      }
      centTotal = centMins * centuryRate;
    }

    const tablePlaysTotal = singleTotal + doubleTotal + centTotal;

    // Determine primary entry_type label
    let primaryEntryType = 'session_bill';
    if (sCount > 0 && dCount === 0 && centMins === 0) primaryEntryType = 'single_frame';
    else if (dCount > 0 && sCount === 0 && centMins === 0) primaryEntryType = 'double_frame';
    else if (centMins > 0 && sCount === 0 && dCount === 0) primaryEntryType = 'century';
    else if (tablePlaysTotal === 0) primaryEntryType = 'canteen_only';

    // 3. Compute Canteen Items & Stock Auto-Deduction
    let canteenTotal = 0;
    const processedCanteenItems = [];

    for (const ci of canteen_items) {
      if (!ci.item_id || !ci.quantity || ci.quantity <= 0) continue;
      const itemRes = await db.query('SELECT * FROM canteen_items WHERE id = ?', [ci.item_id]);
      const item = itemRes.results?.[0];
      if (item) {
        const qty = parseInt(ci.quantity);
        const itemLineTotal = qty * item.sell_price;
        canteenTotal += itemLineTotal;
        processedCanteenItems.push({
          id: item.id,
          name: item.name,
          unit_price: item.sell_price,
          quantity: qty,
          total: itemLineTotal
        });
      }
    }

    // 4. Compute Grand Total & Payments
    const grandTotal = tablePlaysTotal + canteenTotal;
    if (grandTotal <= 0) {
      return res.status(400).json({ success: false, message: 'Total bill cannot be Rs. 0. Add table play or canteen items.' });
    }

    let finalPaid = grandTotal;
    let finalUdhaar = 0;

    if (payment_method === 'udhaar') {
      finalPaid = 0;
      finalUdhaar = grandTotal;
    } else if (payment_method === 'partial') {
      finalPaid = paid_amount !== undefined ? parseFloat(paid_amount) : grandTotal;
      finalUdhaar = udhaar_amount !== undefined ? parseFloat(udhaar_amount) : Math.max(0, grandTotal - finalPaid);
    }

    const payment_status = finalUdhaar > 0 ? (finalPaid > 0 ? 'partial_udhaar' : 'pending_udhaar') : 'paid';

    // Construct Match Customer Display Name (e.g. "Ahmed vs Ali" or "Ahmed")
    let finalCustomerName = customer_name || player1_name || 'Walk-in Player';
    if (match_type === 'vs' && player1_name && player2_name) {
      finalCustomerName = `${player1_name} vs ${player2_name}`;
    }

    // Prepare JSON breakdown for invoice printing/viewing
    const sessionBreakdown = {
      table_number: table ? table.table_number : 'Counter',
      match_type,
      player1_name: player1_name || finalCustomerName,
      player2_name: player2_name || null,
      single_frames: { count: sCount, rate: singleRate, total: singleTotal },
      double_frames: { count: dCount, rate: doubleRate, total: doubleTotal },
      century: centMins > 0 ? {
        start: century_start_time,
        end: century_end_time,
        minutes: centMins,
        rate: centuryRate,
        total: centTotal
      } : null,
      table_plays_total: tablePlaysTotal,
      canteen_items: processedCanteenItems,
      canteen_total: canteenTotal,
      grand_total: grandTotal,
      payment_method,
      paid_amount: finalPaid,
      udhaar_amount: finalUdhaar,
      created_at: timeUtils.getClubIsoString()
    };

    const clubCreatedSqlite = timeUtils.getClubSqliteDateTime();

    // 5. Insert Master Table Entry
    const entryRes = await db.query(
      `INSERT INTO table_entries (
        table_id, staff_id, shift, entry_type,
        single_frames_count, double_frames_count, match_type, player2_name,
        century_start_time, century_end_time, century_minutes,
        amount, paid_amount, udhaar_amount,
        payment_method, payment_proof_image,
        customer_name, credit_profile_id, payment_status, session_items_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        table_id || null,
        req.user.id,
        shift,
        primaryEntryType,
        sCount,
        dCount,
        match_type,
        player2_name || null,
        centMins > 0 ? (century_start_time || null) : null,
        centMins > 0 ? (century_end_time || null) : null,
        centMins,
        grandTotal,
        finalPaid,
        finalUdhaar,
        payment_method,
        payment_proof_image || null,
        finalCustomerName,
        credit_profile_id || null,
        payment_status,
        JSON.stringify(sessionBreakdown),
        clubCreatedSqlite
      ]
    );

    const tableEntryId = entryRes.meta?.last_row_id;

    // 6. Record Canteen Sales & Auto-Deduct Stock
    for (const cItem of processedCanteenItems) {
      await db.query(
        'UPDATE canteen_items SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ?',
        [cItem.quantity, cItem.id]
      );

      await db.query(
        `INSERT INTO canteen_sales (
          item_id, staff_id, shift, quantity, unit_price,
          total_amount, payment_method, payment_proof_image,
          customer_name, credit_profile_id, payment_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cItem.id,
          req.user.id,
          shift,
          cItem.quantity,
          cItem.unit_price,
          cItem.total,
          payment_method,
          payment_proof_image || null,
          finalCustomerName,
          credit_profile_id || null,
          payment_status
        ]
      );
    }

    // 7. Handle Udhaar Ledger
    if (finalUdhaar > 0 && credit_profile_id) {
      const summaryList = [];
      if (sCount > 0) summaryList.push(`${sCount}x Single`);
      if (dCount > 0) summaryList.push(`${dCount}x Double`);
      if (centMins > 0) summaryList.push(`${centMins}m Century`);
      processedCanteenItems.forEach(c => summaryList.push(`${c.quantity}x ${c.name}`));

      const notesText = `${table ? table.table_number : 'Bill'} (${finalCustomerName}): ${summaryList.join(', ')} (Paid: Rs.${finalPaid}, Udhaar: Rs.${finalUdhaar})`;

      await db.query(
        `INSERT INTO credit_transactions (credit_profile_id, staff_id, type, amount, source, reference_id, notes)
         VALUES (?, ?, 'udhaar', ?, 'table_play', ?, ?)`,
        [credit_profile_id, req.user.id, finalUdhaar, tableEntryId, notesText]
      );

      await db.query(
        `UPDATE credit_profiles 
         SET total_udhaar = total_udhaar + ?, 
             remaining_balance = remaining_balance + ?,
             status = 'pending',
             updated_at = datetime('now')
         WHERE id = ?`,
        [finalUdhaar, finalUdhaar, credit_profile_id]
      );
    }

    res.json({
      success: true,
      message: `Bill saved: Total Rs. ${grandTotal} (${finalCustomerName}) ✅`,
      data: {
        id: tableEntryId,
        table_number: table ? table.table_number : 'Counter',
        customer_name: finalCustomerName,
        grand_total: grandTotal,
        paid_amount: finalPaid,
        udhaar_amount: finalUdhaar,
        breakdown: sessionBreakdown
      }
    });
  } catch (err) {
    console.error('Session bill error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/tables/entries — View table entries log
router.get('/entries', authenticate, async (req, res) => {
  try {
    const { date, shift, table_id, limit = 100 } = req.query;
    let sql = `
      SELECT 
        e.*,
        t.table_number,
        t.tier,
        u.full_name as staff_name,
        cp.full_name as credit_customer_name,
        cp.phone as credit_customer_phone
      FROM table_entries e
      LEFT JOIN snooker_tables t ON e.table_id = t.id
      LEFT JOIN users u ON e.staff_id = u.id
      LEFT JOIN credit_profiles cp ON e.credit_profile_id = cp.id
      WHERE 1=1
    `;
    const params = [];

    if (date && date !== 'all') {
      sql += ` AND date(e.created_at) = ?`;
      params.push(date);
    } else if (!date) {
      sql += ` AND date(e.created_at) = ?`;
      params.push(timeUtils.getClubDateString());
    }

    if (shift && shift !== 'all') {
      sql += ` AND e.shift = ?`;
      params.push(shift);
    }

    if (table_id && table_id !== 'all') {
      if (table_id === 'lounge') {
        sql += ` AND (e.table_id IS NULL OR e.table_id = 0)`;
      } else {
        sql += ` AND e.table_id = ?`;
        params.push(parseInt(table_id));
      }
    }

    sql += ` ORDER BY e.created_at DESC LIMIT ?`;
    params.push(parseInt(limit));

    const result = await db.query(sql, params);
    res.json({ success: true, data: result.results || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/tables/entries/:id — Edit an existing table/counter bill entry (Staff limited to today only)
router.put('/entries/:id', authenticate, async (req, res) => {
  try {
    const {
      amount,
      customer_name,
      player2_name,
      match_type,
      payment_method,
      paid_amount,
      udhaar_amount,
      payment_proof_image,
      credit_profile_id,
      payment_status,
      shift,
      single_frames_count,
      double_frames_count,
      century_minutes,
      session_items_json
    } = req.body;

    const entryRes = await db.query('SELECT * FROM table_entries WHERE id = ?', [req.params.id]);
    const entry = entryRes.results?.[0];
    if (!entry) return res.status(404).json({ success: false, message: 'Entry not found' });

    // Restrict staff from modifying past day records
    const today = timeUtils.getClubDateString();
    const entryDate = entry.created_at ? entry.created_at.split(' ')[0] : '';
    if (req.user.role !== 'admin' && entryDate !== today) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Staff cannot modify past day records. Only Admin (Owner) has permission to edit historical data.'
      });
    }

    const newAmount = amount !== undefined ? parseFloat(amount) : entry.amount;
    const newName = customer_name !== undefined ? customer_name : entry.customer_name;
    const newP2 = player2_name !== undefined ? player2_name : entry.player2_name;
    const newMatchType = match_type !== undefined ? match_type : entry.match_type;
    const newPm = payment_method || entry.payment_method;
    const newShift = shift || entry.shift;

    let finalPaid = paid_amount !== undefined ? parseFloat(paid_amount) : (entry.paid_amount || 0);
    let finalUdhaar = udhaar_amount !== undefined ? parseFloat(udhaar_amount) : (entry.udhaar_amount || 0);

    if (newPm === 'cash' || newPm === 'online') {
      finalPaid = newAmount;
      finalUdhaar = 0;
    } else if (newPm === 'udhaar') {
      finalPaid = 0;
      finalUdhaar = newAmount;
    } else if (newPm === 'partial') {
      if (paid_amount !== undefined && udhaar_amount !== undefined) {
        finalPaid = parseFloat(paid_amount);
        finalUdhaar = parseFloat(udhaar_amount);
      }
    }

    const newStatus = finalUdhaar > 0 ? (finalPaid > 0 ? 'partial' : 'unpaid') : 'paid';
    const newProof = payment_proof_image !== undefined ? payment_proof_image : entry.payment_proof_image;
    const newProfileId = (newPm === 'udhaar' || newPm === 'partial') ? (credit_profile_id || entry.credit_profile_id) : null;
    const newSingleFrames = single_frames_count !== undefined ? parseInt(single_frames_count) : entry.single_frames_count;
    const newDoubleFrames = double_frames_count !== undefined ? parseInt(double_frames_count) : entry.double_frames_count;
    const newCenturyMins = century_minutes !== undefined ? parseInt(century_minutes) : entry.century_minutes;
    const newSessionJson = session_items_json !== undefined ? (typeof session_items_json === 'object' ? JSON.stringify(session_items_json) : session_items_json) : entry.session_items_json;

    await db.query(
      `UPDATE table_entries 
       SET amount = ?, customer_name = ?, player2_name = ?, match_type = ?,
           payment_method = ?, paid_amount = ?, udhaar_amount = ?,
           payment_proof_image = ?, credit_profile_id = ?, payment_status = ?,
           shift = ?, single_frames_count = ?, double_frames_count = ?,
           century_minutes = ?, session_items_json = ?
       WHERE id = ?`,
      [
        newAmount, newName, newP2, newMatchType,
        newPm, finalPaid, finalUdhaar,
        newProof, newProfileId, newStatus,
        newShift, newSingleFrames, newDoubleFrames,
        newCenturyMins, newSessionJson,
        req.params.id
      ]
    );

    // ── Reconcile Udhaar / Credit Profile Ledger ─────────────
    const oldProfileId = entry.credit_profile_id;
    const oldUdhaar = entry.udhaar_amount || (entry.payment_method === 'udhaar' ? entry.amount : 0);

    // 1. If previously had udhaar, subtract old udhaar from old profile
    if (oldProfileId && oldUdhaar > 0) {
      await db.query(
        `UPDATE credit_profiles 
         SET total_udhaar = MAX(0, total_udhaar - ?),
             remaining_balance = MAX(0, remaining_balance - ?),
             updated_at = datetime('now')
         WHERE id = ?`,
        [oldUdhaar, oldUdhaar, oldProfileId]
      );
      // Remove old transaction
      await db.query(
        `DELETE FROM credit_transactions WHERE reference_id = ? AND source = 'table_session'`,
        [req.params.id]
      );
    }

    // 2. If new entry has udhaar, add new udhaar to new profile
    if (newProfileId && finalUdhaar > 0) {
      await db.query(
        `UPDATE credit_profiles 
         SET total_udhaar = total_udhaar + ?,
             remaining_balance = remaining_balance + ?,
             updated_at = datetime('now')
         WHERE id = ?`,
        [finalUdhaar, finalUdhaar, newProfileId]
      );
      await db.query(
        `INSERT INTO credit_transactions (credit_profile_id, staff_id, type, amount, source, reference_id, payment_method, notes)
         VALUES (?, ?, 'udhaar', ?, 'table_session', ?, ?, ?)`,
        [newProfileId, req.user.id, finalUdhaar, req.params.id, newPm, `Bill #${req.params.id} (${newName})`]
      );
    }

    // Record in audit log
    await db.query(
      `INSERT INTO audit_log (user_id, action, details) VALUES (?, 'BILL_EDIT', ?)`,
      [req.user.id, `Edited Bill #${req.params.id} (${newName}): Amount Rs.${newAmount}, Method ${newPm}, Paid Rs.${finalPaid}, Udhaar Rs.${finalUdhaar}`]
    );

    res.json({
      success: true,
      message: 'Bill entry updated successfully',
      data: { id: req.params.id, amount: newAmount, customer_name: newName, payment_method: newPm }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/tables/entries/:id — Delete a table entry (Staff limited to today only)
router.delete('/entries/:id', authenticate, async (req, res) => {
  try {
    const entryRes = await db.query('SELECT * FROM table_entries WHERE id = ?', [req.params.id]);
    const entry = entryRes.results?.[0];
    if (!entry) return res.status(404).json({ success: false, message: 'Entry not found' });

    // Restrict staff from deleting past day records
    const today = timeUtils.getClubDateString();
    const entryDate = entry.created_at ? entry.created_at.split(' ')[0] : '';
    if (req.user.role !== 'admin' && entryDate !== today) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Staff cannot delete past day records. Only Admin (Owner) has permission to delete historical data.'
      });
    }

    await db.query('DELETE FROM table_entries WHERE id = ?', [req.params.id]);

    // Record in audit log
    await db.query(
      `INSERT INTO audit_log (user_id, action, details) VALUES (?, 'BILL_DELETE', ?)`,
      [req.user.id, `Deleted Bill #${req.params.id} for ${entry.customer_name} (Amount: Rs.${entry.amount})`]
    );

    res.json({ success: true, message: 'Entry deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

