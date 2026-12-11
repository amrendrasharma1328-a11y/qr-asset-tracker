import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate, assetScope } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(['in_use', 'in_store', 'under_repair', 'disposed']).optional(),
  department_id: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

router.get('/', async (req, res, next) => {
  try {
    const p = listSchema.safeParse(req.query);
    if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
    const { q, status, department_id, limit } = p.data;
    const scope = assetScope(req.user, 1);
    const params = [...scope.params];
    const where = [scope.sql];
    if (q) { params.push(`%${q}%`); where.push(`(a.asset_code ILIKE $${params.length} OR a.name ILIKE $${params.length} OR a.category ILIKE $${params.length} OR a.room ILIKE $${params.length})`); }
    if (status) { params.push(status); where.push(`a.status = $${params.length}`); }
    // department filter only meaningful for admin; others are already scoped
    if (department_id && req.user.role === 'admin') { params.push(department_id); where.push(`a.department_id = $${params.length}`); }
    params.push(limit);
    const { rows } = await query(
      `SELECT a.id,a.asset_code,a.name,a.category,a.purchase_date,a.cost,a.room,a.status,a.updated_at,
              d.name AS department_name,d.code AS department_code,
              (SELECT u.name FROM asset_allotments al JOIN users u ON u.id=al.user_id WHERE al.asset_id=a.id AND al.returned_at IS NULL) AS allotted_to
       FROM assets a JOIN departments d ON d.id=a.department_id
       WHERE ${where.join(' AND ')} ORDER BY a.updated_at DESC LIMIT $${params.length}`, params);
    res.json({ assets: rows });
  } catch (e) { next(e); }
});

export default router;
