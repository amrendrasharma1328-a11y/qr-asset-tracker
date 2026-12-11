import fs from 'node:fs';
import { pool } from './db.js';

try {
  const sql = fs.readFileSync(new URL('./migration.sql', import.meta.url), 'utf8');
  await pool.query(sql);
  console.log('Database migration completed.');
} catch (error) {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
