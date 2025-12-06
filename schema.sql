-- Database Schema

CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT,
    tags TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    is_archived INTEGER DEFAULT 0,
    is_pinned INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS matrix_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    event_id TEXT UNIQUE NOT NULL,
    sender TEXT NOT NULL,
    content TEXT NOT NULL,
    msg_type TEXT DEFAULT 'm.text',
    timestamp DATETIME NOT NULL,
    is_encrypted INTEGER DEFAULT 0,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    edited_at TEXT,
    original_content TEXT,
    edit_count INTEGER DEFAULT 0,
    is_deleted INTEGER DEFAULT 0,
    deleted_at TEXT,
    deletion_reason TEXT
);

CREATE TABLE IF NOT EXISTS matrix_rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT UNIQUE NOT NULL,
    name TEXT,
    topic TEXT,
    avatar_url TEXT,
    last_message_timestamp DATETIME,
    unread_count INTEGER DEFAULT 0,
    is_direct INTEGER DEFAULT 0,
    preset TEXT,
    is_encrypted INTEGER DEFAULT 0,
    creator TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    matrix_id TEXT,
    avatar_url TEXT,
    notes TEXT,
    is_favorite INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT UNIQUE,
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    all_day INTEGER DEFAULT 0,
    color TEXT DEFAULT '#1976d2',
    recurrence_rule TEXT,
    reminder_minutes INTEGER,
    calendar_id TEXT DEFAULT 'default',
    is_deleted INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_notes_category ON notes(category);
CREATE INDEX IF NOT EXISTS idx_notes_created ON notes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_matrix_messages_room ON matrix_messages(room_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_matrix_messages_read ON matrix_messages(is_read);
CREATE INDEX IF NOT EXISTS idx_matrix_messages_event ON matrix_messages(event_id);
CREATE INDEX IF NOT EXISTS idx_matrix_messages_sender ON matrix_messages(sender);
CREATE INDEX IF NOT EXISTS idx_matrix_messages_deleted ON matrix_messages(is_deleted);
CREATE INDEX IF NOT EXISTS idx_matrix_rooms_last_message ON matrix_rooms(last_message_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_contacts_name ON contacts(name);
CREATE INDEX IF NOT EXISTS idx_calendar_events_time ON calendar_events(start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_calendar_events_uid ON calendar_events(uid);
CREATE INDEX IF NOT EXISTS idx_calendar_events_calendar ON calendar_events(calendar_id);
