/**
 * Automated MySQL 8.0 schema + seed runner.
 * Usage: npm run db:setup
 * Reads .env for DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function run() {
  const dbHost = process.env.DB_HOST || '127.0.0.1';
  const isLocalHost = ['127.0.0.1', 'localhost', '::1'].includes(dbHost.toLowerCase());
  const useSsl = process.env.DB_SSL === 'true';
  const allowPublicKeyRetrieval =
    process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true' || (isLocalHost && !useSsl);

  const connection = await mysql.createConnection({
    host: dbHost,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    allowPublicKeyRetrieval,
    ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {})
  });

  try {
    console.log('1/2 Applying schema.sql ...');
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await connection.query(schemaSql);

    console.log('2/2 Seeding demo data with real bcrypt password hashes (password123) ...');
    const seedSql = fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8');
    await connection.query(seedSql);

    console.log('Done! Database "campusgigs" is ready.');
    console.log('Demo login examples (password: password123):');
    console.log('  - meera@campus.edu  (poster)');
    console.log('  - sana@campus.edu   (tasker)');
    console.log('  - rahul@campus.edu  (both)');
    console.log('  - admin@campus.edu  (both + admin)');
  } finally {
    await connection.end();
  }
}

run().catch(err => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});
