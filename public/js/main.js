/**
 * DMS frontend entry point: state, event wiring and view updates.
 * Vanilla JavaScript (ES modules) – no build step required.
 */

import { api } from './api.js'
import { icons, fileTypeMeta } from './icons.js'
import {
  el,
  formatBytes,
  formatDateDe,
  renderBreadcrumb,
  renderMoveOptions,
  renderTree,
  showConfirm,
  toast,
} from './ui.js'

const $ = (id) => document.getElementById(id)

const state = {
  user: null,
  tree: [], // nested folder tree from the API
  flatFolders: new Map(), // id → { id, name, parent_id } for quick lookups
  currentFolderId: null,
  searchQuery: '',
  expanded: new Set(),
  sort: { key: 'date', dir: 'desc' },
  moveTarget: null, // { kind: 'file' | 'folder', id }
  moveSelectedId: null,
  dialogMode: null, // { mode: 'create' } | { mode: 'rename', kind, id }
}

/* ============ Derived helpers ============ */

function folderName(id) {
  return state.flatFolders.get(id)?.name ?? 'Ordner'
}

/** Ancestor chain of a folder (breadcrumb path). */
function pathFor(id) {
  const path = []
  let current = id
  while (current !== null) {
    const folder = state.flatFolders.get(current)
    if (!folder) break
    path.unshift({ id: folder.id, name: folder.name })
    current = folder.parent_id
  }
  return path
}

/** Collects a folder and all descendant ids (from the client-side map). */
function descendantIds(id) {
  const childrenOf = new Map()
  for (const folder of state.flatFolders.values()) {
    if (!childrenOf.has(folder.parent_id)) childrenOf.set(folder.parent_id, [])
    childrenOf.get(folder.parent_id).push(folder.id)
  }
  const ids = [id]
  const queue = [id]
  while (queue.length > 0) {
    for (const child of childrenOf.get(queue.shift()) ?? []) {
      ids.push(child)
      queue.push(child)
    }
  }
  return ids
}

/* ============ Data loading ============ */

async function refreshFolders() {
  state.tree = await api.folders()
  state.flatFolders = new Map()
  const walk = (nodes) => {
    for (const node of nodes) {
      state.flatFolders.set(node.id, { id: node.id, name: node.name, parent_id: node.parent_id })
      walk(node.children)
    }
  }
  walk(state.tree)
  renderTreeContainer()
}

function renderTreeContainer() {
  renderTree($('folder-tree'), state.tree, {
    expanded: state.expanded,
    activeId: state.searchQuery ? null : state.currentFolderId,
    onToggle: async (id) => {
      if (state.expanded.has(id)) state.expanded.delete(id)
      else state.expanded.add(id)
      renderTreeContainer()
    },
    onSelect: (id) => {
      closeMobileSidebar()
      openFolder(id)
    },
  })
}

async function refreshStats() {
  try {
    const stats = await api.stats()
    const percent = Math.min(100, Math.round((stats.usedBytes / stats.quotaBytes) * 100))
    $('storage-usage').textContent = `${formatBytes(stats.usedBytes)} / ${formatBytes(stats.quotaBytes)}`
    const fill = $('storage-fill')
    fill.style.width = `${percent}%`
    fill.classList.toggle('warn', percent >= 70 && percent < 90)
    fill.classList.toggle('crit', percent >= 90)
  } catch {
    // Stats are cosmetic – ignore failures silently.
  }
}

/** Reloads the file list for the active view (folder or search). */
async function loadFiles() {
  const params = state.searchQuery
    ? { search: state.searchQuery, sort: state.sort.key, dir: state.sort.dir }
    : {
        folderId: state.currentFolderId === null ? 'root' : String(state.currentFolderId),
        sort: state.sort.key,
        dir: state.sort.dir,
      }
  const data = await api.files(params)
  renderFileRows(data.files)
  return data
}

/** Full refresh of everything the user sees. */
async function refreshAll() {
  await Promise.all([refreshFolders(), refreshStats()])
  if (state.searchQuery) {
    await runSearch(false)
  } else {
    await loadFiles()
    renderBreadcrumbForFolder()
  }
}

/* ============ Views ============ */

function updateFolderActions() {
  $('folder-actions').classList.toggle(
    'hidden',
    Boolean(state.searchQuery) || state.currentFolderId === null,
  )
}

