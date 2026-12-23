const { contextBridge, ipcRenderer } = require('electron');

// Secure bridge between main and renderer processes
contextBridge.exposeInMainWorld('electronAPI', {
  // Store
  storeGet: (key) => ipcRenderer.invoke('store-get', key),
  storeSet: (key, value) => ipcRenderer.invoke('store-set', key, value),
  storeDelete: (key) => ipcRenderer.invoke('store-delete', key),
  storeClear: () => ipcRenderer.invoke('store-clear'),

  // Database
  dbQuery: (sql, params) => ipcRenderer.invoke('db-query', sql, params),
  dbRun: (sql, params) => ipcRenderer.invoke('db-run', sql, params),
  dbGet: (sql, params) => ipcRenderer.invoke('db-get', sql, params),

  // Matrix
  matrixLogin: (homeserverUrl, username, password) => ipcRenderer.invoke('matrix-login', homeserverUrl, username, password),
  matrixInitialize: (homeserverUrl, accessToken, userId) => ipcRenderer.invoke('matrix-initialize', homeserverUrl, accessToken, userId),
  matrixCredentialStatus: () => ipcRenderer.invoke('matrix-credential-status'),
  matrixGetRooms: () => ipcRenderer.invoke('matrix-get-rooms'),
  matrixSendMessage: (roomId, message) => ipcRenderer.invoke('matrix-send-message', roomId, message),
  matrixEditMessage: (roomId, eventId, newContent) => ipcRenderer.invoke('matrix-edit-message', roomId, eventId, newContent),
  matrixDeleteMessage: (roomId, eventId, reason) => ipcRenderer.invoke('matrix-delete-message', roomId, eventId, reason),
  matrixDisconnect: () => ipcRenderer.invoke('matrix-disconnect'),
  matrixOnNewMessage: (cb) => ipcRenderer.on('matrix-new-message', (e, data) => cb(data)),
  matrixOnMessageEdited: (cb) => ipcRenderer.on('matrix-message-edited', (e, data) => cb(data)),
  matrixOnMessageDeleted: (cb) => ipcRenderer.on('matrix-message-deleted', (e, data) => cb(data)),
  matrixCreateRoom: (options) => ipcRenderer.invoke('matrix-create-room', options),
  matrixJoinRoom: (roomIdOrAlias) => ipcRenderer.invoke('matrix-join-room', roomIdOrAlias),
  matrixGetInvites: () => ipcRenderer.invoke('matrix-get-invites'),
  matrixAcceptInvite: (roomId) => ipcRenderer.invoke('matrix-accept-invite', roomId),
  matrixDeclineInvite: (roomId) => ipcRenderer.invoke('matrix-decline-invite', roomId),
  matrixSendReadReceipt: (roomId, eventId) => ipcRenderer.invoke('matrix-send-read-receipt', roomId, eventId),
  matrixSendTyping: (roomId, isTyping, timeout) => ipcRenderer.invoke('matrix-send-typing', roomId, isTyping, timeout),
  matrixOnTypingUpdate: (cb) => ipcRenderer.on('matrix-typing-update', (e, data) => cb(data)),
  matrixLeaveRoom: (roomId) => ipcRenderer.invoke('matrix-leave-room', roomId),

  // Platform
  platform: process.platform,
  versions: { node: process.versions.node, chrome: process.versions.chrome, electron: process.versions.electron },

  // Utilities
  openExternalLink: (url) => ipcRenderer.send('open-external-link', url),

  // Calendar
  calendarImportFile: () => ipcRenderer.invoke('calendar-import-file'),
  calendarExportFile: (events) => ipcRenderer.invoke('calendar-export-file', events),
});
