const { app, BrowserWindow, ipcMain, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('electron-store');
const sqlite3 = require('sqlite3').verbose();
const sdk = require('matrix-js-sdk');
const { createCredentialStore, CREDENTIALS_KEY } = require('./credentialStore');

// Init store with fallback for corrupted config
let store;
try {
  store = new Store();
} catch (error) {
  console.error('Store init failed:', error.message);
  app.whenReady().then(() => {
    try {
      const configPath = path.join(app.getPath('userData'), 'config.json');
      if (fs.existsSync(configPath)) {
        try {
          JSON.parse(fs.readFileSync(configPath, 'utf8'));
        } catch {
          fs.unlinkSync(configPath);
          store = new Store();
        }
      }
    } catch (e) {
      console.error('Config fix failed:', e.message);
    }
  });
  store = new Store({ defaults: {} });
}
const credentialStore = createCredentialStore({ store, safeStorage });
let mainWindow;
let db;
let matrixClient = null;

// SQL validation
const ALLOWED_TABLES = ['notes', 'matrix_messages', 'matrix_rooms', 'contacts', 'calendar_events', 'sqlite_sequence'];
const DANGEROUS_KEYWORDS = ['DROP', 'ALTER', 'CREATE', 'TRUNCATE', 'PRAGMA', 'ATTACH', 'DETACH'];

function validateSQL(sql) {
  const upperSQL = sql.trim().toUpperCase();

  for (const keyword of DANGEROUS_KEYWORDS) {
    if (upperSQL.includes(keyword)) {
      throw new Error(`SQL operation '${keyword}' is not allowed`);
    }
  }

  const tableRegex = /(?:FROM|INTO|UPDATE|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi;
  for (const match of [...sql.matchAll(tableRegex)]) {
    if (!ALLOWED_TABLES.includes(match[1].toLowerCase())) {
      throw new Error(`Access to table '${match[1]}' is not allowed`);
    }
  }
  return true;
}

// Matrix session validation
function verifyMatrixSession() {
  if (!matrixClient) throw new Error('Matrix client not initialized');
  try {
    if (!matrixClient.getUserId()) throw new Error('Invalid session');
  } catch {
    throw new Error('Matrix session invalid');
  }
  return true;
}

// Matrix ID validation
function validateRoomId(roomId) {
  if (typeof roomId !== 'string') throw new Error('Room ID must be a string');
  if (!roomId.length || roomId.length > 255) throw new Error('Invalid room ID length');
  if (!roomId.startsWith('!') && !roomId.startsWith('#')) throw new Error('Invalid room ID format');
  return true;
}

function validateEventId(eventId) {
  if (typeof eventId !== 'string') throw new Error('Event ID must be a string');
  if (!eventId.length || eventId.length > 255) throw new Error('Invalid event ID length');
  if (!eventId.startsWith('$')) throw new Error('Invalid event ID format');
  return true;
}

// Init SQLite database
function initDatabase() {
  const dbPath = path.join(app.getPath('userData'), 'personal-dashboard.db');
  
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) return console.error('Failed to open database:', err);
    console.log('Connected to SQLite at:', dbPath);
  });

  setTimeout(() => {
    runDatabaseMigrations(() => {
      const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      db.exec(schema, (err) => {
        if (err) console.error('Schema init failed:', err);
      });
    });
  }, 100);
}

