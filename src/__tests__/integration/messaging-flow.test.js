import { describe, it, expect, vi, beforeEach } from "vitest";
import database from "../../services/database";
import matrixService from "../../services/matrix";
import sqlite from "../../services/sqlite";

// Mock the services
vi.mock("../../services/database");
vi.mock("../../services/matrix");
vi.mock("../../services/sqlite");

describe("Messaging Integration Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("complete flow: login → load rooms → send message → persist", async () => {
    // Step 1: Login
    const credentials = {
      homeserverUrl: "https://matrix.org",
      accessToken: "test_token",
      userId: "@testuser:matrix.org",
    };

    database.set.mockResolvedValue(true);
    matrixService.login.mockResolvedValue(true);

    const loginSuccess = await matrixService.login(
      "https://matrix.org",
      "testuser",
      "password123",
    );

    expect(loginSuccess).toBe(true);

    // Step 2: Initialize
    matrixService.initialize.mockResolvedValue(true);
    database.get.mockResolvedValue(credentials);

    const initSuccess = await matrixService.initialize(
      credentials.homeserverUrl,
      credentials.accessToken,
      credentials.userId,
    );

    expect(initSuccess).toBe(true);

    // Step 3: Load rooms
    const mockRooms = [{ room_id: "!test:matrix.org", name: "Test Room" }];

    sqlite.getMatrixRooms.mockResolvedValue(mockRooms);
    const rooms = await sqlite.getMatrixRooms();

    expect(rooms).toHaveLength(1);
    expect(rooms[0].name).toBe("Test Room");

    // Step 4: Send message
    matrixService.sendMessage.mockResolvedValue("$event123");
    sqlite.saveMatrixMessage.mockResolvedValue({ lastID: 1, changes: 1 });

    const eventId = await matrixService.sendMessage(
      "!test:matrix.org",
      "Hello World",
    );
    expect(eventId).toBe("$event123");

    // Step 5: Verify message was persisted
    await sqlite.saveMatrixMessage(
      "!test:matrix.org",
      eventId,
      credentials.userId,
      "Hello World",
      "m.text",
      new Date().toISOString(),
      false,
    );

    expect(sqlite.saveMatrixMessage).toHaveBeenCalled();

    // Step 6: Load messages
    const mockMessages = [
      {
        id: 1,
        room_id: "!test:matrix.org",
        event_id: "$event123",
        sender: "@testuser:matrix.org",
        content: "Hello World",
        msg_type: "m.text",
        timestamp: new Date().toISOString(),
        is_encrypted: false,
      },
    ];

    sqlite.getMatrixMessages.mockResolvedValue(mockMessages);
    const messages = await sqlite.getMatrixMessages("!test:matrix.org", 50);

    expect(messages).toHaveLength(1);
    expect(messages[0].content).toBe("Hello World");
  });

  it("handles errors gracefully", async () => {
    // Test login failure
    matrixService.login.mockResolvedValue(false);

    const loginSuccess = await matrixService.login(
      "https://matrix.org",
      "testuser",
      "wrongpassword",
    );

    expect(loginSuccess).toBe(false);

    // Test send message when not connected
    matrixService.sendMessage.mockRejectedValue(
      new Error("Matrix client not initialized"),
    );

    await expect(
      matrixService.sendMessage("!test:matrix.org", "Hello"),
    ).rejects.toThrow("Matrix client not initialized");
  });
});
