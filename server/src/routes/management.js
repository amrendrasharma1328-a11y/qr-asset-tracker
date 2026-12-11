import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const parse = (schema, value, res) => {
  const result = schema.safeParse(value);
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0].message });
    return null;
  }
  return result.data;
};

router.get('/departments', async (req, res, next) => {
  try {
    const params = req.user.role === 'admin' ? [] : [req.user.department_id];
    const { rows } = await query(
      `SELECT d.*,count(a.id)::int asset_count
       FROM departments d LEFT JOIN assets a ON a.department_id=d.id
       WHERE ${req.user.role === 'admin' ? 'TRUE' : 'd.id=$1'}
       GROUP BY d.id ORDER BY d.name`,
      params,
    );
    res.json({ departments: rows });
  } catch (e) { next(e); }
});


router.post('/departments', requireRole('admin'), async (req, res, next) => {
  const p = parse(z.object({
    code: z.string().trim().toUpperCase().min(2).max(10)
      .regex(/^[A-Z0-9]+$/, 'Code can only have letters and numbers'),
    name: z.string().trim().min(2).max(120),
  }), req.body, res);
  if (!p) return;

  const headEmail = `head.${p.code.toLowerCase()}@college.edu`;
  const headPassword = process.env.DEFAULT_HEAD_PASSWORD || 'Password@123';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const dept = await client.query(
      'INSERT INTO departments(code,name) VALUES($1,$2) RETURNING *',
      [p.code, p.name],
    );
    const hash = await bcrypt.hash(headPassword, 12);
    const head = await client.query(
      `INSERT INTO users(name,email,password_hash,role,department_id)
       VALUES($1,$2,$3,'department_head',$4)
       RETURNING id,name,email,role,department_id`,
      [`Head of ${p.name}`, headEmail, hash, dept.rows[0].id],
    );
    await client.query('COMMIT');
    res.status(201).json({ department: dept.rows[0], head: head.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => { });
    if (e.code === '23505') {
      return res.status(409).json({ error: 'Department code, name or head email already exists' });
    }
    next(e);
  } finally {
    client.release();
  }
});

router.patch('/departments/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const p = parse(z.object({
      code: z.string().trim().toUpperCase().min(2).max(10).optional(),
      name: z.string().trim().min(2).max(120).optional(),
    }), req.body, res);
    if (!p || !Object.keys(p).length) return res.status(400).json({ error: 'No changes supplied' });
    const fields = Object.keys(p);
    const values = Object.values(p);
    const { rows } = await query(
      `UPDATE departments SET ${fields.map((key, i) => `${key}=$${i + 1}`).join(',')} WHERE id=$${fields.length + 1} RETURNING *`,
      [...values, Number(req.params.id)],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Department not found' });
    res.json({ department: rows[0] });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Department code or name already exists' });
    next(e);
  }
});

