require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const pool = require('./config/db');

const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const applicationRoutes = require('./routes/applications');
const paymentRoutes = require('./routes/payments');
const reviewRoutes = require('./routes/reviews');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check (verifies live MySQL connection)
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    return res.status(500).json({ status: 'error', database: 'disconnected', detail: err.message });
  }
});

// REST API routes
app.use('/api/auth', authRoutes);
app.use('/api', taskRoutes);
app.use('/api', applicationRoutes);
app.use('/api', paymentRoutes);
app.use('/api', reviewRoutes);

// Serve existing CampusGigs UI from /public
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));
app.get('*', (_req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  if (err.code === 'ECONNREFUSED') {
    return res.status(503).json({
      error: 'Cannot connect to MySQL server. Make sure MySQL80 is running and .env credentials are correct.'
    });
  }
  return res.status(500).json({ error: err.message || 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`CampusGigs server running at http://localhost:${PORT}`);
});
