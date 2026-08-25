// server/utils/time.js — Roxy Snooker Club Operational Time & Timezone Engine
const db = require('../db/client');

let cachedSettings = {
  timezone: 'Asia/Karachi',
  time_offset_ms: 0,
  auto_sync: 1,
  custom_date_override: null
};

let isInitialized = false;

// Initialize / Load settings from database
async function initClubTime() {
  try {
    const res = await db.query('SELECT * FROM club_settings WHERE id = 1');
    if (res.results && res.results.length > 0) {
      const s = res.results[0];
      cachedSettings = {
        timezone: s.timezone || 'Asia/Karachi',
        time_offset_ms: s.time_offset_ms || 0,
        auto_sync: s.auto_sync !== undefined ? s.auto_sync : 1,
        custom_date_override: s.custom_date_override || null
      };
    } else {
      await db.query(`
        INSERT INTO club_settings (id, timezone, time_offset_ms, auto_sync)
        VALUES (1, 'Asia/Karachi', 0, 1)
      `);
    }
    isInitialized = true;
  } catch (err) {
    console.error('Error initializing club time settings:', err.message);
  }
}

// Get true Club Date object in configured timezone + offset
function getClubNow() {
  const nowUtc = new Date();
  
  // Convert UTC timestamp to target timezone (Asia/Karachi / PKT)
  // Asia/Karachi is UTC+5 (300 mins)
  const tz = cachedSettings.timezone || 'Asia/Karachi';
  
  // Calculate target timezone base time
  let pktTimeStr = '';
  try {
    pktTimeStr = nowUtc.toLocaleString('en-US', { timeZone: tz });
  } catch (e) {
    pktTimeStr = nowUtc.toLocaleString('en-US', { timeZone: 'Asia/Karachi' });
  }
  
  const basePktDate = new Date(pktTimeStr);
  
  // Add configured calibration offset (in milliseconds)
  const totalOffsetMs = (cachedSettings.time_offset_ms || 0);
  const clubTime = new Date(basePktDate.getTime() + totalOffsetMs);
  
  return clubTime;
}

// Get ISO-like string of club time: 'YYYY-MM-DDTHH:mm:ss.sss+05:00'
function getClubIsoString() {
  const d = getClubNow();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const secs = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  
  return `${year}-${month}-${day}T${hours}:${mins}:${secs}.${ms}+05:00`;
}

// SQLite datetime compatible string: 'YYYY-MM-DD HH:mm:ss'
function getClubSqliteDateTime() {
  const d = getClubNow();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  const secs = String(d.getSeconds()).padStart(2, '0');
  
  return `${year}-${month}-${day} ${hours}:${mins}:${secs}`;
}

// Get Club Operational Date string: 'YYYY-MM-DD'
function getClubDateString() {
  const d = getClubNow();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Get Club Operational Month string: 'YYYY-MM'
function getClubMonthString() {
  const d = getClubNow();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

// Get Club 12h formatted time: '02:45:10 AM'
function getClubTimeFormatted12h() {
  const d = getClubNow();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const secs = String(d.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${String(hours).padStart(2, '0')}:${mins}:${secs} ${ampm}`;
}

// Determine active operational shift: Day (8 AM - 8 PM) or Night (8 PM - 8 AM)
function getOperationalShift() {
  const d = getClubNow();
  const hours = d.getHours();
  // 8:00 AM to 19:59 is Day Shift; 20:00 to 7:59 is Night Shift
  if (hours >= 8 && hours < 20) {
    return 'day';
  }
  return 'night';
}

// Update club settings in database and in memory
async function updateClubTimeSettings({ timezone, time_offset_ms, custom_date_time, auto_sync, updated_by }) {
  let newTimezone = timezone !== undefined ? timezone : cachedSettings.timezone;
  let newOffsetMs = cachedSettings.time_offset_ms;
  let newAutoSync = auto_sync !== undefined ? auto_sync : cachedSettings.auto_sync;

  if (auto_sync === 1 || auto_sync === true) {
    newOffsetMs = 0;
    newAutoSync = 1;
  } else if (custom_date_time) {
    // Calculate difference between incoming target custom date/time and base PKT time
    const targetDate = new Date(custom_date_time);
    if (!isNaN(targetDate.getTime())) {
      const nowUtc = new Date();
      const basePkt = new Date(nowUtc.toLocaleString('en-US', { timeZone: newTimezone }));
      newOffsetMs = targetDate.getTime() - basePkt.getTime();
      newAutoSync = 0;
    }
  } else if (time_offset_ms !== undefined) {
    newOffsetMs = parseInt(time_offset_ms, 10) || 0;
    newAutoSync = 0;
  }

  await db.query(
    `UPDATE club_settings 
     SET timezone = ?, time_offset_ms = ?, auto_sync = ?, updated_at = datetime('now'), updated_by = ?
     WHERE id = 1`,
    [newTimezone, newOffsetMs, newAutoSync, updated_by || 'Admin']
  );

  cachedSettings = {
    timezone: newTimezone,
    time_offset_ms: newOffsetMs,
    auto_sync: newAutoSync,
    custom_date_override: null
  };

  return getClubTimeStatus();
}

// Full status package for API response
function getClubTimeStatus() {
  const clubNow = getClubNow();
  return {
    timezone: cachedSettings.timezone,
    time_offset_ms: cachedSettings.time_offset_ms,
    time_offset_minutes: Math.round(cachedSettings.time_offset_ms / 60000),
    auto_sync: cachedSettings.auto_sync,
    is_calibrated: cachedSettings.time_offset_ms !== 0,
    club_date: getClubDateString(),
    club_month: getClubMonthString(),
    club_time_12h: getClubTimeFormatted12h(),
    club_sqlite_datetime: getClubSqliteDateTime(),
    club_iso: getClubIsoString(),
    club_timestamp: clubNow.getTime(),
    active_shift: getOperationalShift()
  };
}

// Auto init on startup
initClubTime();

module.exports = {
  initClubTime,
  getClubNow,
  getClubIsoString,
  getClubSqliteDateTime,
  getClubDateString,
  getClubMonthString,
  getClubTimeFormatted12h,
  getOperationalShift,
  updateClubTimeSettings,
  getClubTimeStatus
};
