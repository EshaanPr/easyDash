// SQLite service
class SQLiteService {
  constructor() {
    this.isElectron =
      typeof window !== "undefined" && window.electronAPI?.dbQuery;
  }

  async query(sql, params = []) {
    if (!this.isElectron) {
      throw new Error("SQLite is only available in Electron");
    }
    return await window.electronAPI.dbQuery(sql, params);
  }

  async run(sql, params = []) {
    if (!this.isElectron) {
      throw new Error("SQLite is only available in Electron");
    }
    return await window.electronAPI.dbRun(sql, params);
  }

  async get(sql, params = []) {
    if (!this.isElectron) {
      throw new Error("SQLite is only available in Electron");
    }
    return await window.electronAPI.dbGet(sql, params);
  }

  // Notes
  async createNote(title, content, category = null, tags = []) {
    const result = await this.run(
      "INSERT INTO notes (title, content, category, tags) VALUES (?, ?, ?, ?)",
      [title, content, category, JSON.stringify(tags)],
    );
    return result.lastID;
  }

  async getNotes(filters = {}) {
    let sql = "SELECT * FROM notes WHERE is_archived = 0";
    const params = [];

    if (filters.category) {
      sql += " AND category = ?";
      params.push(filters.category);
    }

    if (filters.isPinned !== undefined) {
      sql += " AND is_pinned = ?";
      params.push(filters.isPinned ? 1 : 0);
    }

    sql += " ORDER BY is_pinned DESC, updated_at DESC";

    const notes = await this.query(sql, params);
    return notes.map((note) => ({
      ...note,
      tags: JSON.parse(note.tags || "[]"),
      is_archived: Boolean(note.is_archived),
      is_pinned: Boolean(note.is_pinned),
    }));
  }

  async getNote(id) {
    const note = await this.get("SELECT * FROM notes WHERE id = ?", [id]);
    if (note) {
      note.tags = JSON.parse(note.tags || "[]");
      note.is_archived = Boolean(note.is_archived);
      note.is_pinned = Boolean(note.is_pinned);
    }
    return note;
  }

  async updateNote(id, updates) {
    const fields = [];
    const params = [];

    if (updates.title !== undefined) {
      fields.push("title = ?");
      params.push(updates.title);
    }
    if (updates.content !== undefined) {
      fields.push("content = ?");
      params.push(updates.content);
    }
    if (updates.category !== undefined) {
      fields.push("category = ?");
      params.push(updates.category);
    }
    if (updates.tags !== undefined) {
      fields.push("tags = ?");
      params.push(JSON.stringify(updates.tags));
    }
    if (updates.is_pinned !== undefined) {
      fields.push("is_pinned = ?");
      params.push(updates.is_pinned ? 1 : 0);
    }

    fields.push("updated_at = CURRENT_TIMESTAMP");
    params.push(id);

    const sql = `UPDATE notes SET ${fields.join(", ")} WHERE id = ?`;
    return await this.run(sql, params);
  }

  async deleteNote(id) {
    return await this.run("DELETE FROM notes WHERE id = ?", [id]);
  }

  async archiveNote(id) {
    return await this.run("UPDATE notes SET is_archived = 1 WHERE id = ?", [
      id,
    ]);
  }

  async unarchiveNote(id) {
    return await this.run("UPDATE notes SET is_archived = 0 WHERE id = ?", [
      id,
    ]);
  }

  async togglePinNote(id) {
    return await this.run(
      "UPDATE notes SET is_pinned = NOT is_pinned WHERE id = ?",
      [id],
    );
  }

