// server/index.js — Roxy Snooker Club — Express Server Entry
require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const authRoutes     = require('./routes/auth');
const tableRoutes    = require('./routes/tables');
const canteenRoutes  = require('./routes/canteen');
const creditRoutes   = require('./routes/credit');
const expenseRoutes  = require('./routes/expenses');
const reportRoutes   = require('./routes/reports');
const sessionRoutes  = require('./routes/sessions');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ─────────────────────────────────────────────
app.use(cors());
// Allow up to 15MB for online transfer receipt screenshot uploads
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Static frontend (disable caching for live updates)
app.use(express.static(path.join(__dirname, '..', 'public'), {
  etag: false,
  maxAge: 0,
  setHeaders: (res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
}));

// ── API Routes ─────────────────────────────────────────────
app.use('/api/auth',     authRoutes);
app.use('/api/tables',   tableRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/canteen',  canteenRoutes);
app.use('/api/credit',   creditRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/reports',  reportRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    club: 'Roxy Snooker Club',
    owner: 'Bilal Ahmad',
    status: 'online',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/d1-diag', async (req, res) => {
  try {
    const acc = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const tok = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
    const dbId = (process.env.CLOUDFLARE_DATABASE_ID || '').trim();
    const url = `https://api.cloudflare.com/client/v4/accounts/${acc}/d1/database/${dbId}/query`;
    
    const sql = req.query.sql || 'SELECT 1 as connected';
    const params = req.query.param ? [req.query.param] : [];
    
    const cfRes = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${tok}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ sql, params })
    });
    
    const cfText = await cfRes.text();
    res.json({
      success: cfRes.ok,
      status: cfRes.status,
      acc,
      dbId,
      tok_prefix: tok.substring(0, 10),
      cfResponse: cfText
    });
  } catch(err) {
    res.json({ success: false, error: err.message });
  }
});

// SPA fallback for all frontend views
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ── Start Server ───────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🎱 ==========================================`);
  console.log(`   Roxy Snooker Club — Management System`);
  console.log(`   Owner: Bilal Ahmad`);
  console.log(`   Server running on: http://localhost:${PORT}`);
  console.log(`🎱 ==========================================\n`);
});

module.exports = app;
