const express = require('express');
const pool = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/payments/mine — payments where user is poster or accepted tasker (all for admin)
router.get('/payments/mine', requireAuth, async (req, res, next) => {
  try {
    const isAdmin = Boolean(req.user.is_admin);
    const [rows] = await pool.query(
      `SELECT
         p.id, p.task_id, p.amount, p.status, p.\`timestamp\`,
         t.title AS task_title, t.status AS task_status,
         poster.name AS poster_name,
         tasker.name AS tasker_name,
         CASE
           WHEN t.poster_id = ? THEN 'outgoing'
           ELSE 'incoming'
         END AS direction
       FROM payments p
       JOIN tasks t ON t.id = p.task_id
       JOIN users poster ON poster.id = t.poster_id
       LEFT JOIN applications a ON a.task_id = t.id AND a.status = 'accepted'
       LEFT JOIN users tasker ON tasker.id = a.tasker_id
       ${isAdmin ? '' : 'WHERE t.poster_id = ? OR a.tasker_id = ?'}
       ORDER BY p.\`timestamp\` DESC`,
      isAdmin ? [req.user.id] : [req.user.id, req.user.id, req.user.id]
    );
    return res.json({ payments: rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/payments/task/:taskId
router.get('/payments/task/:taskId', requireAuth, async (req, res, next) => {
  try {
    const taskId = Number(req.params.taskId);
    const [rows] = await pool.query(
      `SELECT p.id, p.task_id, p.amount, p.status, p.\`timestamp\`,
              t.poster_id, a.tasker_id
       FROM payments p
       JOIN tasks t ON t.id = p.task_id
       LEFT JOIN applications a ON a.task_id = t.id AND a.status = 'accepted'
       WHERE p.task_id = ?`,
      [taskId]
    );
    const payment = rows[0];
    if (!payment) return res.status(404).json({ error: 'No payment record for this task.' });

    if (
      !req.user.is_admin &&
      payment.poster_id !== req.user.id &&
      payment.tasker_id !== req.user.id
    ) {
      return res.status(403).json({ error: 'Not authorized to view this payment.' });
    }
    return res.json({ payment });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
