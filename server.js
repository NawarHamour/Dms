/**
 * Entry point: starts the HTTP server.
 * All application logic lives in src/ – this file only boots the server.
 */
const app = require('./src/app')
const config = require('./src/config')

app.listen(config.port, () => {
  console.log(`DMS läuft auf http://localhost:${config.port}`)
  console.log(`Demo-Zugang: Benutzername "demo", Passwort "demo123"`)
})
