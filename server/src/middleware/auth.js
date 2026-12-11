import jwt from 'jsonwebtoken';
import { query } from '../db.js';

export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    // Re-read the user so role/department changes and deactivation take effect immediately
    const { rows } = await query(
      `SELECT u.id,u.name,u.email,u.role,u.department_id,d.name AS department_name,d.code AS department_code
       FROM users u LEFT JOIN departments d ON d.id=u.department_id WHERE u.id=$1 AND u.is_active`, [payload.sub]);
    if (!rows[0]) return res.status(401).json({ error: 'Account not found or disabled' });
    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'You do not have permission for this action' });

// Builds a SQL WHERE fragment limiting assets to what the user may see.
// `a` = assets alias. Returns { sql, params } with params starting at $startAt.
export function assetScope(user, startAt = 1) {
  if (user.role === 'admin') return { sql: 'TRUE', params: [] };
  if (user.role === 'department_head') return { sql: `a.department_id = $${startAt}`, params: [user.department_id] };
  return { sql: `a.id IN (SELECT asset_id FROM asset_allotments WHERE user_id = $${startAt} AND returned_at IS NULL)`, params: [user.id] };
}