router.delete('/departments/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const inUse = await query(
      `SELECT EXISTS(SELECT 1 FROM assets WHERE department_id=$1) OR EXISTS(SELECT 1 FROM users WHERE department_id=$1) AS used`,
      [id],
    );
    if (inUse.rows[0].used) return res.status(409).json({ error: 'Departments with assets or users cannot be deleted' });
    const deleted = await query('DELETE FROM departments WHERE id=$1 RETURNING id', [id]);
    if (!deleted.rows[0]) return res.status(404).json({ error: 'Department not found' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.get('/users', requireRole('admin', 'department_head'), async (req, res, next) => {
  try {
    const parsed = z.object({
      department_id: z.coerce.number().int().positive().optional(),
      role: z.enum(['admin', 'department_head', 'staff']).optional(),
    }).safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const params = [];
    const where = [];
    if (req.user.role === 'department_head') {
      params.push(req.user.department_id);
      where.push(`u.department_id=$${params.length}`);
    } else if (parsed.data.department_id) {
      params.push(parsed.data.department_id);
      where.push(`u.department_id=$${params.length}`);
    }
    if (parsed.data.role) {
      params.push(parsed.data.role);
      where.push(`u.role=$${params.length}`);
    }
    if (parsed.data.role === 'staff') {
      params.push(true);
      where.push(`u.is_active=$${params.length}`);
    }
    const { rows } = await query(
      `SELECT u.id,u.name,u.email,u.role,u.department_id,u.is_active,u.created_at,d.name AS department_name,d.code AS department_code
       FROM users u LEFT JOIN departments d ON d.id=u.department_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY u.name`,
      params,
    );
    res.json({ users: rows });
  } catch (e) { next(e); }
});

router.post('/users', requireRole('admin'), async (req, res, next) => {
  try {
    const p = parse(z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email().max(160).optional().or(z.literal('')),
      password: z.string().min(8).max(200).optional().or(z.literal('')),
      role: z.enum(['admin', 'department_head', 'staff']),
      department_id: z.coerce.number().int().positive().nullable().optional(),
    }), req.body, res);
    if (!p) return;
    if (p.role !== 'admin' && !p.department_id) return res.status(400).json({ error: 'Department is required for this role' });
    if (p.role === 'admin' && p.department_id) return res.status(400).json({ error: 'Admins cannot belong to a department' });
    let email = p.email || '';
    if (!email) {
      const department = p.department_id
        ? await query('SELECT code FROM departments WHERE id=$1', [p.department_id])
        : null;
      const prefix = p.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')[0] || 'user';
      const suffix = department?.rows[0]?.code.toLowerCase() || 'admin';
      for (let i = 1; i <= 50; i++) {
        const candidate = `${prefix}${i > 1 ? i : ''}.${suffix}@college.edu`;
        const existing = await query('SELECT 1 FROM users WHERE email=$1', [candidate]);
        if (!existing.rows[0]) {
          email = candidate;
          break;
        }
      }
      if (!email) return res.status(409).json({ error: 'Could not generate a unique email' });
    }
    const generatedPassword = p.password || randomBytes(9).toString('base64url');
    const passwordHash = await bcrypt.hash(generatedPassword, 12);
    const { rows } = await query(
      `INSERT INTO users(name,email,password_hash,role,department_id)
       VALUES($1,$2,$3,$4,$5) RETURNING id,name,email,role,department_id,is_active,created_at`,
      [p.name, email, passwordHash, p.role, p.department_id || null],
    );
    res.status(201).json({ user: rows[0], generated_password: p.password ? undefined : generatedPassword });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'A user with this email already exists' });
    next(e);
  }
});

router.patch('/users/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const p = parse(z.object({
      name: z.string().trim().min(2).max(120).optional(),
      role: z.enum(['admin', 'department_head', 'staff']).optional(),
      department_id: z.coerce.number().int().positive().nullable().optional(),
      is_active: z.boolean().optional(),
      password: z.string().min(8).max(200).optional(),
    }), req.body, res);
    if (!p || !Object.keys(p).length) return res.status(400).json({ error: 'No changes supplied' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [Number(req.params.id)]);
      if (!current.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'User not found' });
      }
      const role = p.role || current.rows[0].role;
      const departmentId = Object.hasOwn(p, 'department_id') ? p.department_id : current.rows[0].department_id;
      if (role !== 'admin' && !departmentId) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Department is required for this role' });
      }
      if (role === 'admin' && departmentId) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Admins cannot belong to a department' });
      }
      const fields = [];
      const values = [];
      for (const [key, value] of Object.entries(p)) {
        if (key === 'password') continue;
        fields.push(`${key}=$${values.length + 1}`);
        values.push(value);
      }
      if (p.password) {
        fields.push(`password_hash=$${values.length + 1}`);
        values.push(await bcrypt.hash(p.password, 12));
      }
      const updated = await client.query(
        `UPDATE users SET ${fields.join(',')} WHERE id=$${values.length + 1}
         RETURNING id,name,email,role,department_id,is_active,created_at`,
        [...values, Number(req.params.id)],
      );
      await client.query('COMMIT');
      res.json({ user: updated.rows[0] });
    } catch (e) {
      await client.query('ROLLBACK').catch(() => { });
      throw e;
    } finally { client.release(); }
  } catch (e) { next(e); }
});

export default router;
