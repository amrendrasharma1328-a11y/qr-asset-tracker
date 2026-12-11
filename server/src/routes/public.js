import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

router.get('/assets/:identifier', async (req, res, next) => {
  try {
    const identifier = String(req.params.identifier || '');
    if (!/^[a-zA-Z0-9-]{16,64}$/.test(identifier)) {
      return res.status(404).json({ error: 'Invalid QR code' });
    }
    const { rows } = await query(
      `SELECT a.id,a.asset_code,a.name,a.category,a.status,d.name AS department_name,d.code AS department_code
       FROM assets a JOIN departments d ON d.id=a.department_id
       WHERE a.qr_identifier=$1`,
      [identifier],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Asset not found for this QR code' });
    res.json({ asset: rows[0], requiresAuthentication: true });
  } catch (e) { next(e); }
});

export default router;
