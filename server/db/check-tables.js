// check-tables.js — verify which tables exist in D1
require('dotenv').config();
const fetch = (...args) => import('node-fetch').then(({default: f}) => f(...args));

async function checkTables() {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/d1/database/${process.env.CLOUDFLARE_DATABASE_ID}/query`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ sql: "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name", params: [] })
    }
  );
  const data = await res.json();
  if (data.success) {
    console.log('✅ Tables in D1:');
    data.result[0].results.forEach(t => console.log('  -', t.name));
  } else {
    console.error('❌ Error:', JSON.stringify(data.errors));
  }
}
checkTables().catch(console.error);
