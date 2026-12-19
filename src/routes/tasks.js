const express = require('express');
const pool = require('../config/db');
const { requireAuth, optionalAuth, canPost } = require('../middleware/auth');

const router = express.Router();
const VALID_CATEGORIES = ['design', 'writing', 'tech', 'errands', 'tutoring', 'events'];
const VALID_STATUSES = ['open', 'assigned', 'completed', 'cancelled'];

async function hydrateTasks(taskRows) {
  if (taskRows.length === 0) return [];
  const taskIds = taskRows.map(t => t.id);

  const [apps] = await pool.query(
    `SELECT
       a.id, a.task_id, a.tasker_id, a.bid_amount, a.message, a.status, a.created_at,
       u.name AS tasker_name,
       (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.reviewee_id = u.id) AS tasker_rating
     FROM applications a
     JOIN users u ON u.id = a.tasker_id
     WHERE a.task_id IN (?)
     ORDER BY a.created_at ASC`,
    [taskIds]
  );

  const [payments] = await pool.query(
    `SELECT id, task_id, amount, status, \`timestamp\`
     FROM payments
     WHERE task_id IN (?)`,
    [taskIds]
  );

  const [reviews] = await pool.query(
    `SELECT
       r.id, r.task_id, r.reviewer_id, r.reviewee_id, r.rating, r.comment, r.created_at,
       u1.name AS reviewer_name,
       u2.name AS reviewee_name
     FROM reviews r
     JOIN users u1 ON u1.id = r.reviewer_id
     JOIN users u2 ON u2.id = r.reviewee_id
     WHERE r.task_id IN (?)
     ORDER BY r.created_at ASC`,
    [taskIds]
  );

  const appsByTask = new Map();
  for (const a of apps) {
    if (!appsByTask.has(a.task_id)) appsByTask.set(a.task_id, []);
    appsByTask.get(a.task_id).push(a);
  }
  const paymentByTask = new Map(payments.map(p => [p.task_id, p]));
  const reviewsByTask = new Map();
  for (const r of reviews) {
    if (!reviewsByTask.has(r.task_id)) reviewsByTask.set(r.task_id, []);
    reviewsByTask.get(r.task_id).push(r);
  }

  return taskRows.map(t => ({
    ...t,
    deadline: t.deadline instanceof Date ? t.deadline.toISOString().slice(0, 10) : String(t.deadline).slice(0, 10),
    applicants: appsByTask.get(t.id) || [],
    payment: paymentByTask.get(t.id) || null,
    reviews: reviewsByTask.get(t.id) || []
  }));
}

// GET /api/stats — home page counters
router.get('/stats', async (_req, res, next) => {
  try {
    const [[row]] = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM tasks) AS total_tasks,
        (SELECT COUNT(*) FROM tasks WHERE status = 'open') AS open_tasks,
        (SELECT COUNT(*) FROM tasks WHERE status = 'completed') AS completed_tasks,
        (SELECT COUNT(*) FROM applications) AS total_applications
    `);
    return res.json(row);
  } catch (err) {
    return next(err);
  }
});

// GET /api/tasks — filtered browse list
router.get('/tasks', optionalAuth, async (req, res, next) => {
  try {
    const { q, category, status, minBudget, maxBudget, sort, mine } = req.query;
    const where = [];
    const params = [];

    if (q && String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      where.push('(t.title LIKE ? OR t.description LIKE ?)');
      params.push(like, like);
    }
    if (category && VALID_CATEGORIES.includes(category)) {
      where.push('t.category = ?');
      params.push(category);
    }
    if (status && VALID_STATUSES.includes(status)) {
      where.push('t.status = ?');
      params.push(status);
    }
    if (minBudget !== undefined && minBudget !== '') {
      where.push('t.budget >= ?');
      params.push(Number(minBudget));
    }
    if (maxBudget !== undefined && maxBudget !== '') {
      where.push('t.budget <= ?');
      params.push(Number(maxBudget));
    }
    if (mine === '1') {
      if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
      where.push('t.poster_id = ?');
      params.push(req.user.id);
    }

    let orderBy = 't.created_at DESC';
    if (sort === 'deadline') orderBy = 't.deadline ASC';
    else if (sort === 'budget-high') orderBy = 't.budget DESC';
    else if (sort === 'budget-low') orderBy = 't.budget ASC';

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT
         t.id, t.poster_id, t.title, t.description, t.category,
         t.budget, t.deadline, t.status, t.created_at, t.updated_at,
         u.name AS poster_name
       FROM tasks t
       JOIN users u ON u.id = t.poster_id
       ${whereSql}
       ORDER BY ${orderBy}`,
      params
    );

    const tasks = await hydrateTasks(rows);
    return res.json({ tasks });
  } catch (err) {
    return next(err);
  }
});

