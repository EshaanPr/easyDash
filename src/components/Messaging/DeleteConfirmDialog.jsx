import { useState } from "react";
import PropTypes from "prop-types";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Typography,
  Box,
  Alert,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";

/**
 * DeleteConfirmDialog Component
 * Confirmation dialog for deleting messages with optional reason
 */
function DeleteConfirmDialog({ open, onClose, onConfirm, message }) {
  const [reason, setReason] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    try {
      setIsDeleting(true);
      await onConfirm(reason.trim() || null);
      handleClose();
    } catch (error) {
      console.error("Failed to delete message:", error);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleClose = () => {
    setReason("");
    setIsDeleting(false);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="delete-dialog-title"
    >
      <DialogTitle id="delete-dialog-title">Delete Message</DialogTitle>

      <DialogContent>
        <Box sx={{ mb: 2 }}>
          <Alert severity="warning" sx={{ mb: 2 }}>
            This action cannot be undone. The message will be deleted for
            everyone in the room.
          </Alert>

          {message && (
            <Box
              sx={{
                p: 1.5,
                bgcolor: "action.hover",
                borderRadius: 1,
                mb: 2,
              }}
            >
              <Typography variant="caption" color="text.secondary" gutterBottom>
                Message to delete:
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  maxHeight: 100,
                  overflow: "auto",
                }}
              >
                {message.content}
              </Typography>
            </Box>
          )}

          <TextField
            fullWidth
            multiline
            rows={2}
            label="Reason (optional)"
            placeholder="Why are you deleting this message?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={isDeleting}
            helperText="Optional: Provide a reason for deleting this message"
          />
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} disabled={isDeleting}>
          Cancel
        </Button>
        <Button
          onClick={handleConfirm}
          color="error"
          variant="contained"
          disabled={isDeleting}
          startIcon={<DeleteIcon />}
        >
          {isDeleting ? "Deleting..." : "Delete for Everyone"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

DeleteConfirmDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  message: PropTypes.shape({
    event_id: PropTypes.string,
    content: PropTypes.string,
  }),
};

export default DeleteConfirmDialog;
