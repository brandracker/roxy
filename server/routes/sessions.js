// server/routes/sessions.js — Live Table Sessions with Open-Ended Century Stopwatch & Multi-Table POS
const express = require('express');
const db = require('../db/client');
const { authenticate } = require('../middleware/auth');
const timeUtils = require('../utils/time');

const router = express.Router();

function getElapsedMinutes(startTimeIso) {
  if (!startTimeIso) return 0;
  const start = new Date(startTimeIso).getTime();
  const now = timeUtils.getClubNow().getTime();
  return Math.max(0, Math.floor((now - start) / 60000));
}

// Helper to compute live elapsed century minutes
function computeElapsedCenturyMinutes(startedAtIso) {
  if (!startedAtIso) return 0;
  const start = new Date(startedAtIso).getTime();
  const now = timeUtils.getClubNow().getTime();
  return Math.max(1, Math.floor((now - start) / 60000));
}

// Persistent memory session store & multi-fallback resolver
const inMemoryActiveSessions = new Map(); // id -> session object

async function resolveActiveSession(sessionIdOrParam, fallbackTableId = null) {
  const sid = parseInt(sessionIdOrParam);

  // 1. Try DB lookup by ID
  if (sid) {
    const res = await db.query('SELECT * FROM active_sessions WHERE id = ? AND status = \'active\'', [sid]);
    if (res.results?.[0]) {
      inMemoryActiveSessions.set(res.results[0].id, res.results[0]);
      return res.results[0];
    }
  }

  // 2. Try in-memory map by ID
  if (sid && inMemoryActiveSessions.has(sid)) {
    const memS = inMemoryActiveSessions.get(sid);
    if (memS && memS.status === 'active') return memS;
  }

  // 3. Fallback: Lookup by linked table ID if ID is somehow mismatched across lambdas
  if (fallbackTableId) {
    const tid = parseInt(fallbackTableId);
    if (tid) {
      const allActive = await db.query('SELECT * FROM active_sessions WHERE status = \'active\'');
      for (const s of (allActive.results || [])) {
        let tids = [];
        try { tids = JSON.parse(s.table_ids_json || '[]'); } catch(e){}
        if (s.table_id === tid || tids.includes(tid)) {
          inMemoryActiveSessions.set(s.id, s);
          return s;
        }
      }
      for (const s of inMemoryActiveSessions.values()) {
        let tids = [];
        try { tids = JSON.parse(s.table_ids_json || '[]'); } catch(e){}
        if (s.status === 'active' && (s.table_id === tid || tids.includes(tid))) {
          return s;
        }
      }
    }
  }

  // 4. Fallback: If only 1 active session exists in system, resolve it!
  const allActive = await db.query('SELECT * FROM active_sessions WHERE status = \'active\'');
  if (allActive.results?.length === 1) {
    inMemoryActiveSessions.set(allActive.results[0].id, allActive.results[0]);
    return allActive.results[0];
  }
  const activeMem = Array.from(inMemoryActiveSessions.values()).filter(s => s.status === 'active');
  if (activeMem.length === 1) {
    return activeMem[0];
  }

  return null;
}

