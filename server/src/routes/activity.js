import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

function scopeFor(user, startAt = 1) {
  if (user.role === 'admin') return { sql: 'TRUE', params: [] };
  if (user.role === 'department_head') return { sql: `l.department_id=$${startAt}`, params: [user.department_id] };
  return {
    sql: `l.asset_id IN (SELECT asset_id FROM asset_allotments WHERE user_id=$${startAt} AND returned_at IS NULL)`,
    params: [user.id],
  };
}

router.get('/', async (req, res, next) => {
  try {
    const parsed = z.object({
      action: z.enum(['created', 'updated', 'allotted', 'transferred', 'status_changed']).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(25),
    }).safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const scope = scopeFor(req.user, 1);
    const params = [...scope.params];
    const where = [scope.sql];
    if (parsed.data.action) {
      params.push(parsed.data.action);
      where.push(`l.action=$${params.length}`);
    }
    const count = await query(`SELECT count(*)::int total FROM activity_log l WHERE ${where.join(' AND ')}`, params);
    params.push(parsed.data.limit, (parsed.data.page - 1) * parsed.data.limit);
    const { rows } = await query(
      `SELECT l.id,l.action,l.details,l.created_at,a.id AS asset_id,a.asset_code,a.name AS asset_name,
              u.name AS actor,d.name AS department_name
       FROM activity_log l LEFT JOIN assets a ON a.id=l.asset_id
       LEFT JOIN users u ON u.id=l.user_id LEFT JOIN departments d ON d.id=l.department_id
       WHERE ${where.join(' AND ')} ORDER BY l.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    res.json({
      activity: rows,
      pagination: {
        page: parsed.data.page,
        limit: parsed.data.limit,
        total: count.rows[0].total,
        pages: Math.ceil(count.rows[0].total / parsed.data.limit),
      },
    });
  } catch (e) { next(e); }
});

export default router;
