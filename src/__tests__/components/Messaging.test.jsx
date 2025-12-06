import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import Messaging from "../../components/Messaging/Messaging";
import database from "../../services/database";
import matrixService from "../../services/matrix";
import sqlite from "../../services/sqlite";

// Mock services
vi.mock("../../services/database");
vi.mock("../../services/matrix");
vi.mock("../../services/sqlite");

// Helper to render with Router context
const renderWithRouter = (component) => {
  return render(<BrowserRouter>{component}</BrowserRouter>);
};

describe("Messaging Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.get.mockResolvedValue(null);
    sqlite.getMatrixRooms.mockResolvedValue([]);
    sqlite.getMatrixMessages.mockResolvedValue([]);
    sqlite.getMatrixMessageCount.mockResolvedValue(0);
    matrixService.onNewMessage = vi.fn();
    matrixService.onMessageEdited = vi.fn();
    matrixService.onMessageDeleted = vi.fn();
    matrixService.onTypingUpdate = vi.fn();
    matrixService.offNewMessage = vi.fn();
    matrixService.offMessageEdited = vi.fn();
    matrixService.offMessageDeleted = vi.fn();
    matrixService.getRooms = vi.fn().mockResolvedValue([]);
    matrixService.getInvites = vi.fn().mockResolvedValue([]);
  });

  it("renders loading state initially", () => {
    renderWithRouter(<Messaging />);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("shows not connected message when no credentials", async () => {
    database.get.mockResolvedValue(null);

    renderWithRouter(<Messaging />);

    await waitFor(() => {
      expect(screen.getByText(/Matrix is not connected/i)).toBeInTheDocument();
    });
  });

  it("initializes Matrix when credentials exist", async () => {
    const mockCredentials = {
      homeserverUrl: "https://matrix.org",
      accessToken: "token123",
      userId: "@user:matrix.org",
    };

    database.get.mockResolvedValue(mockCredentials);
    matrixService.initialize.mockResolvedValue(true);
    sqlite.getMatrixRooms.mockResolvedValue([]);

    renderWithRouter(<Messaging />);

    await waitFor(() => {
      expect(matrixService.initialize).toHaveBeenCalledWith(
        mockCredentials.homeserverUrl,
        mockCredentials.accessToken,
        mockCredentials.userId,
      );
    });
  });

  it("displays rooms when connected", async () => {
    const mockCredentials = {
      homeserverUrl: "https://matrix.org",
      accessToken: "token123",
      userId: "@user:matrix.org",
    };

    const mockRooms = [
      { room_id: "!room1:matrix.org", name: "Test Room", topic: "" },
    ];

    database.get.mockResolvedValue(mockCredentials);
    matrixService.initialize.mockResolvedValue(true);
    sqlite.getMatrixRooms.mockResolvedValue(mockRooms);
    matrixService.getRooms.mockResolvedValue([]);

    renderWithRouter(<Messaging />);

    await waitFor(() => {
      expect(screen.getByText("Test Room")).toBeInTheDocument();
    });
  });
});