// Database migrations
function runDatabaseMigrations(callback) {
  const allMigrations = [];

  const executeMigrations = () => {
    if (!allMigrations.length) return callback?.();
    let completed = 0;
    allMigrations.forEach((migration) => {
      db.run(migration, (err) => {
        completed++;
        if (err && !err.message.includes('already exists') && !err.message.includes('duplicate column')) {
          console.error('Migration failed:', err.message);
        }
        if (completed === allMigrations.length) callback?.();
      });
    });
  };

  db.all("PRAGMA table_info(matrix_rooms)", (err, columns) => {
    if (err) return callback?.();
    const cols = columns?.map(c => c.name) || [];
    if (!cols.includes('preset')) allMigrations.push("ALTER TABLE matrix_rooms ADD COLUMN preset TEXT");
    if (!cols.includes('is_encrypted')) allMigrations.push("ALTER TABLE matrix_rooms ADD COLUMN is_encrypted INTEGER DEFAULT 0");
    if (!cols.includes('creator')) allMigrations.push("ALTER TABLE matrix_rooms ADD COLUMN creator TEXT");

    db.all("PRAGMA table_info(matrix_messages)", (err, msgCols) => {
      if (err) return callback?.();
      const mcols = msgCols?.map(c => c.name) || [];
      if (!mcols.includes('is_read')) allMigrations.push("ALTER TABLE matrix_messages ADD COLUMN is_read INTEGER DEFAULT 0");
      if (!mcols.includes('edited_at')) allMigrations.push("ALTER TABLE matrix_messages ADD COLUMN edited_at TEXT");
      if (!mcols.includes('original_content')) allMigrations.push("ALTER TABLE matrix_messages ADD COLUMN original_content TEXT");
      if (!mcols.includes('edit_count')) allMigrations.push("ALTER TABLE matrix_messages ADD COLUMN edit_count INTEGER DEFAULT 0");
      if (!mcols.includes('is_deleted')) allMigrations.push("ALTER TABLE matrix_messages ADD COLUMN is_deleted INTEGER DEFAULT 0");
      if (!mcols.includes('deleted_at')) allMigrations.push("ALTER TABLE matrix_messages ADD COLUMN deleted_at TEXT");
      if (!mcols.includes('deletion_reason')) allMigrations.push("ALTER TABLE matrix_messages ADD COLUMN deletion_reason TEXT");

      db.all("PRAGMA table_info(calendar_events)", (err, calCols) => {
        if (!err && calCols?.length) {
          const ccols = calCols.map(c => c.name);
          if (!ccols.includes('uid')) {
            allMigrations.push("DROP TABLE IF EXISTS calendar_events");
            allMigrations.push("DROP INDEX IF EXISTS idx_calendar_events_time");
            allMigrations.push("DROP INDEX IF EXISTS idx_calendar_events_uid");
            allMigrations.push("DROP INDEX IF EXISTS idx_calendar_events_calendar");
          } else {
            if (!ccols.includes('color')) allMigrations.push("ALTER TABLE calendar_events ADD COLUMN color TEXT DEFAULT '#1976d2'");
            if (!ccols.includes('recurrence_rule')) allMigrations.push("ALTER TABLE calendar_events ADD COLUMN recurrence_rule TEXT");
            if (!ccols.includes('reminder_minutes')) allMigrations.push("ALTER TABLE calendar_events ADD COLUMN reminder_minutes INTEGER");
            if (!ccols.includes('calendar_id')) allMigrations.push("ALTER TABLE calendar_events ADD COLUMN calendar_id TEXT DEFAULT 'default'");
            if (!ccols.includes('is_deleted')) allMigrations.push("ALTER TABLE calendar_events ADD COLUMN is_deleted INTEGER DEFAULT 0");
          }
        }
        executeMigrations();
      });
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1024, minHeight: 768,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: process.env.NODE_ENV !== 'development',
      nativeWindowOpen: false,
    },
    icon: path.join(__dirname, 'assets/icon.png'),
  });

  // CSP headers
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
          "style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; " +
          "font-src 'self' data:; connect-src 'self' https:; frame-ancestors 'none';"
        ]
      }
    });
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist/index.html'));
  }

  mainWindow.on('closed', () => { mainWindow = null; });
}

