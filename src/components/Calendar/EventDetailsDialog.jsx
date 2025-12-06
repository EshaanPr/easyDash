import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Chip,
  Divider,
  IconButton,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import LocationOnIcon from "@mui/icons-material/LocationOn";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import NotificationsIcon from "@mui/icons-material/Notifications";
import { DateTime } from "luxon";

function EventDetailsDialog({ open, onClose, event, onEdit, onDelete }) {
  if (!event) return null;

  const startDt = DateTime.fromISO(event.start_time);
  const endDt = DateTime.fromISO(event.end_time);

  // Format date/time display
  const formatDateTime = () => {
    if (event.all_day) {
      if (startDt.hasSame(endDt, "day")) {
        return startDt.toLocaleString(DateTime.DATE_FULL);
      } else {
        return `${startDt.toLocaleString(DateTime.DATE_MED)} - ${endDt.toLocaleString(DateTime.DATE_MED)}`;
      }
    } else {
      if (startDt.hasSame(endDt, "day")) {
        return `${startDt.toLocaleString(DateTime.DATE_FULL)}, ${startDt.toLocaleString(DateTime.TIME_SIMPLE)} - ${endDt.toLocaleString(DateTime.TIME_SIMPLE)}`;
      } else {
        return `${startDt.toLocaleString(DateTime.DATETIME_MED)} - ${endDt.toLocaleString(DateTime.DATETIME_MED)}`;
      }
    }
  };

  // Format reminder display
  const formatReminder = () => {
    if (!event.reminder_minutes) return null;

    if (event.reminder_minutes < 60) {
      return `${event.reminder_minutes} minutes before`;
    } else if (event.reminder_minutes < 1440) {
      const hours = event.reminder_minutes / 60;
      return `${hours} hour${hours > 1 ? "s" : ""} before`;
    } else {
      const days = event.reminder_minutes / 1440;
      return `${days} day${days > 1 ? "s" : ""} before`;
    }
  };

  const handleDelete = () => {
    if (window.confirm("Are you sure you want to delete this event?")) {
      onDelete(event.id);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 16,
                height: 16,
                borderRadius: "50%",
                bgcolor: event.color || "primary.main",
              }}
            />
            <Typography variant="h6" component="span">
              {event.title}
            </Typography>
          </Box>
          <Box>
            <IconButton size="small" onClick={() => onEdit(event)} title="Edit">
              <EditIcon />
            </IconButton>
            <IconButton
              size="small"
              onClick={handleDelete}
              title="Delete"
              color="error"
            >
              <DeleteIcon />
            </IconButton>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {/* Date/Time */}
          <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.5 }}>
            <AccessTimeIcon color="action" sx={{ mt: 0.25 }} />
            <Box>
              <Typography variant="body1">{formatDateTime()}</Typography>
              {event.all_day && (
                <Chip label="All Day" size="small" sx={{ mt: 0.5 }} />
              )}
            </Box>
          </Box>

          {/* Location */}
          {event.location && (
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.5 }}>
              <LocationOnIcon color="action" sx={{ mt: 0.25 }} />
              <Typography variant="body1">{event.location}</Typography>
            </Box>
          )}

          {/* Reminder */}
          {event.reminder_minutes && (
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.5 }}>
              <NotificationsIcon color="action" sx={{ mt: 0.25 }} />
              <Typography variant="body1">{formatReminder()}</Typography>
            </Box>
          )}

          {/* Description */}
          {event.description && (
            <>
              <Divider />
              <Box>
                <Typography
                  variant="subtitle2"
                  color="text.secondary"
                  gutterBottom
                >
                  Description
                </Typography>
                <Typography variant="body1" sx={{ whiteSpace: "pre-wrap" }}>
                  {event.description}
                </Typography>
              </Box>
            </>
          )}

          {/* Metadata */}
          <Divider />
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            {event.created_at && (
              <Typography variant="caption" color="text.secondary">
                Created:{" "}
                {DateTime.fromSQL(event.created_at).toLocaleString(
                  DateTime.DATETIME_MED,
                )}
              </Typography>
            )}
            {event.updated_at && event.updated_at !== event.created_at && (
              <Typography variant="caption" color="text.secondary">
                Updated:{" "}
                {DateTime.fromSQL(event.updated_at).toLocaleString(
                  DateTime.DATETIME_MED,
                )}
              </Typography>
            )}
          </Box>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button onClick={() => onEdit(event)} startIcon={<EditIcon />}>
          Edit
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default EventDetailsDialog;
