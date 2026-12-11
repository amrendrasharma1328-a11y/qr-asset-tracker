import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate, assetScope } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const csv = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

router.get('/summary', async (req, res, next) => {
  try {
    const scope = assetScope(req.user, 1);
    const [totals, departments, statuses, categories, repairs] = await Promise.all([
      query(
        `SELECT count(*)::int total,COALESCE(sum(cost),0)::float total_cost,
                COALESCE(sum(cost) FILTER (WHERE status <> 'disposed'),0)::float active_cost
         FROM assets a WHERE ${scope.sql}`,
        scope.params,
      ),
      query(
        `SELECT d.id,d.code,d.name,count(a.id)::int total,
                COALESCE(sum(a.cost),0)::float total_cost
         FROM departments d LEFT JOIN assets a ON a.department_id=d.id AND ${scope.sql}
         WHERE ${req.user.role === 'admin' ? 'TRUE' : 'd.id=$1'}
         GROUP BY d.id ORDER BY d.name`,
        req.user.role === 'admin' ? [] : [req.user.department_id],
      ),
      query(
        `SELECT status,count(*)::int total FROM assets a WHERE ${scope.sql} GROUP BY status ORDER BY status`,
        scope.params,
      ),
      query(
        `SELECT category,count(*)::int total,COALESCE(sum(cost),0)::float total_cost
         FROM assets a WHERE ${scope.sql} GROUP BY category ORDER BY total DESC`,
        scope.params,
      ),
      query(
        `SELECT a.id,a.asset_code,a.name,a.category,a.room,a.cost,d.name AS department_name
         FROM assets a JOIN departments d ON d.id=a.department_id
         WHERE a.status='under_repair' AND ${scope.sql} ORDER BY a.updated_at DESC`,
        scope.params,
      ),
    ]);
    res.json({
      totals: totals.rows[0],
      departments: departments.rows,
      statuses: statuses.rows,
      categories: categories.rows,
      repairs: repairs.rows,
    });
  } catch (e) { next(e); }
});

router.get('/export.csv', async (req, res, next) => {
  try {
    const parsed = z.object({
      status: z.enum(['in_use', 'in_store', 'under_repair', 'disposed']).optional(),
      department_id: z.coerce.number().int().positive().optional(),
    }).safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const scope = assetScope(req.user, 1);
    const params = [...scope.params];
    const where = [scope.sql];
    if (parsed.data.status) {
      params.push(parsed.data.status);
      where.push(`a.status=$${params.length}`);
    }
    if (parsed.data.department_id && req.user.role === 'admin') {
      params.push(parsed.data.department_id);
      where.push(`a.department_id=$${params.length}`);
    }
    const { rows } = await query(
      `SELECT a.asset_code,a.name,a.category,a.purchase_date,a.cost,a.room,a.status,
              d.code AS department_code,u.name AS allotted_to
       FROM assets a JOIN departments d ON d.id=a.department_id
       LEFT JOIN asset_allotments al ON al.asset_id=a.id AND al.returned_at IS NULL
       LEFT JOIN users u ON u.id=al.user_id
       WHERE ${where.join(' AND ')} ORDER BY a.asset_code`,
      params,
    );
    const header = ['Asset code', 'Name', 'Category', 'Purchase date', 'Cost', 'Department', 'Room', 'Status', 'Allotted to'];
    const lines = [header.map(csv).join(','), ...rows.map((r) => [
      r.asset_code, r.name, r.category, r.purchase_date, r.cost, r.department_code, r.room, r.status, r.allotted_to,
    ].map(csv).join(','))];
    res.type('text/csv').set('Content-Disposition', 'attachment; filename="asset-report.csv"').send(lines.join('\r\n'));
  } catch (e) { next(e); }
});

export default router;
