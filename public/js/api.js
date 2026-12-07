/**
 * Thin fetch wrapper around the DMS REST API.
 * Errors are thrown with the German server message so the UI can show them.
 */

async function request(url, options = {}) {
  const res = await fetch(url, options)
  let data = null
  try {
    data = await res.json()
  } catch {
    // Response without JSON body – keep null.
  }
  if (!res.ok) {
    throw new Error(data?.error ?? `Serverfehler (HTTP ${res.status})`)
  }
  return data
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  // Auth
  login: (username, password) => request('/api/auth/login', json('POST', { username, password })),
  logout: () => request('/api/auth/logout', json('POST', {})),
  me: () => request('/api/auth/me'),

  // Folders
  folders: () => request('/api/folders'),
  createFolder: (name, parentId) => request('/api/folders', json('POST', { name, parentId })),
  renameFolder: (id, name) => request(`/api/folders/${id}`, json('PUT', { name })),
  moveFolder: (id, parentId) => request(`/api/folders/${id}`, json('PUT', { parentId })),
  deleteFolder: (id) => request(`/api/folders/${id}`, json('DELETE', {})),

  // Files
  files: (params) => request(`/api/files?${new URLSearchParams(params)}`),
  upload: (fileList, folderId) => {
    const form = new FormData()
    form.append('folderId', folderId === null ? 'root' : String(folderId))
    for (const file of fileList) form.append('files', file)
    return request('/api/files', { method: 'POST', body: form })
  },
  renameFile: (id, name) => request(`/api/files/${id}`, json('PUT', { name })),
  moveFile: (id, folderId) => request(`/api/files/${id}`, json('PUT', { folderId })),
  deleteFile: (id) => request(`/api/files/${id}`, json('DELETE', {})),
  downloadUrl: (id) => `/api/files/${id}/download`,

  // Stats
  stats: () => request('/api/stats'),
}
