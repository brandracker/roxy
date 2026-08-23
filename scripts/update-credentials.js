// scripts/update-credentials.js
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../server/db/client');

async function run() {
  console.log('=== Updating User Credentials in Database ===');
  
  const pOwner = await bcrypt.hash('Ahad4599@', 10);
  const pZahid = await bcrypt.hash('ZahidRoxy4599', 10);
  const pBaloch = await bcrypt.hash('BalochRoxy4599@', 10);

  console.log('Hashed passwords successfully.');

  // Update or Insert Owner (id=1)
  await db.query(`
    INSERT INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active)
    VALUES (1, 'BilalAhmad4599@', ?, 'Bilal Ahmad (Owner)', 'admin', 'all', 0, 1)
    ON CONFLICT(id) DO UPDATE SET
      username = 'BilalAhmad4599@',
      password = ?,
      full_name = 'Bilal Ahmad (Owner)',
      role = 'admin',
      shift = 'all',
      is_active = 1
  `, [pOwner, pOwner]);
  console.log('Updated Owner: BilalAhmad4599@');

  // Update or Insert Zahid Anees (id=2)
  await db.query(`
    INSERT INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active)
    VALUES (2, 'ZahidAneesRoxy4599@', ?, 'Zahid Anees', 'staff', 'day', 25000, 1)
    ON CONFLICT(id) DO UPDATE SET
      username = 'ZahidAneesRoxy4599@',
      password = ?,
      full_name = 'Zahid Anees',
      role = 'staff',
      shift = 'day',
      monthly_salary = 25000,
      is_active = 1
  `, [pZahid, pZahid]);
  console.log('Updated Day Staff: ZahidAneesRoxy4599@');

  // Update or Insert Husnain Baloch (id=3)
  await db.query(`
    INSERT INTO users (id, username, password, full_name, role, shift, monthly_salary, is_active)
    VALUES (3, 'BalochRoxy4599@', ?, 'Hussnain Baloch', 'staff', 'night', 9000, 1)
    ON CONFLICT(id) DO UPDATE SET
      username = 'BalochRoxy4599@',
      password = ?,
      full_name = 'Hussnain Baloch',
      role = 'staff',
      shift = 'night',
      monthly_salary = 9000,
      is_active = 1
  `, [pBaloch, pBaloch]);
  console.log('Updated Night Staff: BalochRoxy4599@');

  // Also remove old usernames if they exist under different IDs
  await db.query(`DELETE FROM users WHERE username IN ('admin', 'zahid', 'hussnain') AND id NOT IN (1, 2, 3)`);

  // Verify
  const res = await db.query(`SELECT id, username, full_name, role, shift, monthly_salary, is_active FROM users`);
  console.log('Current Users in Database:');
  console.table(res.results || res.data || res);

  console.log('=== All User Credentials Successfully Updated! ===');
  process.exit(0);
}

run().catch(err => {
  console.error('Error updating credentials:', err);
  process.exit(1);
});
