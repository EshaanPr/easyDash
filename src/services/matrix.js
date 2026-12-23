// Matrix service
class MatrixService {
  constructor() {
    this.isConnected = false;
    this.newMessageCallbacks = [];
    this.messageEditedCallbacks = [];
    this.messageDeletedCallbacks = [];
    this.initialized = false;
  }

  _setupEventListeners() {
    if (this.initialized || !window.electronAPI) return;

    window.electronAPI.matrixOnNewMessage((data) => {
      this.newMessageCallbacks.forEach((cb) => {
        try {
          cb(data);
        } catch (e) {
          console.error("Message callback error:", e);
        }
      });
    });

    window.electronAPI.matrixOnMessageEdited((data) => {
      this.messageEditedCallbacks.forEach((cb) => {
        try {
          cb(data);
        } catch (e) {
          console.error("Edit callback error:", e);
        }
      });
    });

    window.electronAPI.matrixOnMessageDeleted((data) => {
      this.messageDeletedCallbacks.forEach((cb) => {
        try {
          cb(data);
        } catch (e) {
          console.error("Delete callback error:", e);
        }
      });
    });

    this.initialized = true;
  }

  async initialize(homeserverUrl, accessToken, userId) {
    if (!window.electronAPI) {
      console.error("Electron API not available");
      return false;
    }

    try {
      const result = await window.electronAPI.matrixInitialize(
        homeserverUrl,
        accessToken,
        userId,
      );

      if (result.success) {
        this.isConnected = true;
        this._setupEventListeners();
        return true;
      }

      console.error("Matrix initialization failed:", result.error);
      this.isConnected = false;
      return false;
    } catch (error) {
      console.error("Matrix initialization error:", error);
      this.isConnected = false;
      return false;
    }
  }

  /**
   * Login to Matrix with username and password
   */
  async login(homeserverUrl, username, password) {
    if (!window.electronAPI) {
      throw new Error("Electron API not available");
    }

    const result = await window.electronAPI.matrixLogin(
      homeserverUrl,
      username,
      password,
    );

    if (result.success) {
      this.isConnected = true;
      this._setupEventListeners();
      return true;
    }

    throw new Error(result.error || "Login failed");
  }

  /**
   * How the saved login is protected on this computer, or null if unknown
   */
  async getCredentialStatus() {
    if (!window.electronAPI) return null;
    return await window.electronAPI.matrixCredentialStatus();
  }

  async sendMessage(roomId, message) {
    this._requireConnection();
    const result = await window.electronAPI.matrixSendMessage(roomId, message);
    if (!result.success)
      throw new Error(result.error || "Failed to send message");
    return { event_id: result.eventId };
  }

  async getRooms() {
    if (!this.isConnected || !window.electronAPI) return [];

    try {
      const result = await window.electronAPI.matrixGetRooms();
      if (!result.success) return [];

      return result.rooms.map((room) => ({
        roomId: room.roomId,
        name: room.name,
        getCanonicalAlias: () => null,
        currentState: {
          getStateEvents: (type, stateKey) => {
            if (type === "m.room.topic" && stateKey === "") {
              return room.topic
                ? { getContent: () => ({ topic: room.topic }) }
                : null;
            }
            return null;
          },
        },
        getMyMembership: () => "join",
        getJoinedMemberCount: () => room.joinedMemberCount || 2,
      }));
    } catch (error) {
      console.error("Error getting rooms:", error);
      return [];
    }
  }

  async editMessage(roomId, eventId, newContent) {
    this._requireConnection();
    if (!newContent?.trim()) throw new Error("Message content cannot be empty");

    const result = await window.electronAPI.matrixEditMessage(
      roomId,
      eventId,
      newContent,
    );
    if (!result.success)
      throw new Error(result.error || "Failed to edit message");
    return { event_id: result.eventId };
  }

  async deleteMessage(roomId, eventId, reason = null) {
    this._requireConnection();
    const result = await window.electronAPI.matrixDeleteMessage(
      roomId,
      eventId,
      reason,
    );
    if (!result.success)
      throw new Error(result.error || "Failed to delete message");
    return { event_id: result.eventId };
  }

