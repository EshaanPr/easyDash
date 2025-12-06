import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  FormControl,
  FormLabel,
  RadioGroup,
  FormControlLabel,
  Radio,
  Checkbox,
  Box,
  CircularProgress,
  Alert,
  Chip,
  IconButton,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";

/**
 * CreateRoomDialog Component
 *
 * Dialog for creating new Matrix rooms with support for:
 * - Direct messages (DM)
 * - Private rooms
 * - Public rooms
 * - Room topic/description
 * - User invitations
 */
function CreateRoomDialog({ open, onClose, onRoomCreated }) {
  const [roomName, setRoomName] = useState("");
  const [topic, setTopic] = useState("");
  const [roomType, setRoomType] = useState("private_chat"); // 'private_chat', 'trusted_private_chat', 'public_chat'
  const [isDirect, setIsDirect] = useState(false);
  const [inviteUsers, setInviteUsers] = useState([]);
  const [inviteInput, setInviteInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /**
   * Reset form to initial state
   */
  const resetForm = () => {
    setRoomName("");
    setTopic("");
    setRoomType("private_chat");
    setIsDirect(false);
    setInviteUsers([]);
    setInviteInput("");
    setError(null);
  };

  /**
   * Handle dialog close
   */
  const handleClose = () => {
    if (!loading) {
      resetForm();
      onClose();
    }
  };

  /**
   * Validate room name
   */
  const validateRoomName = (name) => {
    if (!name || name.trim().length === 0) {
      return "Room name is required";
    }
    if (name.trim().length < 2) {
      return "Room name must be at least 2 characters";
    }
    if (name.trim().length > 100) {
      return "Room name must be less than 100 characters";
    }
    return null;
  };

  /**
   * Validate user ID format
   */
  const validateUserId = (userId) => {
    // Matrix user IDs must be in format @username:homeserver.com
    const matrixIdRegex = /^@[a-zA-Z0-9._=-]+:[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    return matrixIdRegex.test(userId);
  };

  /**
   * Add user to invite list
   */
  const handleAddUser = () => {
    const userId = inviteInput.trim();

    if (!userId) {
      return;
    }

    if (!validateUserId(userId)) {
      setError("Invalid Matrix ID format. Expected: @username:homeserver.com");
      return;
    }

    if (inviteUsers.includes(userId)) {
      setError("User already in invite list");
      return;
    }

    setInviteUsers([...inviteUsers, userId]);
    setInviteInput("");
    setError(null);
  };

  /**
   * Remove user from invite list
   */
  const handleRemoveUser = (userId) => {
    setInviteUsers(inviteUsers.filter((id) => id !== userId));
  };

  /**
   * Handle room type change
   */
  const handleRoomTypeChange = (event) => {
    const newType = event.target.value;
    setRoomType(newType);

    // If switching to direct message, ensure it's a private chat
    if (isDirect && newType === "public_chat") {
      setIsDirect(false);
    }
  };

  /**
   * Handle direct message toggle
   */
  const handleDirectToggle = (event) => {
    const isDirectChecked = event.target.checked;
    setIsDirect(isDirectChecked);

    // Direct messages must be private
    if (isDirectChecked && roomType === "public_chat") {
      setRoomType("private_chat");
    }

    // Direct messages typically have exactly one invited user
    if (isDirectChecked && inviteUsers.length === 0) {
      setError("Direct messages require at least one invited user");
    } else {
      setError(null);
    }
  };

  /**
   * Handle room creation
   */
  const handleCreate = async () => {
    setError(null);

    // Validate room name
    const nameError = validateRoomName(roomName);
    if (nameError) {
      setError(nameError);
      return;
    }

    // Validate direct message requirements
    if (isDirect && inviteUsers.length === 0) {
      setError("Direct messages require at least one invited user");
      return;
    }

    try {
      setLoading(true);

      const roomOptions = {
        name: roomName.trim(),
        topic: topic.trim() || undefined,
        preset: roomType,
        is_direct: isDirect,
        invite: inviteUsers.length > 0 ? inviteUsers : undefined,
      };

      // Call the callback with room options
      await onRoomCreated(roomOptions);

      // Close dialog and reset form on success
      resetForm();
      onClose();
    } catch (err) {
      console.error("Failed to create room:", err);
      setError(err.message || "Failed to create room. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handle Enter key in invite input
   */
  const handleInviteKeyPress = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddUser();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="create-room-dialog-title"
    >
      <DialogTitle id="create-room-dialog-title">
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Typography variant="h6">Create New Room</Typography>
          <IconButton
            edge="end"
            onClick={handleClose}
            aria-label="close"
            disabled={loading}
            size="small"
          >
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {/* Room Name */}
        <TextField
          autoFocus
          fullWidth
          label="Room Name"
          variant="outlined"
          value={roomName}
          onChange={(e) => setRoomName(e.target.value)}
          disabled={loading}
          required
          helperText="Give your room a descriptive name"
          sx={{ mb: 2 }}
        />

        {/* Room Topic */}
        <TextField
          fullWidth
          label="Topic (Optional)"
          variant="outlined"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={loading}
          multiline
          rows={2}
          helperText="Brief description of what this room is about"
          sx={{ mb: 2 }}
        />

        {/* Room Type */}
        <FormControl component="fieldset" sx={{ mb: 2 }} disabled={loading}>
          <FormLabel component="legend">Room Type</FormLabel>
          <RadioGroup value={roomType} onChange={handleRoomTypeChange}>
            <FormControlLabel
              value="private_chat"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" fontWeight={500}>
                    Private Room
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Invite-only room, not visible in room directory
                  </Typography>
                </Box>
              }
            />
            <FormControlLabel
              value="trusted_private_chat"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" fontWeight={500}>
                    Trusted Private Room
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Private room with higher trust level for sensitive
                    conversations
                  </Typography>
                </Box>
              }
            />
            <FormControlLabel
              value="public_chat"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" fontWeight={500}>
                    Public Room
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Anyone can join, visible in room directory
                  </Typography>
                </Box>
              }
              disabled={isDirect}
            />
          </RadioGroup>
        </FormControl>

        {/* Direct Message Toggle */}
        <FormControlLabel
          control={
            <Checkbox
              checked={isDirect}
              onChange={handleDirectToggle}
              disabled={loading || roomType === "public_chat"}
            />
          }
          label={
            <Box>
              <Typography variant="body2" fontWeight={500}>
                Direct Message
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Create a private 1-on-1 conversation
              </Typography>
            </Box>
          }
          sx={{ mb: 2 }}
        />

        {/* Invite Users */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" fontWeight={500} gutterBottom>
            Invite Users {isDirect && <span style={{ color: "red" }}>*</span>}
          </Typography>
          <Typography
            variant="caption"
            color="text.secondary"
            display="block"
            sx={{ mb: 1 }}
          >
            Enter Matrix IDs (e.g., @username:homeserver.com)
          </Typography>

          <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="@username:homeserver.com"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              onKeyPress={handleInviteKeyPress}
              disabled={loading}
            />
            <Button
              variant="outlined"
              onClick={handleAddUser}
              disabled={loading || !inviteInput.trim()}
              startIcon={<AddIcon />}
            >
              Add
            </Button>
          </Box>

          {inviteUsers.length > 0 && (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              {inviteUsers.map((userId) => (
                <Chip
                  key={userId}
                  label={userId}
                  onDelete={() => handleRemoveUser(userId)}
                  size="small"
                  disabled={loading}
                />
              ))}
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={handleClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleCreate}
          disabled={loading || !roomName.trim()}
          startIcon={loading ? <CircularProgress size={20} /> : null}
        >
          {loading ? "Creating..." : "Create Room"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default CreateRoomDialog;
