// scripts/reset-live-data.js — Reset all transactions & counter bills for fresh live testing
const db = require('../server/db/client');

async function resetAllData() {
  console.log('🔄 Resetting all counter, sessions, bills, and sales data...');
  
  const tablesToClear = [
    'active_sessions',
    'table_entries',
    'canteen_sales',
    'credit_transactions',
    'credit_profiles',
    'expenses',
    'audit_log'
  ];

  for (const tbl of tablesToClear) {
    try {
      await db.query(`DELETE FROM ${tbl}`);
      console.log(`  ✓ Cleared table: ${tbl}`);
    } catch(e) {
      console.warn(`  ! Could not clear ${tbl}:`, e.message);
    }
  }

  // Reset canteen stock quantities to fresh full inventory
  try {
    await db.query("UPDATE canteen_items SET stock_quantity = 40 WHERE category = 'cigarettes'");
    await db.query("UPDATE canteen_items SET stock_quantity = 24 WHERE category = 'cold_drinks' AND name != 'Pani (Water)'");
    await db.query("UPDATE canteen_items SET stock_quantity = 30 WHERE name = 'Pani (Water)'");
    console.log('  ✓ Reset canteen stock quantities to fresh full inventory.');
  } catch(e) {
    console.warn('  ! Could not reset stock:', e.message);
  }

  console.log('✅ ALL TRANSACTIONS CLEARED TO ZERO!');

  const tablesCheck = await db.query('SELECT count(*) as c FROM snooker_tables');
  const sessionsCheck = await db.query('SELECT count(*) as c FROM active_sessions');
  const entriesCheck = await db.query('SELECT count(*) as c FROM table_entries');
  const salesCheck = await db.query('SELECT count(*) as c FROM canteen_sales');
  const creditsCheck = await db.query('SELECT count(*) as c FROM credit_profiles');
  const itemsCheck = await db.query('SELECT count(*) as c FROM canteen_items');

  console.log('\n📊 Clean Live Database Status:');
  console.log({
    snooker_tables: tablesCheck.results[0].c,
    active_sessions: sessionsCheck.results[0].c,
    table_entries: entriesCheck.results[0].c,
    canteen_sales: salesCheck.results[0].c,
    credit_profiles: creditsCheck.results[0].c,
    canteen_items: itemsCheck.results[0].c
  });
}

resetAllData()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Reset error:', err);
    process.exit(1);
  });
