// server/db/client.js — Cloudflare D1 REST API client
require('dotenv').config();

function getBaseUrl() {
  return `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/d1/database/${process.env.CLOUDFLARE_DATABASE_ID}`;
}

function getHeaders() {
  return {
    'Authorization': `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
    'Content-Type': 'application/json',
  };
}

async function fetchWithTimeout(url, options, timeoutMs = 15000, maxRetries = 2) {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise(r => setTimeout(r, 600 * attempt));
      }
    }
  }
  throw lastError;
}

/**
 * Execute a parameterized SQL query against Cloudflare D1
 * @param {string} sql    SQL query with ? placeholders
 * @param {Array}  params Bound parameter values
 */
async function query(sql, params = []) {
  const res = await fetchWithTimeout(`${getBaseUrl()}/query`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ sql, params }),
  });

  const data = await res.json();

  if (!data.success) {
    const errMsg = data.errors?.map(e => e.message).join(', ') || 'D1 query failed';
    throw new Error(`D1 Error: ${errMsg}`);
  }

  return data.result?.[0] ?? { results: [], meta: {} };
}

/**
 * Execute raw SQL without parameters
 */
async function exec(sql) {
  const res = await fetchWithTimeout(`${getBaseUrl()}/raw`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({ sql }),
  });

  const data = await res.json();

  if (!data.success) {
    const errMsg = data.errors?.map(e => e.message).join(', ') || 'D1 exec failed';
    throw new Error(`D1 Error: ${errMsg}`);
  }

  return data;
}

module.exports = { query, exec };
