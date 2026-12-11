import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { query } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Login rate limiter
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts. Try again later.'
  }
});

// Login validation
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200)
});

// Dummy password hash
const DUMMY = bcrypt.hashSync('not-a-real-password', 12);

// LOGIN API
router.post('/login', limiter, async (req, res, next) => {
  try {
    console.log('Login request received');

    // Validate input
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0].message
      });
    }

    const { email, password } = parsed.data;

    console.log('Checking user in database:', email);

    // Find user
    const { rows } = await query(
      `SELECT id, password_hash, is_active
       FROM users
       WHERE email = $1`,
      [email]
    );

    const user = rows[0];

    console.log('User found:', !!user);

    // Verify password
    const passwordMatch = await bcrypt.compare(
      password,
      user ? user.password_hash : DUMMY
    );

    if (!user || !passwordMatch || !user.is_active) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    // Verify JWT secret
    if (
      !process.env.JWT_SECRET ||
      process.env.JWT_SECRET.length < 32
    ) {
      throw new Error('JWT_SECRET configuration is invalid');
    }

    // Generate JWT
    const token = jwt.sign(
      { sub: user.id },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: process.env.JWT_EXPIRES_IN || '8h'
      }
    );

    console.log('JWT generated successfully');

    // Fetch user details
    const me = await query(
      `SELECT
        u.id,
        u.name,
        u.email,
        u.role,
        u.department_id,
        d.name AS department_name,
        d.code AS department_code
       FROM users u
       LEFT JOIN departments d
       ON d.id = u.department_id
       WHERE u.id = $1`,
      [user.id]
    );

    if (!me.rows.length) {
      throw new Error('User details not found');
    }

    console.log('Login successful:', email);

    // Send response
    return res.json({
      token,
      user: me.rows[0]
    });

  } catch (error) {
    console.error('========== LOGIN ERROR ==========');
    console.error('Message:', error.message);
    console.error('Code:', error.code);
    console.error('Full error:', error);
    console.error('=================================');

    next(error);
  }
});

// GET CURRENT USER
router.get('/me', authenticate, (req, res) => {
  res.json({
    user: req.user
  });
});

// LOGOUT API
router.post('/logout', authenticate, (req, res) => {
  res.json({
    ok: true,
    message: 'Logout successful. Please discard your token.'
  });
});

export default router;
