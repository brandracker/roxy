const db = require('./server/db/client');

async function migrate() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS active_sessions (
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
    )
  `);
  console.log('✅ Created active_sessions table in Cloudflare D1.');
  process.exit(0);
}

migrate().catch(e => { console.error(e); process.exit(1); });
