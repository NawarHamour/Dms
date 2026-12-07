/**
 * File routes: list/search, upload (multer), download, rename, move, delete.
 *
 * Security model: files are stored on disk under a random UUID name; the
 * original name only exists in the database. User input therefore never
 * becomes part of a file system path (no path traversal possible).
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const express = require('express')
const multer = require('multer')
const db = require('../db')
const config = require('../config')
const requireAuth = require('../middleware/auth')
const { sanitizeFileName } = require('../utils/validate')

const router = express.Router()
router.use(requireAuth)

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.uploadsDir),
  filename: (req, file, cb) =>
    cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
})

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadBytes },
})

function getFile(id) {
  return db.prepare('SELECT * FROM files WHERE id = ?').get(id)
}

function safeUnlink(storedName) {
  try {
    fs.unlinkSync(path.join(config.uploadsDir, storedName))
  } catch {
    // Ignore errors when cleaning up temporary/orphaned files.
  }
}

/** Builds the display path of a folder (breadcrumb / search result context). */
function buildFolderPath(folderId) {
  const parts = []
  let currentId = folderId
  let guard = 0
  while (currentId !== null && guard < 32) {
    const folder = db
      .prepare('SELECT id, name, parent_id FROM folders WHERE id = ?')
      .get(currentId)
    if (!folder) break
    parts.unshift({ id: folder.id, name: folder.name })
    currentId = folder.parent_id
    guard += 1
  }
  return parts
}

const SORTS = {
  name: 'original_name COLLATE NOCASE',
  date: 'uploaded_at',
  size: 'size',
}

// GET /api/files – list files of a folder or search across all folders
router.get('/', (req, res) => {
  const search = String(req.query.search ?? '').trim()
  const sort = SORTS[req.query.sort] ?? SORTS.date
  const dir = String(req.query.dir ?? 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC'

  if (search) {
    // Escape LIKE wildcards so the user query matches literally.
    const like = `%${search.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`
    const rows = db
      .prepare(
        "SELECT * FROM files WHERE original_name LIKE ? ESCAPE '\\' " +
          `ORDER BY ${sort} ${dir} LIMIT 50`,
      )
      .all(like)
    return res.json({
      mode: 'search',
      query: search,
      files: rows.map((row) => ({ ...row, path: buildFolderPath(row.folder_id) })),
    })
  }

  const folderParam = req.query.folderId ?? 'root'
  const folderId = folderParam === 'root' || folderParam === '' ? null : Number(folderParam)
  const rows = db
    .prepare(`SELECT * FROM files WHERE folder_id IS ? ORDER BY ${sort} ${dir}`)
    .all(folderId)
  return res.json({ mode: 'folder', files: rows })
})

// POST /api/files – upload one or more files (multipart/form-data, field "files")
router.post('/', upload.array('files', 10), (req, res) => {
  const uploaded = req.files ?? []
  if (uploaded.length === 0) {
    return res.status(400).json({ error: 'Es wurden keine Dateien empfangen.' })
  }

  const folderParam = req.body?.folderId ?? 'root'
  const folderId = folderParam === 'root' || folderParam === '' ? null : Number(folderParam)

  if (folderId !== null && !db.prepare('SELECT id FROM folders WHERE id = ?').get(folderId)) {
    for (const file of uploaded) safeUnlink(file.filename)
    return res.status(404).json({ error: 'Zielordner wurde nicht gefunden.' })
  }

  // Enforce the storage quota before touching the database.
  const used = db.prepare('SELECT COALESCE(SUM(size), 0) AS used FROM files').get().used
  const incoming = uploaded.reduce((sum, file) => sum + file.size, 0)
  if (used + incoming > config.quotaBytes) {
    for (const file of uploaded) safeUnlink(file.filename)
    return res.status(413).json({
      error: 'Speicherplatz erschöpft. Bitte löschen Sie zuerst Dateien, um Platz zu schaffen.',
    })
  }

  const insert = db.prepare(
    'INSERT INTO files (original_name, stored_name, size, mime_type, folder_id) VALUES (?, ?, ?, ?, ?)',
  )
  const created = []
  const insertAll = db.transaction(() => {
    for (const file of uploaded) {
      const originalName = sanitizeFileName(file.originalname) || 'Unbenannte Datei'
      const info = insert.run(originalName, file.filename, file.size, file.mimetype, folderId)
      created.push(getFile(info.lastInsertRowid))
    }
  })
  insertAll()

  return res.status(201).json({ files: created })
})

// GET /api/files/:id/download – download a file with its original name
router.get('/:id/download', (req, res) => {
  const file = getFile(Number(req.params.id))
  if (!file) return res.status(404).json({ error: 'Datei wurde nicht gefunden.' })

  const filePath = path.join(config.uploadsDir, file.stored_name)
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Datei ist auf dem Server nicht mehr vorhanden.' })
  }
  res.download(filePath, file.original_name)
})

// PUT /api/files/:id – rename and/or move a file
router.put('/:id', (req, res) => {
  const file = getFile(Number(req.params.id))
  if (!file) return res.status(404).json({ error: 'Datei wurde nicht gefunden.' })

  if (req.body?.name !== undefined) {
    const name = sanitizeFileName(req.body.name)
    if (name.length < 1) {
      return res.status(400).json({ error: 'Bitte geben Sie einen gültigen Dateinamen ein.' })
    }
    db.prepare('UPDATE files SET original_name = ? WHERE id = ?').run(name, file.id)
  }

  if (req.body?.folderId !== undefined) {
    const raw = req.body.folderId
    const folderId = raw === null || raw === '' ? null : Number(raw)
    if (folderId !== null && !db.prepare('SELECT id FROM folders WHERE id = ?').get(folderId)) {
      return res.status(404).json({ error: 'Zielordner wurde nicht gefunden.' })
    }
    db.prepare('UPDATE files SET folder_id = ? WHERE id = ?').run(folderId, file.id)
  }

  return res.json(getFile(file.id))
})

// DELETE /api/files/:id – delete a file (database row + stored file)
router.delete('/:id', (req, res) => {
  const file = getFile(Number(req.params.id))
  if (!file) return res.status(404).json({ error: 'Datei wurde nicht gefunden.' })

  db.prepare('DELETE FROM files WHERE id = ?').run(file.id)
  safeUnlink(file.stored_name)

  return res.json({ ok: true })
})

module.exports = router
