import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { pool, query } from '../db.js';
import { authenticate, assetScope, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const statuses = ['in_use', 'in_store', 'under_repair', 'disposed'];
const assetSchema = z.object({
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(60),
  purchase_date: z.coerce.date(),
  cost: z.coerce.number().min(0).max(9999999999.99),
  department_id: z.coerce.number().int().positive(),
  room: z.string().trim().min(1).max(40),
  status: z.enum(statuses).default('in_store'),
});
const updateSchema = assetSchema.omit({ department_id: true }).partial();
const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(statuses).optional(),
  category: z.string().trim().max(60).optional(),
  department_id: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const badRequest = (res, message) => res.status(400).json({ error: message });
const parse = (schema, value, res) => {
  const result = schema.safeParse(value);
  if (!result.success) {
    badRequest(res, result.error.issues[0].message);
    return null;
  }
  return result.data;
};

function scopeFor(user, startAt = 1) {
  return assetScope(user, startAt);
}

async function assertAssetAccess(client, user, id) {
  const scope = scopeFor(user, 2);
  const { rows } = await client.query(
    `SELECT a.* FROM assets a WHERE a.id=$1 AND ${scope.sql}`,
    [id, ...scope.params],
  );
  return rows[0];
}

async function logActivity(client, { assetId, userId, departmentId, action, details }) {
  await client.query(
    `INSERT INTO activity_log(asset_id,user_id,department_id,action,details)
     VALUES($1,$2,$3,$4,$5)`,
    [assetId, userId, departmentId, action, details],
  );
}

const assetSelect = `
  SELECT a.id,a.asset_code,a.qr_identifier,a.name,a.category,a.purchase_date,a.cost,
         a.department_id,a.room,a.status,a.created_at,a.updated_at,
         d.name AS department_name,d.code AS department_code,
         al.id AS allotment_id,al.allotted_at,al.user_id AS allotted_user_id,
         u.name AS allotted_to,u.email AS allotted_to_email
  FROM assets a
  JOIN departments d ON d.id=a.department_id
  LEFT JOIN asset_allotments al ON al.asset_id=a.id AND al.returned_at IS NULL
  LEFT JOIN users u ON u.id=al.user_id`;

router.get('/', async (req, res, next) => {
  try {
    const p = parse(listSchema, req.query, res);
    if (!p) return;
    const scope = scopeFor(req.user, 1);
    const params = [...scope.params];
    const where = [scope.sql];
    if (p.q) {
      params.push(`%${p.q}%`);
      where.push(`(a.asset_code ILIKE $${params.length} OR a.name ILIKE $${params.length} OR a.category ILIKE $${params.length} OR a.room ILIKE $${params.length})`);
    }
    if (p.status) {
      params.push(p.status);
      where.push(`a.status = $${params.length}`);
    }
    if (p.category) {
      params.push(p.category);
      where.push(`a.category = $${params.length}`);
    }
    if (p.department_id && req.user.role === 'admin') {
      params.push(p.department_id);
      where.push(`a.department_id = $${params.length}`);
    }
    const count = await query(
      `SELECT count(*)::int total FROM assets a WHERE ${where.join(' AND ')}`,
      params,
    );
    params.push(p.limit, (p.page - 1) * p.limit);
    const { rows } = await query(
      `${assetSelect} WHERE ${where.join(' AND ')}
       ORDER BY a.updated_at DESC,a.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    res.json({
      assets: rows,
      pagination: {
        page: p.page,
        limit: p.limit,
        total: count.rows[0].total,
        pages: Math.ceil(count.rows[0].total / p.limit),
      },
    });
  } catch (e) { next(e); }
});

router.get('/categories', async (req, res, next) => {
  try {
    const scope = scopeFor(req.user, 1);
    const { rows } = await query(
      `SELECT DISTINCT category FROM assets a WHERE ${scope.sql} ORDER BY category`,
      scope.params,
    );
    res.json({ categories: rows.map((row) => row.category) });
  } catch (e) { next(e); }
});

router.get('/qr-sheet', async (req, res, next) => {
  try {
    const ids = String(req.query.ids || '').split(',').map(Number).filter(Number.isInteger);
    if (!ids.length || ids.length > 100) return badRequest(res, 'Choose between 1 and 100 assets');
    const scope = scopeFor(req.user, 2);
    const { rows } = await query(
      `SELECT a.id,a.asset_code,a.qr_identifier,a.name,d.code AS department_code
       FROM assets a JOIN departments d ON d.id=a.department_id
       WHERE a.id = ANY($1::int[]) AND ${scope.sql}
       ORDER BY a.asset_code`,
      [ids, ...scope.params],
    );
    const origin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0];
    const labels = await Promise.all(rows.map(async (asset) => ({
      ...asset,
      qr: await QRCode.toDataURL(`${origin}/qr/${asset.qr_identifier}`, { width: 180, margin: 1 }),
    })));
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Asset QR labels</title>
      <style>body{font-family:Arial,sans-serif;margin:0}.sheet{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:12px}
      .label{border:1px dashed #555;padding:10px;text-align:center;break-inside:avoid}.label img{width:130px;height:130px}.label strong{display:block;font-size:13px}.label span{font-size:11px;color:#444}
      @media print{@page{margin:8mm}.sheet{padding:0}}</style></head><body><div class="sheet">
      ${labels.map((a) => `<div class="label"><img src="${a.qr}" alt="QR for ${a.asset_code}"><strong>${a.asset_code}</strong><span>${a.name}</span></div>`).join('')}
      </div><script>window.onload=()=>window.print()</script></body></html>`;
    res.type('html').set('Content-Disposition', 'inline; filename="asset-qr-labels.html"').send(html);
  } catch (e) { next(e); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return badRequest(res, 'Invalid asset ID');
    const scope = scopeFor(req.user, 2);
    const { rows } = await query(
      `${assetSelect} WHERE a.id=$1 AND ${scope.sql}`,
      [id, ...scope.params],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Asset not found or not accessible' });
    const history = await query(
      `SELECT t.id,t.action,t.from_department_id,t.to_department_id,t.from_user_id,t.to_user_id,
              t.from_room,t.to_room,t.reason,t.created_at,
              fd.name AS from_department,td.name AS to_department,
              fu.name AS from_holder,tu.name AS to_holder,ub.name AS performed_by
       FROM asset_transfers t
       LEFT JOIN departments fd ON fd.id=t.from_department_id
       LEFT JOIN departments td ON td.id=t.to_department_id
       LEFT JOIN users fu ON fu.id=t.from_user_id
       LEFT JOIN users tu ON tu.id=t.to_user_id
       LEFT JOIN users ub ON ub.id=t.transferred_by
       WHERE t.asset_id=$1 ORDER BY t.created_at DESC`,
      [id],
    );
    res.json({ asset: rows[0], history: history.rows });
  } catch (e) { next(e); }
});

router.post('/', requireRole('admin', 'department_head'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const p = parse(assetSchema, req.body, res);
    if (!p) return;
    if (req.user.role === 'department_head' && p.department_id !== req.user.department_id) {
      return res.status(403).json({ error: 'You can only create assets in your department' });
    }
    await client.query('BEGIN');
    const duplicate = await client.query(
      `SELECT id FROM assets WHERE department_id=$1 AND lower(name)=lower($2) AND category=$3 AND purchase_date=$4::date`,
      [p.department_id, p.name, p.category, p.purchase_date.toISOString().slice(0, 10)],
    );
    if (duplicate.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'An identical asset already exists in this department' });
    }
    const dept = await client.query('SELECT code FROM departments WHERE id=$1', [p.department_id]);
    if (!dept.rows[0]) {
      await client.query('ROLLBACK');
      return badRequest(res, 'Department does not exist');
    }
    const seq = await client.query("SELECT nextval('asset_code_seq')::int AS n");
    const assetCode = `${dept.rows[0].code}-${p.purchase_date.getUTCFullYear()}-${String(seq.rows[0].n).padStart(5, '0')}`;
    const created = await client.query(
      `INSERT INTO assets(asset_code,qr_identifier,name,category,purchase_date,cost,department_id,room,status)
       VALUES($1,$2,$3,$4,$5::date,$6,$7,$8,$9) RETURNING *`,
      [assetCode, randomUUID(), p.name, p.category, p.purchase_date.toISOString().slice(0, 10), p.cost, p.department_id, p.room, p.status],
    );
    await logActivity(client, {
      assetId: created.rows[0].id,
      userId: req.user.id,
      departmentId: p.department_id,
      action: 'created',
      details: `Registered ${p.name} in ${p.room}`,
    });
    await client.query('COMMIT');
    res.status(201).json({ asset: created.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

router.patch('/:id', requireRole('admin', 'department_head'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    const p = parse(updateSchema, req.body, res);
    if (!p || !Object.keys(p).length) return badRequest(res, 'No changes supplied');
    await client.query('BEGIN');
    const current = await assertAssetAccess(client, req.user, id);
    if (!current) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Asset not found or not accessible' });
    }
    const oldStatus = current.status;
    if (p.name || p.category || p.purchase_date) {
      const duplicate = await client.query(
        `SELECT id FROM assets
         WHERE id<>$1 AND department_id=$2 AND lower(name)=lower($3)
           AND category=$4 AND purchase_date=$5::date`,
        [
          id,
          current.department_id,
          p.name || current.name,
          p.category || current.category,
          (p.purchase_date || new Date(current.purchase_date)).toISOString().slice(0, 10),
        ],
      );
      if (duplicate.rows[0]) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'An identical asset already exists in this department' });
      }
    }
    const fields = Object.entries(p);
    const sets = fields.map(([key], i) => `${key}=$${i + 2}`);
    const values = fields.map(([, value]) => value instanceof Date ? value.toISOString().slice(0, 10) : value);
    const updated = await client.query(
      `UPDATE assets SET ${sets.join(',')},updated_at=now() WHERE id=$1 RETURNING *`,
      [id, ...values],
    );
    if (p.status && p.status !== oldStatus) {
      await logActivity(client, {
        assetId: id, userId: req.user.id, departmentId: current.department_id,
        action: 'status_changed', details: `${oldStatus} → ${p.status}`,
      });
    } else {
      await logActivity(client, {
        assetId: id, userId: req.user.id, departmentId: current.department_id,
        action: 'updated', details: `Updated ${fields.map(([key]) => key).join(', ')}`,
      });
    }
    await client.query('COMMIT');
    res.json({ asset: updated.rows[0] });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

router.delete('/:id', requireRole('admin', 'department_head'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    await client.query('BEGIN');
    const current = await assertAssetAccess(client, req.user, id);
    if (!current) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Asset not found or not accessible' });
    }
    const blockers = await client.query(
      `SELECT EXISTS(SELECT 1 FROM asset_transfers WHERE asset_id=$1) AS transfers,
              EXISTS(SELECT 1 FROM asset_allotments WHERE asset_id=$1) AS allotments`,
      [id],
    );
    if (blockers.rows[0].transfers || blockers.rows[0].allotments) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Assets with allotment or transfer history cannot be deleted' });
    }
    await client.query('DELETE FROM assets WHERE id=$1', [id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

router.post('/:id/allot', requireRole('admin', 'department_head'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    const p = parse(z.object({ user_id: z.coerce.number().int().positive(), reason: z.string().trim().max(500).optional() }), req.body, res);
    if (!p) return;
    await client.query('BEGIN');
    const asset = await assertAssetAccess(client, req.user, id);
    if (!asset) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Asset not found or not accessible' });
    }
    const active = await client.query('SELECT id FROM asset_allotments WHERE asset_id=$1 AND returned_at IS NULL', [id]);
    if (active.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Asset is already allotted; use transfer instead' });
    }
    const holder = await client.query(
      `SELECT id,name FROM users WHERE id=$1 AND is_active AND role='staff' AND department_id=$2`,
      [p.user_id, asset.department_id],
    );
    if (!holder.rows[0]) {
      await client.query('ROLLBACK');
      return badRequest(res, 'Select an active staff member from the asset department');
    }
    await client.query(
      `INSERT INTO asset_allotments(asset_id,user_id,allotted_by) VALUES($1,$2,$3)`,
      [id, p.user_id, req.user.id],
    );
    await client.query(`UPDATE assets SET status='in_use',updated_at=now() WHERE id=$1`, [id]);
    await client.query(
      `INSERT INTO asset_transfers(asset_id,from_department_id,to_department_id,from_user_id,to_user_id,from_room,to_room,transferred_by,action,reason)
       VALUES($1,$2,$2,NULL,$3,$4,$4,$5,'allotted',$6)`,
      [id, asset.department_id, p.user_id, asset.room, req.user.id, p.reason || null],
    );
    await logActivity(client, {
      assetId: id, userId: req.user.id, departmentId: asset.department_id,
      action: 'allotted', details: `Allotted to ${holder.rows[0].name}`,
    });
    await client.query('COMMIT');
    res.status(201).json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

router.post('/:id/transfer', requireRole('admin', 'department_head'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const id = Number(req.params.id);
    const p = parse(z.object({
      to_department_id: z.coerce.number().int().positive(),
      to_user_id: z.coerce.number().int().positive().nullable().optional(),
      to_room: z.string().trim().min(1).max(40),
      reason: z.string().trim().min(3).max(500),
    }), req.body, res);
    if (!p) return;
    await client.query('BEGIN');
    const asset = await assertAssetAccess(client, req.user, id);
    if (!asset) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Asset not found or not accessible' });
    }
    if (req.user.role === 'department_head' && p.to_department_id !== req.user.department_id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Department Heads cannot transfer assets outside their department' });
    }
    const targetDept = await client.query('SELECT id,name FROM departments WHERE id=$1', [p.to_department_id]);
    if (!targetDept.rows[0]) {
      await client.query('ROLLBACK');
      return badRequest(res, 'Target department does not exist');
    }
    const current = await client.query(
      `SELECT al.id,al.user_id,u.name AS holder_name
       FROM asset_allotments al LEFT JOIN users u ON u.id=al.user_id
       WHERE al.asset_id=$1 AND al.returned_at IS NULL`,
      [id],
    );
    const old = current.rows[0];
    let targetUser = null;
    if (p.to_user_id) {
      const result = await client.query(
        `SELECT id,name FROM users WHERE id=$1 AND is_active AND role='staff' AND department_id=$2`,
        [p.to_user_id, p.to_department_id],
      );
      targetUser = result.rows[0];
      if (!targetUser) {
        await client.query('ROLLBACK');
        return badRequest(res, 'Target holder is not an active staff member in the target department');
      }
    }
    if (old?.user_id === p.to_user_id && asset.department_id === p.to_department_id && asset.room === p.to_room) {
      await client.query('ROLLBACK');
      return badRequest(res, 'The asset is already in this location and holder');
    }
    if (old) await client.query('UPDATE asset_allotments SET returned_at=now() WHERE id=$1', [old.id]);
    if (targetUser) {
      await client.query(
        `INSERT INTO asset_allotments(asset_id,user_id,allotted_by) VALUES($1,$2,$3)`,
        [id, targetUser.id, req.user.id],
      );
    }
    await client.query(
      `UPDATE assets SET department_id=$1,room=$2,status=$3,updated_at=now() WHERE id=$4`,
      [p.to_department_id, p.to_room, targetUser ? 'in_use' : 'in_store', id],
    );
    await client.query(
      `INSERT INTO asset_transfers(asset_id,from_department_id,to_department_id,from_user_id,to_user_id,from_room,to_room,transferred_by,action,reason)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,'transferred',$9)`,
      [id, asset.department_id, p.to_department_id, old?.user_id || null, targetUser?.id || null, asset.room, p.to_room, req.user.id, p.reason],
    );
    await logActivity(client, {
      assetId: id, userId: req.user.id, departmentId: p.to_department_id,
      action: 'transferred',
      details: `${asset.department_code} / ${asset.room} → ${targetDept.rows[0].name} / ${p.to_room}${targetUser ? ` · ${targetUser.name}` : ''}`,
    });
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    next(e);
  } finally { client.release(); }
});

router.get('/:id/qr-label.svg', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const scope = scopeFor(req.user, 2);
    const { rows } = await query(
      `SELECT a.asset_code,a.name,a.qr_identifier FROM assets a WHERE a.id=$1 AND ${scope.sql}`,
      [id, ...scope.params],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Asset not found or not accessible' });
    const origin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0];
    const qr = await QRCode.toString(`${origin}/qr/${rows[0].qr_identifier}`, { type: 'svg', margin: 1, width: 180 });
    const escaped = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="280" viewBox="0 0 240 280">
      <rect width="240" height="280" fill="#fff"/><g transform="translate(30 12)">${qr.replace(/<\?xml[^>]*\?>/, '').replace('<svg', '<svg')}</g>
      <text x="120" y="225" text-anchor="middle" font-family="Arial" font-size="16" font-weight="700" fill="#000">${escaped(rows[0].asset_code)}</text>
      <text x="120" y="249" text-anchor="middle" font-family="Arial" font-size="13" fill="#000">${escaped(rows[0].name)}</text>
    </svg>`;
    res.type('image/svg+xml').set('Content-Disposition', `attachment; filename="${rows[0].asset_code}-label.svg"`).send(svg);
  } catch (e) { next(e); }
});

export default router;
