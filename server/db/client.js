// server/db/client.js — Dual Mode: Cloudflare D1 REST API / Local SQLite (sql.js)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

let localDbInstance = null;
let dbFilePath = path.join(__dirname, 'roxy.db');
if (process.env.VERCEL) {
  const tmpPath = path.join('/tmp', 'roxy.db');
  if (!fs.existsSync(tmpPath) && fs.existsSync(dbFilePath)) {
    try { fs.copyFileSync(dbFilePath, tmpPath); } catch(e){}
  }
  dbFilePath = tmpPath;
}

function getAccountId() {
  return (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim().replace(/^["']|["']$/g, '');
}

function getApiToken() {
  return (process.env.CLOUDFLARE_API_TOKEN || '').trim().replace(/^["']|["']$/g, '');
}

function getDatabaseId() {
  return (process.env.CLOUDFLARE_DATABASE_ID || '').trim().replace(/^["']|["']$/g, '');
}

function isCloudflareEnabled() {
  if (process.env.USE_LOCAL_DB === 'true') return false;
  return Boolean(getAccountId() && getApiToken() && getDatabaseId());
}

function getBaseUrl() {
  return `https://api.cloudflare.com/client/v4/accounts/${getAccountId()}/d1/database/${getDatabaseId()}`;
}

function getHeaders() {
  return {
    'Authorization': `Bearer ${getApiToken()}`,
    'Content-Type': 'application/json',
  };
}

async function fetchWithTimeout(url, options, timeoutMs = 15000, maxRetries = 2) {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise(r => setTimeout(r, 600 * attempt));
      }
    }
  }
  throw lastError;
}

let lastDiskMtime = 0;

function persistLocalDb(db) {
  try {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbFilePath, buffer);
    if (fs.existsSync(dbFilePath)) {
      lastDiskMtime = fs.statSync(dbFilePath).mtimeMs;
    }
  } catch (err) {
    console.error('Error saving local sqlite db to disk:', err);
  }
}

async function getLocalDb() {
  const fileExists = fs.existsSync(dbFilePath);
  let diskMtime = fileExists ? fs.statSync(dbFilePath).mtimeMs : 0;

  if (localDbInstance && fileExists && diskMtime === lastDiskMtime) {
    return localDbInstance;
  }

  let wasmBinary = null;
  const possibleWasmPaths = [
    path.join(__dirname, '../../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.join(__dirname, '../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'),
    path.join('/var/task/node_modules/sql.js/dist/sql-wasm.wasm')
  ];
  for (const p of possibleWasmPaths) {
    if (fs.existsSync(p)) {
      try {
        wasmBinary = fs.readFileSync(p);
        break;
      } catch(e){}
    }
  }

  const sqlOptions = {};
  if (wasmBinary) {
    sqlOptions.wasmBinary = wasmBinary;
  }
  sqlOptions.locateFile = file => {
    for (const p of possibleWasmPaths) {
      if (fs.existsSync(p)) return p;
    }
    return file;
  };

  const SQL = await initSqlJs(sqlOptions);
  let db;
  let isNew = false;

  if (fileExists) {
    try {
      const fileBuffer = fs.readFileSync(dbFilePath);
      db = new SQL.Database(fileBuffer);
      lastDiskMtime = diskMtime;
    } catch (e) {
      db = new SQL.Database();
      isNew = true;
    }
  } else {
    db = new SQL.Database();
    isNew = true;
  }

  let tablesExist = false;
  try {
    const checkTables = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='users'");
    tablesExist = checkTables.length > 0 && checkTables[0].values.length > 0;
  } catch (e) {
    tablesExist = false;
  }

  if (isNew || !tablesExist) {
    console.log('⚡ Initializing local SQLite schema & default records...');
    const schemaPath = path.join(__dirname, 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSQL = fs.readFileSync(schemaPath, 'utf8');
      db.run(schemaSQL);
    }
    
    // Add active_sessions table if missing
    db.run(`CREATE TABLE IF NOT EXISTS active_sessions (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id            INTEGER NOT NULL REFERENCES snooker_tables(id),
      staff_id            INTEGER REFERENCES users(id),
      customer_name       TEXT NOT NULL,
      match_type          TEXT DEFAULT 'solo',
      player1_name        TEXT,
      player2_name        TEXT,
      start_time          TEXT NOT NULL,
      single_frames       INTEGER DEFAULT 0,
      double_frames       INTEGER DEFAULT 0,
      century_minutes     INTEGER DEFAULT 0,
      canteen_items_json  TEXT DEFAULT '[]',
      status              TEXT DEFAULT 'active',
      created_at          TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
    )`);

    // Run seed
    try {
      const bcrypt = require('bcryptjs');
      const pAdmin = bcrypt.hashSync('Ahad4599@', 10);
      const pZahid = bcrypt.hashSync('ZahidRoxy4599', 10);
      const pBaloch = bcrypt.hashSync('BalochRoxy4599@', 10);

      db.run("INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (1, 'BilalAhmad4599@', ?, 'Bilal Ahmad (Owner)', 'admin', 'all', 0, 1)", [pAdmin]);
      db.run("INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (2, 'ZahidAneesRoxy4599@', ?, 'Zahid Anees', 'staff', 'day', 25000, 1)", [pZahid]);
      db.run("INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (3, 'BalochRoxy4599@', ?, 'Hussnain Baloch', 'staff', 'night', 9000, 1)", [pBaloch]);

      db.run("INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (1, 'Table 1', 'premium', 150, 300, 10, 'Premium Table 1')");
      db.run("INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (2, 'Table 2', 'premium', 150, 300, 10, 'Premium Table 2')");
      db.run("INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (3, 'Table 3', 'standard', 100, 200, 10, 'Standard Table 3')");
      db.run("INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (4, 'Table 4', 'standard', 100, 200, 10, 'Standard Table 4')");

      const canteen = [
        [1, 'Capistan', 'کیپسٹن', 'cigarettes', 20, 250, 20, 12.5, 40, 'pcs', 10],
        [2, 'Gold Leaf Red', 'گولڈ لیف ریڈ', 'cigarettes', 40, 500, 20, 25, 40, 'pcs', 10],
        [3, 'Gold Leaf White', 'گولڈ لیف وائٹ', 'cigarettes', 50, 600, 20, 30, 40, 'pcs', 10],
        [4, 'Sting', 'سٹنگ', 'cold_drinks', 90, 0, 1, 75, 24, 'bottle', 6],
        [5, 'Mountain Dew', 'ڈیو', 'cold_drinks', 80, 0, 1, 65, 24, 'bottle', 6],
        [6, 'Slice', 'سلائس', 'cold_drinks', 80, 0, 1, 65, 24, 'bottle', 6],
        [7, '7Up', 'سیون اپ', 'cold_drinks', 80, 0, 1, 65, 24, 'bottle', 6],
        [8, 'Pani (Water)', 'پانی', 'cold_drinks', 80, 0, 1, 40, 30, 'bottle', 10],
        [9, 'Pepsi', 'پیپسی', 'cold_drinks', 80, 0, 1, 65, 24, 'bottle', 6],
        [10, 'Sufi Cola NR', 'صوفی کولا این آر', 'cold_drinks', 100, 0, 1, 80, 24, 'bottle', 6]
      ];

      for (const item of canteen) {
        db.run(
          'INSERT OR REPLACE INTO canteen_items (id, name, name_ur, category, sell_price, buy_price_pack, pack_size, buy_price_unit, stock_quantity, unit, low_stock_alert, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
          item
        );
      }
      // Seed default payment types & inventory categories if empty
      try {
        db.run("INSERT OR REPLACE INTO payment_types (id, name, name_ur) VALUES (1, 'Cash', 'کیش'), (2, 'Online / Bank', 'آن لائن'), (3, 'JazzCash', 'جاز کیش'), (4, 'EasyPaisa', 'ایزی پیسہ')");
        db.run("INSERT OR REPLACE INTO inventory_categories (id, name, name_ur) VALUES (1, 'Snooker Cues & Sticks', 'سٹکس و کیوز'), (2, 'Balls & Sets', 'گیندیں'), (3, 'Chalks & Tips', 'چاک و ٹپس'), (4, 'Cloth & Maintenance', 'ٹیبل کپڑا و دیکھ بھال')");
        db.run("INSERT OR REPLACE INTO membership_types (id, name, name_ur, duration_days, price) VALUES (1, 'Monthly Gold Member', 'ماہانہ گولڈ ممبر', 30, 3000), (2, 'Monthly Standard', 'ماہانہ ممبر', 30, 1500)");
      } catch (e) {}

      console.log('✅ Local SQLite initialized and seeded successfully!');
    } catch (err) {
      console.error('Local seed error:', err);
    }
  }

  // Ensure all latest columns exist
  try {
    const columns = [
      "ALTER TABLE table_entries ADD COLUMN single_frames_count INTEGER DEFAULT 0",
      "ALTER TABLE table_entries ADD COLUMN double_frames_count INTEGER DEFAULT 0",
      "ALTER TABLE table_entries ADD COLUMN match_type TEXT DEFAULT 'solo'",
      "ALTER TABLE table_entries ADD COLUMN player2_name TEXT",
      "ALTER TABLE table_entries ADD COLUMN paid_amount REAL DEFAULT 0",
      "ALTER TABLE table_entries ADD COLUMN udhaar_amount REAL DEFAULT 0",
      "ALTER TABLE table_entries ADD COLUMN session_items_json TEXT",
      "ALTER TABLE canteen_sales ADD COLUMN paid_amount REAL DEFAULT 0",
      "ALTER TABLE canteen_sales ADD COLUMN udhaar_amount REAL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN shift TEXT DEFAULT 'day'",
      "ALTER TABLE users ADD COLUMN monthly_salary REAL DEFAULT 0",
      "ALTER TABLE active_sessions ADD COLUMN table_ids_json TEXT DEFAULT '[]'",
      "ALTER TABLE active_sessions ADD COLUMN table_history_json TEXT DEFAULT '[]'",
      "ALTER TABLE active_sessions ADD COLUMN per_table_plays_json TEXT DEFAULT '{}'",
      "ALTER TABLE active_sessions ADD COLUMN century_is_running INTEGER DEFAULT 0",
      "ALTER TABLE active_sessions ADD COLUMN century_started_at TEXT",
      "ALTER TABLE active_sessions ADD COLUMN match_type TEXT DEFAULT 'solo'",
      "ALTER TABLE active_sessions ADD COLUMN player1_name TEXT",
      "ALTER TABLE active_sessions ADD COLUMN player2_name TEXT"
    ];
    for (const alterSql of columns) {
      try { db.run(alterSql); } catch (e) {}
    }
  } catch (e) {}
  persistLocalDb(db);

  localDbInstance = db;
  return localDbInstance;
}

/**
 * Execute a parameterized SQL query
 * @param {string} sql    SQL query with ? placeholders
 * @param {Array}  params Bound parameter values
 */
async function query(sql, params = []) {
  if (isCloudflareEnabled()) {
    const res = await fetchWithTimeout(`${getBaseUrl()}/query`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ sql, params }),
    });

    const data = await res.json();

    if (!data.success) {
      const errMsg = data.errors?.map(e => e.message).join(', ') || 'D1 query failed';
      throw new Error(`D1 Error: ${errMsg}`);
    }

    return data.result?.[0] ?? { results: [], meta: {} };
  }

  // Local SQLite Mode
  const db = await getLocalDb();
  const safeParams = (params || []).map(p => p === undefined ? null : p);
  const trimmed = sql.trim();
  const isSelect = /^(SELECT|PRAGMA|WITH)\b/i.test(trimmed);

  if (isSelect) {
    const stmt = db.prepare(trimmed);
    if (safeParams.length > 0) {
      stmt.bind(safeParams);
    }
    const results = [];
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }
    stmt.free();
    return { results, meta: {} };
  } else {
    db.run(trimmed, safeParams);
    let last_row_id = null;
    try {
      const rowIdRes = db.exec('SELECT last_insert_rowid() AS id');
      if (rowIdRes && rowIdRes[0] && rowIdRes[0].values && rowIdRes[0].values[0]) {
        last_row_id = rowIdRes[0].values[0][0];
      }
    } catch (e) {}
    const changes = typeof db.getRowsModified === 'function' ? db.getRowsModified() : 1;
    persistLocalDb(db);
    return { results: [], meta: { last_row_id, changes } };
  }
}

/**
 * Execute raw SQL without parameters
 */
async function exec(sql) {
  if (isCloudflareEnabled()) {
    const res = await fetchWithTimeout(`${getBaseUrl()}/raw`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ sql }),
    });

    const data = await res.json();

    if (!data.success) {
      const errMsg = data.errors?.map(e => e.message).join(', ') || 'D1 exec failed';
      throw new Error(`D1 Error: ${errMsg}`);
    }

    return data;
  }

  const db = await getLocalDb();
  const res = db.exec(sql);
  persistLocalDb(db);
  return { success: true, result: res };
}

module.exports = { query, exec };
