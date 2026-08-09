'use strict';

const pool = require('../config/db');
const { asyncHandler } = require('../utils/helpers.util');

// ─── POST /api/auth/register ──────────────────────────────────────────────────
// Disabled: Registration is handled directly via Supabase on the frontend.
const register = asyncHandler(async (req, res) => {
  return res.status(400).json({
    success: false,
    message: 'Local registration is disabled. Please authenticate using Supabase.'
  });
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
// Disabled: Login is handled directly via Supabase on the frontend.
const login = asyncHandler(async (req, res) => {
  return res.status(400).json({
    success: false,
    message: 'Local login is disabled. Please authenticate using Supabase.'
  });
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
const getMe = asyncHandler(async (req, res) => {
  const result = await pool.query(
    `SELECT id, email, role, full_name, phone, address_line, city, state, pincode, country, created_at
     FROM users WHERE id = $1`,
    [req.user.id]
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  return res.json({ success: true, user: result.rows[0] });
});

// ─── PUT /api/auth/profile ────────────────────────────────────────────────────
const updateProfile = asyncHandler(async (req, res) => {
  const { full_name, phone, address_line, city, state, pincode, country } = req.body;

  const result = await pool.query(
    `UPDATE users
     SET full_name = COALESCE($1, full_name),
         phone = COALESCE($2, phone),
         address_line = COALESCE($3, address_line),
         city = COALESCE($4, city),
         state = COALESCE($5, state),
         pincode = COALESCE($6, pincode),
         country = COALESCE($7, country)
     WHERE id = $8
     RETURNING id, email, role, full_name, phone, address_line, city, state, pincode, country`,
    [full_name, phone, address_line, city, state, pincode, country, req.user.id]
  );

  return res.json({ success: true, message: 'Profile updated.', user: result.rows[0] });
});

module.exports = { register, login, getMe, updateProfile };
