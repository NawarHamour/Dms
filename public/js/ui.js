/**
 * DOM helpers, formatting helpers and render functions for the DMS frontend.
 * All user-generated text is inserted via textContent (XSS-safe); innerHTML
 * is only used for the fixed, trusted SVG icon strings.
 */

import { icons } from './icons.js'

/* ---------- Tiny DOM helper ---------- */

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null) continue
    if (key === 'class') node.className = value
    else if (key === 'text') node.textContent = value
    else if (key === 'html') node.innerHTML = value // trusted icon markup only
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value)
    } else node.setAttribute(key, value)
  }
  for (const child of children) if (child) node.append(child)
  return node
}

/* ---------- Formatting ---------- */

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / 1024 ** index
  const formatted = new Intl.NumberFormat('de-DE', {
    maximumFractionDigits: index === 0 ? 0 : 1,
  }).format(value)
  return `${formatted} ${units[index]}`
}

/** SQLite timestamps ("YYYY-MM-DD HH:MM:SS", UTC) → German local display. */
export function formatDateDe(sqliteDateTime) {
  const date = new Date(`${String(sqliteDateTime).replace(' ', 'T')}Z`)
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/* ---------- Toasts ---------- */

export function toast(message, type = 'success') {
  const container = document.getElementById('toasts')
  const node = el('div', { class: `toast ${type}` }, [
    el('span', { class: 'toast-dot' }),
    el('span', { text: message }),
  ])
  container.append(node)
  setTimeout(() => {
    node.classList.add('leaving')
    setTimeout(() => node.remove(), 300)
  }, 3500)
}

/* ---------- Confirm dialog ---------- */

export function showConfirm({ title, text, confirmLabel = 'Löschen' }) {
  return new Promise((resolve) => {
    const dialog = document.getElementById('dialog-confirm')
    const accept = document.getElementById('confirm-accept')
    document.getElementById('confirm-title').textContent = title
    document.getElementById('confirm-text').textContent = text
    accept.textContent = confirmLabel

    let decided = false
    const finish = (result) => {
      if (!decided) {
        decided = true
        resolve(result)
      }
    }
    accept.onclick = () => {
      finish(true)
      dialog.close()
    }
    dialog.onclose = () => finish(false)
    dialog.showModal()
  })
}

/* ---------- Folder tree (sidebar) ---------- */

/** Renders the nested folder tree plus the "Alle Dokumente" root entry. */
export function renderTree(container, tree, ctx, depth = 0) {
  if (depth === 0) {
    container.innerHTML = ''
    const isActive = ctx.activeId === null
    container.append(
      el('div', { class: `tree-item${isActive ? ' active' : ''}` }, [
        el('span', { class: 'tree-chevron hidden-chevron' }),
        el(
          'button',
          {
            class: 'tree-name',
            type: 'button',
            html: icons.home,
            onclick: () => ctx.onSelect(null),
          },
          [el('span', { text: 'Alle Dokumente' })],
        ),
      ]),
    )
  }

  for (const folder of tree) {
    const hasChildren = folder.children.length > 0
    const isOpen = ctx.expanded.has(folder.id)
    const item = el('div', { class: `tree-item${ctx.activeId === folder.id ? ' active' : ''}` })

    const chevron = el('button', {
      class: `tree-chevron${isOpen ? ' open' : ''}${hasChildren ? '' : ' hidden-chevron'}`,
      type: 'button',
      html: icons.chevronRight,
      'aria-label': `Ordner ${folder.name} ${isOpen ? 'einklappen' : 'ausklappen'}`,
      onclick: () => ctx.onToggle(folder.id),
    })

    const name = el(
      'button',
      {
        class: 'tree-name',
        type: 'button',
        html: icons.folder,
        onclick: () => ctx.onSelect(folder.id),
      },
      [el('span', { text: folder.name })],
    )

    item.append(chevron, name)
    if (depth > 0) item.style.paddingLeft = `${depth * 14}px`
    container.append(item)

    if (hasChildren && isOpen) {
      renderTree(container, folder.children, ctx, depth + 1)
    }
  }
}

/* ---------- Move dialog tree (flat, indented) ---------- */

export function renderMoveOptions(container, tree, ctx, depth = 0) {
  if (depth === 0) {
    container.innerHTML = ''
    const selected = ctx.selectedId === null
    container.append(
      el(
        'button',
        {
          class: `move-option${selected ? ' selected' : ''}`,
          type: 'button',
          html: icons.home,
          onclick: () => ctx.onSelect(null),
        },
        [el('span', { text: 'Startseite (oberste Ebene)' })],
      ),
    )
  }

  for (const folder of tree) {
    if (ctx.excludedIds.has(folder.id)) continue
    const selected = ctx.selectedId === folder.id
    container.append(
      el(
        'button',
        {
          class: `move-option${selected ? ' selected' : ''}`,
          type: 'button',
          style: `padding-left: ${10 + depth * 16}px`,
          html: icons.folder,
          onclick: () => ctx.onSelect(folder.id),
        },
        [el('span', { text: folder.name })],
      ),
    )
    if (folder.children.length > 0) {
      renderMoveOptions(container, folder.children, ctx, depth + 1)
    }
  }
}

/* ---------- Breadcrumb ---------- */

export function renderBreadcrumb(container, { path = [], searchQuery = '', onSelect }) {
  container.innerHTML = ''

  const root = el('button', { class: 'crumb', type: 'button', text: 'Startseite' })
  root.addEventListener('click', () => onSelect(null))
  container.append(root)

  if (searchQuery) {
    container.append(el('span', { class: 'crumb-sep', text: '›' }))
    container.append(el('span', { class: 'crumb current', text: `Suchergebnisse für "${searchQuery}"` }))
    return
  }

  path.forEach((part, index) => {
    container.append(el('span', { class: 'crumb-sep', text: '›' }))
    if (index === path.length - 1) {
      container.append(el('span', { class: 'crumb current', text: part.name }))
    } else {
      const crumb = el('button', { class: 'crumb', type: 'button', text: part.name })
      crumb.addEventListener('click', () => onSelect(part.id))
      container.append(crumb)
    }
  })
}
