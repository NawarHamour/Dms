/**
 * Input validation helpers.
 * User input must never contain path separators or control characters,
 * so it can never be combined into a file system path.
 */

/** Cleans a file name: strips separators/control chars, limits length. */
function sanitizeFileName(name) {
  return String(name ?? '')
    .replace(/[/\\]/g, '_')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 120)
}

/** Folder names: 1–60 chars, no separators, no "." or "..". */
function isValidFolderName(name) {
  const value = String(name ?? '').trim()
  if (value.length < 1 || value.length > 60) return false
  if (value === '.' || value === '..') return false
  return !/[/\\\u0000-\u001f]/.test(value)
}

module.exports = { sanitizeFileName, isValidFolderName }
