/**
 * Central configuration. All values can be overridden via environment variables.
 */
const path = require('path')

module.exports = {
  port: Number(process.env.PORT) || 3000,
  dataDir: path.join(__dirname, '..', 'data'),
  dbPath: path.join(__dirname, '..', 'data', 'dms.db'),
  uploadsDir: path.join(__dirname, '..', 'uploads'),
  // Storage quota for the whole installation (default: 100 MB).
  quotaBytes: Number(process.env.QUOTA_MB || 100) * 1024 * 1024,
  // Maximum size per uploaded file (default: 25 MB).
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024,
  sessionSecret: process.env.SESSION_SECRET || 'dms-demo-secret-change-me',
}
