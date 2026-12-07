/**
 * Simple session guard for all /api routes.
 * Returns 401 when the request has no valid login session.
 */
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next()
  return res.status(401).json({ error: 'Nicht angemeldet. Bitte melden Sie sich erneut an.' })
}

module.exports = requireAuth