// GET /api/tasks/:id — single task detail
router.get('/tasks/:id', async (req, res, next) => {
  try {
    const taskId = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT
         t.id, t.poster_id, t.title, t.description, t.category,
         t.budget, t.deadline, t.status, t.created_at, t.updated_at,
         u.name AS poster_name
       FROM tasks t
       JOIN users u ON u.id = t.poster_id
       WHERE t.id = ?`,
      [taskId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    const [task] = await hydrateTasks(rows);
    return res.json({ task });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tasks — create a task (poster or both role)
router.post('/tasks', requireAuth, async (req, res, next) => {
  try {
    if (!canPost(req.user)) {
      return res.status(403).json({
        error: 'Your account role is "tasker". Switch role to "poster" or "both" in Profile to post tasks.'
      });
    }

    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const category = String(req.body.category || '');
    const budget = Number(req.body.budget);
    const deadline = String(req.body.deadline || '');

    if (title.length < 5) return res.status(400).json({ error: 'Title must be at least 5 characters.' });
    if (description.length < 15) return res.status(400).json({ error: 'Description must be at least 15 characters.' });
    if (!VALID_CATEGORIES.includes(category)) return res.status(400).json({ error: 'Invalid category.' });
    if (!Number.isFinite(budget) || budget <= 0) return res.status(400).json({ error: 'Budget must be greater than 0.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return res.status(400).json({ error: 'Deadline must be a valid YYYY-MM-DD date.' });

    const today = new Date().toISOString().slice(0, 10);
    if (deadline < today) return res.status(400).json({ error: 'Deadline cannot be in the past.' });

    const [result] = await pool.query(
      `INSERT INTO tasks (poster_id, title, description, category, budget, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, 'open')`,
      [req.user.id, title, description, category, budget, deadline]
    );

    const [rows] = await pool.query(
      `SELECT t.*, u.name AS poster_name
       FROM tasks t JOIN users u ON u.id = t.poster_id
       WHERE t.id = ?`,
      [result.insertId]
    );
    const [task] = await hydrateTasks(rows);
    return res.status(201).json({ task });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/tasks/:id/cancel — poster or admin cancels an open task
router.patch('/tasks/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const taskId = Number(req.params.id);
    const [rows] = await pool.query('SELECT id, poster_id, status FROM tasks WHERE id = ?', [taskId]);
    const task = rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    if (task.poster_id !== req.user.id && !req.user.is_admin) {
      return res.status(403).json({ error: 'Only the task poster or an admin can cancel this task.' });
    }
    if (task.status !== 'open') {
      return res.status(400).json({ error: 'Only open tasks can be cancelled.' });
    }

    await pool.query("UPDATE tasks SET status = 'cancelled' WHERE id = ?", [taskId]);
    await pool.query("UPDATE applications SET status = 'rejected' WHERE task_id = ? AND status = 'pending'", [taskId]);

    const [updatedRows] = await pool.query(
      `SELECT t.*, u.name AS poster_name FROM tasks t JOIN users u ON u.id = t.poster_id WHERE t.id = ?`,
      [taskId]
    );
    const [updated] = await hydrateTasks(updatedRows);
    return res.json({ task: updated });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/tasks/:id/complete — transactionally marks task completed & releases escrow payment
router.patch('/tasks/:id/complete', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const taskId = Number(req.params.id);
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT id, poster_id, status FROM tasks WHERE id = ? FOR UPDATE',
      [taskId]
    );
    const task = rows[0];
    if (!task) {
      await conn.rollback();
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (task.poster_id !== req.user.id && !req.user.is_admin) {
      await conn.rollback();
      return res.status(403).json({ error: 'Only the task poster or an admin can mark this task completed.' });
    }
    if (task.status !== 'assigned') {
      await conn.rollback();
      return res.status(400).json({ error: 'Only assigned tasks can be marked completed.' });
    }

    await conn.query("UPDATE tasks SET status = 'completed' WHERE id = ?", [taskId]);
    await conn.query(
      "UPDATE payments SET status = 'released', `timestamp` = CURRENT_TIMESTAMP WHERE task_id = ?",
      [taskId]
    );

    await conn.commit();

    const [updatedRows] = await pool.query(
      `SELECT t.*, u.name AS poster_name FROM tasks t JOIN users u ON u.id = t.poster_id WHERE t.id = ?`,
      [taskId]
    );
    const [updated] = await hydrateTasks(updatedRows);
    return res.json({ task: updated });
  } catch (err) {
    await conn.rollback();
    return next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
