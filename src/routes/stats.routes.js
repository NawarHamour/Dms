/**
 * Stats route: storage usage, counts and the most recent uploads.
 */
const express = require('express')
const db = require('../db')
const config = require('../config')
const requireAuth = require('../middleware/auth')

const router = express.Router()
router.use(requireAuth)

router.get('/', (req, res) => {
  const usedBytes = db.prepare('SELECT COALESCE(SUM(size), 0) AS used FROM files').get().used
  const fileCount = db.prepare('SELECT COUNT(*) AS count FROM files').get().count
  const folderCount = db.prepare('SELECT COUNT(*) AS count FROM folders').get().count
  const recentFiles = db
    .prepare(
      'SELECT id, original_name, size, folder_id, uploaded_at FROM files ORDER BY uploaded_at DESC, id DESC LIMIT 5',
    )
    .all()

  res.json({
    usedBytes,
    quotaBytes: config.quotaBytes,
    fileCount,
    folderCount,
    recentFiles,
  })
})

module.exports = router