// App lifecycle
app.whenReady().then(() => {
  try {
    credentialStore.migrate();
  } catch (e) {
    console.error('Matrix login migration failed:', e.message);
  }
  initDatabase();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// URL validation
function validateURL(url) {
  if (typeof url !== 'string') throw new Error('URL must be a string');
  url = url.trim();
  if (!url.length || url.length > 2048) throw new Error('Invalid URL length');
  try {
    const urlObj = new URL(url);
    if (!['http:', 'https:', 'mailto:'].includes(urlObj.protocol)) {
      throw new Error(`Protocol ${urlObj.protocol} not allowed`);
    }
    return urlObj.href;
  } catch {
    throw new Error('Invalid URL format');
  }
}

ipcMain.on('open-external-link', (event, url) => {
  try {
    require('electron').shell.openExternal(validateURL(url));
  } catch (e) {
    console.error('Invalid URL:', e.message);
  }
});

// Store key/value validation
function validateStoreKey(key) {
  if (typeof key !== 'string') throw new Error('Key must be a string');
  if (!key.length || key.length > 256) throw new Error('Invalid key length');
  if (key.includes('..') || key.includes('/') || key.includes('\\')) throw new Error('Invalid key format');
  // electron-store reads dots as nested paths, which would bypass token encryption
  if (key.startsWith(`${CREDENTIALS_KEY}.`)) throw new Error('Invalid key format');
  return key;
}

function validateStoreValue(value) {
  if (JSON.stringify(value).length > 10 * 1024 * 1024) throw new Error('Value too large (max 10MB)');
  return value;
}

// Rate limiting
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW = 60000;
const RATE_LIMIT_MAX = 100;

function checkRateLimit(handler, event) {
  const key = `${handler}:${event.sender.id}`;
  const now = Date.now();
  if (!rateLimitMap.has(key)) {
    rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }
  const limit = rateLimitMap.get(key);
  if (now > limit.resetTime) { limit.count = 1; limit.resetTime = now + RATE_LIMIT_WINDOW; return true; }
  if (limit.count >= RATE_LIMIT_MAX) throw new Error('Rate limit exceeded');
  limit.count++;
  return true;
}

// Store IPC handlers
ipcMain.handle('store-get', async (event, key) => {
  checkRateLimit('store-get', event);
  validateStoreKey(key);
  return key === CREDENTIALS_KEY ? credentialStore.get() : store.get(key);
});

ipcMain.handle('store-set', async (event, key, value) => {
  checkRateLimit('store-set', event);
  validateStoreKey(key);
  validateStoreValue(value);
  if (key === CREDENTIALS_KEY) credentialStore.save(value);
  else store.set(key, value);
  return true;
});

ipcMain.handle('store-delete', async (event, key) => {
  checkRateLimit('store-delete', event);
  validateStoreKey(key);
  if (key === CREDENTIALS_KEY) credentialStore.clear();
  else store.delete(key);
  return true;
});

ipcMain.handle('store-clear', async (event) => {
  checkRateLimit('store-clear', event);
  credentialStore.clear();
  store.clear();
  return true;
});

ipcMain.handle('matrix-credential-status', async () => credentialStore.status());

// SQL param sanitization
function sanitizeSQLParams(params) {
  if (!Array.isArray(params)) throw new Error('Params must be an array');
  if (params.length > 100) throw new Error('Too many params (max 100)');
  return params.map((p, i) => {
    if (p === null || typeof p === 'number' || typeof p === 'boolean') return p;
    if (typeof p === 'string') {
      if (p.length > 100000) throw new Error(`Param ${i} too long`);
      return p;
    }
    throw new Error(`Invalid param type at ${i}`);
  });
}

// DB IPC handlers
ipcMain.handle('db-query', async (event, sql, params = []) => {
  return new Promise((resolve, reject) => {
    try {
      validateSQL(sql);
      db.all(sql, sanitizeSQLParams(params), (err, rows) => err ? reject(err) : resolve(rows));
    } catch (e) { reject(e); }
  });
});

ipcMain.handle('db-run', async (event, sql, params = []) => {
  return new Promise((resolve, reject) => {
    try {
      validateSQL(sql);
      db.run(sql, sanitizeSQLParams(params), function(err) {
        err ? reject(err) : resolve({ lastID: this.lastID, changes: this.changes });
      });
    } catch (e) { reject(e); }
  });
});

ipcMain.handle('db-get', async (event, sql, params = []) => {
  return new Promise((resolve, reject) => {
    try {
      validateSQL(sql);
      db.get(sql, sanitizeSQLParams(params), (err, row) => err ? reject(err) : resolve(row || null));
    } catch (e) { reject(e); }
  });
});

// Cleanup on quit
app.on('before-quit', () => {
  if (matrixClient) { try { matrixClient.stopClient(); } catch {} }
  if (db) db.close();
});

// Matrix IPC Handlers
ipcMain.handle('matrix-initialize', async (event, homeserverUrl, accessToken, userId) => {
  try {
    console.log('Initializing Matrix client for user:', userId);

    matrixClient = sdk.createClient({
      baseUrl: homeserverUrl,
      accessToken: accessToken,
      userId: userId,
    });

    matrixClient.on('Room.timeline', async (event, room, toStartOfTimeline) => {
      if (toStartOfTimeline) return;
      const eventType = event.getType();
      const roomId = room.roomId;

      if (eventType === 'm.room.message') {
        try {
          const content = event.getContent();
          const sender = event.getSender();
          const timestamp = new Date(event.getTs()).toISOString();
          const eventId = event.getId();

          if (content['m.relates_to']?.rel_type === 'm.replace') {
            const originalEventId = content['m.relates_to'].event_id;
            const newContent = content['m.new_content']?.body || content.body;
            db.run(`UPDATE matrix_messages SET content = ?, edited_at = CURRENT_TIMESTAMP,
              original_content = COALESCE(original_content, (SELECT content FROM matrix_messages WHERE event_id = ?)),
              edit_count = edit_count + 1 WHERE event_id = ? AND room_id = ?`,
              [newContent, originalEventId, originalEventId, roomId], function(err) {
                if (!err && mainWindow && !mainWindow.isDestroyed()) {
                  mainWindow.webContents.send('matrix-message-edited', { roomId, eventId: originalEventId, newContent, editEventId: eventId });
                }
              });
          } else {
            db.run(`INSERT OR IGNORE INTO matrix_messages (room_id, event_id, sender, content, msg_type, timestamp, is_encrypted) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [roomId, eventId, sender, content.body || '', content.msgtype || 'm.text', timestamp, event.isEncrypted() ? 1 : 0], (err) => {
                if (!err && mainWindow && !mainWindow.isDestroyed()) {
                  mainWindow.webContents.send('matrix-new-message', { roomId, eventId, sender, content: content.body || '', msgType: content.msgtype || 'm.text', timestamp, isEncrypted: event.isEncrypted() });
                }
              });
            db.run(`INSERT OR REPLACE INTO matrix_rooms (room_id, name, last_message_timestamp) VALUES (?, COALESCE((SELECT name FROM matrix_rooms WHERE room_id = ?), ?), ?)`,
              [roomId, roomId, room.name || roomId, timestamp]);
          }
        } catch (e) { console.error('Message processing error:', e); }
      }

      if (eventType === 'm.room.redaction') {
        try {
          const redactedEventId = event.event.redacts;
          const reason = event.getContent().reason;
          db.run(`UPDATE matrix_messages SET is_deleted = 1, deleted_at = CURRENT_TIMESTAMP, deletion_reason = ? WHERE event_id = ? AND room_id = ?`,
            [reason || null, redactedEventId, roomId], function(err) {
              if (!err && mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('matrix-message-deleted', { roomId, eventId: redactedEventId, reason });
              }
            });
        } catch (e) { console.error('Redaction processing error:', e); }
      }
    });

    matrixClient.on('RoomMember.typing', (event, member) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('matrix-typing-update', { roomId: member.roomId, userId: member.userId, isTyping: member.typing });
      }
    });

    await matrixClient.startClient({ initialSyncLimit: 10 });

    console.log('Matrix client initialized successfully');
    return { success: true };

  } catch (error) {
    console.error('Matrix initialization error:', error);
    return {
      success: false,
      error: error.message || 'Failed to initialize Matrix client'
    };
  }
});

ipcMain.handle('matrix-login', async (event, homeserverUrl, username, password) => {
  try {
    console.log('Attempting Matrix login for user:', username);

    const tempClient = sdk.createClient({ baseUrl: homeserverUrl });

    const response = await tempClient.loginWithPassword(username, password);
    credentialStore.save({ homeserverUrl, accessToken: response.access_token, userId: response.user_id });

    matrixClient = sdk.createClient({ baseUrl: homeserverUrl, accessToken: response.access_token, userId: response.user_id });

    matrixClient.on('Room.timeline', async (event, room, toStartOfTimeline) => {
      if (toStartOfTimeline) return;
      const eventType = event.getType();
      const roomId = room.roomId;

      if (eventType === 'm.room.message') {
        try {
          const content = event.getContent();
          const sender = event.getSender();
          const timestamp = new Date(event.getTs()).toISOString();
          const eventId = event.getId();

          if (content['m.relates_to']?.rel_type === 'm.replace') {
            const originalEventId = content['m.relates_to'].event_id;
            const newContent = content['m.new_content']?.body || content.body;
            db.run(`UPDATE matrix_messages SET content = ?, edited_at = CURRENT_TIMESTAMP,
              original_content = COALESCE(original_content, (SELECT content FROM matrix_messages WHERE event_id = ?)),
              edit_count = edit_count + 1 WHERE event_id = ? AND room_id = ?`,
              [newContent, originalEventId, originalEventId, roomId], function(err) {
                if (!err && mainWindow && !mainWindow.isDestroyed()) {
                  mainWindow.webContents.send('matrix-message-edited', { roomId, eventId: originalEventId, newContent, editEventId: eventId });
                }
              });
          } else {
            db.run(`INSERT OR IGNORE INTO matrix_messages (room_id, event_id, sender, content, msg_type, timestamp, is_encrypted) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [roomId, eventId, sender, content.body || '', content.msgtype || 'm.text', timestamp, event.isEncrypted() ? 1 : 0], (err) => {
                if (!err && mainWindow && !mainWindow.isDestroyed()) {
                  mainWindow.webContents.send('matrix-new-message', { roomId, eventId, sender, content: content.body || '', msgType: content.msgtype || 'm.text', timestamp, isEncrypted: event.isEncrypted() });
                }
              });
            db.run(`INSERT OR REPLACE INTO matrix_rooms (room_id, name, last_message_timestamp) VALUES (?, COALESCE((SELECT name FROM matrix_rooms WHERE room_id = ?), ?), ?)`,
              [roomId, roomId, room.name || roomId, timestamp]);
          }
        } catch (e) { console.error('Message processing error:', e); }
      }

      if (eventType === 'm.room.redaction') {
        try {
          const redactedEventId = event.event.redacts;
          const reason = event.getContent().reason;
          db.run(`UPDATE matrix_messages SET is_deleted = 1, deleted_at = CURRENT_TIMESTAMP, deletion_reason = ? WHERE event_id = ? AND room_id = ?`,
            [reason || null, redactedEventId, roomId], function(err) {
              if (!err && mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('matrix-message-deleted', { roomId, eventId: redactedEventId, reason });
              }
            });
        } catch (e) { console.error('Redaction processing error:', e); }
      }
    });

    matrixClient.on('RoomMember.typing', (event, member) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('matrix-typing-update', { roomId: member.roomId, userId: member.userId, isTyping: member.typing });
      }
    });

    await matrixClient.startClient({ initialSyncLimit: 10 });

    return {
      success: true,
      accessToken: response.access_token,
      userId: response.user_id
    };

  } catch (error) {
    console.error('Matrix login error:', error);
    return {
      success: false,
      error: error.message || 'Login failed'
    };
  }
});

