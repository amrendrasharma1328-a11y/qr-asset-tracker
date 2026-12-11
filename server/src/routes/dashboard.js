import { Router } from 'express';
import { query } from '../db.js';
import { authenticate, assetScope } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

async function stats(scope) {
  const { rows } = await query(
    `SELECT count(*)::int total,
       count(*) FILTER (WHERE status='in_use')::int in_use,
       count(*) FILTER (WHERE status='in_store')::int in_store,
       count(*) FILTER (WHERE status='under_repair')::int under_repair,
       count(*) FILTER (WHERE status='disposed')::int disposed,
       COALESCE(sum(cost) FILTER (WHERE status<>'disposed'),0)::float book_value
     FROM assets a WHERE ${scope.sql}`, scope.params);
  return rows[0];
}

// Activity visible to a user: admin all, head own department, staff only on their allotted assets
function activityScope(user) {
  if (user.role === 'admin') return { sql: 'TRUE', params: [] };
  if (user.role === 'department_head') return { sql: 'l.department_id = $1', params: [user.department_id] };
  return { sql: 'l.asset_id IN (SELECT asset_id FROM asset_allotments WHERE user_id=$1 AND returned_at IS NULL)', params: [user.id] };
}
export async function recentActivity(user, limit = 8) {
  const sc = activityScope(user);
  const { rows } = await query(
    `SELECT l.id,l.action,l.details,l.created_at,a.asset_code,a.name AS asset_name,u.name AS actor
     FROM activity_log l LEFT JOIN assets a ON a.id=l.asset_id LEFT JOIN users u ON u.id=l.user_id
     WHERE ${sc.sql} ORDER BY l.created_at DESC LIMIT ${Number(limit)}`, sc.params);
  return rows;
}

router.get('/', async (req, res, next) => {
  try {
    const u = req.user;
    const scope = assetScope(u, 1);
    const out = { role: u.role, stats: await stats(scope), activity: await recentActivity(u) };

    if (u.role === 'admin') {
      out.byDepartment = (await query(
        `SELECT d.id,d.code,d.name,count(a.id)::int total,
           count(a.id) FILTER (WHERE a.status='in_use')::int in_use
         FROM departments d LEFT JOIN assets a ON a.department_id=d.id GROUP BY d.id ORDER BY total DESC`)).rows;
    }
    if (u.role !== 'staff') {
      const tScope = u.role === 'admin' ? { sql: 'TRUE', params: [] } : { sql: '(t.from_department_id=$1 OR t.to_department_id=$1)', params: [u.department_id] };
      out.transfers = (await query(
        `SELECT t.id,t.created_at,t.from_room,t.to_room,t.reason,a.asset_code,a.name AS asset_name,
                fd.code AS from_department,td.code AS to_department,u.name AS by
         FROM asset_transfers t JOIN assets a ON a.id=t.asset_id
         LEFT JOIN departments fd ON fd.id=t.from_department_id LEFT JOIN departments td ON td.id=t.to_department_id
         LEFT JOIN users u ON u.id=t.transferred_by
         WHERE ${tScope.sql} ORDER BY t.created_at DESC LIMIT 6`, tScope.params)).rows;
    }
    if (u.role === 'department_head') {
      out.byCategory = (await query(
        `SELECT category,count(*)::int total FROM assets a WHERE ${scope.sql} GROUP BY category ORDER BY total DESC LIMIT 6`, scope.params)).rows;
    }
    if (u.role === 'staff') {
      out.myAssets = (await query(
        `SELECT a.id,a.asset_code,a.name,a.category,a.room,a.status,al.allotted_at
         FROM asset_allotments al JOIN assets a ON a.id=al.asset_id
         WHERE al.user_id=$1 AND al.returned_at IS NULL ORDER BY al.allotted_at DESC`, [u.id])).rows;
    }
    res.json(out);
  } catch (e) { next(e); }
});

router.get('/notifications', async (req, res, next) => {
  try { res.json({ notifications: await recentActivity(req.user, 6) }); } catch (e) { next(e); }
});

export default router;
