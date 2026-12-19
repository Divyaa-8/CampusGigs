const express = require('express');
const pool = require('../config/db');
const { requireAuth, canTask } = require('../middleware/auth');

const router = express.Router();

// GET /api/applications/mine — applications submitted by the logged-in user
router.get('/applications/mine', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         a.id, a.task_id, a.tasker_id, a.bid_amount, a.message, a.status, a.created_at,
         t.title AS task_title, t.category AS task_category, t.budget AS task_budget,
         t.status AS task_status, t.deadline AS task_deadline,
         u.name AS poster_name,
         p.status AS payment_status, p.amount AS payment_amount
       FROM applications a
       JOIN tasks t ON t.id = a.task_id
       JOIN users u ON u.id = t.poster_id
       LEFT JOIN payments p ON p.task_id = t.id
       WHERE a.tasker_id = ?
       ORDER BY a.created_at DESC`,
      [req.user.id]
    );
    return res.json({ applications: rows });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tasks/:id/applications — submit a bid (tasker or both role)
router.post('/tasks/:id/applications', requireAuth, async (req, res, next) => {
  try {
    if (!canTask(req.user)) {
      return res.status(403).json({
        error: 'Your account role is "poster". Switch role to "tasker" or "both" in Profile to apply.'
      });
    }

    const taskId = Number(req.params.id);
    const bid_amount = Number(req.body.bid_amount);
    const message = String(req.body.message || '').trim();

    if (!Number.isFinite(bid_amount) || bid_amount <= 0) {
      return res.status(400).json({ error: 'Bid amount must be greater than 0.' });
    }
    if (message.length < 10) {
      return res.status(400).json({ error: 'Please include a short message (at least 10 characters).' });
    }

    const [taskRows] = await pool.query('SELECT id, poster_id, status FROM tasks WHERE id = ?', [taskId]);
    const task = taskRows[0];
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    if (task.poster_id === req.user.id) {
      return res.status(400).json({ error: 'You cannot bid on your own task.' });
    }
    if (task.status !== 'open') {
      return res.status(400).json({ error: 'This task is no longer accepting applications.' });
    }

    const [result] = await pool.query(
      `INSERT INTO applications (task_id, tasker_id, bid_amount, message, status)
       VALUES (?, ?, ?, ?, 'pending')`,
      [taskId, req.user.id, bid_amount, message]
    );

    const [created] = await pool.query(
      `SELECT a.*, u.name AS tasker_name
       FROM applications a JOIN users u ON u.id = a.tasker_id
       WHERE a.id = ?`,
      [result.insertId]
    );
    return res.status(201).json({ application: created[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You have already applied to this task.' });
    }
    return next(err);
  }
});

// POST /api/tasks/:id/applications/:appId/accept
// Transactionally: accept chosen bid, reject other bids, set task='assigned', create pending payment
router.post('/tasks/:id/applications/:appId/accept', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const taskId = Number(req.params.id);
    const appId = Number(req.params.appId);
    await conn.beginTransaction();

    const [taskRows] = await conn.query(
      'SELECT id, poster_id, status FROM tasks WHERE id = ? FOR UPDATE',
      [taskId]
    );
    const task = taskRows[0];
    if (!task) {
      await conn.rollback();
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (task.poster_id !== req.user.id && !req.user.is_admin) {
      await conn.rollback();
      return res.status(403).json({ error: 'Only the task poster or an admin can accept a bid.' });
    }
    if (task.status !== 'open') {
      await conn.rollback();
      return res.status(400).json({ error: 'Only open tasks can be assigned.' });
    }

    const [appRows] = await conn.query(
      'SELECT id, bid_amount FROM applications WHERE id = ? AND task_id = ? FOR UPDATE',
      [appId, taskId]
    );
    const chosen = appRows[0];
    if (!chosen) {
      await conn.rollback();
      return res.status(404).json({ error: 'Application not found for this task.' });
    }

    await conn.query(
      "UPDATE applications SET status = CASE WHEN id = ? THEN 'accepted' ELSE 'rejected' END WHERE task_id = ?",
      [appId, taskId]
    );
    await conn.query("UPDATE tasks SET status = 'assigned' WHERE id = ?", [taskId]);
    await conn.query(
      `INSERT INTO payments (task_id, amount, status)
       VALUES (?, ?, 'pending')
       ON DUPLICATE KEY UPDATE amount = VALUES(amount), status = 'pending', \`timestamp\` = CURRENT_TIMESTAMP`,
      [taskId, chosen.bid_amount]
    );

    await conn.commit();
    return res.json({ message: 'Applicant accepted, task assigned, and escrow payment created.' });
  } catch (err) {
    await conn.rollback();
    return next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
