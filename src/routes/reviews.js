const express = require('express');
const pool = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/tasks/:id/reviews — mutual review after task completion
router.post('/tasks/:id/reviews', requireAuth, async (req, res, next) => {
  try {
    const taskId = Number(req.params.id);
    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || '').trim() || null;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    const [rows] = await pool.query(
      `SELECT t.id, t.status, t.poster_id, a.tasker_id
       FROM tasks t
       LEFT JOIN applications a ON a.task_id = t.id AND a.status = 'accepted'
       WHERE t.id = ?`,
      [taskId]
    );
    const task = rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    if (task.status !== 'completed') {
      return res.status(400).json({ error: 'Reviews can only be submitted for completed tasks.' });
    }

    let revieweeId = null;
    if (req.user.id === task.poster_id) {
      revieweeId = task.tasker_id;
    } else if (req.user.id === task.tasker_id) {
      revieweeId = task.poster_id;
    } else {
      return res.status(403).json({ error: 'Only the task poster or accepted tasker can review this task.' });
    }

    if (!revieweeId) {
      return res.status(400).json({ error: 'No reviewee found for this task.' });
    }

    await pool.query(
      `INSERT INTO reviews (task_id, reviewer_id, reviewee_id, rating, comment)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), created_at = CURRENT_TIMESTAMP`,
      [taskId, req.user.id, revieweeId, rating, comment]
    );

    const [reviewRows] = await pool.query(
      `SELECT r.*, u1.name AS reviewer_name, u2.name AS reviewee_name
       FROM reviews r
       JOIN users u1 ON u1.id = r.reviewer_id
       JOIN users u2 ON u2.id = r.reviewee_id
       WHERE r.task_id = ? AND r.reviewer_id = ? AND r.reviewee_id = ?`,
      [taskId, req.user.id, revieweeId]
    );
    return res.status(201).json({ review: reviewRows[0] });
  } catch (err) {
    return next(err);
  }
});

// GET /api/users/:id/reviews — public reviews received by a user
router.get('/users/:id/reviews', async (req, res, next) => {
  try {
    const userId = Number(req.params.id);
    const [reviews] = await pool.query(
      `SELECT
         r.id, r.task_id, r.rating, r.comment, r.created_at,
         u.name AS reviewer_name,
         t.title AS task_title
       FROM reviews r
       JOIN users u ON u.id = r.reviewer_id
       JOIN tasks t ON t.id = r.task_id
       WHERE r.reviewee_id = ?
       ORDER BY r.created_at DESC`,
      [userId]
    );
    return res.json({ reviews });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
