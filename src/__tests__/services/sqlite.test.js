import { describe, it, expect, vi, beforeEach } from "vitest";
import sqlite from "../../services/sqlite";

describe("SQLiteService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock electronAPI responses
    window.electronAPI.dbRun.mockResolvedValue({ lastID: 1, changes: 1 });
    window.electronAPI.dbQuery.mockResolvedValue([]);
    window.electronAPI.dbGet.mockResolvedValue(null);
  });

  describe("saveMatrixMessage", () => {
    it("should call dbRun with correct parameters", async () => {
      const roomId = "!test:matrix.org";
      const eventId = "$event123";
      const sender = "@user:matrix.org";
      const content = "Hello world";
      const msgType = "m.text";
      const timestamp = "2024-01-15T10:00:00Z";
      const isEncrypted = false;

      await sqlite.saveMatrixMessage(
        roomId,
        eventId,
        sender,
        content,
        msgType,
        timestamp,
        isEncrypted,
      );

      expect(window.electronAPI.dbRun).toHaveBeenCalledWith(
        expect.stringContaining("INSERT OR IGNORE INTO matrix_messages"),
        [roomId, eventId, sender, content, msgType, timestamp, 0],
      );
    });
  });

  describe("getMatrixMessages", () => {
    it("should return messages in correct format", async () => {
      const mockMessages = [
        {
          id: 1,
          room_id: "!test:matrix.org",
          event_id: "$event123",
          sender: "@user:matrix.org",
          content: "Hello",
          msg_type: "m.text",
          timestamp: "2024-01-15T10:00:00Z",
          is_encrypted: 0,
        },
      ];

      window.electronAPI.dbQuery.mockResolvedValue(mockMessages);

      const result = await sqlite.getMatrixMessages("!test:matrix.org", 50);

      expect(result).toHaveLength(1);
      expect(result[0].is_encrypted).toBe(false); // Converted from 0
    });
  });

  describe("saveMatrixRoom", () => {
    it("should save room metadata", async () => {
      await sqlite.saveMatrixRoom(
        "!room:matrix.org",
        "Test Room",
        "A test room",
        null, // avatarUrl
        true, // isDirect
        null, // preset
        false, // isEncrypted
        null, // creator
      );

      expect(window.electronAPI.dbRun).toHaveBeenCalledWith(
        expect.stringContaining("INSERT OR REPLACE INTO matrix_rooms"),
        expect.arrayContaining([
          "!room:matrix.org",
          "Test Room",
          "A test room",
          null,
          1,
        ]),
      );
    });
  });

  describe("getMatrixRooms", () => {
    it("should return rooms sorted by last message", async () => {
      const mockRooms = [
        {
          id: 1,
          room_id: "!room1:matrix.org",
          name: "Room 1",
          is_direct: 1,
        },
      ];

      window.electronAPI.dbQuery.mockResolvedValue(mockRooms);

      const result = await sqlite.getMatrixRooms();

      expect(result).toHaveLength(1);
      expect(result[0].is_direct).toBe(true); // Converted from 1
    });
  });
});
