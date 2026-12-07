/**
 * Authentication routes: login, logout and current session.
 */
const express = require('express')
const bcrypt = require('bcryptjs')
const db = require('../db')

const router = express.Router()

router.post('/login', (req, res) => {
  const { username, password } = req.body ?? {}
  if (!username || !password) {
    return res.status(400).json({ error: 'Bitte geben Sie Benutzername und Passwort ein.' })
  }

  const user = db
    .prepare('SELECT id, username, password_hash FROM users WHERE username = ?')
    .get(String(username).trim())

  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Benutzername oder Passwort ist falsch.' })
  }

  // Login successful: store the user id in the server-side session.
  req.session.userId = user.id
  return res.json({ id: user.id, username: user.username })
})

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }))
})

router.get('/me', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Nicht angemeldet.' })
  }
  const user = db
    .prepare('SELECT id, username FROM users WHERE id = ?')
    .get(req.session.userId)
  if (!user) {
    return res.status(401).json({ error: 'Nicht angemeldet.' })
  }
  return res.json(user)
})

module.exports = router
