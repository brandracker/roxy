// server/db/migrate.js — Run schema against Cloudflare D1
require('dotenv').config();
const fs = require('fs');
const path = require('path');
// Use node-fetch v2 (CommonJS compatible)
const fetch = (...args) => import('node-fetch').then(({default: f}) => f(...args));

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN  = process.env.CLOUDFLARE_API_TOKEN;
const DB_ID      = process.env.CLOUDFLARE_DATABASE_ID;

const BASE_URL = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DB_ID}`;

async function runMigration() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const fullSQL = fs.readFileSync(schemaPath, 'utf8');

  // Split on semicolons, filter empty lines
  const statements = fullSQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--'));

  console.log(`\n🚀 Running migration: ${statements.length} statements\n`);

  for (let i = 0; i < statements.length; i++) {
    const sql = statements[i] + ';';
    try {
      const res = await fetch(`${BASE_URL}/query`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sql }),
      });
      const data = await res.json();
      if (!data.success) {
        const err = data.errors?.map(e => e.message).join(', ');
        console.error(`  ❌ [${i + 1}] FAILED: ${err}`);
        console.error(`     SQL: ${sql.substring(0, 80)}...`);
      } else {
        console.log(`  ✅ [${i + 1}] OK`);
      }
    } catch (e) {
      console.error(`  ❌ [${i + 1}] ERROR: ${e.message}`);
    }
  }

  console.log('\n✅ Migration complete!\n');
}

runMigration().catch(console.error);
