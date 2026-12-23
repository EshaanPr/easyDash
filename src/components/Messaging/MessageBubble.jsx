import { useState, memo } from "react";
import PropTypes from "prop-types";
import { truncateMessage } from "../../utils/sanitize";
import {
  Box,
  Paper,
  Typography,
  Avatar,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  TextField,
  Button,
  Chip,
  Tooltip,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import { DateTime } from "luxon";

function MessageBubble({
  message,
  isOwnMessage,
  onEdit,
  onDelete,
  formatTimestamp,
  getUserColor,
  getInitials,
}) {
  const [contextMenu, setContextMenu] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);

  const isEditable = () => {
    if (!isOwnMessage || message.is_deleted) return false;

    const messageTime = DateTime.fromISO(message.timestamp);
    const now = DateTime.now();
    const hoursDiff = now.diff(messageTime, "hours").hours;

    return hoursDiff < 24;
  };

  const isDeletable = () => {
    return isOwnMessage && !message.is_deleted;
  };

  const handleContextMenu = (event) => {
    event.preventDefault();
    setContextMenu(
      contextMenu === null
        ? { mouseX: event.clientX - 2, mouseY: event.clientY - 4 }
        : null,
    );
  };

  // Handle context menu close
  const handleCloseMenu = () => {
    setContextMenu(null);
  };

  const handleEditClick = () => {
    setIsEditing(true);
    setEditContent(message.content);
    handleCloseMenu();
  };

  // Handle save edit
  const handleSaveEdit = async () => {
    if (editContent.trim() && editContent !== message.content) {
      try {
        await onEdit(message.event_id, editContent.trim());
        setIsEditing(false);
      } catch (error) {
        console.error("Failed to edit message:", error);
      }
    } else {
      setIsEditing(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditContent(message.content);
  };

  // Handle delete action
  const handleDeleteClick = () => {
    handleCloseMenu();
    onDelete(message);
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(message.content);
    handleCloseMenu();
  };

  // Handle keyboard shortcuts for editing
  const handleEditKeyPress = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSaveEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleCancelEdit();
    }
  };

  if (message.is_deleted) {
    return (
      <Box
        sx={{
          mb: 2,
          display: "flex",
          flexDirection: "column",
          alignItems: isOwnMessage ? "flex-end" : "flex-start",
        }}
      >
        {!isOwnMessage && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
            <Avatar
              sx={{
                width: 24,
                height: 24,
                fontSize: "0.75rem",
                bgcolor: getUserColor(message.sender),
              }}
            >
              {getInitials(message.sender)}
            </Avatar>
            <Typography variant="caption" color="text.secondary">
              {message.sender.split(":")[0].substring(1)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              •
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatTimestamp(message.timestamp)}
            </Typography>
          </Box>
        )}

        <Paper
          elevation={1}
          sx={{
            p: 1.5,
            maxWidth: "70%",
            bgcolor: "action.disabledBackground",
            color: "text.disabled",
          }}
        >
          <Typography
            variant="body1"
            sx={{ fontStyle: "italic", textDecoration: "line-through" }}
          >
            Message deleted
          </Typography>
          {message.deletion_reason && (
            <Typography
              variant="caption"
              color="text.disabled"
              sx={{ display: "block", mt: 0.5 }}
            >
              Reason: {message.deletion_reason}
            </Typography>
          )}
        </Paper>

        {isOwnMessage && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
            {formatTimestamp(message.timestamp)}
          </Typography>
        )}
      </Box>
    );
  }

  // Render edit mode
  if (isEditing) {
    return (
      <Box
        sx={{
          mb: 2,
          display: "flex",
          flexDirection: "column",
          alignItems: isOwnMessage ? "flex-end" : "flex-start",
          maxWidth: "70%",
          width: "100%",
        }}
      >
        <Box
          sx={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 1,
          }}
        >
          <TextField
            fullWidth
            multiline
            maxRows={6}
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            onKeyDown={handleEditKeyPress}
            autoFocus
            size="small"
            variant="outlined"
            placeholder="Edit message..."
          />
          <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end" }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<CloseIcon />}
              onClick={handleCancelEdit}
            >
              Cancel
            </Button>
            <Button
              size="small"
              variant="contained"
              startIcon={<CheckIcon />}
              onClick={handleSaveEdit}
              disabled={!editContent.trim() || editContent === message.content}
            >
              Save
            </Button>
          </Box>
          <Typography variant="caption" color="text.secondary">
            Press Enter to save, Escape to cancel
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        mb: 2,
        display: "flex",
        flexDirection: "column",
        alignItems: isOwnMessage ? "flex-end" : "flex-start",
      }}
      onContextMenu={handleContextMenu}
    >
      {!isOwnMessage && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
          <Avatar
            sx={{
              width: 24,
              height: 24,
              fontSize: "0.75rem",
              bgcolor: getUserColor(message.sender),
            }}
          >
            {getInitials(message.sender)}
          </Avatar>
          <Typography variant="caption" color="text.secondary">
            {message.sender.split(":")[0].substring(1)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            •
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {formatTimestamp(message.timestamp)}
          </Typography>
        </Box>
      )}

      <Paper
        elevation={1}
        sx={{
          p: 1.5,
          maxWidth: "70%",
          bgcolor: isOwnMessage ? "primary.main" : "background.paper",
          color: isOwnMessage ? "primary.contrastText" : "text.primary",
          cursor: "context-menu",
          "&:hover": {
            boxShadow: 2,
          },
        }}
      >
        <Typography
          variant="body1"
          component="div"
          sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
        >
          {truncateMessage(message.content)}
        </Typography>

        {message.edited_at && (
          <Tooltip
            title={`Edited ${message.edit_count} time${message.edit_count > 1 ? "s" : ""}. Last edited: ${formatTimestamp(message.edited_at)}`}
            placement="top"
          >
            <Chip
              label="edited"
              size="small"
              icon={<EditIcon fontSize="small" />}
              sx={{
                mt: 0.5,
                height: 20,
                fontSize: "0.7rem",
                bgcolor: isOwnMessage ? "primary.dark" : "action.selected",
                color: isOwnMessage ? "primary.contrastText" : "text.secondary",
              }}
            />
          </Tooltip>
        )}
      </Paper>

      {isOwnMessage && (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
          {formatTimestamp(message.timestamp)}
        </Typography>
      )}

      {/* Context Menu */}
      <Menu
        open={contextMenu !== null}
        onClose={handleCloseMenu}
        anchorReference="anchorPosition"
        anchorPosition={
          contextMenu !== null
            ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
            : undefined
        }
      >
        {isEditable() && (
          <MenuItem onClick={handleEditClick}>
            <ListItemIcon>
              <EditIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Edit</ListItemText>
          </MenuItem>
        )}

        {isDeletable() && (
          <MenuItem onClick={handleDeleteClick}>
            <ListItemIcon>
              <DeleteIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Delete</ListItemText>
          </MenuItem>
        )}

        <MenuItem onClick={handleCopyText}>
          <ListItemIcon>
            <ContentCopyIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Copy text</ListItemText>
        </MenuItem>
      </Menu>
    </Box>
  );
}

MessageBubble.propTypes = {
  message: PropTypes.shape({
    id: PropTypes.number,
    event_id: PropTypes.string.isRequired,
    sender: PropTypes.string.isRequired,
    content: PropTypes.string.isRequired,
    timestamp: PropTypes.string.isRequired,
    is_deleted: PropTypes.bool,
    deletion_reason: PropTypes.string,
    edited_at: PropTypes.string,
    edit_count: PropTypes.number,
  }).isRequired,
  isOwnMessage: PropTypes.bool.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  formatTimestamp: PropTypes.func.isRequired,
  getUserColor: PropTypes.func.isRequired,
  getInitials: PropTypes.func.isRequired,
};

export default memo(MessageBubble);
