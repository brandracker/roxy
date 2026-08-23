// test-query.js — test exact D1 query the server uses
require('dotenv').config();
const db = require('./client');

async function test() {
  try {
    console.log('Testing login query...');
    const r = await db.query(
      'SELECT * FROM users WHERE username = ? AND is_active = 1',
      ['admin']
    );
    console.log('✅ Result:', JSON.stringify(r.results));
  } catch (e) {
    console.error('❌ Error:', e.message);
  }
}
test();
