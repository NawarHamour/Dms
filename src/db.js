/**
 * Database setup (SQLite via better-sqlite3).
 * Creates the schema on first start and seeds a demo user,
 * starter folders and a few sample documents.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const Database = require('better-sqlite3')
const bcrypt = require('bcryptjs')
const config = require('./config')

fs.mkdirSync(config.dataDir, { recursive: true })
fs.mkdirSync(config.uploadsDir, { recursive: true })

const db = new Database(config.dbPath)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    parent_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (parent_id) REFERENCES folders (id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_name TEXT NOT NULL,
    stored_name TEXT UNIQUE NOT NULL,
    size INTEGER NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    folder_id INTEGER,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (folder_id) REFERENCES folders (id) ON DELETE CASCADE
  );
`)

/** Seeds the demo data once, when the users table is still empty. */
function seed() {
  const hasUser = db.prepare('SELECT COUNT(*) AS count FROM users').get().count > 0
  if (hasUser) return

  // Demo account (documented in the README): demo / demo123
  db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(
    'demo',
    bcrypt.hashSync('demo123', 10),
  )

  const insertFolder = db.prepare('INSERT INTO folders (name) VALUES (?)')
  const allgemeinId = insertFolder.run('Allgemein').lastInsertRowid
  const rechnungenId = insertFolder.run('Rechnungen').lastInsertRowid
  insertFolder.run('Verträge')
  insertFolder.run('Berichte')

  const insertFile = db.prepare(
    'INSERT INTO files (original_name, stored_name, size, mime_type, folder_id) VALUES (?, ?, ?, ?, ?)',
  )

  const samples = [
    {
      folderId: allgemeinId,
      name: 'Willkommen.txt',
      content: [
        'Willkommen im Dokumentenmanagementsystem!',
        '',
        'Diese Demo-Installation enthält eine kleine Beispielstruktur:',
        '- Allgemein: allgemeine Dokumente und Hinweise',
        '- Rechnungen: eingehende und ausgehende Rechnungen',
        '- Verträge: Vertragsdokumente und Vereinbarungen',
        '- Berichte: Berichte und Auswertungen',
        '',
        'Tipps:',
        '- Dateien per Drag & Drop direkt in die Liste ziehen',
        '- Über die Suche (oben rechts) alle Dokumente finden',
        '- Ordner über das Plus-Symbol in der Seitenleiste anlegen',
        '',
        'Viel Erfolg beim Ausprobieren!',
      ].join('\n'),
    },
    {
      folderId: rechnungenId,
      name: 'Rechnung_RE-2026-0001.txt',
      content: [
        'RECHNUNG RE-2026-0001',
        '',
        'Ausgestellt am: 02.11.2026',
        'Kunde: Musterkundin GmbH, Beispielstraße 12, 44135 Dortmund',
        '',
        'Positionen',
        '  1x Beratungsleistung (4 Std.)        320,00 EUR',
        '  1x Software-Lizenz (Jahresabo)       180,00 EUR',
        '----------------------------------------------',
        'Nettobetrag                           500,00 EUR',
        'Umsatzsteuer (19 %)                    95,00 EUR',
        '----------------------------------------------',
        'Gesamtbetrag                          595,00 EUR',
        '',
        'Zahlbar innerhalb von 14 Tagen ohne Abzug.',
        'Dies ist ein Beispiel-Dokument für die Demo-Installation.',
      ].join('\n'),
    },
    {
      folderId: allgemeinId,
      name: 'Hinweise_zur_Nutzung.txt',
      content: [
        'Hinweise zur Nutzung des DMS',
        '',
        '1) Ordner anlegen',
        '   Klicken Sie in der Seitenleiste auf das Plus-Symbol und vergeben Sie einen Namen.',
        '',
        '2) Dateien hochladen',
        '   Über die Schaltfläche „Hochladen" oder per Drag & Drop direkt in die Liste.',
        '',
        '3) Dateien herunterladen',
        '   Über das Download-Symbol in der Zeile der jeweiligen Datei.',
        '',
        '4) Ordner und Dateien verschieben',
        '   Über das Verschieben-Symbol können Einträge in andere Ordner abgelegt werden.',
        '',
        '5) Suche',
        '   Die Suche oben rechts durchsucht alle Ordner – unabhängig vom aktuellen Speicherort.',
        '',
        'Alle Beispieldaten sind frei erfunden.',
      ].join('\n'),
    },
  ]

  for (const sample of samples) {
    const storedName = `${crypto.randomUUID()}.txt`
    fs.writeFileSync(path.join(config.uploadsDir, storedName), sample.content, 'utf8')
    insertFile.run(
      sample.name,
      storedName,
      Buffer.byteLength(sample.content, 'utf8'),
      'text/plain',
      sample.folderId,
    )
  }
}

seed()

module.exports = db