  disconnect() {
    window.electronAPI
      ?.matrixDisconnect()
      .then(() => {
        this.isConnected = false;
      })
      .catch((error) => console.error("Error disconnecting:", error));
  }

  onNewMessage(callback) {
    if (typeof callback === "function") this.newMessageCallbacks.push(callback);
  }

  offNewMessage(callback) {
    const idx = this.newMessageCallbacks.indexOf(callback);
    if (idx > -1) this.newMessageCallbacks.splice(idx, 1);
  }

  onMessageEdited(callback) {
    if (typeof callback === "function")
      this.messageEditedCallbacks.push(callback);
  }

  offMessageEdited(callback) {
    const idx = this.messageEditedCallbacks.indexOf(callback);
    if (idx > -1) this.messageEditedCallbacks.splice(idx, 1);
  }

  onMessageDeleted(callback) {
    if (typeof callback === "function")
      this.messageDeletedCallbacks.push(callback);
  }

  offMessageDeleted(callback) {
    const idx = this.messageDeletedCallbacks.indexOf(callback);
    if (idx > -1) this.messageDeletedCallbacks.splice(idx, 1);
  }

  async createRoom(options) {
    this._requireConnection();
    const result = await window.electronAPI.matrixCreateRoom(options);
    if (!result.success)
      throw new Error(result.error || "Failed to create room");
    return result.room;
  }

  async joinRoom(roomIdOrAlias) {
    this._requireConnection();
    const result = await window.electronAPI.matrixJoinRoom(roomIdOrAlias);
    if (!result.success) throw new Error(result.error || "Failed to join room");
    return result.room;
  }

  async getInvites() {
    if (!this.isConnected || !window.electronAPI) return [];

    try {
      const result = await window.electronAPI.matrixGetInvites();
      return result.success ? result.invites || [] : [];
    } catch (error) {
      console.error("Error getting invites:", error);
      return [];
    }
  }

  async acceptInvite(roomId) {
    this._requireConnection();
    const result = await window.electronAPI.matrixAcceptInvite(roomId);
    if (!result.success)
      throw new Error(result.error || "Failed to accept invite");
    return true;
  }

  /**
   * Decline a room invitation
   */
  async declineInvite(roomId) {
    this._requireConnection();
    const result = await window.electronAPI.matrixDeclineInvite(roomId);
    if (!result.success)
      throw new Error(result.error || "Failed to decline invite");
    return true;
  }

  async leaveRoom(roomId) {
    this._requireConnection();
    const result = await window.electronAPI.matrixLeaveRoom(roomId);
    if (!result.success)
      throw new Error(result.error || "Failed to leave room");
    return true;
  }

  /**
   * Send a read receipt for a message
   */
  async sendReadReceipt(roomId, eventId) {
    if (!this.isConnected || !window.electronAPI) return false;

    try {
      const result = await window.electronAPI.matrixSendReadReceipt(
        roomId,
        eventId,
      );
      return result.success;
    } catch (error) {
      console.error("Error sending read receipt:", error);
      return false;
    }
  }

  async sendTyping(roomId, isTyping, timeout = 5000) {
    if (!this.isConnected || !window.electronAPI) return false;

    try {
      const result = await window.electronAPI.matrixSendTyping(
        roomId,
        isTyping,
        timeout,
      );
      return result.success;
    } catch (error) {
      console.error("Error sending typing indicator:", error);
      return false;
    }
  }

  onTypingUpdate(callback) {
    if (window.electronAPI && typeof callback === "function") {
      window.electronAPI.matrixOnTypingUpdate(callback);
    }
  }

  _requireConnection() {
    if (!this.isConnected) throw new Error("Matrix client not initialized");
    if (!window.electronAPI) throw new Error("Electron API not available");
  }
}

const matrixServiceInstance = new MatrixService();
export default matrixServiceInstance;
export { MatrixService };
