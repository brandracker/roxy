// server/routes/auth.js — Authentication and User Management for Roxy Snooker Club
const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const db      = require('../db/client');
const { authenticate, requireAdmin } = require('../middleware/auth');
require('dotenv').config();

const router = express.Router();

// Determine current shift based on current Pakistan time (UTC+5)
function getCurrentShift() {
  const now = new Date();
  // Convert to UTC+5
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const pkTime = new Date(utc + (3600000 * 5));
  const hour = pkTime.getHours(); // 0 to 23

  // Day shift: 8:00 AM (8) to 7:59 PM (19)
  // Night shift: 8:00 PM (20) to 3:59 AM (3)
  if (hour >= 8 && hour < 20) {
    return 'day';
  } else {
    return 'night';
  }
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password required' });
    }

    const result = await db.query(
      'SELECT * FROM users WHERE username = ? AND is_active = 1',
      [username]
    );
    const user = result.results?.[0];

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid username or password' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid username or password' });
    }

    const currentShift = getCurrentShift();

    const tokenPayload = {
      id: user.id,
      username: user.username,
      role: user.role,
      full_name: user.full_name,
      assigned_shift: user.shift || 'day',
      current_shift: currentShift
    };

    const jwtSecret = process.env.JWT_SECRET || 'roxy_snooker_club_jwt_secret_2026_safe_key';
    const token = jwt.sign(tokenPayload, jwtSecret, { expiresIn: '24h' });

    // Log in audit_log
    await db.query(
      'INSERT INTO audit_log (user_id, action, details) VALUES (?, ?, ?)',
      [user.id, 'LOGIN', `${user.full_name} logged in (${currentShift} shift)`]
    );

    // Prepare user object to return
    const userResponse = {
      id: user.id,
      username: user.username,
      role: user.role,
      full_name: user.full_name,
      assigned_shift: user.shift,
      current_shift: currentShift
    };

    // Only include salary if admin
    if (user.role === 'admin') {
      userResponse.monthly_salary = user.monthly_salary;
    }

    res.json({
      success: true,
      token,
      user: userResponse
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: err.message || 'Server error' });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const result = await db.query('SELECT id, username, full_name, role, shift, monthly_salary, is_active FROM users WHERE id = ?', [req.user.id]);
    const user = result.results?.[0];
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const currentShift = getCurrentShift();
    const userResponse = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      assigned_shift: user.shift,
      current_shift: currentShift
    };

    if (req.user.role === 'admin') {
      userResponse.monthly_salary = user.monthly_salary;
    }

    res.json({ success: true, user: userResponse });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/auth/users — Admin Only
router.get('/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, username, full_name, role, shift, monthly_salary, is_active, created_at FROM users ORDER BY id ASC'
    );
    res.json({ success: true, data: result.results });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/users — Admin Only
router.post('/users', authenticate, requireAdmin, async (req, res) => {
  try {
    const { username, password, full_name, role = 'staff', shift = 'day', monthly_salary = 0 } = req.body;
    if (!username || !password || !full_name) {
      return res.status(400).json({ success: false, message: 'All required fields must be provided' });
    }

    const hashed = await bcrypt.hash(password, 10);
    await db.query(
      'INSERT INTO users (username, password, full_name, role, shift, monthly_salary) VALUES (?, ?, ?, ?, ?, ?)',
      [username, hashed, full_name, role, shift, monthly_salary]
    );

    res.json({ success: true, message: 'User created successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/auth/users/:id — Admin Only
router.put('/users/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const { full_name, role, shift, monthly_salary, is_active, password } = req.body;
    const updates = [];
    const params = [];

    if (full_name !== undefined) { updates.push('full_name = ?'); params.push(full_name); }
    if (role !== undefined) { updates.push('role = ?'); params.push(role); }
    if (shift !== undefined) { updates.push('shift = ?'); params.push(shift); }
    if (monthly_salary !== undefined) { updates.push('monthly_salary = ?'); params.push(monthly_salary); }
    if (is_active !== undefined) { updates.push('is_active = ?'); params.push(is_active); }
    if (password) {
      const hashed = await bcrypt.hash(password, 10);
      updates.push('password = ?');
      params.push(hashed);
    }

    updates.push('updated_at = datetime(\'now\')');
    params.push(req.params.id);

    await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
    res.json({ success: true, message: 'User updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
