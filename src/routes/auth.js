const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();
const VALID_ROLES = ['poster', 'tasker', 'both'];

async function getUserWithStats(userId) {
  const [rows] = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.role_enum,
       u.is_admin,
       u.created_at,
       (SELECT COUNT(*) FROM tasks t WHERE t.poster_id = u.id) AS tasks_posted,
       (SELECT COUNT(*) FROM applications a WHERE a.tasker_id = u.id) AS applications_sent,
       (SELECT ROUND(AVG(r.rating), 2) FROM reviews r WHERE r.reviewee_id = u.id) AS avg_rating,
       (SELECT COUNT(*) FROM reviews r WHERE r.reviewee_id = u.id) AS review_count
     FROM users u
     WHERE u.id = ?`,
    [userId]
  );
  return rows[0] || null;
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role_enum = VALID_ROLES.includes(req.body.role_enum) ? req.body.role_enum : 'both';

    if (name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role_enum) VALUES (?, ?, ?, ?)',
      [name, email, password_hash, role_enum]
    );

    const user = await getUserWithStats(result.insertId);
    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const [rows] = await pool.query(
      'SELECT id, name, email, password_hash, role_enum, is_admin FROM users WHERE email = ?',
      [email]
    );
    const account = rows[0];
    if (!account) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const match = await bcrypt.compare(password, account.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const user = await getUserWithStats(account.id);
    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await getUserWithStats(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/auth/role — allow users to switch between poster/tasker/both
router.patch('/role', requireAuth, async (req, res, next) => {
  try {
    const role_enum = req.body.role_enum;
    if (!VALID_ROLES.includes(role_enum)) {
      return res.status(400).json({ error: 'Invalid role. Choose poster, tasker, or both.' });
    }
    await pool.query('UPDATE users SET role_enum = ? WHERE id = ?', [role_enum, req.user.id]);
    const user = await getUserWithStats(req.user.id);
    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
