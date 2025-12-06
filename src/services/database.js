// Database service for managing SQLite storage
// Note: In Electron renderer, we'll use IPC to communicate with main process for DB operations

class Database {
  constructor() {
    this.isElectron = typeof window !== "undefined" && window.electronAPI;
  }

  async get(key) {
    if (this.isElectron) {
      return await window.electronAPI.storeGet(key);
    }
    // Fallback to localStorage for web
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    } catch (error) {
      console.error(`Database.get('${key}') failed:`, error);
      return null;
    }
  }

  async set(key, value) {
    if (this.isElectron) {
      return await window.electronAPI.storeSet(key, value);
    }
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  }

  async delete(key) {
    if (this.isElectron) {
      return await window.electronAPI.storeDelete(key);
    }
    localStorage.removeItem(key);
    return true;
  }

  async clear() {
    if (this.isElectron) {
      return await window.electronAPI.storeClear();
    }
    localStorage.clear();
    return true;
  }
}

export default new Database();
