import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again later' },
});

const emailPart = (s) =>
    s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')[0] || 'user';

// ---------- PUBLIC ----------

// Signup form ke dropdown ke liye
router.get('/departments', async (_req, res, next) => {
    try {
        const { rows } = await query('SELECT id, code, name FROM departments ORDER BY name');
        res.json({ departments: rows });
    } catch (e) { next(e); }
});

// Staff signup request
router.post('/request', limiter, async (req, res, next) => {
    try {
        const parsed = z.object({
            name: z.string().trim().min(2).max(120),
            department_id: z.coerce.number().int().positive(),
            password: z.string().min(8).max(200),
        }).safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
        const p = parsed.data;

        const dept = await query('SELECT id FROM departments WHERE id=$1', [p.department_id]);
        if (!dept.rows[0]) return res.status(400).json({ error: 'Department not found' });

        const dup = await query(
            `SELECT 1 FROM signup_requests
       WHERE status='pending' AND department_id=$1 AND lower(name)=lower($2)`,
            [p.department_id, p.name],
        );
        if (dup.rows[0]) return res.status(409).json({ error: 'A request with this name is already pending' });

        const hash = await bcrypt.hash(p.password, 12);
        await query(
            'INSERT INTO signup_requests(name, department_id, password_hash) VALUES($1,$2,$3)',
            [p.name, p.department_id, hash],
        );
        res.status(201).json({ ok: true, message: 'Request sent. Your department head will approve it and tell you your login email.' });
    } catch (e) { next(e); }
});

// ---------- ADMIN / DEPARTMENT HEAD ----------

router.get('/requests', authenticate, requireRole('admin', 'department_head'), async (req, res, next) => {
    try {
        const isAdmin = req.user.role === 'admin';
        const { rows } = await query(
            `SELECT r.id, r.name, r.created_at, d.code AS department_code, d.name AS department_name
       FROM signup_requests r JOIN departments d ON d.id = r.department_id
       WHERE r.status = 'pending' ${isAdmin ? '' : 'AND r.department_id = $1'}
       ORDER BY r.created_at`,
            isAdmin ? [] : [req.user.department_id],
        );
        res.json({ requests: rows });
    } catch (e) { next(e); }
});

router.post('/requests/:id/approve', authenticate, requireRole('admin', 'department_head'), async (req, res, next) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const found = await client.query(
            `SELECT r.*, d.code FROM signup_requests r JOIN departments d ON d.id = r.department_id
       WHERE r.id = $1 FOR UPDATE OF r`,
            [Number(req.params.id)],
        );
        const r = found.rows[0];
        if (!r) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Request not found' }); }
        if (req.user.role === 'department_head' && r.department_id !== req.user.department_id) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: 'Not your department' });
        }
        if (r.status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Request already handled' }); }

        // naam.dept@college.edu, same naam ho to naam2.dept@college.edu
        const prefix = emailPart(r.name);
        const code = r.code.toLowerCase();
        let email = null;
        for (let i = 1; i <= 50; i++) {
            const candidate = `${prefix}${i > 1 ? i : ''}.${code}@college.edu`;
            const taken = await client.query('SELECT 1 FROM users WHERE email=$1', [candidate]);
            if (!taken.rows[0]) { email = candidate; break; }
        }
        if (!email) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Could not generate a unique email' }); }

        const user = await client.query(
            `INSERT INTO users(name, email, password_hash, role, department_id)
       VALUES($1,$2,$3,'staff',$4) RETURNING id, name, email, role, department_id`,
            [r.name, email, r.password_hash, r.department_id],
        );
        await client.query(
            `UPDATE signup_requests SET status='approved', user_id=$1, decided_by=$2, decided_at=now() WHERE id=$3`,
            [user.rows[0].id, req.user.id, r.id],
        );
        await client.query('COMMIT');
        res.json({ user: user.rows[0], login_email: email });
    } catch (e) {
        await client.query('ROLLBACK').catch(() => { });
        if (e.code === '23505') return res.status(409).json({ error: 'Email already exists, try again' });
        next(e);
    } finally { client.release(); }
});

router.post('/requests/:id/reject', authenticate, requireRole('admin', 'department_head'), async (req, res, next) => {
    try {
        const { rows } = await query(
            `UPDATE signup_requests SET status='rejected', decided_by=$1, decided_at=now()
       WHERE id=$2 AND status='pending' ${req.user.role === 'admin' ? '' : 'AND department_id=$3'}
       RETURNING id`,
            req.user.role === 'admin' ? [req.user.id, Number(req.params.id)] : [req.user.id, Number(req.params.id), req.user.department_id],
        );
        if (!rows[0]) return res.status(404).json({ error: 'Pending request not found' });
        res.json({ ok: true });
    } catch (e) { next(e); }
});

export default router;