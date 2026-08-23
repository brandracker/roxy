// seed-admin.js — one-time script to create admin user with correct bcrypt hash
require('dotenv').config();
const bcrypt = require('bcryptjs');
const fetch = (...args) => import('node-fetch').then(({default: f}) => f(...args));

async function seedAdmin() {
  const hash = await bcrypt.hash('admin123', 10);
  console.log('Hash generated:', hash.substring(0, 20) + '...');

  const sql = 'INSERT OR REPLACE INTO users (id, username, password, full_name, role, is_active) VALUES (1, ?, ?, ?, ?, 1)';
  const params = ['admin', hash, 'Club Admin', 'admin'];

  const db = require('./client');
  try {
    await db.query(sql, params);
    console.log('✅ Admin user created successfully!');
    console.log('   Username: admin');
    console.log('   Password: admin123');
    console.log('   Role: admin');
  } catch (err) {
    console.error('❌ Failed:', err.message);
  }
}

seedAdmin().catch(console.error);
