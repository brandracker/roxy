// server/routes/settings.js — Club Timezone, Date/Time Calibration & System Settings
const express = require('express');
const db = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
const timeUtils = require('../utils/time');

const router = express.Router();

// GET /api/settings/time — Get current club operational time, timezone & offset status (Public/Authenticated)
router.get('/time', async (req, res) => {
  try {
    const status = timeUtils.getClubTimeStatus();
    res.json({
      success: true,
      data: status
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/settings/time — Update/Calibrate Club Date, Time, Timezone & Offset (Admin Only)
router.post('/time', authenticate, requireAdmin, async (req, res) => {
  try {
    const {
      mode,
      timezone,
      custom_date_time,
      custom_datetime,
      offset_minutes,
      adjust_minutes,
      time_offset_ms,
      auto_sync,
      sync_live
    } = req.body;

    let updatePayload = {
      updated_by: req.user.full_name || req.user.username
    };

    let logMessage = '';

    if (mode === 'sync_live' || sync_live === true || auto_sync === 1 || auto_sync === true) {
      updatePayload.auto_sync = 1;
      updatePayload.time_offset_ms = 0;
      logMessage = `Reset Club Date & Time to Live Auto Sync (Pakistan Standard Time)`;
    } else if (custom_datetime || custom_date_time) {
      const dt = custom_datetime || custom_date_time;
      updatePayload.custom_date_time = dt;
      updatePayload.auto_sync = 0;
      logMessage = `Manually set Club Date & Time to ${dt}`;
    } else if (adjust_minutes !== undefined) {
      const currentStatus = timeUtils.getClubTimeStatus();
      const currentOffsetMs = currentStatus.time_offset_ms || 0;
      const deltaMs = (parseInt(adjust_minutes, 10) || 0) * 60000;
      updatePayload.time_offset_ms = currentOffsetMs + deltaMs;
      updatePayload.auto_sync = 0;
      logMessage = `Adjusted Club Time by ${adjust_minutes > 0 ? '+' : ''}${adjust_minutes} minutes`;
    } else if (offset_minutes !== undefined) {
      const newOffsetMs = (parseInt(offset_minutes, 10) || 0) * 60000;
      updatePayload.time_offset_ms = newOffsetMs;
      updatePayload.auto_sync = 0;
      logMessage = `Set Club Time offset to ${offset_minutes} minutes`;
    } else if (time_offset_ms !== undefined) {
      updatePayload.time_offset_ms = parseInt(time_offset_ms, 10) || 0;
      updatePayload.auto_sync = 0;
      logMessage = `Set Club Time offset to ${time_offset_ms}ms`;
    }

    if (timezone) {
      updatePayload.timezone = timezone;
      logMessage += ` (Timezone: ${timezone})`;
    }

    const newStatus = await timeUtils.updateClubTimeSettings(updatePayload);

    // Audit log
    await db.query(
      `INSERT INTO audit_log (user_id, action, details) VALUES (?, 'SETTINGS_TIME_UPDATE', ?)`,
      [req.user.id, logMessage + ` [New Club Time: ${newStatus.club_date} ${newStatus.club_time_12h}]`]
    );

    res.json({
      success: true,
      message: 'Club Date & Time updated successfully! Operational clock is now running live onward.',
      data: newStatus
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
