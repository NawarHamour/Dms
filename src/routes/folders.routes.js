/**
 * Folder routes: read the tree, create, rename, move and delete folders.
 * Deleting a folder also deletes all subfolders and their documents.
 */
const fs = require('fs')
const path = require('path')
const express = require('express')
const db = require('../db')
const config = require('../config')
const requireAuth = require('../middleware/auth')
const { isValidFolderName } = require('../utils/validate')

const router = express.Router()
router.use(requireAuth)

function getFolder(id) {
  return db
    .prepare('SELECT id, name, parent_id, created_at FROM folders WHERE id = ?')
    .get(id)
}

/** Collects a folder id plus all descendant ids (used for cascade deletes). */
function collectFolderIds(id, acc = []) {
  acc.push(id)
  const rows = db.prepare('SELECT id FROM folders WHERE parent_id = ?').all(id)
  for (const row of rows) collectFolderIds(row.id, acc)
  return acc
}

/** True when candidateId lies inside the subtree of rootId. */
function isDescendant(candidateId, rootId) {
  return collectFolderIds(rootId).includes(candidateId)
}

function removeStoredFiles(folderIds) {
  const placeholders = folderIds.map(() => '?').join(', ')
  const rows = db
    .prepare(`SELECT stored_name FROM files WHERE folder_id IN (${placeholders})`)
    .all(...folderIds)
  for (const row of rows) {
    try {
      fs.unlinkSync(path.join(config.uploadsDir, row.stored_name))
    } catch {
      // Missing files are ignored – the database entry is removed anyway.
    }
  }
}

// GET /api/folders – full folder tree (nested children arrays)
router.get('/', (req, res) => {
  const rows = db
    .prepare(
      'SELECT id, name, parent_id, created_at FROM folders ORDER BY name COLLATE NOCASE',
    )
    .all()

  const nodes = new Map(rows.map((row) => [row.id, { ...row, children: [] }]))
  const tree = []
  for (const node of nodes.values()) {
    if (node.parent_id !== null && nodes.has(node.parent_id)) {
      nodes.get(node.parent_id).children.push(node)
    } else {
      tree.push(node)
    }
  }
  res.json(tree)
})

// POST /api/folders – create a folder
router.post('/', (req, res) => {
  const name = String(req.body?.name ?? '').trim()
  const rawParent = req.body?.parentId
  const parentId =
    rawParent === null || rawParent === undefined || rawParent === ''
      ? null
      : Number(rawParent)

  if (!isValidFolderName(name)) {
    return res
      .status(400)
      .json({ error: 'Ungültiger Ordnername: 1–60 Zeichen, keine Schrägstriche.' })
  }
  if (parentId !== null && !getFolder(parentId)) {
    return res.status(404).json({ error: 'Übergeordneter Ordner wurde nicht gefunden.' })
  }

  const info = db.prepare('INSERT INTO folders (name, parent_id) VALUES (?, ?)').run(name, parentId)
  return res.status(201).json(getFolder(info.lastInsertRowid))
})

// PUT /api/folders/:id – rename and/or move a folder
router.put('/:id', (req, res) => {
  const folder = getFolder(Number(req.params.id))
  if (!folder) return res.status(404).json({ error: 'Ordner wurde nicht gefunden.' })

  if (req.body?.name !== undefined) {
    const name = String(req.body.name).trim()
    if (!isValidFolderName(name)) {
      return res
        .status(400)
        .json({ error: 'Ungültiger Ordnername: 1–60 Zeichen, keine Schrägstriche.' })
    }
    db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(name, folder.id)
  }

  if (req.body?.parentId !== undefined) {
    const raw = req.body.parentId
    const parentId = raw === null || raw === '' ? null : Number(raw)

    if (parentId !== null) {
      if (!getFolder(parentId)) {
        return res.status(404).json({ error: 'Zielordner wurde nicht gefunden.' })
      }
      // A folder cannot be moved into itself or into one of its own subfolders.
      if (parentId === folder.id || isDescendant(parentId, folder.id)) {
        return res.status(400).json({
          error: 'Ein Ordner kann nicht in sich selbst oder in einen Unterordner verschoben werden.',
        })
      }
    }
    db.prepare('UPDATE folders SET parent_id = ? WHERE id = ?').run(parentId, folder.id)
  }

  return res.json(getFolder(folder.id))
})

// DELETE /api/folders/:id – delete a folder with all subfolders and documents
router.delete('/:id', (req, res) => {
  const folder = getFolder(Number(req.params.id))
  if (!folder) return res.status(404).json({ error: 'Ordner wurde nicht gefunden.' })

  const ids = collectFolderIds(folder.id)
  const placeholders = ids.map(() => '?').join(', ')

  const deleteAll = db.transaction(() => {
    removeStoredFiles(ids)
    db.prepare(`DELETE FROM files WHERE folder_id IN (${placeholders})`).run(...ids)
    db.prepare(`DELETE FROM folders WHERE id IN (${placeholders})`).run(...ids)
  })
  deleteAll()

  return res.json({ ok: true })
})

module.exports = router
