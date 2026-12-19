const mysql = require('mysql2/promise');

const dbHost = process.env.DB_HOST || '127.0.0.1';
const isLocalHost = ['127.0.0.1', 'localhost', '::1'].includes(dbHost.toLowerCase());
const useSsl = process.env.DB_SSL === 'true';
const allowPublicKeyRetrieval =
  process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true' || (isLocalHost && !useSsl);

const pool = mysql.createPool({
  host: dbHost,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'campusgigs',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  allowPublicKeyRetrieval,
  ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {})
});

module.exports = pool;