async function openFolder(folderId) {
  state.currentFolderId = folderId
  state.searchQuery = ''
  $('search-input').value = ''
  $('th-path').hidden = true
  $('list-info').classList.add('hidden')
  updateFolderActions()

  const data = await loadFiles()
  renderBreadcrumbForFolder()

  const name = folderId === null ? '' : folderName(folderId)
  $('empty-title').textContent = folderId === null ? 'Keine Dokumente vorhanden' : `Ordner "${name}" ist leer`
  $('empty-text').textContent = 'Laden Sie Dateien hoch oder legen Sie einen neuen Ordner an.'
  renderTreeContainer()
  updateSortIndicators()
  return data
}

function renderBreadcrumbForFolder() {
  renderBreadcrumb($('breadcrumb'), {
    path: pathFor(state.currentFolderId),
    onSelect: (id) => openFolder(id),
  })
}

async function runSearch(showInfo = true) {
  $('th-path').hidden = false
  const data = await loadFiles()
  renderBreadcrumb($('breadcrumb'), {
    searchQuery: state.searchQuery,
    onSelect: (id) => openFolder(id),
  })
  if (showInfo) {
    const count = data.files.length
    $('list-info').textContent =
      count === 1 ? '1 Treffer' : `${new Intl.NumberFormat('de-DE').format(count)} Treffer`
    $('list-info').classList.remove('hidden')
  }
  $('empty-title').textContent = 'Keine Treffer'
  $('empty-text').textContent = 'Für Ihre Suche wurden keine Dokumente gefunden.'
  updateFolderActions()
  renderTreeContainer()
  updateSortIndicators()
}

/* ============ File table ============ */

function renderFileRows(files) {
  const tbody = $('file-rows')
  tbody.innerHTML = ''
  const isSearch = Boolean(state.searchQuery)

  for (const file of files) {
    const meta = fileTypeMeta(file.original_name)

    const nameCell = el(
      'td',
      {},
      [
        el('div', { class: 'cell-name' }, [
          el('span', { class: 'file-icon', html: icons.file, style: `color: ${meta.color}` }),
          el('span', { class: 'file-name', text: file.original_name }),
        ]),
      ],
    )

    const row = el('tr', {}, [nameCell])

    if (isSearch) {
      const pathCell = el('td', { class: 'col-date' })
      const wrap = el('span', { class: 'file-path' })
      file.path.forEach((part, index) => {
        if (index > 0) wrap.append(el('span', { text: ' › ', class: 'crumb-sep' }))
        wrap.append(
          el('button', {
            class: 'crumb',
            type: 'button',
            text: part.name,
            onclick: () => openFolder(part.id),
          }),
        )
      })
      if (file.path.length === 0) wrap.append(el('span', { text: 'Startseite' }))
      pathCell.append(wrap)
      row.append(pathCell)
    }

    row.append(el('td', {}, [el('span', { class: 'badge', text: meta.label })]))
    row.append(el('td', { class: 'col-size', text: formatBytes(file.size) }))
    row.append(el('td', { class: 'col-date col-hide-mobile', text: formatDateDe(file.uploaded_at) }))

    // Row actions: download / rename / move / delete
    const actions = el('div', { class: 'row-actions' })

    actions.append(
      el('a', {
        class: 'icon-btn',
        href: api.downloadUrl(file.id),
        html: icons.download,
        'aria-label': `${file.original_name} herunterladen`,
        title: 'Herunterladen',
      }),
      el('button', {
        class: 'icon-btn',
        type: 'button',
        html: icons.pencil,
        'aria-label': `${file.original_name} umbenennen`,
        title: 'Umbenennen',
        onclick: () => openRenameDialog('file', file.id, file.original_name),
      }),
      el('button', {
        class: 'icon-btn',
        type: 'button',
        html: icons.move,
        'aria-label': `${file.original_name} verschieben`,
        title: 'Verschieben',
        onclick: () => openMoveDialog('file', file.id, file.folder_id),
      }),
      el('button', {
        class: 'icon-btn danger',
        type: 'button',
        html: icons.trash,
        'aria-label': `${file.original_name} löschen`,
        title: 'Löschen',
        onclick: () => handleDeleteFile(file),
      }),
    )

    row.append(el('td', { class: 'col-actions' }, [actions]))
    tbody.append(row)
  }

  $('empty-state').classList.toggle('hidden', files.length > 0)
}

