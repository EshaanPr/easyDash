import "@testing-library/jest-dom";
import { vi, beforeEach } from "vitest";

// Mock Electron API
global.window = global.window || {};
global.window.electronAPI = {
  storeGet: vi.fn(),
  storeSet: vi.fn(),
  storeDelete: vi.fn(),
  storeClear: vi.fn(),
  dbQuery: vi.fn(),
  dbRun: vi.fn(),
  dbGet: vi.fn(),
  openExternalLink: vi.fn(),
  platform: "test",
  versions: {
    node: "18.0.0",
    chrome: "110.0.0",
    electron: "28.0.0",
  },
};

const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
global.localStorage = localStorageMock;

beforeEach(() => {
  vi.clearAllMocks();
});
