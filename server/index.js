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
const settingsRoutes = require('./routes/settings');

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
app.use('/api/settings', settingsRoutes);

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
