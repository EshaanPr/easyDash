import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Paper,
  TextField,
  List,
  ListItem,
  ListItemText,
  Typography,
  Button,
  Divider,
  IconButton,
  CircularProgress,
  Alert,
  Snackbar,
  Chip,
  Avatar,
  ListItemAvatar,
  InputAdornment,
  Tooltip,
  Badge,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import SendIcon from "@mui/icons-material/Send";
import SearchIcon from "@mui/icons-material/Search";
import SettingsIcon from "@mui/icons-material/Settings";
import AddIcon from "@mui/icons-material/Add";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import NotificationsIcon from "@mui/icons-material/Notifications";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";
import matrixService from "../../services/matrix";
import sqlite from "../../services/sqlite";
import database from "../../services/database";
import { DateTime } from "luxon";
import CreateRoomDialog from "./CreateRoomDialog";
import JoinRoomDialog from "./JoinRoomDialog";
import MessageBubble from "./MessageBubble";
import DeleteConfirmDialog from "./DeleteConfirmDialog";
import { useDebounce } from "../../utils/debounce";
import { validateAndSanitizeMessage } from "../../utils/sanitize";

function Messaging() {
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "info",
  });
  const [currentUserId, setCurrentUserId] = useState(null);
  const [createRoomDialogOpen, setCreateRoomDialogOpen] = useState(false);
  const [joinRoomDialogOpen, setJoinRoomDialogOpen] = useState(false);
  const [invitations, setInvitations] = useState([]);
  const [showInvitations, setShowInvitations] = useState(false);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState(null);
  const [messageOffset, setMessageOffset] = useState(0);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalMessageCount, setTotalMessageCount] = useState(0);
  const [typingUsers, setTypingUsers] = useState([]);

  // Refs for auto-scroll and typing indicator
  const messagesEndRef = useRef(null);
  const messageContainerRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const selectedRoomRef = useRef(selectedRoom);
  const currentUserIdRef = useRef(currentUserId);
  // Refs for functions used in event listeners
  const loadRoomsRef = useRef(null);
  const loadMessagesForRoomRef = useRef(null);
  const showSnackbarRef = useRef(null);
  const messageReloadTimeoutRef = useRef(null);
  const lastProcessedEventIdRef = useRef(new Set());
  const pendingReloadRoomIdRef = useRef(null);

  // Initialize Matrix on component mount
  useEffect(() => {
    initializeMatrix();

    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (messageReloadTimeoutRef.current) clearTimeout(messageReloadTimeoutRef.current);
    };
  }, []);

  // Load invitations when connected
  useEffect(() => {
    if (connected) {
      loadInvitations();
    }
  }, [connected]);

  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  const filteredRooms = useMemo(() => {
    if (!debouncedSearchQuery.trim()) {
      return rooms;
    }
    const query = debouncedSearchQuery.toLowerCase();
    return rooms.filter(
      (room) =>
        room.name.toLowerCase().includes(query) ||
        (room.topic && room.topic.toLowerCase().includes(query)),
    );
  }, [debouncedSearchQuery, rooms]);

  useEffect(() => {
    selectedRoomRef.current = selectedRoom;
  }, [selectedRoom]);

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const showSnackbar = useCallback((message, severity = "info") => {
    setSnackbar({ open: true, message, severity });
  }, []);

  useEffect(() => {
    showSnackbarRef.current = showSnackbar;
  }, [showSnackbar]);

  /**
   * Initialize Matrix client with saved credentials
   */
  const initializeMatrix = async () => {
    try {
      setLoading(true);
      const credentials = await database.get("matrix_credentials");

      if (credentials && credentials.accessToken) {
        setCurrentUserId(credentials.userId);

        const success = await matrixService.initialize(
          credentials.homeserverUrl,
          credentials.accessToken,
          credentials.userId,
        );

        if (success) {
          setConnected(true);
          await loadRooms();
          showSnackbar("Connected to Matrix successfully", "success");
        } else {
          setConnected(false);
          showSnackbar(
            "Failed to connect to Matrix. Please check Settings.",
            "warning",
          );
        }
      } else {
        setConnected(false);
        showSnackbar(
          "Matrix not configured. Please go to Settings to connect.",
          "info",
        );
      }
    } catch (error) {
      if (process.env.NODE_ENV === "development") console.error("Matrix init error:", error);
      setConnected(false);
      showSnackbar(process.env.NODE_ENV === "development" ? error.message : "Failed to initialize Matrix", "error");
    } finally {
      setLoading(false);
    }
  };

  /**
   * Load rooms from cache and sync with Matrix server
   * Memoized to prevent unnecessary calls
   */
  const loadRooms = useCallback(async () => {
    try {
      const cachedRooms = await sqlite.getMatrixRooms();
      if (cachedRooms.length > 0) {
        setRooms(cachedRooms);
      }

      // Then sync with Matrix server for latest data
      const matrixRooms = await matrixService.getRooms();

      if (!matrixRooms || matrixRooms.length === 0) {
        if (cachedRooms.length === 0) {
          showSnackbar(
            "No rooms found. Create or join rooms in your Matrix client.",
            "info",
          );
        }
        return;
      }

      for (const room of matrixRooms) {
        const roomName = room.name || room.getCanonicalAlias() || room.roomId;
        const roomTopic =
          room.currentState.getStateEvents("m.room.topic", "")?.getContent()
            ?.topic || null;
        const isDirect =
          room.getMyMembership() === "join" &&
          room.getJoinedMemberCount() === 2;

        await sqlite.saveMatrixRoom(
          room.roomId,
          roomName,
          roomTopic,
          null,
          isDirect,
        );
      }

      // Reload from database to get consistent format
      const updatedRooms = await sqlite.getMatrixRooms();
      setRooms(updatedRooms);
    } catch (error) {
      console.error("Failed to load rooms:", error);
      showSnackbar("Failed to load rooms: " + error.message, "error");
    }
  }, [showSnackbar]);

  const handleRefreshRooms = async () => {
    if (!connected) {
      showSnackbar("Not connected to Matrix", "warning");
      return;
    }

    try {
      setRefreshing(true);
      await loadRooms();
      showSnackbar("Rooms refreshed successfully", "success");
    } catch (error) {
      console.error("Failed to refresh rooms:", error);
      showSnackbar("Failed to refresh rooms", "error");
    } finally {
      setRefreshing(false);
    }
  };

  const loadMessagesForRoom = useCallback(
    async (roomId, reset = true) => {
      try {
        if (reset) {
          setLoadingMessages(true);
          setMessageOffset(0);
        }

        const limit = 50;
        const offset = reset ? 0 : messageOffset;

        // Load from SQLite with pagination
        const cachedMessages = await sqlite.getMatrixMessages(
          roomId,
          limit,
          offset,
        );

        const totalCount = await sqlite.getMatrixMessageCount(roomId);
        setTotalMessageCount(totalCount);
        setHasMoreMessages(offset + cachedMessages.length < totalCount);

        if (reset) {
          setMessages(cachedMessages);
        } else {
          // Prepend older messages
          setMessages((prev) => [...cachedMessages, ...prev]);
        }
      } catch (error) {
        console.error("Failed to load messages:", error);
        showSnackbar("Failed to load messages: " + error.message, "error");
        if (reset) {
          setMessages([]);
        }
      } finally {
        if (reset) {
          setLoadingMessages(false);
        }
      }
    },
    [showSnackbar, messageOffset],
  );

  useEffect(() => {
    loadRoomsRef.current = loadRooms;
  }, [loadRooms]);

  useEffect(() => {
    loadMessagesForRoomRef.current = loadMessagesForRoom;
  }, [loadMessagesForRoom]);

  const loadMoreMessages = async () => {
    if (!selectedRoom || !hasMoreMessages || loadingMore) {
      return;
    }

    try {
      setLoadingMore(true);
      const newOffset = messageOffset + 50;
      setMessageOffset(newOffset);

      const limit = 50;
      const olderMessages = await sqlite.getMatrixMessages(
        selectedRoom.room_id,
        limit,
        newOffset,
      );

      // Check if there are more messages after this batch
      setHasMoreMessages(newOffset + olderMessages.length < totalMessageCount);

      // Prepend older messages to the beginning of the array
      setMessages((prev) => [...olderMessages, ...prev]);

      showSnackbar(`Loaded ${olderMessages.length} older messages`, "success");
    } catch (error) {
      console.error("Failed to load more messages:", error);
      showSnackbar("Failed to load more messages", "error");
    } finally {
      setLoadingMore(false);
    }
  };

  const setupEventListeners = useCallback(() => {
    const handleNewMessage = async (messageData) => {
      const eventId = messageData.eventId;
      const roomId = messageData.roomId;

      if (eventId && lastProcessedEventIdRef.current.has(eventId)) {
        return;
      }

      if (eventId) {
        lastProcessedEventIdRef.current.add(eventId);
        if (lastProcessedEventIdRef.current.size > 100) {
          const firstId = lastProcessedEventIdRef.current.values().next().value;
          lastProcessedEventIdRef.current.delete(firstId);
        }
      }

      if (
        selectedRoomRef.current &&
        roomId === selectedRoomRef.current.room_id
      ) {
        if (messageReloadTimeoutRef.current) {
          clearTimeout(messageReloadTimeoutRef.current);
        }
        pendingReloadRoomIdRef.current = roomId;
        messageReloadTimeoutRef.current = setTimeout(async () => {
          if (
            loadMessagesForRoomRef.current &&
            pendingReloadRoomIdRef.current === roomId
          ) {
            await loadMessagesForRoomRef.current(roomId);
            pendingReloadRoomIdRef.current = null;
          }
        }, 150);
      }

      if (
        !selectedRoomRef.current ||
        roomId !== selectedRoomRef.current.room_id
      ) {
        setTimeout(() => {
          loadRoomsRef.current?.().catch(() => {});
        }, 100);
      }
    };

    const handleMessageEdited = async (editData) => {
      if (
        selectedRoomRef.current &&
        editData.roomId === selectedRoomRef.current.room_id
      ) {
        await loadMessagesForRoomRef.current?.(editData.roomId);
      }
      showSnackbarRef.current?.("A message was edited", "info");
    };

    const handleMessageDeleted = async (deleteData) => {
      if (
        selectedRoomRef.current &&
        deleteData.roomId === selectedRoomRef.current.room_id
      ) {
        await loadMessagesForRoomRef.current?.(deleteData.roomId);
      }
      showSnackbarRef.current?.("A message was deleted", "info");
    };

    const handleTypingUpdate = (typingData) => {
      if (
        selectedRoomRef.current &&
        typingData.roomId === selectedRoomRef.current.room_id
      ) {
        const { userId, isTyping } = typingData;
        if (userId === currentUserIdRef.current) {
          return;
        }
        setTypingUsers((prev) => {
          if (isTyping) {
            return prev.includes(userId) ? prev : [...prev, userId];
          }
          return prev.filter((id) => id !== userId);
        });
      }
    };

    matrixService.onNewMessage(handleNewMessage);
    matrixService.onMessageEdited(handleMessageEdited);
    matrixService.onMessageDeleted(handleMessageDeleted);
    matrixService.onTypingUpdate(handleTypingUpdate);

    return () => {
      matrixService.offNewMessage(handleNewMessage);
      matrixService.offMessageEdited(handleMessageEdited);
      matrixService.offMessageDeleted(handleMessageDeleted);
      if (messageReloadTimeoutRef.current) {
        clearTimeout(messageReloadTimeoutRef.current);
        messageReloadTimeoutRef.current = null;
      }
      pendingReloadRoomIdRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!connected) {
      return;
    }

    const cleanup = setupEventListeners();
    return cleanup;
  }, [connected, setupEventListeners]);

  /**
   * Handle room selection
   */
  const handleRoomSelect = async (room) => {
    if (selectedRoom?.room_id === room.room_id) {
      return;
    }
    if (messageReloadTimeoutRef.current) {
      clearTimeout(messageReloadTimeoutRef.current);
      messageReloadTimeoutRef.current = null;
    }
    pendingReloadRoomIdRef.current = null;

    setSelectedRoom(room);
    await loadMessagesForRoom(room.room_id);
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || !selectedRoom || !connected) {
      return;
    }

    // Validate and sanitize message content
    let messageContent;
    try {
      messageContent = validateAndSanitizeMessage(inputMessage);
    } catch (error) {
      showSnackbar(error.message, "error");
      return;
    }

    try {
      setSending(true);
      const result = await matrixService.sendMessage(
        selectedRoom.room_id,
        messageContent,
      );

      // Clear input immediately for better UX
      setInputMessage("");

      if (result?.event_id) {
        lastProcessedEventIdRef.current.add(result.event_id);
      }
      showSnackbar("Message sent successfully", "success");
    } catch (error) {
      console.error("Failed to send message:", error);
      showSnackbar("Failed to send message: " + error.message, "error");
    } finally {
      setSending(false);
    }
  };

  const handleEditMessage = async (eventId, newContent) => {
    if (!selectedRoom || !connected) {
      return;
    }

    try {
      // Edit message through Matrix service
      await matrixService.editMessage(
        selectedRoom.room_id,
        eventId,
        newContent,
      );

      // Update local database
      await sqlite.editMatrixMessage(eventId, selectedRoom.room_id, newContent);

      // Reload messages to show the edited message
      await loadMessagesForRoom(selectedRoom.room_id);

      showSnackbar("Message edited successfully", "success");
    } catch (error) {
      console.error("Failed to edit message:", error);
      showSnackbar("Failed to edit message: " + error.message, "error");
    }
  };

  /**
   * Open delete confirmation dialog
   */
  const handleDeleteMessage = (message) => {
    setMessageToDelete(message);
    setDeleteDialogOpen(true);
  };

  /**
   * Confirm and delete a message
   */
  const handleConfirmDelete = async (reason) => {
    if (!messageToDelete || !selectedRoom || !connected) {
      return;
    }

    try {
      // Delete message through Matrix service
      await matrixService.deleteMessage(
        selectedRoom.room_id,
        messageToDelete.event_id,
        reason,
      );

      // Update local database
      await sqlite.deleteMatrixMessage(
        messageToDelete.event_id,
        selectedRoom.room_id,
        reason,
      );

      // Reload messages to show the deletion
      await loadMessagesForRoom(selectedRoom.room_id);

      showSnackbar("Message deleted successfully", "success");
    } catch (error) {
      console.error("Failed to delete message:", error);
      showSnackbar("Failed to delete message: " + error.message, "error");
    } finally {
      setDeleteDialogOpen(false);
      setMessageToDelete(null);
    }
  };

  /**
   * Handle Enter key press in message input
   */
  const handleKeyPress = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSendMessage();
    }
  };

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const formatTimestamp = useCallback((timestamp) => {
    try {
      const dt = DateTime.fromISO(timestamp);
      const now = DateTime.now();

      if (dt.hasSame(now, "day")) {
        return dt.toLocaleString(DateTime.TIME_SIMPLE);
      } else if (dt.hasSame(now.minus({ days: 1 }), "day")) {
        return "Yesterday " + dt.toLocaleString(DateTime.TIME_SIMPLE);
      } else {
        return dt.toLocaleString(DateTime.DATETIME_SHORT);
      }
    } catch (error) {
      return timestamp;
    }
  }, []);

  const getInitials = (name) => {
    if (!name) return "?";
    const parts = name.split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const getUserColor = (userId) => {
    if (!userId) return "#757575";
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = userId.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = hash % 360;
    return `hsl(${hue}, 60%, 50%)`;
  };

  /**
   * Handle leaving a room
   */
  const handleLeaveRoom = async () => {
    if (!selectedRoom || !connected) {
      return;
    }

    // Confirm before leaving
    const confirmed = window.confirm(
      `Are you sure you want to leave "${selectedRoom.name}"? This action cannot be undone.`,
    );
    if (!confirmed) {
      return;
    }

    try {
      // Leave room through Matrix service
      await matrixService.leaveRoom(selectedRoom.room_id);

      showSnackbar("Left room successfully", "success");

      // Clear selected room
      setSelectedRoom(null);
      setMessages([]);

      // Reload rooms list
      await loadRooms();
    } catch (error) {
      console.error("Failed to leave room:", error);
      showSnackbar("Failed to leave room: " + error.message, "error");
    }
  };

  const handleTypingIndicator = (value) => {
    if (!selectedRoom || !connected) {
      return;
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (value.trim().length > 0) {
      // User is typing - send typing indicator
      matrixService
        .sendTyping(selectedRoom.room_id, true, 5000)
        .catch((err) => {
          console.error("Failed to send typing indicator:", err);
        });

      // Set timeout to stop typing indicator after 5 seconds of inactivity
      typingTimeoutRef.current = setTimeout(() => {
        matrixService.sendTyping(selectedRoom.room_id, false).catch((err) => {
          console.error("Failed to stop typing indicator:", err);
        });
      }, 5000);
    } else {
      // Input is empty - stop typing indicator immediately
      matrixService.sendTyping(selectedRoom.room_id, false).catch((err) => {
        console.error("Failed to stop typing indicator:", err);
      });
    }
  };

  /**
   * Load pending invitations
   */
  const loadInvitations = async () => {
    if (!connected) {
      return;
    }

    try {
      setLoadingInvites(true);
      const invites = await matrixService.getInvites();
      setInvitations(invites);
    } catch (error) {
      console.error("Failed to load invitations:", error);
      showSnackbar("Failed to load invitations", "error");
    } finally {
      setLoadingInvites(false);
    }
  };

  /**
   * Handle create room
   */
  const handleCreateRoom = async (roomOptions) => {
    try {
      const room = await matrixService.createRoom(roomOptions);
      console.log("Room created:", room);

      // Reload rooms to include the new room
      await loadRooms();

      // Auto-select the newly created room
      const rooms = await sqlite.getMatrixRooms();
      const newRoom = rooms.find((r) => r.room_id === room.roomId);
      if (newRoom) {
        setSelectedRoom(newRoom);
        await loadMessagesForRoom(newRoom.room_id);
      }

      showSnackbar(`Room "${room.name}" created successfully`, "success");
    } catch (error) {
      console.error("Failed to create room:", error);
      throw error; // Re-throw to let dialog handle it
    }
  };

  /**
   * Handle join room
   */
  const handleJoinRoom = async (roomIdOrAlias) => {
    try {
      const room = await matrixService.joinRoom(roomIdOrAlias);
      console.log("Joined room:", room);

      // Reload rooms to include the joined room
      await loadRooms();

      // Auto-select the newly joined room
      const rooms = await sqlite.getMatrixRooms();
      const joinedRoom = rooms.find((r) => r.room_id === room.roomId);
      if (joinedRoom) {
        setSelectedRoom(joinedRoom);
        await loadMessagesForRoom(joinedRoom.room_id);
      }

      showSnackbar(`Successfully joined "${room.name}"`, "success");
    } catch (error) {
      console.error("Failed to join room:", error);
      throw error; // Re-throw to let dialog handle it
    }
  };

  /**
   * Handle accept invitation
   */
  const handleAcceptInvite = async (roomId) => {
    try {
      await matrixService.acceptInvite(roomId);

      // Remove from invitations list
      setInvitations(invitations.filter((inv) => inv.roomId !== roomId));

      // Reload rooms
      await loadRooms();

      // Auto-select the room
      const rooms = await sqlite.getMatrixRooms();
      const room = rooms.find((r) => r.room_id === roomId);
      if (room) {
        setSelectedRoom(room);
        await loadMessagesForRoom(room.room_id);
      }

      showSnackbar("Invitation accepted successfully", "success");
    } catch (error) {
      console.error("Failed to accept invitation:", error);
      showSnackbar("Failed to accept invitation: " + error.message, "error");
    }
  };

  /**
   * Handle decline invitation
   */
  const handleDeclineInvite = async (roomId) => {
    try {
      await matrixService.declineInvite(roomId);

      // Remove from invitations list
      setInvitations(invitations.filter((inv) => inv.roomId !== roomId));

      showSnackbar("Invitation declined", "info");
    } catch (error) {
      console.error("Failed to decline invitation:", error);
      showSnackbar("Failed to decline invitation: " + error.message, "error");
    }
  };

  /**
   * Toggle invitations panel
   */
  const handleToggleInvitations = async () => {
    if (!showInvitations) {
      await loadInvitations();
    }
    setShowInvitations(!showInvitations);
  };

  // Loading state
  if (loading) {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100%",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <CircularProgress size={60} />
        <Typography variant="body2" color="text.secondary">
          Connecting to Matrix...
        </Typography>
      </Box>
    );
  }

  // Not connected state
  if (!connected) {
    return (
      <Box
        sx={{
          p: 3,
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Alert
          severity="info"
          sx={{ maxWidth: 600 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<SettingsIcon />}
              onClick={() => navigate("/settings")}
            >
              Settings
            </Button>
          }
        >
          <Typography variant="body1" gutterBottom>
            Matrix is not connected
          </Typography>
          <Typography variant="body2">
            Please go to Settings to configure and connect to your Matrix
            homeserver.
          </Typography>
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", height: "100%", p: 2, gap: 2 }}>
      {/* Room List Sidebar */}
      <Paper
        sx={{
          width: 320,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <Box sx={{ p: 2, pb: 1 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Typography variant="h6">Rooms</Typography>
            <Box sx={{ display: "flex", gap: 0.5 }}>
              <Tooltip title="Invitations">
                <IconButton
                  size="small"
                  onClick={handleToggleInvitations}
                  disabled={loadingInvites}
                  color={invitations.length > 0 ? "primary" : "default"}
                >
                  {invitations.length > 0 ? (
                    <Badge badgeContent={invitations.length} color="error">
                      <NotificationsIcon />
                    </Badge>
                  ) : (
                    <NotificationsIcon />
                  )}
                </IconButton>
              </Tooltip>
              <Tooltip title="Create Room">
                <IconButton
                  size="small"
                  onClick={() => setCreateRoomDialogOpen(true)}
                >
                  <AddIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Join Room">
                <IconButton
                  size="small"
                  onClick={() => setJoinRoomDialogOpen(true)}
                >
                  <GroupAddIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Refresh rooms">
                <IconButton
                  size="small"
                  onClick={handleRefreshRooms}
                  disabled={refreshing}
                >
                  {refreshing ? (
                    <CircularProgress size={20} />
                  ) : (
                    <RefreshIcon />
                  )}
                </IconButton>
              </Tooltip>
            </Box>
          </Box>

          {/* Search */}
          <TextField
            fullWidth
            size="small"
            placeholder="Search rooms..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
        </Box>

        <Divider />

        {/* Invitations Section */}
        {showInvitations && (
          <>
            <Box sx={{ p: 2, bgcolor: "action.hover" }}>
              <Typography variant="subtitle2" gutterBottom>
                Room Invitations ({invitations.length})
              </Typography>
              {loadingInvites ? (
                <Box sx={{ display: "flex", justifyContent: "center", p: 2 }}>
                  <CircularProgress size={24} />
                </Box>
              ) : invitations.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No pending invitations
                </Typography>
              ) : (
                <List sx={{ p: 0 }}>
                  {invitations.map((invite) => (
                    <ListItem
                      key={invite.roomId}
                      sx={{
                        flexDirection: "column",
                        alignItems: "stretch",
                        gap: 1,
                        bgcolor: "background.paper",
                        mb: 1,
                        borderRadius: 1,
                      }}
                    >
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {invite.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          From: {invite.inviter}
                        </Typography>
                        {invite.topic && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            display="block"
                          >
                            {invite.topic}
                          </Typography>
                        )}
                      </Box>
                      <Box sx={{ display: "flex", gap: 1 }}>
                        <Button
                          size="small"
                          variant="contained"
                          onClick={() => handleAcceptInvite(invite.roomId)}
                          fullWidth
                        >
                          Accept
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => handleDeclineInvite(invite.roomId)}
                          fullWidth
                        >
                          Decline
                        </Button>
                      </Box>
                    </ListItem>
                  ))}
                </List>
              )}
            </Box>
            <Divider />
          </>
        )}

        {/* Rooms List */}
        <Box sx={{ flex: 1, overflow: "auto" }}>
          {filteredRooms.length === 0 ? (
            <Box sx={{ p: 3, textAlign: "center" }}>
              <Typography variant="body2" color="text.secondary">
                {searchQuery
                  ? "No rooms match your search"
                  : "No rooms available"}
              </Typography>
              {!searchQuery && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ mt: 1, display: "block" }}
                >
                  Create or join rooms in your Matrix client
                </Typography>
              )}
            </Box>
          ) : (
            <List sx={{ p: 0 }}>
              {filteredRooms.map((room) => (
                <ListItem
                  key={room.room_id}
                  button
                  selected={selectedRoom?.room_id === room.room_id}
                  onClick={() => handleRoomSelect(room)}
                  sx={{
                    borderLeft:
                      selectedRoom?.room_id === room.room_id
                        ? "3px solid"
                        : "3px solid transparent",
                    borderColor: "primary.main",
                  }}
                >
                  <ListItemAvatar>
                    <Avatar sx={{ bgcolor: getUserColor(room.room_id) }}>
                      {getInitials(room.name)}
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={room.name}
                    secondary={room.topic}
                    primaryTypographyProps={{
                      noWrap: true,
                      fontWeight:
                        selectedRoom?.room_id === room.room_id ? 600 : 400,
                    }}
                    secondaryTypographyProps={{
                      noWrap: true,
                      variant: "caption",
                    }}
                  />
                  {room.is_direct && (
                    <Chip label="DM" size="small" sx={{ ml: 1, height: 20 }} />
                  )}
                </ListItem>
              ))}
            </List>
          )}
        </Box>
      </Paper>

      {/* Chat Area */}
      <Paper
        sx={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {selectedRoom ? (
          <>
            {/* Chat Header */}
            <Box sx={{ p: 2, borderBottom: 1, borderColor: "divider" }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Avatar sx={{ bgcolor: getUserColor(selectedRoom.room_id) }}>
                  {getInitials(selectedRoom.name)}
                </Avatar>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="h6" noWrap>
                    {selectedRoom.name}
                  </Typography>
                  {selectedRoom.topic && (
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {selectedRoom.topic}
                    </Typography>
                  )}
                </Box>
                <IconButton
                  size="small"
                  onClick={handleLeaveRoom}
                  title="Leave Room"
                  color="error"
                >
                  <ExitToAppIcon />
                </IconButton>
              </Box>
            </Box>

            {/* Messages Area */}
            <Box
              ref={messageContainerRef}
              sx={{
                flex: 1,
                overflow: "auto",
                p: 2,
                display: "flex",
                flexDirection: "column",
              }}
            >
              {loadingMessages ? (
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    flex: 1,
                  }}
                >
                  <CircularProgress />
                </Box>
              ) : messages.length === 0 ? (
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    flex: 1,
                  }}
                >
                  <Typography variant="body2" color="text.secondary">
                    No messages yet. Start the conversation!
                  </Typography>
                </Box>
              ) : (
                <>
                  {/* Load More Button */}
                  {hasMoreMessages && (
                    <Box sx={{ textAlign: "center", my: 2 }}>
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={loadMoreMessages}
                        disabled={loadingMore}
                        startIcon={
                          loadingMore ? <CircularProgress size={16} /> : null
                        }
                      >
                        {loadingMore
                          ? "Loading..."
                          : `Load More (${totalMessageCount - messages.length} older messages)`}
                      </Button>
                    </Box>
                  )}

                  {messages.map((msg) => {
                    const isOwnMessage = msg.sender === currentUserId;

                    return (
                      <MessageBubble
                        key={msg.id || msg.event_id}
                        message={msg}
                        isOwnMessage={isOwnMessage}
                        onEdit={handleEditMessage}
                        onDelete={handleDeleteMessage}
                        formatTimestamp={formatTimestamp}
                        getUserColor={getUserColor}
                        getInitials={getInitials}
                      />
                    );
                  })}
                  <div ref={messagesEndRef} />
                </>
              )}
            </Box>

            {/* Typing Indicator */}
            {typingUsers.length > 0 && (
              <Box
                sx={{
                  px: 2,
                  py: 1,
                  borderTop: 1,
                  borderColor: "divider",
                  bgcolor: "action.hover",
                }}
              >
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontStyle: "italic" }}
                >
                  {typingUsers.length === 1
                    ? `${typingUsers[0]} is typing...`
                    : typingUsers.length === 2
                      ? `${typingUsers[0]} and ${typingUsers[1]} are typing...`
                      : `${typingUsers.length} people are typing...`}
                </Typography>
              </Box>
            )}

            {/* Message Input */}
            <Box sx={{ p: 2, borderTop: 1, borderColor: "divider" }}>
              <Box sx={{ display: "flex", gap: 1 }}>
                <TextField
                  fullWidth
                  multiline
                  maxRows={4}
                  size="small"
                  placeholder="Type a message..."
                  value={inputMessage}
                  onChange={(e) => {
                    setInputMessage(e.target.value);
                    handleTypingIndicator(e.target.value);
                  }}
                  onKeyPress={handleKeyPress}
                  disabled={sending || !connected}
                />
                <Button
                  variant="contained"
                  onClick={handleSendMessage}
                  disabled={!inputMessage.trim() || sending || !connected}
                  endIcon={
                    sending ? <CircularProgress size={20} /> : <SendIcon />
                  }
                  sx={{ minWidth: 100 }}
                >
                  {sending ? "Sending" : "Send"}
                </Button>
              </Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ mt: 0.5, display: "block" }}
              >
                Press Enter to send, Shift+Enter for new line
              </Typography>
            </Box>
          </>
        ) : (
          // No room selected
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              height: "100%",
            }}
          >
            <Box sx={{ textAlign: "center", maxWidth: 400 }}>
              <Typography variant="h6" color="text.secondary" gutterBottom>
                Select a room to start messaging
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Choose a room from the list on the left to view and send
                messages
              </Typography>
            </Box>
          </Box>
        )}
      </Paper>

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={handleCloseSnackbar}
          severity={snackbar.severity}
          variant="filled"
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>

      {/* Create Room Dialog */}
      <CreateRoomDialog
        open={createRoomDialogOpen}
        onClose={() => setCreateRoomDialogOpen(false)}
        onRoomCreated={handleCreateRoom}
      />

      {/* Join Room Dialog */}
      <JoinRoomDialog
        open={joinRoomDialogOpen}
        onClose={() => setJoinRoomDialogOpen(false)}
        onRoomJoined={handleJoinRoom}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onClose={() => {
          setDeleteDialogOpen(false);
          setMessageToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        message={messageToDelete}
      />
    </Box>
  );
}

export default Messaging;
