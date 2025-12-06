import { describe, it, expect, vi, beforeEach } from "vitest";
import { MatrixService } from "../../services/matrix";

describe("MatrixService", () => {
  let matrixService;

  beforeEach(() => {
    matrixService = new MatrixService();
    vi.clearAllMocks();

    // Mock window.electronAPI
    window.electronAPI = {
      matrixInitialize: vi.fn(),
      matrixLogin: vi.fn(),
      matrixSendMessage: vi.fn(),
      matrixGetRooms: vi.fn(),
      matrixDisconnect: vi.fn(),
      matrixOnNewMessage: vi.fn(),
      matrixOnMessageEdited: vi.fn(),
      matrixOnMessageDeleted: vi.fn(),
    };
  });

  describe("initialize", () => {
    it("should return true on successful initialization", async () => {
      window.electronAPI.matrixInitialize.mockResolvedValue({ success: true });

      const result = await matrixService.initialize(
        "https://matrix.org",
        "token",
        "@user:matrix.org",
      );

      expect(result).toBe(true);
      expect(matrixService.isConnected).toBe(true);
    });

    it("should return false when initialization fails", async () => {
      window.electronAPI.matrixInitialize.mockResolvedValue({
        success: false,
        error: "Failed",
      });

      const result = await matrixService.initialize(
        "https://matrix.org",
        "token",
        "@user:matrix.org",
      );

      expect(result).toBe(false);
      expect(matrixService.isConnected).toBe(false);
    });

    it("should return false when electronAPI is not available", async () => {
      window.electronAPI = undefined;

      const result = await matrixService.initialize(
        "https://matrix.org",
        "token",
        "@user:matrix.org",
      );

      expect(result).toBe(false);
    });
  });

  describe("sendMessage", () => {
    it("should throw error when not connected", async () => {
      matrixService.isConnected = false;

      await expect(
        matrixService.sendMessage("!room:matrix.org", "Hello"),
      ).rejects.toThrow("Matrix client not initialized");
    });

    it("should send message successfully when connected", async () => {
      matrixService.isConnected = true;
      window.electronAPI.matrixSendMessage.mockResolvedValue({
        success: true,
        eventId: "$event123",
      });

      const result = await matrixService.sendMessage(
        "!room:matrix.org",
        "Hello",
      );

      expect(result).toEqual({ event_id: "$event123" });
    });
  });

  describe("getRooms", () => {
    it("should return empty array when not connected", async () => {
      matrixService.isConnected = false;

      const rooms = await matrixService.getRooms();
      expect(rooms).toEqual([]);
    });

    it("should return rooms when connected", async () => {
      matrixService.isConnected = true;
      window.electronAPI.matrixGetRooms.mockResolvedValue({
        success: true,
        rooms: [{ roomId: "!room:matrix.org", name: "Test Room" }],
      });

      const rooms = await matrixService.getRooms();

      expect(rooms).toHaveLength(1);
      expect(rooms[0].roomId).toBe("!room:matrix.org");
    });
  });

  describe("disconnect", () => {
    it("should disconnect and set isConnected to false", async () => {
      matrixService.isConnected = true;
      window.electronAPI.matrixDisconnect.mockResolvedValue({ success: true });

      matrixService.disconnect();

      // disconnect is async but doesn't await, so we wait a tick
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(matrixService.isConnected).toBe(false);
    });
  });

  describe("callback registration", () => {
    it("should register new message callback", () => {
      const callback = vi.fn();
      matrixService.onNewMessage(callback);

      expect(matrixService.newMessageCallbacks).toContain(callback);
    });

    it("should unregister new message callback", () => {
      const callback = vi.fn();
      matrixService.onNewMessage(callback);
      matrixService.offNewMessage(callback);

      expect(matrixService.newMessageCallbacks).not.toContain(callback);
    });
  });
});