ipcMain.handle('matrix-get-rooms', async (event) => {
  try {
    verifyMatrixSession();

    const rooms = matrixClient.getRooms();

    const roomsData = rooms.map(room => {
      const roomName = room.name || room.getCanonicalAlias() || room.roomId;
      const topicEvent = room.currentState.getStateEvents('m.room.topic', '');
      const roomTopic = topicEvent ? topicEvent.getContent()?.topic : null;
      const isDirect = room.getMyMembership() === 'join' && room.getJoinedMemberCount() === 2;

      return {
        roomId: room.roomId,
        name: roomName,
        topic: roomTopic,
        avatarUrl: null,
        isDirect: isDirect,
        joinedMemberCount: room.getJoinedMemberCount()
      };
    });

    for (const r of roomsData) {
      db.run(`INSERT OR REPLACE INTO matrix_rooms (room_id, name, topic, avatar_url, is_direct, last_message_timestamp)
        VALUES (?, ?, ?, ?, ?, COALESCE((SELECT last_message_timestamp FROM matrix_rooms WHERE room_id = ?), CURRENT_TIMESTAMP))`,
        [r.roomId, r.name, r.topic, r.avatarUrl, r.isDirect ? 1 : 0, r.roomId]);
    }

    return { success: true, rooms: roomsData };

  } catch (error) {
    console.error('Failed to get rooms:', error);
    return { success: false, error: error.message || 'Failed to get rooms' };
  }
});

