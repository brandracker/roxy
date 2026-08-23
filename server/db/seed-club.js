// server/db/seed-club.js — One-click seeding with clean table recreation
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./client');

async function seed() {
  console.log('--- Seeding Roxy Snooker Club ---');

  // Alter users table if needed
  try { await db.query('ALTER TABLE users ADD COLUMN shift TEXT DEFAULT \'day\''); } catch (e) {}
  try { await db.query('ALTER TABLE users ADD COLUMN monthly_salary REAL DEFAULT 0'); } catch (e) {}

  // Drop and recreate snooker_tables to ensure proper tier & frame rate columns
  try { await db.query('DROP TABLE IF EXISTS snooker_tables'); } catch (e) {}
  await db.query('CREATE TABLE snooker_tables (id INTEGER PRIMARY KEY AUTOINCREMENT, table_number TEXT NOT NULL UNIQUE, tier TEXT NOT NULL DEFAULT \'standard\', single_frame_rate REAL NOT NULL DEFAULT 100, double_frame_rate REAL NOT NULL DEFAULT 200, century_rate_per_min REAL NOT NULL DEFAULT 10, notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');
  
  await db.query('CREATE TABLE IF NOT EXISTS table_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, table_id INTEGER, staff_id INTEGER, shift TEXT NOT NULL DEFAULT \'day\', entry_type TEXT NOT NULL, century_start_time TEXT, century_end_time TEXT, century_minutes INTEGER DEFAULT 0, amount REAL NOT NULL, payment_method TEXT NOT NULL DEFAULT \'cash\', payment_proof_image TEXT, customer_name TEXT, credit_profile_id INTEGER, payment_status TEXT NOT NULL DEFAULT \'paid\', created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');

  await db.query('CREATE TABLE IF NOT EXISTS canteen_items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, name_ur TEXT, category TEXT NOT NULL, sell_price REAL NOT NULL, buy_price_pack REAL DEFAULT 0, pack_size INTEGER DEFAULT 1, buy_price_unit REAL DEFAULT 0, stock_quantity INTEGER NOT NULL DEFAULT 0, unit TEXT NOT NULL DEFAULT \'pcs\', low_stock_alert INTEGER NOT NULL DEFAULT 5, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')), updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');

  await db.query('CREATE TABLE IF NOT EXISTS canteen_sales (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER, staff_id INTEGER, shift TEXT NOT NULL DEFAULT \'day\', quantity INTEGER NOT NULL DEFAULT 1, unit_price REAL NOT NULL, total_amount REAL NOT NULL, payment_method TEXT NOT NULL DEFAULT \'cash\', payment_proof_image TEXT, customer_name TEXT, credit_profile_id INTEGER, payment_status TEXT NOT NULL DEFAULT \'paid\', created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');

  await db.query('CREATE TABLE IF NOT EXISTS credit_profiles (id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL, phone TEXT NOT NULL, total_udhaar REAL NOT NULL DEFAULT 0, total_wasooli REAL NOT NULL DEFAULT 0, remaining_balance REAL NOT NULL DEFAULT 0, due_date TEXT, status TEXT NOT NULL DEFAULT \'pending\', notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')), updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');

  await db.query('CREATE TABLE IF NOT EXISTS credit_transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, credit_profile_id INTEGER, staff_id INTEGER, type TEXT NOT NULL, amount REAL NOT NULL, source TEXT DEFAULT \'direct\', reference_id INTEGER, payment_method TEXT DEFAULT \'cash\', payment_proof_image TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');

  await db.query('CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT NOT NULL, title TEXT NOT NULL, amount REAL NOT NULL, staff_id INTEGER, month_year TEXT, receipt_image TEXT, notes TEXT, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');

  console.log('1. All tables verified in D1.');

  // 2. Seed Users
  const pAdmin = await bcrypt.hash('Ahad4599@', 10);
  const pZahid = await bcrypt.hash('ZahidRoxy4599', 10);
  const pBaloch = await bcrypt.hash('BalochRoxy4599@', 10);

  await db.query('INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (1, \'BilalAhmad4599@\', ?, \'Bilal Ahmad (Owner)\', \'admin\', \'all\', 0, 1)', [pAdmin]);
  await db.query('INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (2, \'ZahidAneesRoxy4599@\', ?, \'Zahid Anees\', \'staff\', \'day\', 25000, 1)', [pZahid]);
  await db.query('INSERT OR REPLACE INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active) VALUES (3, \'BalochRoxy4599@\', ?, \'Hussnain Baloch\', \'staff\', \'night\', 9000, 1)', [pBaloch]);
  console.log('2. Users seeded: Bilal Ahmad (Admin), Zahid Anees (Day), Hussnain Baloch (Night).');

  // 3. Seed Tables
  await db.query('INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (1, \'Table 1\', \'premium\', 150, 300, 10, \'Premium Table 1\')');
  await db.query('INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (2, \'Table 2\', \'premium\', 150, 300, 10, \'Premium Table 2\')');
  await db.query('INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (3, \'Table 3\', \'standard\', 100, 200, 10, \'Standard Table 3\')');
  await db.query('INSERT OR REPLACE INTO snooker_tables (id, table_number, tier, single_frame_rate, double_frame_rate, century_rate_per_min, notes) VALUES (4, \'Table 4\', \'standard\', 100, 200, 10, \'Standard Table 4\')');
  console.log('3. Snooker tables seeded (T1-T4).');

  // 4. Seed Canteen Products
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
    await db.query(
      'INSERT OR REPLACE INTO canteen_items (id, name, name_ur, category, sell_price, buy_price_pack, pack_size, buy_price_unit, stock_quantity, unit, low_stock_alert, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
      item
    );
  }
  console.log('4. Canteen items seeded.');
  console.log('🎉 ALL DATABASE SEEDING COMPLETED SUCCESSFULLY!');
}

seed().catch(err => console.error('Seed error:', err));
