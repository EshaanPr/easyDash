import { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControlLabel,
  Switch,
  Box,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Typography,
} from "@mui/material";
import { DateTime } from "luxon";

// Predefined colors for events
const EVENT_COLORS = [
  { name: "Blue", value: "#1976d2" },
  { name: "Green", value: "#2e7d32" },
  { name: "Red", value: "#d32f2f" },
  { name: "Orange", value: "#ed6c02" },
  { name: "Purple", value: "#9c27b0" },
  { name: "Teal", value: "#009688" },
  { name: "Pink", value: "#e91e63" },
  { name: "Indigo", value: "#3f51b5" },
];

// Reminder options in minutes
const REMINDER_OPTIONS = [
  { label: "None", value: null },
  { label: "5 minutes before", value: 5 },
  { label: "10 minutes before", value: 10 },
  { label: "15 minutes before", value: 15 },
  { label: "30 minutes before", value: 30 },
  { label: "1 hour before", value: 60 },
  { label: "2 hours before", value: 120 },
  { label: "1 day before", value: 1440 },
];

function EventDialog({ open, onClose, onSave, initialDate, event }) {
  const isEditing = Boolean(event);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [color, setColor] = useState("#1976d2");
  const [reminderMinutes, setReminderMinutes] = useState(null);
  const [errors, setErrors] = useState({});

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      if (event) {
        // Editing existing event
        setTitle(event.title || "");
        setDescription(event.description || "");
        setLocation(event.location || "");
        setAllDay(event.all_day || false);
        setColor(event.color || "#1976d2");
        setReminderMinutes(event.reminder_minutes || null);

        const start = DateTime.fromISO(event.start_time);
        const end = DateTime.fromISO(event.end_time);

        setStartDate(start.toFormat("yyyy-MM-dd"));
        setStartTime(start.toFormat("HH:mm"));
        setEndDate(end.toFormat("yyyy-MM-dd"));
        setEndTime(end.toFormat("HH:mm"));
      } else {
        // Creating new event
        const date = initialDate
          ? DateTime.fromJSDate(initialDate)
          : DateTime.now();
        const startHour =
          date.hour < 23
            ? date.plus({ hours: 1 }).startOf("hour")
            : date.startOf("hour");
        const endHour = startHour.plus({ hours: 1 });

        setTitle("");
        setDescription("");
        setLocation("");
        setAllDay(false);
        setColor("#1976d2");
        setReminderMinutes(null);
        setStartDate(date.toFormat("yyyy-MM-dd"));
        setStartTime(startHour.toFormat("HH:mm"));
        setEndDate(date.toFormat("yyyy-MM-dd"));
        setEndTime(endHour.toFormat("HH:mm"));
      }
      setErrors({});
    }
  }, [open, event, initialDate]);

  // Handle all-day toggle
  const handleAllDayChange = (checked) => {
    setAllDay(checked);
    if (checked) {
      setStartTime("00:00");
      setEndTime("23:59");
    }
  };

  // Validate form
  const validateForm = () => {
    const newErrors = {};

    if (!title.trim()) {
      newErrors.title = "Title is required";
    }

    if (!startDate) {
      newErrors.startDate = "Start date is required";
    }

    if (!endDate) {
      newErrors.endDate = "End date is required";
    }

    if (!allDay) {
      if (!startTime) {
        newErrors.startTime = "Start time is required";
      }
      if (!endTime) {
        newErrors.endTime = "End time is required";
      }
    }

    // Check end is after start
    const startDateTime = DateTime.fromFormat(
      `${startDate} ${startTime || "00:00"}`,
      "yyyy-MM-dd HH:mm",
    );
    const endDateTime = DateTime.fromFormat(
      `${endDate} ${endTime || "23:59"}`,
      "yyyy-MM-dd HH:mm",
    );

    if (endDateTime < startDateTime) {
      newErrors.endDate = "End must be after start";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle save
  const handleSave = () => {
    if (!validateForm()) {
      return;
    }

    const startDateTime = allDay
      ? DateTime.fromFormat(`${startDate} 00:00`, "yyyy-MM-dd HH:mm")
      : DateTime.fromFormat(`${startDate} ${startTime}`, "yyyy-MM-dd HH:mm");

    const endDateTime = allDay
      ? DateTime.fromFormat(`${endDate} 23:59`, "yyyy-MM-dd HH:mm")
      : DateTime.fromFormat(`${endDate} ${endTime}`, "yyyy-MM-dd HH:mm");

    const eventData = {
      title: title.trim(),
      description: description.trim() || null,
      location: location.trim() || null,
      start_time: startDateTime.toISO(),
      end_time: endDateTime.toISO(),
      all_day: allDay,
      color,
      reminder_minutes: reminderMinutes,
    };

    onSave(eventData);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{isEditing ? "Edit Event" : "New Event"}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          {/* Title */}
          <TextField
            label="Event Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={Boolean(errors.title)}
            helperText={errors.title}
            fullWidth
            required
            autoFocus
          />

          {/* All Day Switch */}
          <FormControlLabel
            control={
              <Switch
                checked={allDay}
                onChange={(e) => handleAllDayChange(e.target.checked)}
              />
            }
            label="All-day event"
          />

          {/* Date/Time Grid */}
          <Grid container spacing={2}>
            <Grid item xs={6}>
              <TextField
                label="Start Date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                error={Boolean(errors.startDate)}
                helperText={errors.startDate}
                fullWidth
                required
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={6}>
              {!allDay && (
                <TextField
                  label="Start Time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  error={Boolean(errors.startTime)}
                  helperText={errors.startTime}
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                />
              )}
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="End Date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                error={Boolean(errors.endDate)}
                helperText={errors.endDate}
                fullWidth
                required
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={6}>
              {!allDay && (
                <TextField
                  label="End Time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  error={Boolean(errors.endTime)}
                  helperText={errors.endTime}
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                />
              )}
            </Grid>
          </Grid>

          {/* Location */}
          <TextField
            label="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            fullWidth
            placeholder="Add location"
          />

          {/* Description */}
          <TextField
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            fullWidth
            multiline
            rows={3}
            placeholder="Add description"
          />

          {/* Color Selection */}
          <Box>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Event Color
            </Typography>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              {EVENT_COLORS.map((c) => (
                <Box
                  key={c.value}
                  onClick={() => setColor(c.value)}
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    bgcolor: c.value,
                    cursor: "pointer",
                    border:
                      color === c.value ? "3px solid" : "2px solid transparent",
                    borderColor:
                      color === c.value ? "text.primary" : "transparent",
                    "&:hover": {
                      opacity: 0.8,
                    },
                  }}
                  title={c.name}
                />
              ))}
            </Box>
          </Box>

          {/* Reminder */}
          <FormControl fullWidth>
            <InputLabel>Reminder</InputLabel>
            <Select
              value={reminderMinutes || ""}
              onChange={(e) => setReminderMinutes(e.target.value || null)}
              label="Reminder"
            >
              {REMINDER_OPTIONS.map((option) => (
                <MenuItem key={option.label} value={option.value || ""}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSave} variant="contained">
          {isEditing ? "Save Changes" : "Create Event"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default EventDialog;
