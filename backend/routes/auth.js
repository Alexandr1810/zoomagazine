const express = require('express');
const router = express.Router();
const pool = require('../db');
const { ROLE_GUEST } = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Логин и пароль не могут быть пустыми' });
  }
  try {
    const result = await pool.query(
      'SELECT id, full_name, role FROM users WHERE login = $1 AND password_hash = $2',
      [username.trim(), password.trim()]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Неверный логин или пароль' });
    }
    const user = result.rows[0];
    req.session.user = {
      id: user.id,
      name: user.full_name,
      role: user.role,
    };
    res.json({ user: req.session.user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка подключения к базе данных' });
  }
});

// POST /api/auth/guest
router.post('/guest', (req, res) => {
  req.session.user = { id: null, name: 'Гость', role: ROLE_GUEST };
  res.json({ user: req.session.user });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

// GET /api/auth/me
router.get('/me', (req, res) => {
  if (req.session && req.session.user) {
    res.json({ user: req.session.user });
  } else {
    res.status(401).json({ error: 'Не авторизован' });
  }
});

module.exports = router;
