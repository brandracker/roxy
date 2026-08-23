-- ============================================================
-- Roxy Snooker Club — Database Schema (Cloudflare D1)
-- Owner: Bilal Ahmad
-- Staff: Zahid Anees (Day Shift), Hussnain Baloch (Night Shift)
-- ============================================================

-- Users & Staff Management
CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  username        TEXT    NOT NULL UNIQUE,
  password        TEXT    NOT NULL,
  full_name       TEXT    NOT NULL,
  role            TEXT    NOT NULL DEFAULT 'staff', -- 'admin' | 'staff'
  shift           TEXT    DEFAULT 'day',            -- 'day' | 'night' | 'all'
  monthly_salary  REAL    DEFAULT 0,                -- Admin only
  is_active       INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Snooker Tables Configuration
CREATE TABLE IF NOT EXISTS snooker_tables (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  table_number          TEXT    NOT NULL UNIQUE,  -- 'Table 1', 'Table 2', 'Table 3', 'Table 4'
  tier                  TEXT    NOT NULL DEFAULT 'standard', -- 'premium' (T1, T2) | 'standard' (T3, T4)
  single_frame_rate     REAL    NOT NULL DEFAULT 100,
  double_frame_rate     REAL    NOT NULL DEFAULT 200,
  century_rate_per_min  REAL    NOT NULL DEFAULT 10,
  notes                 TEXT,
  created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Table Play Entries (Frame, Double Frame, Century)
CREATE TABLE IF NOT EXISTS table_entries (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  table_id              INTEGER REFERENCES snooker_tables(id),
  staff_id              INTEGER REFERENCES users(id),
  shift                 TEXT    NOT NULL DEFAULT 'day', -- 'day' | 'night'
  entry_type            TEXT    NOT NULL,               -- 'single_frame' | 'double_frame' | 'century'
  century_start_time    TEXT,
  century_end_time      TEXT,
  century_minutes       INTEGER DEFAULT 0,
  amount                REAL    NOT NULL,
  payment_method        TEXT    NOT NULL DEFAULT 'cash', -- 'cash' | 'online' | 'udhaar'
  payment_proof_image   TEXT,                           -- Base64 or image URL/path for online transfer screenshot
  customer_name         TEXT,
  credit_profile_id     INTEGER REFERENCES credit_profiles(id),
  payment_status        TEXT    NOT NULL DEFAULT 'paid', -- 'paid' | 'pending_udhaar'
  created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Canteen Products & Inventory
CREATE TABLE IF NOT EXISTS canteen_items (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  name              TEXT    NOT NULL UNIQUE,
  name_ur           TEXT,
  category          TEXT    NOT NULL,               -- 'cigarettes' | 'cold_drinks' | 'equipment' | 'other'
  sell_price        REAL    NOT NULL,
  buy_price_pack    REAL    DEFAULT 0,              -- Wholesale cost per pack
  pack_size         INTEGER DEFAULT 1,              -- e.g., 20 for cigarettes
  buy_price_unit    REAL    DEFAULT 0,              -- Wholesale cost per unit
  stock_quantity    INTEGER NOT NULL DEFAULT 0,
  unit              TEXT    NOT NULL DEFAULT 'pcs', -- 'pcs' | 'bottle' | 'pack'
  low_stock_alert   INTEGER NOT NULL DEFAULT 5,
  is_active         INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Canteen Sales (POS Entries)
CREATE TABLE IF NOT EXISTS canteen_sales (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id               INTEGER REFERENCES canteen_items(id),
  staff_id              INTEGER REFERENCES users(id),
  shift                 TEXT    NOT NULL DEFAULT 'day',
  quantity              INTEGER NOT NULL DEFAULT 1,
  unit_price            REAL    NOT NULL,
  total_amount          REAL    NOT NULL,
  payment_method        TEXT    NOT NULL DEFAULT 'cash', -- 'cash' | 'online' | 'udhaar'
  payment_proof_image   TEXT,
  customer_name         TEXT,
  credit_profile_id     INTEGER REFERENCES credit_profiles(id),
  payment_status        TEXT    NOT NULL DEFAULT 'paid',
  created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Credit Profiles (Udhaar / Wasooli Management)
CREATE TABLE IF NOT EXISTS credit_profiles (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name         TEXT    NOT NULL,
  phone             TEXT    NOT NULL,
  total_udhaar      REAL    NOT NULL DEFAULT 0,
  total_wasooli     REAL    NOT NULL DEFAULT 0,
  remaining_balance REAL    NOT NULL DEFAULT 0,
  due_date          TEXT,                           -- YYYY-MM-DD
  status            TEXT    NOT NULL DEFAULT 'pending', -- 'pending' | 'overdue' | 'cleared'
  notes             TEXT,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Credit Transactions (Udhaar records & Wasooli payments)
CREATE TABLE IF NOT EXISTS credit_transactions (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  credit_profile_id     INTEGER REFERENCES credit_profiles(id),
  staff_id              INTEGER REFERENCES users(id),
  type                  TEXT    NOT NULL,                -- 'udhaar' (credit given) | 'wasooli' (payment received)
  amount                REAL    NOT NULL,
  source                TEXT    DEFAULT 'direct',        -- 'table_play' | 'canteen' | 'direct'
  reference_id          INTEGER,                         -- table_entry_id or canteen_sale_id
  payment_method        TEXT    DEFAULT 'cash',          -- 'cash' | 'online'
  payment_proof_image   TEXT,
  notes                 TEXT,
  created_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Club Expenses & Salaries (Admin Controlled)
CREATE TABLE IF NOT EXISTS expenses (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  category          TEXT    NOT NULL, -- 'daily_restock' | 'electricity' | 'rent' | 'supplies' | 'salary' | 'equipment' | 'other'
  title             TEXT    NOT NULL,
  amount            REAL    NOT NULL,
  staff_id          INTEGER REFERENCES users(id), -- If salary or logged by staff
  month_year        TEXT,                         -- 'YYYY-MM' for monthly bills/salaries
  receipt_image     TEXT,
  notes             TEXT,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Audit Log
CREATE TABLE IF NOT EXISTS audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users(id),
  action      TEXT    NOT NULL,
  details     TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