  // Matrix
  async saveMatrixMessage(
    roomId,
    eventId,
    sender,
    content,
    msgType = "m.text",
    timestamp,
    isEncrypted = false,
  ) {
    return await this.run(
      "INSERT OR IGNORE INTO matrix_messages (room_id, event_id, sender, content, msg_type, timestamp, is_encrypted) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        roomId,
        eventId,
        sender,
        content,
        msgType,
        timestamp,
        isEncrypted ? 1 : 0,
      ],
    );
  }

  async getMatrixMessages(roomId, limit = 50, offset = 0) {
    const messages = await this.query(
      "SELECT * FROM matrix_messages WHERE room_id = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?",
      [roomId, limit, offset],
    );
    return messages.reverse().map((msg) => ({
      ...msg,
      is_encrypted: msg.is_encrypted === 1,
      is_deleted: msg.is_deleted === 1,
      is_read: msg.is_read === 1,
    }));
  }

  async getMatrixMessageCount(roomId) {
    const result = await this.get(
      "SELECT COUNT(*) as count FROM matrix_messages WHERE room_id = ?",
      [roomId],
    );
    return result ? result.count : 0;
  }

  async markMessageAsRead(eventId) {
    return await this.run(
      "UPDATE matrix_messages SET is_read = 1 WHERE event_id = ?",
      [eventId],
    );
  }

  async markRoomMessagesAsRead(roomId) {
    return await this.run(
      "UPDATE matrix_messages SET is_read = 1 WHERE room_id = ?",
      [roomId],
    );
  }

  async editMatrixMessage(eventId, roomId, newContent) {
    const result = await this.run(
      `UPDATE matrix_messages
       SET content = ?,
           edited_at = CURRENT_TIMESTAMP,
           original_content = COALESCE(original_content, (SELECT content FROM matrix_messages WHERE event_id = ?)),
           edit_count = edit_count + 1
       WHERE event_id = ? AND room_id = ?`,
      [newContent, eventId, eventId, roomId],
    );
    return result;
  }

  async deleteMatrixMessage(eventId, roomId, reason = null) {
    const result = await this.run(
      `UPDATE matrix_messages
       SET is_deleted = 1,
           deleted_at = CURRENT_TIMESTAMP,
           deletion_reason = ?
       WHERE event_id = ? AND room_id = ?`,
      [reason, eventId, roomId],
    );
    return result;
  }

  async getMessageEditHistory(eventId) {
    const message = await this.get(
      "SELECT event_id, content, original_content, edited_at, edit_count FROM matrix_messages WHERE event_id = ?",
      [eventId],
    );
    return message;
  }

  async saveMatrixRoom(
    roomId,
    name,
    topic = null,
    avatarUrl = null,
    isDirect = false,
    preset = null,
    isEncrypted = false,
    creator = null,
  ) {
    return await this.run(
      `INSERT OR REPLACE INTO matrix_rooms
       (room_id, name, topic, avatar_url, is_direct, preset, is_encrypted, creator, last_message_timestamp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT last_message_timestamp FROM matrix_rooms WHERE room_id = ?), CURRENT_TIMESTAMP))`,
      [
        roomId,
        name,
        topic,
        avatarUrl,
        isDirect ? 1 : 0,
        preset,
        isEncrypted ? 1 : 0,
        creator,
        roomId,
      ],
    );
  }

  async getMatrixRooms() {
    const rooms = await this.query(
      "SELECT * FROM matrix_rooms ORDER BY last_message_timestamp DESC",
    );
    return rooms.map((room) => ({
      ...room,
      is_direct: Boolean(room.is_direct),
      is_encrypted: Boolean(room.is_encrypted),
    }));
  }

  async getMatrixRoom(roomId) {
    const room = await this.get(
      "SELECT * FROM matrix_rooms WHERE room_id = ?",
      [roomId],
    );
    if (room) {
      room.is_direct = Boolean(room.is_direct);
      room.is_encrypted = Boolean(room.is_encrypted);
    }
    return room;
  }

  // Contacts
  async createContact(contact) {
    return await this.run(
      "INSERT INTO contacts (name, email, phone, matrix_id, avatar_url, notes, is_favorite) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        contact.name,
        contact.email,
        contact.phone,
        contact.matrix_id,
        contact.avatar_url,
        contact.notes,
        contact.is_favorite ? 1 : 0,
      ],
    );
  }

  async getContacts(filters = {}) {
    let sql = "SELECT * FROM contacts";
    const params = [];

    if (filters.is_favorite) {
      sql += " WHERE is_favorite = 1";
    }

    sql += " ORDER BY name ASC";

    const contacts = await this.query(sql, params);
    return contacts.map((contact) => ({
      ...contact,
      is_favorite: Boolean(contact.is_favorite),
    }));
  }

  // Calendar
  async createCalendarEvent(event) {
    const uid =
      event.uid ||
      `${Date.now()}-${Math.random().toString(36).substr(2, 9)}@personal-dashboard`;
    const result = await this.run(
      `INSERT INTO calendar_events 
       (uid, title, description, location, start_time, end_time, all_day, color, recurrence_rule, reminder_minutes, calendar_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uid,
        event.title,
        event.description || null,
        event.location || null,
        event.start_time,
        event.end_time,
        event.all_day ? 1 : 0,
        event.color || "#1976d2",
        event.recurrence_rule || null,
        event.reminder_minutes || null,
        event.calendar_id || "default",
      ],
    );
    return { id: result.lastID, uid };
  }

  async getCalendarEvents(startDate, endDate, calendarId = null) {
    let sql = `SELECT * FROM calendar_events 
               WHERE is_deleted = 0 
               AND ((start_time >= ? AND start_time <= ?) 
                    OR (end_time >= ? AND end_time <= ?)
                    OR (start_time <= ? AND end_time >= ?))`;
    const params = [startDate, endDate, startDate, endDate, startDate, endDate];

    if (calendarId) {
      sql += " AND calendar_id = ?";
      params.push(calendarId);
    }

    sql += " ORDER BY start_time ASC";

    const events = await this.query(sql, params);
    return events.map((event) => ({
      ...event,
      all_day: Boolean(event.all_day),
      is_deleted: Boolean(event.is_deleted),
    }));
  }

  /**
   * Get all calendar events (for export)
   */
  async getAllCalendarEvents(calendarId = null) {
    let sql = "SELECT * FROM calendar_events WHERE is_deleted = 0";
    const params = [];

    if (calendarId) {
      sql += " AND calendar_id = ?";
      params.push(calendarId);
    }

    sql += " ORDER BY start_time ASC";

    const events = await this.query(sql, params);
    return events.map((event) => ({
      ...event,
      all_day: Boolean(event.all_day),
      is_deleted: Boolean(event.is_deleted),
    }));
  }

  async getCalendarEvent(id) {
    const event = await this.get(
      "SELECT * FROM calendar_events WHERE id = ? AND is_deleted = 0",
      [id],
    );
    if (event) {
      event.all_day = Boolean(event.all_day);
      event.is_deleted = Boolean(event.is_deleted);
    }
    return event;
  }

  async getCalendarEventByUid(uid) {
    const event = await this.get(
      "SELECT * FROM calendar_events WHERE uid = ?",
      [uid],
    );
    if (event) {
      event.all_day = Boolean(event.all_day);
      event.is_deleted = Boolean(event.is_deleted);
    }
    return event;
  }

  async updateCalendarEvent(id, updates) {
    const fields = [];
    const params = [];

    if (updates.title !== undefined) {
      fields.push("title = ?");
      params.push(updates.title);
    }
    if (updates.description !== undefined) {
      fields.push("description = ?");
      params.push(updates.description);
    }
    if (updates.location !== undefined) {
      fields.push("location = ?");
      params.push(updates.location);
    }
    if (updates.start_time !== undefined) {
      fields.push("start_time = ?");
      params.push(updates.start_time);
    }
    if (updates.end_time !== undefined) {
      fields.push("end_time = ?");
      params.push(updates.end_time);
    }
    if (updates.all_day !== undefined) {
      fields.push("all_day = ?");
      params.push(updates.all_day ? 1 : 0);
    }
    if (updates.color !== undefined) {
      fields.push("color = ?");
      params.push(updates.color);
    }
    if (updates.recurrence_rule !== undefined) {
      fields.push("recurrence_rule = ?");
      params.push(updates.recurrence_rule);
    }
    if (updates.reminder_minutes !== undefined) {
      fields.push("reminder_minutes = ?");
      params.push(updates.reminder_minutes);
    }
    if (updates.calendar_id !== undefined) {
      fields.push("calendar_id = ?");
      params.push(updates.calendar_id);
    }

    if (fields.length === 0) {
      return { changes: 0 };
    }

    fields.push("updated_at = CURRENT_TIMESTAMP");
    params.push(id);

    const sql = `UPDATE calendar_events SET ${fields.join(", ")} WHERE id = ?`;
    return await this.run(sql, params);
  }

  async deleteCalendarEvent(id) {
    return await this.run(
      "UPDATE calendar_events SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [id],
    );
  }

  async permanentlyDeleteCalendarEvent(id) {
    return await this.run("DELETE FROM calendar_events WHERE id = ?", [id]);
  }

  async importCalendarEvents(events) {
    let imported = 0;
    let updated = 0;
    let skipped = 0;

    for (const event of events) {
      try {
        if (event.uid) {
          const existing = await this.getCalendarEventByUid(event.uid);
          if (existing) {
            // Update existing event
            await this.updateCalendarEvent(existing.id, event);
            updated++;
          } else {
            // Create new event
            await this.createCalendarEvent(event);
            imported++;
          }
        } else {
          // No UID, create new event
          await this.createCalendarEvent(event);
          imported++;
        }
      } catch (error) {
        console.error("Failed to import event:", event.title, error);
        skipped++;
      }
    }

    return { imported, updated, skipped };
  }

  async getCalendarEventsForMonth(year, month) {
    const startDate = new Date(year, month, 1).toISOString();
    const endDate = new Date(year, month + 1, 0, 23, 59, 59).toISOString();
    return this.getCalendarEvents(startDate, endDate);
  }

  async getCalendarEventsForDay(year, month, day) {
    const startDate = new Date(year, month, day, 0, 0, 0).toISOString();
    const endDate = new Date(year, month, day, 23, 59, 59).toISOString();
    return this.getCalendarEvents(startDate, endDate);
  }
}

export default new SQLiteService();
