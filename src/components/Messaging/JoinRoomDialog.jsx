import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Box,
  CircularProgress,
  Alert,
  IconButton,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import GroupAddIcon from "@mui/icons-material/GroupAdd";

/**
 * JoinRoomDialog Component
 *
 * Dialog for joining existing Matrix rooms by:
 * - Room ID (!abc123:homeserver.com)
 * - Room alias (#roomname:homeserver.com)
 */
function JoinRoomDialog({ open, onClose, onRoomJoined }) {
  const [roomIdOrAlias, setRoomIdOrAlias] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /**
   * Reset form to initial state
   */
  const resetForm = () => {
    setRoomIdOrAlias("");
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
   * Validate room ID or alias format
   */
  const validateRoomIdentifier = (identifier) => {
    const trimmed = identifier.trim();

    if (!trimmed) {
      return "Room ID or alias is required";
    }

    // Check for room ID format: !roomid:homeserver.com
    const roomIdRegex = /^![a-zA-Z0-9._=-]+:[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

    // Check for room alias format: #roomalias:homeserver.com
    const roomAliasRegex = /^#[a-zA-Z0-9._=-]+:[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

    if (!roomIdRegex.test(trimmed) && !roomAliasRegex.test(trimmed)) {
      return "Invalid format. Must be a room ID (!abc:server.com) or alias (#room:server.com)";
    }

    return null;
  };

  /**
   * Get identifier type for display
   */
  const getIdentifierType = (identifier) => {
    const trimmed = identifier.trim();
    if (trimmed.startsWith("!")) {
      return "Room ID";
    } else if (trimmed.startsWith("#")) {
      return "Room Alias";
    }
    return "Room Identifier";
  };

  /**
   * Handle room joining
   */
  const handleJoin = async () => {
    setError(null);

    // Validate room identifier
    const validationError = validateRoomIdentifier(roomIdOrAlias);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setLoading(true);

      // Call the callback with room ID or alias
      await onRoomJoined(roomIdOrAlias.trim());

      // Close dialog and reset form on success
      resetForm();
      onClose();
    } catch (err) {
      console.error("Failed to join room:", err);

      // Provide user-friendly error messages
      let errorMessage =
        err.message || "Failed to join room. Please try again.";

      if (errorMessage.includes("not found")) {
        errorMessage = "Room not found. Please check the room ID or alias.";
      } else if (errorMessage.includes("not allowed")) {
        errorMessage =
          "You are not allowed to join this room. It may be invite-only.";
      } else if (
        errorMessage.includes("already") ||
        errorMessage.includes("joined")
      ) {
        errorMessage = "You have already joined this room.";
      }

      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handle Enter key press
   */
  const handleKeyPress = (event) => {
    if (event.key === "Enter" && !loading && roomIdOrAlias.trim()) {
      event.preventDefault();
      handleJoin();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="join-room-dialog-title"
    >
      <DialogTitle id="join-room-dialog-title">
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Typography variant="h6">Join Room</Typography>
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

        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Enter a room ID or alias to join an existing Matrix room.
        </Typography>

        {/* Room ID/Alias Input */}
        <TextField
          autoFocus
          fullWidth
          label="Room ID or Alias"
          variant="outlined"
          value={roomIdOrAlias}
          onChange={(e) => setRoomIdOrAlias(e.target.value)}
          onKeyPress={handleKeyPress}
          disabled={loading}
          required
          placeholder="#room:homeserver.com or !abc123:homeserver.com"
          helperText={
            <>
              Room aliases start with <strong>#</strong> (e.g.,
              #general:matrix.org)
              <br />
              Room IDs start with <strong>!</strong> (e.g., !abc123:matrix.org)
            </>
          }
        />

        {/* Show identifier type if valid */}
        {roomIdOrAlias.trim() && !validateRoomIdentifier(roomIdOrAlias) && (
          <Box sx={{ mt: 1 }}>
            <Typography variant="caption" color="primary">
              Joining via {getIdentifierType(roomIdOrAlias)}
            </Typography>
          </Box>
        )}

        {/* Information Box */}
        <Alert severity="info" sx={{ mt: 2 }}>
          <Typography variant="caption">
            <strong>Note:</strong> You can only join rooms that are:
          </Typography>
          <ul style={{ marginTop: 4, marginBottom: 0, paddingLeft: 20 }}>
            <li>
              <Typography variant="caption">
                Public and listed in the directory
              </Typography>
            </li>
            <li>
              <Typography variant="caption">
                Private rooms you&apos;ve been invited to
              </Typography>
            </li>
          </ul>
        </Alert>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={handleClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleJoin}
          disabled={loading || !roomIdOrAlias.trim()}
          startIcon={
            loading ? <CircularProgress size={20} /> : <GroupAddIcon />
          }
        >
          {loading ? "Joining..." : "Join Room"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default JoinRoomDialog;
