/**
 * Express application: middleware, API routes and static frontend.
 */
const path = require('path')
const express = require('express')
const session = require('express-session')
const multer = require('multer')
const config = require('./config')

const authRoutes = require('./routes/auth.routes')
const folderRoutes = require('./routes/folders.routes')
const fileRoutes = require('./routes/files.routes')
const statsRoutes = require('./routes/stats.routes')

const app = express()

app.disable('x-powered-by')
app.use(express.json({ limit: '1mb' }))

app.use(
  session({
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24, // 24 hours
    },
  }),
)

// Static frontend (public/)
app.use(express.static(path.join(__dirname, '..', 'public')))

// API routes
app.use('/api/auth', authRoutes)
app.use('/api/folders', folderRoutes)
app.use('/api/files', fileRoutes)
app.use('/api/stats', statsRoutes)

// Unknown API endpoints → JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpunkt nicht gefunden.' })
})

// Central error handler (also converts multer errors into German messages).
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      const maxMb = Math.round(config.maxUploadBytes / (1024 * 1024))
      return res.status(413).json({ error: `Die Datei ist zu groß (max. ${maxMb} MB).` })
    }
    return res.status(400).json({ error: 'Fehler beim Hochladen der Dateien.' })
  }
  console.error(err)
  return res.status(500).json({ error: 'Interner Serverfehler.' })
})

module.exports = app