// GET /api/sessions/active — List all currently active table sessions with live century stopwatches
router.get('/active', authenticate, async (req, res) => {
  try {
    const query = `
      SELECT 
        s.*,
        t.table_number as primary_table_number,
        t.tier as primary_tier,
        u.full_name as staff_name
      FROM active_sessions s
      LEFT JOIN snooker_tables t ON s.table_id = t.id
      LEFT JOIN users u ON s.staff_id = u.id
      WHERE s.status = 'active'
      ORDER BY s.created_at ASC
    `;
    const result = await db.query(query);
    const tablesListRes = await db.query('SELECT * FROM snooker_tables');
    const allTables = tablesListRes.results || [];
    const tableLookup = {};
    allTables.forEach(t => { tableLookup[t.id] = t; });

    const sessions = (result.results || []).map(s => {
      let canteenItems = [];
      let tableHistory = [];
      let tableIds = [];
      let perTablePlays = {};

      try { canteenItems = JSON.parse(s.canteen_items_json || '[]'); } catch(e){}
      try { tableHistory = JSON.parse(s.table_history_json || '[]'); } catch(e){}
      try { tableIds = JSON.parse(s.table_ids_json || '[]'); } catch(e){}
      try { perTablePlays = JSON.parse(s.per_table_plays_json || '{}'); } catch(e){}

      if (tableIds.length === 0 && s.table_id && s.table_id > 0) {
        tableIds = [s.table_id];
      }

      if (Object.keys(perTablePlays).length === 0 && s.table_id && s.table_id > 0) {
        const t = tableLookup[s.table_id] || {};
        perTablePlays[s.table_id] = {
          table_id: s.table_id,
          table_number: t.table_number || 'Table',
          tier: t.tier || 'standard',
          single_frames: s.single_frames || 0,
          double_frames: s.double_frames || 0,
          century_minutes: s.century_minutes || 0,
          century_is_running: s.century_is_running ? true : false,
          century_started_at: s.century_started_at || null,
          single_rate: t.single_frame_rate || 100,
          double_rate: t.double_frame_rate || 200,
          century_rate: t.century_rate_per_min || 10
        };
      }

      let allTablesPlayTotal = 0;
      let totalSingleFrames = 0;
      let totalDoubleFrames = 0;
      let totalCenturyMins = 0;

      const enrichedPerTablePlays = {};
      const allActiveAndHistoricalTableIds = Array.from(new Set([
        ...tableIds,
        ...Object.keys(perTablePlays).map(Number)
      ])).filter(tid => tid > 0);

      allActiveAndHistoricalTableIds.forEach(tid => {
        const tInfo = tableLookup[tid] || {};
        const p = perTablePlays[tid] || {
          table_id: tid,
          table_number: tInfo.table_number || `Table ${tid}`,
          tier: tInfo.tier || 'standard',
          single_frames: 0,
          double_frames: 0,
          century_minutes: 0,
          century_is_running: false,
          century_started_at: null,
          single_rate: tInfo.single_frame_rate || 100,
          double_rate: tInfo.double_frame_rate || 200,
          century_rate: tInfo.century_rate_per_min || 10
        };

        const sRate = p.single_rate || tInfo.single_frame_rate || 100;
        const dRate = p.double_rate || tInfo.double_frame_rate || 200;
        const cRate = p.century_rate || tInfo.century_rate_per_min || 10;

        // Compute live dynamic century minutes if running on this table
        let effectiveCentMins = p.century_minutes || 0;
        let effectiveStartedAt = p.century_started_at || null;
        if (p.century_is_running && p.century_started_at) {
          const liveElapsed = computeElapsedCenturyMinutes(p.century_started_at);
          effectiveCentMins += liveElapsed;
          // Effective start time accurately accounts for all accumulated/added century minutes
          const effStartTime = new Date(Date.now() - effectiveCentMins * 60000);
          effectiveStartedAt = effStartTime.toISOString();
        } else if (p.century_minutes > 0 && !effectiveStartedAt && s.start_time) {
          effectiveStartedAt = s.start_time;
        }

        const sTotal = (p.single_frames || 0) * sRate;
        const dTotal = (p.double_frames || 0) * dRate;
        const cTotal = effectiveCentMins * cRate;
        const subtotal = sTotal + dTotal + cTotal;

        allTablesPlayTotal += subtotal;
        totalSingleFrames += (p.single_frames || 0);
        totalDoubleFrames += (p.double_frames || 0);
        totalCenturyMins += effectiveCentMins;

        enrichedPerTablePlays[tid] = {
          ...p,
          century_minutes: effectiveCentMins,
          century_intervals: p.century_intervals || [],
          century_started_at: effectiveStartedAt,
          single_rate: sRate,
          double_rate: dRate,
          century_rate: cRate,
          single_total: sTotal,
          double_total: dTotal,
          century_total: cTotal,
          subtotal
        };
      });

      const historyTotal = tableHistory.reduce((acc, h) => acc + (h.total || 0), 0);
      const canteenTotal = canteenItems.reduce((acc, item) => acc + (item.total || 0), 0);
      const grandTotal = historyTotal + allTablesPlayTotal + canteenTotal;

      let sessionElapsed = getElapsedMinutes(s.start_time);
      if (totalCenturyMins > sessionElapsed) {
        sessionElapsed = totalCenturyMins;
      }

      return {
        ...s,
        elapsed_minutes: sessionElapsed,
        table_ids: tableIds,
        is_multi_table: tableIds.length > 1,
        per_table_plays: enrichedPerTablePlays,
        canteen_items: canteenItems,
        table_history: tableHistory,
        history_total: historyTotal,
        total_single_frames: totalSingleFrames,
        total_double_frames: totalDoubleFrames,
        total_century_minutes: totalCenturyMins,
        all_tables_play_total: allTablesPlayTotal,
        canteen_total: canteenTotal,
        grand_total: grandTotal
      };
    });

    res.json({ success: true, data: sessions });
  } catch (err) {
    console.error('Active sessions error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/start — Start a new live session
router.post('/start', authenticate, async (req, res) => {
  try {
    const {
      table_id,
      table_ids = [],
      match_type = 'solo',
      player1_name,
      player2_name,
      customer_name,
      initial_single_frame = 0,
      initial_canteen_items = []   // [{ item_id, quantity }]
    } = req.body;

    let selectedTableIds = Array.isArray(table_ids) && table_ids.length > 0 ? table_ids.map(Number) : (table_id ? [Number(table_id)] : []);
    
    // ── Resolve initial canteen items ──────────────────────────
    const resolvedCanteenItems = [];
    if (Array.isArray(initial_canteen_items) && initial_canteen_items.length > 0) {
      for (const entry of initial_canteen_items) {
        const itemId = parseInt(entry.item_id);
        const qty    = parseInt(entry.quantity) || 1;
        if (!itemId || qty <= 0) continue;

        const itemRes = await db.query('SELECT * FROM canteen_items WHERE id = ? AND is_active = 1', [itemId]);
        const item = itemRes.results?.[0];
        if (!item) continue;

        resolvedCanteenItems.push({
          id:         item.id,
          name:       item.name,
          unit_price: item.sell_price,
          quantity:   qty,
          total:      qty * item.sell_price
        });

        // Deduct stock immediately
        await db.query(
          'UPDATE canteen_items SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ?',
          [qty, item.id]
        );
      }
    }

    if (selectedTableIds.length === 0 && resolvedCanteenItems.length === 0 && match_type !== 'canteen_only') {
      return res.status(400).json({ success: false, message: 'Please select a table or at least one canteen item to start session.' });
    }

    if (selectedTableIds.length > 0) {
      const activeRes = await db.query('SELECT id, table_id, table_ids_json FROM active_sessions WHERE status = \'active\'');
      const currentlyOccupied = new Set();
      (activeRes.results || []).forEach(row => {
        if (row.table_id) currentlyOccupied.add(row.table_id);
        try {
          const ids = JSON.parse(row.table_ids_json || '[]');
          ids.forEach(id => currentlyOccupied.add(id));
        } catch(e){}
      });

      const conflicting = selectedTableIds.filter(id => currentlyOccupied.has(id));
      if (conflicting.length > 0) {
        return res.status(400).json({ success: false, message: `Table(s) ${conflicting.join(', ')} are already occupied in play!` });
      }
    }

    let finalCustomerName = customer_name || player1_name || (match_type === 'canteen_only' ? 'Canteen Customer' : 'Walk-in Customer');
    if (match_type === 'vs' && player1_name && player2_name) {
      finalCustomerName = `${player1_name} vs ${player2_name}`;
    }

    const tablesListRes = await db.query('SELECT * FROM snooker_tables');
    const allTables = tablesListRes.results || [];
    const tableLookup = {};
    allTables.forEach(t => { tableLookup[t.id] = t; });

    const perTablePlays = {};
    selectedTableIds.forEach((tid, idx) => {
      const t = tableLookup[tid] || {};
      perTablePlays[tid] = {
        table_id: tid,
        table_number: t.table_number || `Table ${tid}`,
        tier: t.tier || 'standard',
        single_frames: idx === 0 ? (parseInt(initial_single_frame) || 0) : 0,
        double_frames: 0,
        century_minutes: 0,
        century_is_running: false,
        century_started_at: null,
        single_rate: t.single_frame_rate || 100,
        double_rate: t.double_frame_rate || 200,
        century_rate: t.century_rate_per_min || 10
      };
    });

    const primaryTableId = selectedTableIds.length > 0 ? selectedTableIds[0] : 0;
    const nowIso = timeUtils.getClubIsoString();

    const insertRes = await db.query(
      `INSERT INTO active_sessions (
        table_id, staff_id, customer_name, match_type, player1_name, player2_name,
        start_time, single_frames, double_frames, century_minutes,
        century_is_running, century_started_at,
        canteen_items_json, table_history_json, table_ids_json, per_table_plays_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, null, ?, '[]', ?, ?, 'active')`,
      [
        primaryTableId,
        req.user.id,
        finalCustomerName,
        match_type,
        player1_name || finalCustomerName,
        player2_name || null,
        nowIso,
        parseInt(initial_single_frame) || 0,
        JSON.stringify(resolvedCanteenItems),   // pre-filled canteen tab
        JSON.stringify(selectedTableIds),
        JSON.stringify(perTablePlays)
      ]
    );

    const newSessionObj = {
      id: insertRes.meta?.last_row_id,
      table_id: primaryTableId,
      staff_id: req.user.id,
      customer_name: finalCustomerName,
      match_type,
      player1_name: player1_name || finalCustomerName,
      player2_name: player2_name || null,
      start_time: nowIso,
      single_frames: parseInt(initial_single_frame) || 0,
      double_frames: 0,
      century_minutes: 0,
      century_is_running: 0,
      century_started_at: null,
      canteen_items_json: JSON.stringify(resolvedCanteenItems),
      table_history_json: '[]',
      table_ids_json: JSON.stringify(selectedTableIds),
      per_table_plays_json: JSON.stringify(perTablePlays),
      status: 'active'
    };
    if (newSessionObj.id) {
      inMemoryActiveSessions.set(newSessionObj.id, newSessionObj);
    }

    const canteenSummary = resolvedCanteenItems.length > 0
      ? ` + ${resolvedCanteenItems.map(i => `${i.quantity}× ${i.name}`).join(', ')}`
      : '';

    res.json({
      success: true,
      message: `Session started for ${finalCustomerName}${canteenSummary}! 🎱`,
      data: { id: insertRes.meta?.last_row_id, customer_name: finalCustomerName, table_ids: selectedTableIds }
    });
  } catch (err) {
    console.error('Start session error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/start-century — Start dynamic century stopwatch on a table
router.post('/:id/start-century', authenticate, async (req, res) => {
  try {
    const { table_id, delay_minutes, start_time } = req.body;
    const session = await resolveActiveSession(req.params.id, table_id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    const tid = table_id ? parseInt(table_id) : session.table_id;
    let perTablePlays = {};
    try { perTablePlays = JSON.parse(session.per_table_plays_json || '{}'); } catch(e){}

    if (!perTablePlays[tid]) {
      const tRes = await db.query('SELECT * FROM snooker_tables WHERE id = ?', [tid]);
      const table = tRes.results?.[0];
      perTablePlays[tid] = {
        table_id: tid,
        table_number: table ? table.table_number : `Table ${tid}`,
        tier: table ? table.tier : 'standard',
        single_frames: 0,
        double_frames: 0,
        century_minutes: 0,
        single_rate: table ? table.single_frame_rate : 100,
        double_rate: table ? table.double_frame_rate : 200,
        century_rate: table ? table.century_rate_per_min : 10
      };
    }

    if (perTablePlays[tid].century_is_running) {
      return res.status(400).json({ success: false, message: 'Century stopwatch is already running on this table!' });
    }

    let effectiveStartTime = new Date();
    const delayMins = Math.abs(parseInt(delay_minutes) || 0);
    if (delayMins > 0) {
      effectiveStartTime = new Date(Date.now() - delayMins * 60000);
    } else if (start_time) {
      const parsed = new Date(start_time);
      if (!isNaN(parsed.getTime())) {
        if (parsed.getTime() > Date.now()) {
          parsed.setDate(parsed.getDate() - 1);
        }
        effectiveStartTime = parsed;
      }
    }
    const effectiveIso = effectiveStartTime.toISOString();

    perTablePlays[tid].century_is_running = true;
    perTablePlays[tid].century_started_at = effectiveIso;

    await db.query(
      `UPDATE active_sessions 
       SET century_is_running = 1, century_started_at = ?, per_table_plays_json = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [effectiveIso, JSON.stringify(perTablePlays), session.id]
    );

    session.century_is_running = 1;
    session.century_started_at = effectiveIso;
    session.per_table_plays_json = JSON.stringify(perTablePlays);
    inMemoryActiveSessions.set(session.id, session);

    const delayMsg = delayMins > 0 ? ` (backdated by ${delayMins}m)` : '';
    res.json({
      success: true,
      message: `Century stopwatch started on ${perTablePlays[tid].table_number}${delayMsg}! ⏱️`,
      data: { started_at: effectiveIso, delay_minutes: delayMins }
    });
  } catch (err) {
    console.error('Start century error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/stop-century — Stop dynamic century stopwatch and lock in elapsed minutes
router.post('/:id/stop-century', authenticate, async (req, res) => {
  try {
    const { table_id } = req.body;
    const session = await resolveActiveSession(req.params.id, table_id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    const tid = table_id ? parseInt(table_id) : session.table_id;
    let perTablePlays = {};
    try { perTablePlays = JSON.parse(session.per_table_plays_json || '{}'); } catch(e){}

    const p = perTablePlays[tid];
    if (!p || !p.century_is_running || !p.century_started_at) {
      return res.status(400).json({ success: false, message: 'Century is not currently running on this table' });
    }

    const nowIso = timeUtils.getClubIsoString();
    const elapsed = computeElapsedCenturyMinutes(p.century_started_at);
    
    // Save start & end time interval record
    p.century_intervals = p.century_intervals || [];
    p.century_intervals.push({
      start_time: p.century_started_at,
      end_time: nowIso,
      minutes: elapsed,
      rate: p.century_rate || 10,
      total: elapsed * (p.century_rate || 10)
    });

    p.century_minutes = (p.century_minutes || 0) + elapsed;
    p.century_is_running = false;
    p.century_started_at = null;

    // Check if any other tables in this session still have century running
    const anyRunning = Object.values(perTablePlays).some(tp => tp.century_is_running);

    await db.query(
      `UPDATE active_sessions 
       SET century_is_running = ?, century_started_at = ?, century_minutes = century_minutes + ?,
           per_table_plays_json = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [anyRunning ? 1 : 0, anyRunning ? session.century_started_at : null, elapsed, JSON.stringify(perTablePlays), session.id]
    );

    session.century_is_running = anyRunning ? 1 : 0;
    session.century_started_at = anyRunning ? session.century_started_at : null;
    session.century_minutes = (session.century_minutes || 0) + elapsed;
    session.per_table_plays_json = JSON.stringify(perTablePlays);
    inMemoryActiveSessions.set(session.id, session);

    res.json({
      success: true,
      message: `Century stopped: ${elapsed} minutes locked in (Rs. ${elapsed * (p.century_rate || 10)}) ✅`,
      data: { minutes_added: elapsed, total_century_minutes: p.century_minutes, intervals: p.century_intervals }
    });
  } catch (err) {
    console.error('Stop century error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/link-table — Add an extra table to an active session
router.post('/:id/link-table', authenticate, async (req, res) => {
  try {
    const { table_id } = req.body;
    const tid = parseInt(table_id);
    if (!tid) return res.status(400).json({ success: false, message: 'Table ID is required' });

    const session = await resolveActiveSession(req.params.id, table_id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    let tableIds = [];
    let perTablePlays = {};
    try { tableIds = JSON.parse(session.table_ids_json || '[]'); } catch(e){}
    try { perTablePlays = JSON.parse(session.per_table_plays_json || '{}'); } catch(e){}
    if (tableIds.length === 0 && session.table_id) tableIds = [session.table_id];

    if (tableIds.includes(tid)) {
      return res.status(400).json({ success: false, message: 'Table is already linked to this session' });
    }

    const tRes = await db.query('SELECT * FROM snooker_tables WHERE id = ?', [tid]);
    const table = tRes.results?.[0];
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });

    tableIds.push(tid);
    perTablePlays[tid] = {
      table_id: tid,
      table_number: table.table_number,
      tier: table.tier,
      single_frames: 0,
      double_frames: 0,
      century_minutes: 0,
      century_is_running: false,
      century_started_at: null,
      single_rate: table.single_frame_rate,
      double_rate: table.double_frame_rate,
      century_rate: table.century_rate_per_min
    };

    await db.query(
      'UPDATE active_sessions SET table_ids_json = ?, per_table_plays_json = ?, updated_at = datetime(\'now\') WHERE id = ?',
      [JSON.stringify(tableIds), JSON.stringify(perTablePlays), session.id]
    );

    session.table_ids_json = JSON.stringify(tableIds);
    session.per_table_plays_json = JSON.stringify(perTablePlays);
    inMemoryActiveSessions.set(session.id, session);

    res.json({
      success: true,
      message: `${table.table_number} linked to ${session.customer_name}'s group tab! 👥`,
      data: { table_ids: tableIds }
    });
  } catch (err) {
    console.error('Link table error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/unlink-table — Unlink a table to free it up for other customers
router.post('/:id/unlink-table', authenticate, async (req, res) => {
  try {
    const { table_id } = req.body;
    const tid = parseInt(table_id);
    if (!tid) return res.status(400).json({ success: false, message: 'Table ID is required' });

    const session = await resolveActiveSession(req.params.id, table_id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    let tableIds = [];
    let perTablePlays = {};
    try { tableIds = JSON.parse(session.table_ids_json || '[]'); } catch(e){}
    try { perTablePlays = JSON.parse(session.per_table_plays_json || '{}'); } catch(e){}
    if (tableIds.length === 0 && session.table_id) tableIds = [session.table_id];

    if (!tableIds.includes(tid)) {
      return res.status(400).json({ success: false, message: 'Table is not linked to this session' });
    }

    let elapsedAdded = 0;
    // If century is running on this table, stop it and lock the time
    if (perTablePlays[tid] && perTablePlays[tid].century_is_running && perTablePlays[tid].century_started_at) {
      const now = new Date();
      const elapsed = computeElapsedCenturyMinutes(perTablePlays[tid].century_started_at);
      elapsedAdded = elapsed;
      const cRate = perTablePlays[tid].century_rate || 10;
      perTablePlays[tid].century_minutes = (perTablePlays[tid].century_minutes || 0) + elapsed;
      perTablePlays[tid].century_is_running = false;
      if (!perTablePlays[tid].century_intervals) perTablePlays[tid].century_intervals = [];
      perTablePlays[tid].century_intervals.push({
        start_time: perTablePlays[tid].century_started_at,
        end_time: now.toISOString(),
        minutes: elapsed,
        rate: cRate,
        total: elapsed * cRate
      });
      perTablePlays[tid].century_started_at = null;
    }

    // Remove table from active occupied list
    const updatedTableIds = tableIds.filter(id => id !== tid);
    const newPrimaryTableId = updatedTableIds.length > 0 ? updatedTableIds[0] : 0;

    const anyRunning = Object.values(perTablePlays).some(p => p.century_is_running);

    await db.query(
      `UPDATE active_sessions 
       SET table_ids_json = ?, table_id = ?, century_is_running = ?,
           century_minutes = century_minutes + ?,
           per_table_plays_json = ?, updated_at = datetime('now') 
       WHERE id = ?`,
      [JSON.stringify(updatedTableIds), newPrimaryTableId, anyRunning ? 1 : 0, elapsedAdded, JSON.stringify(perTablePlays), session.id]
    );

    session.table_ids_json = JSON.stringify(updatedTableIds);
    session.table_id = newPrimaryTableId;
    session.century_is_running = anyRunning ? 1 : 0;
    session.century_minutes = (session.century_minutes || 0) + elapsedAdded;
    session.per_table_plays_json = JSON.stringify(perTablePlays);
    inMemoryActiveSessions.set(session.id, session);

    const tRes = await db.query('SELECT table_number FROM snooker_tables WHERE id = ?', [tid]);
    const tableName = tRes.results?.[0]?.table_number || `Table ${tid}`;

    res.json({
      success: true,
      message: `${tableName} unlinked & freed up! 🟢 Plays remain on ${session.customer_name}'s tab.`,
      data: { table_ids: updatedTableIds }
    });
  } catch (err) {
    console.error('Unlink table error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/add-table-play — Add frame to specific table
router.post('/:id/add-table-play', authenticate, async (req, res) => {
  try {
    const { table_id, play_type, count = 1 } = req.body;
    const tid = parseInt(table_id);

    const session = await resolveActiveSession(req.params.id, table_id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    let perTablePlays = {};
    try { perTablePlays = JSON.parse(session.per_table_plays_json || '{}'); } catch(e){}

    const targetTid = tid || session.table_id;
    if (!perTablePlays[targetTid]) {
      const tRes = await db.query('SELECT * FROM snooker_tables WHERE id = ?', [targetTid]);
      const table = tRes.results?.[0];
      perTablePlays[targetTid] = {
        table_id: targetTid,
        table_number: table ? table.table_number : `Table ${targetTid}`,
        tier: table ? table.tier : 'standard',
        single_frames: 0,
        double_frames: 0,
        century_minutes: 0,
        century_is_running: false,
        century_started_at: null,
        single_rate: table ? table.single_frame_rate : 100,
        double_rate: table ? table.double_frame_rate : 200,
        century_rate: table ? table.century_rate_per_min : 10
      };
    }

    if (play_type === 'single') {
      perTablePlays[targetTid].single_frames = (perTablePlays[targetTid].single_frames || 0) + (parseInt(count) || 1);
    } else if (play_type === 'double') {
      perTablePlays[targetTid].double_frames = (perTablePlays[targetTid].double_frames || 0) + (parseInt(count) || 1);
    }

    const prim = perTablePlays[session.table_id] || {};
    await db.query(
      `UPDATE active_sessions 
       SET per_table_plays_json = ?, single_frames = ?, double_frames = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [JSON.stringify(perTablePlays), prim.single_frames || 0, prim.double_frames || 0, session.id]
    );

    session.per_table_plays_json = JSON.stringify(perTablePlays);
    session.single_frames = prim.single_frames || 0;
    session.double_frames = prim.double_frames || 0;
    inMemoryActiveSessions.set(session.id, session);

    res.json({
      success: true,
      message: `Added ${play_type} frame to ${perTablePlays[targetTid].table_number} ✅`,
      data: perTablePlays[targetTid]
    });
  } catch (err) {
    console.error('Add table play error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/add-canteen — Add cold drinks / cigarettes to active session
router.post('/:id/add-canteen', authenticate, async (req, res) => {
  try {
    const { item_id, quantity = 1 } = req.body;
    const qty = parseInt(quantity);
    if (!item_id || qty <= 0) return res.status(400).json({ success: false, message: 'Invalid item or quantity' });

    const session = await resolveActiveSession(req.params.id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    const itemRes = await db.query('SELECT * FROM canteen_items WHERE id = ?', [item_id]);
    const item = itemRes.results?.[0];
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    let itemsList = [];
    try { itemsList = JSON.parse(session.canteen_items_json || '[]'); } catch(e){}

    const existingIndex = itemsList.findIndex(i => i.id === item.id);
    if (existingIndex >= 0) {
      itemsList[existingIndex].quantity += qty;
      itemsList[existingIndex].total = itemsList[existingIndex].quantity * item.sell_price;
    } else {
      itemsList.push({
        id: item.id,
        name: item.name,
        unit_price: item.sell_price,
        quantity: qty,
        total: qty * item.sell_price
      });
    }

    await db.query('UPDATE canteen_items SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ?', [qty, item.id]);

    await db.query(
      'UPDATE active_sessions SET canteen_items_json = ?, updated_at = datetime(\'now\') WHERE id = ?',
      [JSON.stringify(itemsList), session.id]
    );

    session.canteen_items_json = JSON.stringify(itemsList);
    inMemoryActiveSessions.set(session.id, session);

    res.json({ success: true, message: `Added ${qty}x ${item.name} to tab ✅`, data: itemsList });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/sessions/:id/edit — Full Session Editor for Staff & Admin
router.put('/:id/edit', authenticate, async (req, res) => {
  try {
    const {
      customer_name,
      player1_name,
      player2_name,
      match_type,
      start_time,
      per_table_plays,
      canteen_items
    } = req.body;

    const session = await resolveActiveSession(req.params.id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    let finalCustomerName = (customer_name || session.customer_name || '').trim();
    const finalMatchType = match_type || session.match_type || 'solo';
    const finalP1 = player1_name !== undefined ? (player1_name || '').trim() : session.player1_name;
    const finalP2 = player2_name !== undefined ? (player2_name || '').trim() : session.player2_name;

    if (finalMatchType === 'vs' && finalP1 && finalP2) {
      finalCustomerName = `${finalP1} vs ${finalP2}`;
    }

    let finalStartTime = session.start_time;
    if (start_time) {
      const parsed = new Date(start_time);
      if (!isNaN(parsed.getTime())) finalStartTime = parsed.toISOString();
    }

    // Process per_table_plays if provided
    let updatedPlays = {};
    try { updatedPlays = JSON.parse(session.per_table_plays_json || '{}'); } catch(e){}
    if (per_table_plays && typeof per_table_plays === 'object') {
      Object.keys(per_table_plays).forEach(tid => {
        if (!updatedPlays[tid]) {
          updatedPlays[tid] = { table_id: parseInt(tid) };
        }
        const incoming = per_table_plays[tid];
        if (incoming.single_frames !== undefined) updatedPlays[tid].single_frames = Math.max(0, parseInt(incoming.single_frames) || 0);
        if (incoming.double_frames !== undefined) updatedPlays[tid].double_frames = Math.max(0, parseInt(incoming.double_frames) || 0);
        if (incoming.century_minutes !== undefined) updatedPlays[tid].century_minutes = Math.max(0, parseInt(incoming.century_minutes) || 0);
        if (incoming.century_started_at !== undefined) {
          if (incoming.century_started_at === null) {
            updatedPlays[tid].century_started_at = null;
          } else {
            const parsed = new Date(incoming.century_started_at);
            if (!isNaN(parsed.getTime())) updatedPlays[tid].century_started_at = parsed.toISOString();
          }
        }
        if (incoming.single_rate !== undefined) updatedPlays[tid].single_rate = parseFloat(incoming.single_rate) || 100;
        if (incoming.double_rate !== undefined) updatedPlays[tid].double_rate = parseFloat(incoming.double_rate) || 200;
        if (incoming.century_rate !== undefined) updatedPlays[tid].century_rate = parseFloat(incoming.century_rate) || 10;
      });
    }

    // Process canteen items & reconcile inventory stock differences
    let oldCanteen = [];
    try { oldCanteen = JSON.parse(session.canteen_items_json || '[]'); } catch(e){}

    let finalCanteen = oldCanteen;
    if (Array.isArray(canteen_items)) {
      // Map of old quantities: itemId -> qty
      const oldQtyMap = {};
      oldCanteen.forEach(item => {
        oldQtyMap[item.id] = (oldQtyMap[item.id] || 0) + (parseInt(item.quantity) || 0);
      });

      // Map of new quantities: itemId -> qty
      const newQtyMap = {};
      canteen_items.forEach(item => {
        if (item.id && item.quantity > 0) {
          newQtyMap[item.id] = (newQtyMap[item.id] || 0) + (parseInt(item.quantity) || 0);
        }
      });

      // All unique item IDs
      const allItemIds = new Set([...Object.keys(oldQtyMap), ...Object.keys(newQtyMap)]);
      for (const rawId of allItemIds) {
        const itemId = parseInt(rawId);
        const oldQ = oldQtyMap[itemId] || 0;
        const newQ = newQtyMap[itemId] || 0;
        const diff = newQ - oldQ;
        if (diff !== 0) {
          await db.query(
            'UPDATE canteen_items SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ?',
            [diff, itemId]
          );
        }
      }

      finalCanteen = canteen_items.filter(i => i.quantity > 0).map(i => ({
        id: i.id,
        name: i.name,
        unit_price: parseFloat(i.unit_price) || 0,
        quantity: parseInt(i.quantity) || 1,
        total: (parseInt(i.quantity) || 1) * (parseFloat(i.unit_price) || 0)
      }));
    }

    const primTid = session.table_id || 0;
    const prim = updatedPlays[primTid] || {};

    await db.query(
      `UPDATE active_sessions 
       SET customer_name = ?, player1_name = ?, player2_name = ?, match_type = ?,
           start_time = ?, per_table_plays_json = ?, canteen_items_json = ?,
           single_frames = ?, double_frames = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [
        finalCustomerName,
        finalP1 || null,
        finalP2 || null,
        finalMatchType,
        finalStartTime,
        JSON.stringify(updatedPlays),
        JSON.stringify(finalCanteen),
        prim.single_frames || 0,
        prim.double_frames || 0,
        session.id
      ]
    );

    session.customer_name = finalCustomerName;
    session.match_type = finalMatchType;
    session.player1_name = finalP1 || null;
    session.player2_name = finalP2 || null;
    session.start_time = finalStartTime;
    session.per_table_plays_json = JSON.stringify(updatedPlays);
    session.canteen_items_json = JSON.stringify(finalCanteen);
    inMemoryActiveSessions.set(session.id, session);

    res.json({
      success: true,
      message: `Session for "${finalCustomerName}" updated successfully! ✏️✅`,
      data: {
        customer_name: finalCustomerName,
        match_type: finalMatchType,
        per_table_plays: updatedPlays,
        canteen_items: finalCanteen
      }
    });
  } catch (err) {
    console.error('Edit session error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/switch-table — Transfer session from one table to another
router.post('/:id/switch-table', authenticate, async (req, res) => {
  try {
    const { new_table_id } = req.body;
    if (!new_table_id) return res.status(400).json({ success: false, message: 'New table ID is required' });

    const session = await resolveActiveSession(req.params.id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    if (session.table_id == new_table_id) {
      return res.status(400).json({ success: false, message: 'Session is already on this table' });
    }

    const checkOcc = await db.query('SELECT id FROM active_sessions WHERE table_id = ? AND status = \'active\' AND id != ?', [new_table_id, session.id]);
    if (checkOcc.results && checkOcc.results.length > 0) {
      return res.status(400).json({ success: false, message: 'Target table is currently occupied!' });
    }

    const newTableRes = await db.query('SELECT * FROM snooker_tables WHERE id = ?', [new_table_id]);
    const newTable = newTableRes.results?.[0];
    if (!newTable) return res.status(404).json({ success: false, message: 'Target table not found' });

    let tableHistory = [];
    try { tableHistory = JSON.parse(session.table_history_json || '[]'); } catch(e){}

    const oldSingleTotal = (session.single_frames || 0) * (session.single_frame_rate || 100);
    const oldDoubleTotal = (session.double_frames || 0) * (session.double_frame_rate || 200);
    const oldTableTotal = oldSingleTotal + oldDoubleTotal;

    if (session.single_frames > 0 || session.double_frames > 0) {
      tableHistory.push({
        table_id: session.table_id,
        table_number: session.table_number || `Table ${session.table_id}`,
        tier: session.tier || 'standard',
        single_frames: session.single_frames,
        double_frames: session.double_frames,
        single_rate: session.single_frame_rate || 100,
        double_rate: session.double_frame_rate || 200,
        total: oldTableTotal
      });
    }

    await db.query(
      `UPDATE active_sessions 
       SET table_id = ?, single_frames = 0, double_frames = 0, table_ids_json = ?, table_history_json = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [new_table_id, JSON.stringify([parseInt(new_table_id)]), JSON.stringify(tableHistory), session.id]
    );

    session.table_id = new_table_id;
    session.table_ids_json = JSON.stringify([parseInt(new_table_id)]);
    session.table_history_json = JSON.stringify(tableHistory);
    inMemoryActiveSessions.set(session.id, session);

    res.json({
      success: true,
      message: `Session transferred from Table ${session.table_id} ➔ ${newTable.table_number} successfully! 🔄`,
      data: { old_table: `Table ${session.table_id}`, new_table: newTable.table_number }
    });
  } catch (err) {
    console.error('Switch table error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/checkout — Complete session, auto-stop running centuries & record permanent bill
router.post('/:id/checkout', authenticate, async (req, res) => {
  try {
    const {
      payment_method = 'cash', // 'cash' | 'online' | 'udhaar' | 'partial'
      paid_amount,
      udhaar_amount,
      payment_proof_image,
      credit_profile_id,
      notes
    } = req.body;

    const session = await resolveActiveSession(req.params.id, req.body.table_id);
    if (!session) return res.status(404).json({ success: false, message: 'Active session not found' });

    let canteenItems = [];
    let tableHistory = [];
    let tableIds = [];
    let perTablePlays = {};

    try { canteenItems = JSON.parse(session.canteen_items_json || '[]'); } catch(e){}
    try { tableHistory = JSON.parse(session.table_history_json || '[]'); } catch(e){}
    try { tableIds = JSON.parse(session.table_ids_json || '[]'); } catch(e){}
    try { perTablePlays = JSON.parse(session.per_table_plays_json || '{}'); } catch(e){}

    if (tableIds.length === 0 && session.table_id && session.table_id > 0) tableIds = [session.table_id];

    const tablesListRes = await db.query('SELECT * FROM snooker_tables');
    const allTables = tablesListRes.results || [];
    const tableLookup = {};
    allTables.forEach(t => { tableLookup[t.id] = t; });

    let allTablesPlayTotal = 0;
    let totalSingleFrames = 0;
    let totalDoubleFrames = 0;
    let totalCenturyMins = 0;
    const finalTableBreakdowns = [];

    const allActiveAndHistoricalTableIds = Array.from(new Set([
      ...tableIds,
      ...Object.keys(perTablePlays).map(Number)
    ])).filter(tid => tid > 0);

    allActiveAndHistoricalTableIds.forEach(tid => {
      const tInfo = tableLookup[tid] || {};
      const p = perTablePlays[tid] || {
        table_id: tid,
        table_number: tInfo.table_number || `Table ${tid}`,
        tier: tInfo.tier || 'standard',
        single_frames: 0,
        double_frames: 0,
        century_minutes: 0,
        century_is_running: false,
        century_started_at: null,
        single_rate: tInfo.single_frame_rate || 100,
        double_rate: tInfo.double_frame_rate || 200,
        century_rate: tInfo.century_rate_per_min || 10
      };

      const sRate = p.single_rate || tInfo.single_frame_rate || 100;
      const dRate = p.double_rate || tInfo.double_frame_rate || 200;
      const cRate = p.century_rate || tInfo.century_rate_per_min || 10;

      // Auto-stop any running century upon checkout and capture interval
      let effectiveCentMins = p.century_minutes || 0;
      let finalIntervals = [...(p.century_intervals || [])];
      if (p.century_is_running && p.century_started_at) {
        const liveMins = computeElapsedCenturyMinutes(p.century_started_at);
        effectiveCentMins += liveMins;
        finalIntervals.push({
          start_time: p.century_started_at,
          end_time: new Date().toISOString(),
          minutes: liveMins,
          rate: cRate,
          total: liveMins * cRate
        });
      }

      const sTotal = (p.single_frames || 0) * sRate;
      const dTotal = (p.double_frames || 0) * dRate;
      const cTotal = effectiveCentMins * cRate;
      const tTotal = sTotal + dTotal + cTotal;

      allTablesPlayTotal += tTotal;
      totalSingleFrames += (p.single_frames || 0);
      totalDoubleFrames += (p.double_frames || 0);
      totalCenturyMins += effectiveCentMins;

      finalTableBreakdowns.push({
        table_id: tid,
        table_number: p.table_number || tInfo.table_number || `Table ${tid}`,
        tier: p.tier || tInfo.tier || 'standard',
        single_frames: p.single_frames || 0,
        double_frames: p.double_frames || 0,
        century_minutes: effectiveCentMins,
        single_rate: sRate,
        double_rate: dRate,
        century_rate: cRate,
        single_total: sTotal,
        double_total: dTotal,
        century_total: cTotal,
        table_total: tTotal,
        intervals: finalIntervals
      });
    });

    // Add historical plays from transferred tables
    let historyPlayTotal = 0;
    tableHistory.forEach(h => {
      historyPlayTotal += (h.total || 0);
      totalSingleFrames += (h.single_frames || 0);
      totalDoubleFrames += (h.double_frames || 0);
    });

    const canteenTotal = canteenItems.reduce((sum, item) => sum + (item.total || 0), 0);
    const calculatedTotal = allTablesPlayTotal + historyPlayTotal + canteenTotal;
    const discount = parseFloat(session.discount_amount) || 0;
    const discountReason = session.discount_reason || null;
    const grandTotal = Math.max(0, calculatedTotal - discount);

    let finalPaid = grandTotal;
    let finalUdhaar = 0;

    if (payment_method === 'udhaar') {
      finalPaid = 0;
      finalUdhaar = grandTotal;
    } else if (payment_method === 'partial') {
      finalPaid = paid_amount !== undefined ? parseFloat(paid_amount) : 0;
      finalUdhaar = udhaar_amount !== undefined ? parseFloat(udhaar_amount) : Math.max(0, grandTotal - finalPaid);
    }

    const payment_status = finalUdhaar > 0 ? (finalPaid > 0 ? 'partial_udhaar' : 'pending_udhaar') : 'paid';
    const shift = req.user.current_shift || 'day';

    const sessionBreakdown = {
      table_number: tableIds.map(tid => (tableLookup[tid]?.table_number || `Table ${tid}`)).join(', '),
      table_ids: tableIds,
      match_type: session.match_type,
      player1_name: session.player1_name || session.customer_name,
      player2_name: session.player2_name || null,
      session_start: session.start_time,
      session_end: timeUtils.getClubIsoString(),
      tables: finalTableBreakdowns,
      table_history: tableHistory,
      canteen_items: canteenItems,
      canteen_total: canteenTotal,
      calculated_total: calculatedTotal,
      discount_amount: discount,
      discount_reason: discountReason,
      grand_total: grandTotal,
      payment_method,
      paid_amount: finalPaid,
      udhaar_amount: finalUdhaar
    };

    const clubCreatedSqlite = timeUtils.getClubSqliteDateTime();

    // 1. Insert permanent table entry
    const entryRes = await db.query(
      `INSERT INTO table_entries (
        table_id, staff_id, shift, entry_type,
        single_frames_count, double_frames_count, match_type, player2_name,
        century_minutes, amount, paid_amount, udhaar_amount,
        payment_method, payment_proof_image, customer_name,
        credit_profile_id, payment_status, session_items_json, created_at
      ) VALUES (?, ?, ?, 'session_bill', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        session.table_id && session.table_id > 0 ? session.table_id : null,
        req.user.id,
        shift,
        totalSingleFrames,
        totalDoubleFrames,
        session.match_type,
        session.player2_name || null,
        totalCenturyMins,
        grandTotal,
        finalPaid,
        finalUdhaar,
        payment_method,
        payment_proof_image || null,
        session.customer_name,
        credit_profile_id || null,
        payment_status,
        JSON.stringify(sessionBreakdown),
        clubCreatedSqlite
      ]
    );

    const tableEntryId = entryRes.meta?.last_row_id;

    // 2. Record canteen sales entries
    for (const c of canteenItems) {
      await db.query(
        `INSERT INTO canteen_sales (
          item_id, staff_id, shift, quantity, unit_price,
          total_amount, payment_method, payment_proof_image,
          customer_name, credit_profile_id, payment_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          req.user.id,
          shift,
          c.quantity,
          c.unit_price,
          c.total,
          payment_method,
          payment_proof_image || null,
          session.customer_name,
          credit_profile_id || null,
          payment_status,
          clubCreatedSqlite
        ]
      );
    }

    // 3. Handle Udhaar ledger
    if (finalUdhaar > 0 && credit_profile_id) {
      const summaryList = [];
      finalTableBreakdowns.forEach(tb => {
        const parts = [];
        if (tb.single_frames > 0) parts.push(`${tb.single_frames}x Single`);
        if (tb.double_frames > 0) parts.push(`${tb.double_frames}x Double`);
        if (tb.century_minutes > 0) parts.push(`${tb.century_minutes}m Century`);
        if (parts.length > 0) summaryList.push(`${tb.table_number}: ${parts.join(', ')}`);
      });
      canteenItems.forEach(c => summaryList.push(`${c.quantity}x ${c.name}`));

      const notesText = `${sessionBreakdown.table_number} (${session.customer_name}): ${summaryList.join(' | ')} (Paid: Rs.${finalPaid}, Udhaar: Rs.${finalUdhaar})`;

      await db.query(
        `INSERT INTO credit_transactions (credit_profile_id, staff_id, type, amount, source, reference_id, notes, created_at)
         VALUES (?, ?, 'udhaar', ?, 'table_play', ?, ?, ?)`,
        [credit_profile_id, req.user.id, finalUdhaar, tableEntryId, notesText, clubCreatedSqlite]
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

    // 4. Mark session completed and remove from active memory
    await db.query('UPDATE active_sessions SET status = \'completed\', updated_at = datetime(\'now\') WHERE id = ?', [session.id]);
    inMemoryActiveSessions.delete(session.id);

    res.json({
      success: true,
      message: `Checkout complete: Rs. ${grandTotal} (${session.customer_name}) ✅`,
      data: { id: tableEntryId, grand_total: grandTotal, breakdown: sessionBreakdown }
    });
  } catch (err) {
    console.error('Session checkout error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/sessions/:id/cancel — Cancel an active session
router.post('/:id/cancel', authenticate, async (req, res) => {
  try {
    const session = await resolveActiveSession(req.params.id);
    const sid = session ? session.id : parseInt(req.params.id);
    await db.query('UPDATE active_sessions SET status = \'cancelled\', updated_at = datetime(\'now\') WHERE id = ?', [sid]);
    inMemoryActiveSessions.delete(sid);
    res.json({ success: true, message: 'Session cancelled' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