function updateSortIndicators() {
  document.querySelectorAll('.file-table th.sortable').forEach((th) => {
    const indicator = th.querySelector('.sort-ind')
    if (th.dataset.sort === state.sort.key) {
      indicator.textContent = state.sort.dir === 'asc' ? '↑' : '↓'
    } else {
      indicator.textContent = ''
    }
  })
}

/* ============ Upload ============ */

function pickFiles() {
  const input = $('file-input')
  input.value = ''
  input.click()
}

async function handleFiles(fileList) {
  if (!fileList || fileList.length === 0) return
  try {
    const result = await api.upload(fileList, state.currentFolderId)
    const count = result.files.length
    toast(count === 1 ? '1 Datei wurde hochgeladen' : `${count} Dateien wurden hochgeladen`)
    await refreshAll()
  } catch (err) {
    toast(err.message, 'error')
  }
}

/* ============ Delete / rename / move ============ */

async function handleDeleteFile(file) {
  const confirmed = await showConfirm({
    title: 'Datei löschen?',
    text: `Möchten Sie "${file.original_name}" wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.`,
  })
  if (!confirmed) return
  try {
    await api.deleteFile(file.id)
    toast('Datei wurde gelöscht')
    await refreshAll()
  } catch (err) {
    toast(err.message, 'error')
  }
}

async function handleDeleteFolder(folder) {
  const confirmed = await showConfirm({
    title: 'Ordner löschen?',
    text: `Möchten Sie den Ordner "${folder.name}" wirklich löschen? Alle Unterordner und Dokumente werden ebenfalls gelöscht.`,
  })
  if (!confirmed) return
  try {
    await api.deleteFolder(folder.id)
    toast('Ordner wurde gelöscht')
    // If the deleted folder (or a child of it) is open, fall back to the root.
    if (descendantIds(folder.id).includes(state.currentFolderId)) {
      await openFolder(null)
    }
    await refreshAll()
  } catch (err) {
    toast(err.message, 'error')
  }
}

/* ---- Folder dialog (create / rename) ---- */

function openCreateDialog() {
  state.dialogMode = { mode: 'create' }
  $('dialog-folder-title').textContent = 'Neuer Ordner'
  $('folder-submit').textContent = 'Erstellen'
  $('folder-name').value = ''
  $('dialog-folder').showModal()
  $('folder-name').focus()
}

function openRenameDialog(kind, id, currentName) {
  state.dialogMode = { mode: 'rename', kind, id }
  $('dialog-folder-title').textContent = kind === 'folder' ? 'Ordner umbenennen' : 'Datei umbenennen'
  $('folder-submit').textContent = 'Speichern'
  $('folder-name').value = currentName
  $('dialog-folder').showModal()
  $('folder-name').select()
}

async function handleFolderDialogSubmit(event) {
  event.preventDefault()
  const mode = state.dialogMode
  if (!mode) return
  const name = $('folder-name').value.trim()
  if (!name) {
    toast('Bitte geben Sie einen Namen ein.', 'error')
    return
  }
  try {
    if (mode.mode === 'create') {
      await api.createFolder(name, state.currentFolderId)
      toast(`Ordner "${name}" wurde erstellt`)
    } else if (mode.kind === 'folder') {
      await api.renameFolder(mode.id, name)
      toast('Ordner wurde umbenannt')
    } else {
      await api.renameFile(mode.id, name)
      toast('Datei wurde umbenannt')
    }
    $('dialog-folder').close()
    await refreshAll()
  } catch (err) {
    toast(err.message, 'error')
  }
}

/* ---- Move dialog ---- */

function openMoveDialog(kind, id, currentParentId) {
  state.moveTarget = { kind, id }
  state.moveSelectedId = currentParentId === undefined ? null : currentParentId
  // A folder cannot be moved into itself or into one of its subfolders.
  const excluded = new Set(kind === 'folder' ? descendantIds(id) : [])

  const renderMove = () => {
    renderMoveOptions($('move-tree'), state.tree, {
      selectedId: state.moveSelectedId,
      excludedIds: excluded,
      onSelect: (folderId) => {
        state.moveSelectedId = folderId
        renderMove()
      },
    })
  }
  renderMove()
  $('dialog-move').showModal()
}

