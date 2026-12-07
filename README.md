# DMS – Dokumentenmanagementsystem

Ein vollständiges Dokumentenmanagementsystem zum Verwalten von Dateien und Ordnern: Upload per Drag & Drop, verschachtelte Ordnerstruktur, Suche über alle Ordner und eine Speicherplatz-Kontrolle. Das Backend läuft mit Node.js, Express und SQLite, das Frontend mit Vanilla JavaScript – ganz ohne Build-Schritt.

| Anmeldung | Dokumentenansicht |
| --- | --- |
| ![Anmeldung](docs/screenshots/login.png) | ![Dokumentenansicht](docs/screenshots/dokumente.png) |

**Suche über alle Ordner hinweg:**

![Suche mit Pfadangabe](docs/screenshots/suche.png)

## Funktionen

- **Anmeldung:** sessionbasiertes Login mit Passwort-Hashing (Demo-Zugang: `demo` / `demo123`)
- **Ordnerstruktur:** beliebig verschachtelte Ordner mit Ausklapp-Baum in der Seitenleiste
- **Dateien verwalten:** Hochladen (Mehrfachauswahl und Drag & Drop), Herunterladen, Umbenennen, Verschieben, Löschen
- **Ordner verwalten:** Anlegen, Umbenennen, Verschieben, Löschen – das Löschen entfernt auch alle Unterordner und Dokumente (nach Bestätigung)
- **Suche:** durchsucht alle Ordner unabhängig vom aktuellen Speicherort und zeigt den Pfad jedes Treffers an
- **Sortierung:** nach Name, Größe oder Datum, jeweils auf- und absteigend
- **Speicherplatz-Kontrolle:** Quota-Anzeige (100 MB) mit Farbindikator bei hohem Füllstand
- **Benachrichtigungen:** Toast-Meldungen für Feedback und Bestätigungsdialoge für kritische Aktionen

## Tech-Stack

| Bereich | Technologie |
| --- | --- |
| Backend | Node.js, Express 4 |
| Datenbank | SQLite (better-sqlite3) |
| Uploads | Multer 2 |
| Authentifizierung | express-session, bcryptjs |
| Frontend | Vanilla JavaScript (ES-Module), HTML, CSS |

## Voraussetzungen

- Node.js 18 oder neuer
- npm

> Hinweis: better-sqlite3 lädt beim Installieren vorkompilierte Binärdateien. Falls npm nachfragt, ob das Installationsskript ausgeführt werden darf, bitte mit „Ja" bestätigen.

## Installation & Start

```bash
# 1. Repository klonen
git clone https://github.com/NawarHamour/Dms.git
cd Dms

# 2. Abhängigkeiten installieren
npm install

# 3. Server starten
npm start
```

Die Anwendung ist danach unter [http://localhost:3000](http://localhost:3000) erreichbar.

**Demo-Zugang:** Benutzername `demo`, Passwort `demo123`

Beim ersten Start werden automatisch die Datenbank, das Demo-Konto, vier Beispielordner (Allgemein, Rechnungen, Verträge, Berichte) und einige Beispieldokumente angelegt. Zum vollständigen Zurücksetzen die Ordner `data/` und `uploads/` löschen – beim nächsten Start wird alles neu angelegt.

Entwicklungsmodus mit automatischem Neustart bei Änderungen:

```bash
npm run dev
```

## API-Übersicht

Alle Endpunkte außer der Anmeldung sind durch eine gültige Session geschützt.

| Methode | Endpunkt | Beschreibung |
| --- | --- | --- |
| POST | `/api/auth/login` | Anmeldung |
| POST | `/api/auth/logout` | Abmeldung |
| GET | `/api/auth/me` | Aktuell angemeldeter Benutzer |
| GET | `/api/folders` | Ordnerbaum (verschachtelt) |
| POST | `/api/folders` | Ordner anlegen |
| PUT | `/api/folders/:id` | Ordner umbenennen oder verschieben |
| DELETE | `/api/folders/:id` | Ordner samt Inhalt löschen |
| GET | `/api/files` | Dateien auflisten oder suchen (`folderId`, `search`, `sort`, `dir`) |
| POST | `/api/files` | Dateien hochladen (multipart/form-data, Feld `files`) |
| GET | `/api/files/:id/download` | Datei herunterladen |
| PUT | `/api/files/:id` | Datei umbenennen oder verschieben |
| DELETE | `/api/files/:id` | Datei löschen |
| GET | `/api/stats` | Speicherplatzverbrauch und neueste Uploads |

## Datenbankstruktur

```
users   (id, username, password_hash, created_at)
folders (id, name, parent_id → folders.id, created_at)
files   (id, original_name, stored_name, size, mime_type, folder_id → folders.id, uploaded_at)
```

## Projektstruktur

```
Dms/
├── docs/screenshots/      # Screenshots für diese README
├── public/                # Frontend (statisch, ohne Build-Schritt)
│   ├── css/style.css
│   ├── js/                # api.js, ui.js, main.js, icons.js
│   ├── index.html
│   └── favicon.svg
├── src/
│   ├── middleware/        # Session-Schutz für alle /api-Routen
│   ├── routes/            # auth, folders, files, stats
│   ├── utils/             # Validierung von Eingaben
│   ├── app.js             # Express-Konfiguration und Fehlerbehandlung
│   ├── config.js          # Konfiguration (Port, Quotas, Pfade)
│   └── db.js              # SQLite-Schema und Seed-Daten
├── uploads/               # Gespeicherte Dateien (zur Laufzeit)
├── data/                  # SQLite-Datenbank (zur Laufzeit)
├── server.js              # Einstiegspunkt
└── package.json
```

## Sicherheitsmerkmale

- Passwörter werden mit bcrypt gehasht und nie im Klartext gespeichert
- Session-Cookie mit `httpOnly` und `sameSite: lax`
- Alle SQL-Abfragen sind parametrisiert, damit SQL-Injection nicht möglich ist
- Dateien liegen auf dem Server unter zufälligen UUID-Namen; Benutzereingaben werden nie Teil eines Dateipfads (kein Path-Traversal möglich)
- Datei- und Ordnernamen werden bereinigt und validiert (Länge, Steuerzeichen, Pfadtrenner)
- Verschieben von Ordnern in sich selbst oder in eigene Unterordner wird serverseitig abgelehnt
- Upload-Limit pro Datei (25 MB) und Speicherplatz-Quota für die gesamte Installation (100 MB)
- Suchanfragen escapen die LIKE-Platzhalter (`%`, `_`), damit sie wörtlich gesucht werden

## Konfiguration (optional)

Alle Werte lassen sich über Umgebungsvariablen überschreiben.

| Variable | Standard | Beschreibung |
| --- | --- | --- |
| `PORT` | 3000 | Port des Servers |
| `SESSION_SECRET` | Demo-Wert | Geheimnis für die Session-Signatur |
| `QUOTA_MB` | 100 | Speicherplatz-Quota in MB |
| `MAX_UPLOAD_MB` | 25 | Maximale Dateigröße pro Upload in MB |

## Autorin

**Nawar Hamour** – IT-Entwicklerin (Dortmund)

- GitHub: [github.com/NawarHamour](https://github.com/NawarHamour)
- LinkedIn: [linkedin.com/in/nawar-hamour-b8955a1a4](https://linkedin.com/in/nawar-hamour-b8955a1a4)

## Lizenz

[MIT](LICENSE)
