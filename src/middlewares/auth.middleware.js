'use strict';

const { createClient } = require('@supabase/supabase-js');
const pool = require('../config/db');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn('⚠️ Supabase URL or Key not set in environment variables.');
}

const supabase = createClient(supabaseUrl, supabaseKey);

/**
 * Middleware: authenticateToken
 * Verifies the Supabase JWT from the Authorization header.
 * Attaches the decoded user (id, email, role) to req.user.
 * Also synchronizes the user record into the local PostgreSQL database
 * to ensure integrity with carts, orders, and local profile management.
 */
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : null;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
  }

  try {
    // 1. Verify token against Supabase Auth
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
    }

    const supabaseUser = data.user;
    const email = supabaseUser.email ? supabaseUser.email.toLowerCase() : '';
    const fullName = supabaseUser.user_metadata?.full_name || supabaseUser.user_metadata?.name || null;
    const phone = supabaseUser.phone || supabaseUser.user_metadata?.phone || null;

    // 2. Synchronize user in our local PostgreSQL database
    let userResult = await pool.query('SELECT role, full_name, email FROM users WHERE id = $1', [supabaseUser.id]);

    if (userResult.rows.length === 0) {
      // If user does not exist by ID, check if they exist by email (migration from custom JWT)
      const emailResult = await pool.query('SELECT id, role FROM users WHERE email = $1', [email]);
      
      if (emailResult.rows.length > 0) {
        const oldId = emailResult.rows[0].id;
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          // Delete old cart if any (it will be recreated)
          await client.query('DELETE FROM carts WHERE user_id = $1', [oldId]);
          // Update orders to new user_id
          await client.query('UPDATE orders SET user_id = $1 WHERE user_id = $2', [supabaseUser.id, oldId]);
          // Update the user's primary key ID to the Supabase ID
          await client.query('UPDATE users SET id = $1 WHERE id = $2', [supabaseUser.id, oldId]);
          await client.query('COMMIT');
        } catch (txErr) {
          await client.query('ROLLBACK');
          console.error('Failed to migrate user ID to Supabase UUID:', txErr);
        } finally {
          client.release();
        }
      } else {
        // Create new user record
        const dummyHash = 'supabase_auth'; // Column is NOT NULL
        await pool.query(
          `INSERT INTO users (id, email, password_hash, role, full_name, phone)
           VALUES ($1, $2, $3, 'customer', $4, $5)
           ON CONFLICT (id) DO NOTHING`,
          [supabaseUser.id, email, dummyHash, fullName, phone]
        );
      }

      // Re-fetch user details after migration/insertion
      userResult = await pool.query('SELECT role, full_name, email FROM users WHERE id = $1', [supabaseUser.id]);
    }

    const localUser = userResult.rows[0] || { role: 'customer' };

    // 3. Attach user info to req.user for downstream middleware/handlers
    req.user = {
      id: supabaseUser.id,
      email: supabaseUser.email,
      role: localUser.role
    };

    next();
  } catch (err) {
    console.error('Authentication middleware error:', err);
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
};

module.exports = { 
  authenticateToken, 
  verifyUser: authenticateToken 
};