async function handleMoveConfirm() {
  const target = state.moveTarget
  if (!target) return
  try {
    if (target.kind === 'folder') {
      await api.moveFolder(target.id, state.moveSelectedId)
      toast('Ordner wurde verschoben')
    } else {
      await api.moveFile(target.id, state.moveSelectedId)
      toast('Datei wurde verschoben')
    }
    $('dialog-move').close()
    await refreshAll()
  } catch (err) {
    toast(err.message, 'error')
  }
}

/* ============ Auth flow ============ */

function showLogin() {
  $('login-view').classList.remove('hidden')
  $('app-view').classList.add('hidden')
}

async function enterApp() {
  $('login-view').classList.add('hidden')
  $('app-view').classList.remove('hidden')
  await Promise.all([refreshFolders(), refreshStats()])
  await openFolder(null)
}

async function handleLogin(event) {
  event.preventDefault()
  const errorBox = $('login-error')
  errorBox.classList.add('hidden')
  try {
    state.user = await api.login($('login-username').value, $('login-password').value)
    await enterApp()
  } catch (err) {
    errorBox.textContent = err.message
    errorBox.classList.remove('hidden')
  }
}

async function handleLogout() {
  try {
    await api.logout()
  } catch {
    // Ignore logout errors – the cookie is invalidated server-side anyway.
  }
  window.location.reload()
}

/* ============ Mobile sidebar ============ */

function closeMobileSidebar() {
  $('sidebar').classList.remove('open')
  const backdrop = $('backdrop')
  backdrop.hidden = true
  backdrop.classList.remove('show')
}

/* ============ Event wiring ============ */

function wireStaticEvents() {
  $('login-form').addEventListener('submit', handleLogin)
  $('logout-btn').addEventListener('click', handleLogout)

  // Sidebar
  $('new-folder-btn').addEventListener('click', () => {
    closeMobileSidebar()
    openCreateDialog()
  })

  // Actions for the currently opened folder
  $('folder-rename-btn').addEventListener('click', () => {
    openRenameDialog('folder', state.currentFolderId, folderName(state.currentFolderId))
  })
  $('folder-move-btn').addEventListener('click', () => {
    const folder = state.flatFolders.get(state.currentFolderId)
    if (folder) openMoveDialog('folder', folder.id, folder.parent_id)
  })
  $('folder-delete-btn').addEventListener('click', () => {
    handleDeleteFolder({ id: state.currentFolderId, name: folderName(state.currentFolderId) })
  })
  $('menu-btn').addEventListener('click', () => {
    $('sidebar').classList.add('open')
    $('backdrop').hidden = false
    $('backdrop').classList.add('show')
  })
  $('backdrop').addEventListener('click', closeMobileSidebar)

  // Upload
  $('upload-btn').addEventListener('click', pickFiles)
  $('file-input').addEventListener('change', (event) => handleFiles(event.target.files))

  // Drag & drop upload
  const content = $('content')
  let dragDepth = 0
  content.addEventListener('dragenter', (event) => {
    event.preventDefault()
    dragDepth += 1
    $('drop-overlay').classList.remove('hidden')
  })
  content.addEventListener('dragover', (event) => event.preventDefault())
  content.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) $('drop-overlay').classList.add('hidden')
  })
  content.addEventListener('drop', (event) => {
    event.preventDefault()
    dragDepth = 0
    $('drop-overlay').classList.add('hidden')
    handleFiles(event.dataTransfer?.files)
  })

  // Search (debounced)
  let searchTimer = null
  $('search-input').addEventListener('input', (event) => {
    clearTimeout(searchTimer)
    const query = event.target.value.trim()
    searchTimer = setTimeout(() => {
      state.searchQuery = query
      if (query) runSearch()
      else openFolder(state.currentFolderId)
    }, 300)
  })

  // Sorting
  document.querySelectorAll('.file-table th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort
      if (state.sort.key === key) {
        state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc'
      } else {
        state.sort = { key, dir: key === 'date' ? 'desc' : 'asc' }
      }
      updateSortIndicators()
      if (state.searchQuery) runSearch(false)
      else loadFiles()
    })
  })

  // Dialogs
  $('form-folder').addEventListener('submit', handleFolderDialogSubmit)
  $('move-confirm').addEventListener('click', handleMoveConfirm)
  document.querySelectorAll('dialog [data-close]').forEach((button) => {
    button.addEventListener('click', () => button.closest('dialog').close())
  })
}

/* ============ Init ============ */

async function init() {
  wireStaticEvents()
  try {
    state.user = await api.me()
    await enterApp()
  } catch {
    showLogin()
  }
}

init()
