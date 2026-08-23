// server/db/migrate-v2.js — Migration & Seeding for Roxy Snooker Club
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./client');

async function run() {
  console.log('🚀 Running D1 Schema updates for Roxy Snooker Club...');

  const statements = [
    // Snooker Tables
    `CREATE TABLE IF NOT EXISTS snooker_tables (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      table_number          TEXT    NOT NULL UNIQUE,
      tier                  TEXT    NOT NULL DEFAULT 'standard',
      single_frame_rate     REAL    NOT NULL DEFAULT 100,
      double_frame_rate     REAL    NOT NULL DEFAULT 200,
      century_rate_per_min  REAL    NOT NULL DEFAULT 10,
      notes                 TEXT,
      created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
    )`,
    // Table Entries
    `CREATE TABLE IF NOT EXISTS table_entries (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id              INTEGER REFERENCES snooker_tables(id),
      staff_id              INTEGER REFERENCES users(id),
      shift                 TEXT    NOT NULL DEFAULT 'day',
      entry_type            TEXT    NOT NULL,
      century_start_time    TEXT,
      century_end_time      TEXT,
      century_minutes       INTEGER DEFAULT 0,
      amount                REAL    NOT NULL,
      payment_method        TEXT    NOT NULL DEFAULT 'cash',
      payment_proof_image   TEXT,
      customer_name         TEXT,
      credit_profile_id     INTEGER,
      payment_status        TEXT    NOT NULL DEFAULT 'paid',
      created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
    )`,
    // Canteen Items
    `CREATE TABLE IF NOT EXISTS canteen_items (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      name              TEXT    NOT NULL UNIQUE,
      name_ur           TEXT,
      category          TEXT    NOT NULL,
      sell_price        REAL    NOT NULL,
      buy_price_pack    REAL    DEFAULT 0,
      pack_size         INTEGER DEFAULT 1,
      buy_price_unit    REAL    DEFAULT 0,
      stock_quantity    INTEGER NOT NULL DEFAULT 0,
      unit              TEXT    NOT NULL DEFAULT 'pcs',
      low_stock_alert   INTEGER NOT NULL DEFAULT 5,
      is_active         INTEGER NOT NULL DEFAULT 1,
      created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
    )`,
    // Canteen Sales
    `CREATE TABLE IF NOT EXISTS canteen_sales (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id               INTEGER REFERENCES canteen_items(id),
      staff_id              INTEGER REFERENCES users(id),
      shift                 TEXT    NOT NULL DEFAULT 'day',
      quantity              INTEGER NOT NULL DEFAULT 1,
      unit_price            REAL    NOT NULL,
      total_amount          REAL    NOT NULL,
      payment_method        TEXT    NOT NULL DEFAULT 'cash',
      payment_proof_image   TEXT,
      customer_name         TEXT,
      credit_profile_id     INTEGER,
      payment_status        TEXT    NOT NULL DEFAULT 'paid',
      created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
    )`,
    // Credit Profiles
    `CREATE TABLE IF NOT EXISTS credit_profiles (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name         TEXT    NOT NULL,
      phone             TEXT    NOT NULL,
      total_udhaar      REAL    NOT NULL DEFAULT 0,
      total_wasooli     REAL    NOT NULL DEFAULT 0,
      remaining_balance REAL    NOT NULL DEFAULT 0,
      due_date          TEXT,
      status            TEXT    NOT NULL DEFAULT 'pending',
      notes             TEXT,
      created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
    )`,
    // Credit Transactions
    `CREATE TABLE IF NOT EXISTS credit_transactions (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_profile_id     INTEGER REFERENCES credit_profiles(id),
      staff_id              INTEGER REFERENCES users(id),
      type                  TEXT    NOT NULL,
      amount                REAL    NOT NULL,
      source                TEXT    DEFAULT 'direct',
      reference_id          INTEGER,
      payment_method        TEXT    DEFAULT 'cash',
      payment_proof_image   TEXT,
      notes                 TEXT,
      created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
    )`,
    // Expenses
    `CREATE TABLE IF NOT EXISTS expenses (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      category          TEXT    NOT NULL,
      title             TEXT    NOT NULL,
      amount            REAL    NOT NULL,
      staff_id          INTEGER REFERENCES users(id),
      month_year        TEXT,
      receipt_image     TEXT,
      notes             TEXT,
      created_at        TEXT    NOT NULL DEFAULT (datetime('now'))
    )`
  ];

  for (const stmt of statements) {
    try {
      await db.query(stmt);
    } catch (e) {
      console.error('Statement error:', e.message);
    }
  }
  console.log('✅ Tables created/verified.');

  // Seed Users
  const pAdmin = await bcrypt.hash('admin123', 10);
  const pZahid = await bcrypt.hash('zahid123', 10);
  const pHussnain = await bcrypt.hash('hussnain123', 10);

  await db.query(`INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (1, 'admin', ?, 'Bilal Ahmad (Owner)', 'admin', 'all', 0, 1)`, [pAdmin]);
  await db.query(`INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (2, 'zahid', ?, 'Zahid Anees', 'staff', 'day', 25000, 1)`, [pZahid]);
  await db.query(`INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (3, 'hussnain', ?, 'Hussnain Baloch', 'staff', 'night', 9000, 1)`, [pHussnain]);
  console.log('✅ Users seeded: Bilal Ahmad (Admin), Zahid Anees (Day Shift), Hussnain Baloch (Night Shift).');

  // Seed Snooker Tables
  await db.query(`INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (1, 'Table 1', 'premium', 150, 300, 10, 'Premium Table 1')`);
  await db.query(`INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (2, 'Table 2', 'premium', 150, 300, 10, 'Premium Table 2')`);
  await db.query(`INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (3, 'Table 3', 'standard', 100, 200, 10, 'Standard Table 3')`);
  await db.query(`INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (4, 'Table 4', 'standard', 100, 200, 10, 'Standard Table 4')`);
  console.log('✅ 4 Snooker Tables seeded (T1 & T2 @ Rs.150/300, T3 & T4 @ Rs.100/200, Century @ Rs.10/min).');

  // Seed Canteen Products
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

  for (const c of canteen) {
    await db.query(
      `INSERT OR REPLACE INTO canteen_items (id, name, name_ur, category, sell_price, buy_price_pack, pack_size, buy_price_unit, stock_quantity, unit, low_stock_alert, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      c
    );
  }
  console.log('✅ Canteen items seeded (Cigarettes & Drinks with buy & sell pricing).');

  console.log('\n🎉 ALL MIGRATIONS AND SEEDS COMPLETED SUCCESSFULLY!');
}

run().catch(console.error);
