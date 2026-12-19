const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_only_campusgigs_secret_change_me';

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role_enum: user.role_enum,
      is_admin: Boolean(user.is_admin)
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }
}

function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) {
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch (_err) {
      req.user = null;
    }
  }
  next();
}

function canPost(user) {
  return user && (user.role_enum === 'poster' || user.role_enum === 'both');
}

function canTask(user) {
  return user && (user.role_enum === 'tasker' || user.role_enum === 'both');
}

module.exports = { signToken, requireAuth, optionalAuth, canPost, canTask };