ipcMain.handle('matrix-send-message', async (event, roomId, message) => {
  try {
    verifyMatrixSession();
    validateRoomId(roomId);
    if (typeof message !== 'string' || !message.length) return { success: false, error: 'Message cannot be empty' };
    if (message.length > 10240) return { success: false, error: 'Message too long (max 10KB)' };

    const response = await matrixClient.sendEvent(roomId, 'm.room.message', { body: message, msgtype: 'm.text' }, '');
    const eventId = response.event_id;
    const userId = matrixClient.getUserId();
    const timestamp = new Date().toISOString();

    db.run(`INSERT OR IGNORE INTO matrix_messages (room_id, event_id, sender, content, msg_type, timestamp, is_encrypted) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [roomId, eventId, userId, message, 'm.text', timestamp, 0], (err) => {
        if (!err) {
          const room = matrixClient.getRoom(roomId);
          db.run(`INSERT OR REPLACE INTO matrix_rooms (room_id, name, last_message_timestamp) VALUES (?, COALESCE((SELECT name FROM matrix_rooms WHERE room_id = ?), ?), ?)`,
            [roomId, roomId, room?.name || roomId, timestamp]);
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('matrix-new-message', { roomId, eventId, sender: userId, content: message, msgType: 'm.text', timestamp, isEncrypted: false });
          }
        }
      });

    return { success: true, eventId };
  } catch (error) {
    const msg = (error.message || 'Failed to send').substring(0, 200);
    return { success: false, error: msg };
  }
});

ipcMain.handle('matrix-disconnect', async (event) => {
  try {
    if (matrixClient) {
      matrixClient.stopClient();
      matrixClient = null;
      console.log('Matrix client disconnected');
    }
    return { success: true };
  } catch (error) {
    console.error('Failed to disconnect Matrix client:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('matrix-edit-message', async (event, roomId, eventId, newContent) => {
  try {
    verifyMatrixSession();
    validateRoomId(roomId);
    validateEventId(eventId);

    const originalMessage = await new Promise((resolve, reject) => {
      db.get('SELECT * FROM matrix_messages WHERE event_id = ? AND room_id = ?', [eventId, roomId], (err, row) => err ? reject(err) : resolve(row));
    });

    if (!originalMessage) return { success: false, error: 'Message not found' };
    if (originalMessage.edit_count >= 5) return { success: false, error: 'Edit limit reached' };

    const content = {
      msgtype: 'm.text',
      body: '* ' + newContent,
      'm.new_content': { msgtype: 'm.text', body: newContent },
      'm.relates_to': { rel_type: 'm.replace', event_id: eventId }
    };

    const response = await matrixClient.sendEvent(roomId, 'm.room.message', content, '');

    await new Promise((resolve, reject) => {
      db.run(`UPDATE matrix_messages SET content = ?, edited_at = CURRENT_TIMESTAMP, original_content = COALESCE(original_content, ?), edit_count = edit_count + 1 WHERE event_id = ? AND room_id = ?`,
        [newContent, originalMessage.content, eventId, roomId], function(err) { err ? reject(err) : resolve(); });
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('matrix-message-edited', { roomId, eventId, newContent, editEventId: response.event_id });
    }

    return { success: true, eventId: response.event_id };
  } catch (error) {
    return { success: false, error: error.message || 'Failed to edit' };
  }
});

ipcMain.handle('matrix-delete-message', async (event, roomId, eventId, reason) => {
  try {
    verifyMatrixSession();
    validateRoomId(roomId);
    validateEventId(eventId);

    const response = await matrixClient.redactEvent(roomId, eventId, undefined, reason ? { reason } : undefined);

    await new Promise((resolve, reject) => {
      db.run(`UPDATE matrix_messages SET is_deleted = 1, deleted_at = CURRENT_TIMESTAMP, deletion_reason = ? WHERE event_id = ? AND room_id = ?`,
        [reason || null, eventId, roomId], function(err) { err ? reject(err) : resolve(); });
    });

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('matrix-message-deleted', { roomId, eventId, reason, redactionEventId: response.event_id });
    }

    return { success: true, eventId: response.event_id };
  } catch (error) {
    return { success: false, error: error.message || 'Failed to delete' };
  }
});

ipcMain.handle('matrix-create-room', async (event, options) => {
  try {
    verifyMatrixSession();

    const createOptions = {
      name: options.name,
      preset: options.preset || 'private_chat',
      visibility: options.preset === 'public_chat' ? 'public' : 'private',
    };
    if (options.topic) createOptions.topic = options.topic;
    if (options.invite?.length) createOptions.invite = options.invite;
    if (options.is_direct) createOptions.is_direct = true;

    const response = await matrixClient.createRoom(createOptions);
    const roomId = response.room_id;
    await new Promise(resolve => setTimeout(resolve, 500));

    const room = matrixClient.getRoom(roomId);
    const roomName = room?.name || options.name || roomId;

    db.run(`INSERT OR REPLACE INTO matrix_rooms (room_id, name, topic, avatar_url, is_direct, preset, is_encrypted, creator, last_message_timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [roomId, roomName, options.topic || null, null, options.is_direct ? 1 : 0, options.preset || 'private_chat', 0, matrixClient.getUserId()]);

    return { success: true, room: { roomId, name: roomName, topic: options.topic || null, isDirect: options.is_direct || false, preset: options.preset || 'private_chat' } };
  } catch (error) {
    return { success: false, error: error.message || 'Failed to create room' };
  }
});

ipcMain.handle('matrix-join-room', async (event, roomIdOrAlias) => {
  try {
    verifyMatrixSession();
    const response = await matrixClient.joinRoom(roomIdOrAlias);
    const roomId = response.roomId;
    await new Promise(resolve => setTimeout(resolve, 500));

    const room = matrixClient.getRoom(roomId);
    const roomName = room?.name || room?.getCanonicalAlias() || roomId;
    const topicEvent = room?.currentState.getStateEvents('m.room.topic', '');
    const roomTopic = topicEvent?.getContent()?.topic || null;
    const isDirect = room?.getMyMembership() === 'join' && room?.getJoinedMemberCount() === 2;

    db.run(`INSERT OR REPLACE INTO matrix_rooms (room_id, name, topic, avatar_url, is_direct, last_message_timestamp) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [roomId, roomName, roomTopic, null, isDirect ? 1 : 0]);

    return { success: true, room: { roomId, name: roomName, topic: roomTopic, isDirect } };
  } catch (error) {
    return { success: false, error: error.message || 'Failed to join room' };
  }
});

ipcMain.handle('matrix-get-invites', async (event) => {
  try {
    verifyMatrixSession();
    const invites = matrixClient.getRooms()
      .filter(room => room.getMyMembership() === 'invite')
      .map(room => ({
        roomId: room.roomId,
        name: room.name || room.getCanonicalAlias() || room.roomId,
        topic: room.currentState.getStateEvents('m.room.topic', '')?.getContent()?.topic || null,
        inviter: room.getDMInviter() || 'Unknown',
        isDirect: room.getDMInviter() !== null
      }));
    return { success: true, invites };
  } catch (error) {
    return { success: false, error: error.message, invites: [] };
  }
});

ipcMain.handle('matrix-accept-invite', async (event, roomId) => {
  try {
    verifyMatrixSession();
    await matrixClient.joinRoom(roomId);
    await new Promise(resolve => setTimeout(resolve, 500));

    const room = matrixClient.getRoom(roomId);
    const roomName = room?.name || room?.getCanonicalAlias() || roomId;
    const roomTopic = room?.currentState.getStateEvents('m.room.topic', '')?.getContent()?.topic || null;
    const isDirect = room?.getMyMembership() === 'join' && room?.getJoinedMemberCount() === 2;

    db.run(`INSERT OR REPLACE INTO matrix_rooms (room_id, name, topic, avatar_url, is_direct, last_message_timestamp) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [roomId, roomName, roomTopic, null, isDirect ? 1 : 0]);

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('matrix-decline-invite', async (event, roomId) => {
  try {
    verifyMatrixSession();
    await matrixClient.leave(roomId);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('matrix-send-read-receipt', async (event, roomId, eventId) => {
  try {
    verifyMatrixSession();
    validateRoomId(roomId);
    validateEventId(eventId);

    const room = matrixClient.getRoom(roomId);
    if (!room) return { success: false, error: 'Room not found' };

    const matrixEvent = room.findEventById(eventId);
    if (!matrixEvent) return { success: false, error: 'Event not found' };

    await matrixClient.sendReadReceipt(matrixEvent);
    db.run('UPDATE matrix_messages SET is_read = 1 WHERE event_id = ?', [eventId]);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('matrix-send-typing', async (event, roomId, isTyping, timeout = 5000) => {
  try {
    verifyMatrixSession();
    validateRoomId(roomId);
    await matrixClient.sendTyping(roomId, isTyping, timeout);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('matrix-leave-room', async (event, roomId) => {
  try {
    verifyMatrixSession();
    validateRoomId(roomId);
    await matrixClient.leave(roomId);
    await new Promise(resolve => db.run('DELETE FROM matrix_rooms WHERE room_id = ?', [roomId], resolve));
    await new Promise(resolve => db.run('DELETE FROM matrix_messages WHERE room_id = ?', [roomId], resolve));
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// Calendar IPC handlers
function parseICalContent(icsContent) {
  const events = [];
  const lines = icsContent.replace(/\r\n /g, '').replace(/\r\n\t/g, '').split(/\r?\n/);
  
  let currentEvent = null;
  let inEvent = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      currentEvent = {};
    } else if (line === 'END:VEVENT') {
      if (currentEvent && currentEvent.title && currentEvent.start_time) {
        // Set default end time if not provided
        if (!currentEvent.end_time) {
          currentEvent.end_time = currentEvent.start_time;
        }
        events.push(currentEvent);
      }
      currentEvent = null;
      inEvent = false;
    } else if (inEvent && currentEvent) {
      const colonIndex = line.indexOf(':');
      if (colonIndex > 0) {
        let key = line.substring(0, colonIndex);
        const value = line.substring(colonIndex + 1);
        
        // Handle parameters in key (e.g., DTSTART;VALUE=DATE:20240101)
        const semicolonIndex = key.indexOf(';');
        let params = {};
        if (semicolonIndex > 0) {
          const paramStr = key.substring(semicolonIndex + 1);
          key = key.substring(0, semicolonIndex);
          paramStr.split(';').forEach(p => {
            const [pk, pv] = p.split('=');
            params[pk] = pv;
          });
        }

        const unescape = v => v.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, '\n');
        if (key === 'UID') currentEvent.uid = value;
        else if (key === 'SUMMARY') currentEvent.title = unescape(value);
        else if (key === 'DESCRIPTION') currentEvent.description = unescape(value);
        else if (key === 'LOCATION') currentEvent.location = unescape(value);
        else if (key === 'DTSTART') { currentEvent.start_time = parseICalDateTime(value, params); currentEvent.all_day = params.VALUE === 'DATE'; }
        else if (key === 'DTEND') currentEvent.end_time = parseICalDateTime(value, params);
        else if (key === 'RRULE') currentEvent.recurrence_rule = value;
      }
    }
  }

  return events;
}

function parseICalDateTime(value, params = {}) {
  try {
    if (params.VALUE === 'DATE') {
      // All-day event: YYYYMMDD
      const year = value.substring(0, 4);
      const month = value.substring(4, 6);
      const day = value.substring(6, 8);
      return new Date(year, parseInt(month) - 1, day).toISOString();
    } else {
      // Date-time: YYYYMMDDTHHmmss or YYYYMMDDTHHmmssZ
      const year = value.substring(0, 4);
      const month = value.substring(4, 6);
      const day = value.substring(6, 8);
      const hour = value.substring(9, 11) || '00';
      const minute = value.substring(11, 13) || '00';
      const second = value.substring(13, 15) || '00';
      
      if (value.endsWith('Z')) {
        return new Date(Date.UTC(year, parseInt(month) - 1, day, hour, minute, second)).toISOString();
      } else {
        return new Date(year, parseInt(month) - 1, day, hour, minute, second).toISOString();
      }
    }
  } catch (error) {
    console.error('Failed to parse iCal datetime:', value, error);
    return new Date().toISOString();
  }
}

function generateICalContent(events) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Personal Dashboard//Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH'
  ];

  for (const event of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.uid || `${event.id}@personal-dashboard`}`);
    lines.push(`DTSTAMP:${formatICalDateTime(new Date())}`);
    
    if (event.all_day) {
      lines.push(`DTSTART;VALUE=DATE:${formatICalDate(new Date(event.start_time))}`);
      lines.push(`DTEND;VALUE=DATE:${formatICalDate(getAllDayExclusiveEnd(event))}`);
    } else {
      lines.push(`DTSTART:${formatICalDateTime(new Date(event.start_time))}`);
      lines.push(`DTEND:${formatICalDateTime(new Date(event.end_time))}`);
    }
    
    lines.push(`SUMMARY:${escapeICalText(event.title)}`);
    
    if (event.description) {
      lines.push(`DESCRIPTION:${escapeICalText(event.description)}`);
    }
    if (event.location) {
      lines.push(`LOCATION:${escapeICalText(event.location)}`);
    }
    if (event.recurrence_rule) {
      lines.push(`RRULE:${event.recurrence_rule}`);
    }
    
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// iCalendar's all-day DTEND is exclusive: it names the day after the last day.
// Imported events already end at that midnight; events made in the app end at 23:59.
function getAllDayExclusiveEnd(event) {
  const start = new Date(event.start_time);
  const end = new Date(event.end_time);
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  if (end > start && end.getTime() === endDay.getTime()) return end;
  return new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
}

function formatICalDateTime(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function formatICalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

function escapeICalText(text) {
  if (!text) return '';
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

ipcMain.handle('calendar-import-file', async (event) => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Calendar File',
      filters: [
        { name: 'iCalendar Files', extensions: ['ics', 'ical', 'ifb', 'icalendar'] },
        { name: 'All Files', extensions: ['*'] }
      ],
      properties: ['openFile']
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }

    const filePath = result.filePaths[0];
    const content = fs.readFileSync(filePath, 'utf8');
    const events = parseICalContent(content);

    console.log(`Parsed ${events.length} events from ${filePath}`);

    return {
      success: true,
      events: events,
      filePath: filePath
    };

  } catch (error) {
    console.error('Failed to import calendar file:', error);
    return {
      success: false,
      error: error.message || 'Failed to import calendar file'
    };
  }
});

ipcMain.handle('calendar-export-file', async (event, events) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Calendar',
      defaultPath: `calendar-export-${new Date().toISOString().split('T')[0]}.ics`,
      filters: [
        { name: 'iCalendar Files', extensions: ['ics'] }
      ]
    });

    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }

    const icsContent = generateICalContent(events);
    fs.writeFileSync(result.filePath, icsContent, 'utf8');

    console.log(`Exported ${events.length} events to ${result.filePath}`);

    return {
      success: true,
      filePath: result.filePath,
      eventCount: events.length
    };

  } catch (error) {
    console.error('Failed to export calendar file:', error);
    return {
      success: false,
      error: error.message || 'Failed to export calendar file'
    };
  }
});
