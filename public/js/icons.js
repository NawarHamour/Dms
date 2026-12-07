/**
 * Inline SVG icons (lucide-style, stroke-based) so the frontend needs no
 * icon library and works fully offline.
 */

const svg = (paths, extraAttrs = '') =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extraAttrs}>${paths}</svg>`

export const icons = {
  chevronRight: svg('<polyline points="9 18 15 12 9 6" />', 'width="14" height="14"'),
  folder: svg('<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />'),
  folderSoft: svg(
    '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />',
    'stroke-width="1.5"',
  ),
  home: svg('<path d="M3 9.5 12 3l9 6.5" /><path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" />'),
  file: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />'),
  download: svg(
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />',
  ),
  pencil: svg('<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />'),
  move: svg(
    '<polyline points="5 9 2 12 5 15" /><polyline points="9 5 12 2 15 5" /><polyline points="15 19 12 22 9 19" /><polyline points="19 9 22 12 19 15" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="12" y1="2" x2="12" y2="22" />',
  ),
  trash: svg(
    '<polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />',
  ),
}

/**
 * File type metadata by extension: color + short German type label.
 */
const FILE_TYPES = [
  { test: /\.(pdf)$/i, color: '#e11d48', label: 'PDF' },
  { test: /\.(png|jpe?g|gif|webp|svg|bmp)$/i, color: '#10b981', label: 'BILD' },
  { test: /\.(zip|rar|7z|tar|gz)$/i, color: '#f59e0b', label: 'ARCHIV' },
  {
    test: /\.(js|jsx|ts|tsx|css|html?|py|java|c|cpp|json|xml|md)$/i,
    color: '#0ea5e9',
    label: 'CODE',
  },
  { test: /\.(mp4|mov|avi|mkv|webm)$/i, color: '#8b5cf6', label: 'VIDEO' },
  { test: /\.(mp3|wav|ogg|m4a)$/i, color: '#f59e0b', label: 'AUDIO' },
  { test: /\.(docx?|xlsx?|pptx?|odt|ods)$/i, color: '#2563eb', label: 'DOKUMENT' },
  { test: /\.(txt|log|csv)$/i, color: '#64748b', label: 'TEXT' },
]

export function fileTypeMeta(name) {
  const found = FILE_TYPES.find((type) => type.test.test(name))
  return found ?? { color: '#64748b', label: 'DATEI' }
}
