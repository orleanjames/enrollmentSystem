const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { authenticate } = require('../middleware/auth');
const { asyncHandler, jwtSecret } = require('../utils');
const router = express.Router();

router.post('/login', asyncHandler(async (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) return res.status(400).json({ message: 'Enter your username or email and password.' });

  const [rows] = await pool.query(
    `SELECT u.user_id, u.username, u.email, u.password_hash, u.is_active, r.role_name,
            NULLIF(TRIM(CONCAT(COALESCE(g.first_name,''),' ',COALESCE(g.last_name,''))),'') AS display_name
     FROM users u JOIN roles r ON r.role_id = u.role_id LEFT JOIN registrars g ON g.user_id = u.user_id
     WHERE u.username = ? OR u.email = ? LIMIT 1`,
    [identifier.trim(), identifier.trim()]
  );
  if (!rows.length || !rows[0].is_active || !(await bcrypt.compare(password, rows[0].password_hash))) {
    return res.status(401).json({ message: 'The username/email or password is incorrect.' });
  }

  const user = rows[0];
  const token = jwt.sign({ userId: user.user_id }, jwtSecret(), { expiresIn: '8h' });
  res.json({
    token,
    user: { user_id: user.user_id, username: user.username, email: user.email, role: user.role_name, display_name: user.display_name }
  });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ user: { user_id: req.user.user_id, username: req.user.username, email: req.user.email, role: req.user.role_name } });
}));

module.exports = router;