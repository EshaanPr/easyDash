import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Box,
  Paper,
  Typography,
  Button,
  IconButton,
  Grid,
  Tooltip,
  Snackbar,
  Alert,
  CircularProgress,
  Chip,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
} from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import TodayIcon from "@mui/icons-material/Today";
import AddIcon from "@mui/icons-material/Add";
import FileUploadIcon from "@mui/icons-material/FileUpload";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import sqlite from "../../services/sqlite";
import EventDialog from "./EventDialog";
import EventDetailsDialog from "./EventDetailsDialog";

// Day names for header
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Month names
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function Calendar() {
  // State
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [eventDetailsOpen, setEventDetailsOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [menuAnchorEl, setMenuAnchorEl] = useState(null);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "info",
  });

  // Computed values
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  // Load events when month changes
  useEffect(() => {
    loadEvents();
  }, [currentYear, currentMonth]);

  /**
   * Load events for the current month view
   */
  const loadEvents = async () => {
    try {
      setLoading(true);
      // Load events for current month plus buffer days from adjacent months
      const startDate = new Date(
        currentYear,
        currentMonth - 1,
        1,
      ).toISOString();
      const endDate = new Date(currentYear, currentMonth + 2, 0).toISOString();
      const loadedEvents = await sqlite.getCalendarEvents(startDate, endDate);
      setEvents(loadedEvents);
    } catch (error) {
      console.error("Failed to load calendar events:", error);
      showSnackbar("Failed to load events", "error");
    } finally {
      setLoading(false);
    }
  };

  /**
   * Show snackbar notification
   */
  const showSnackbar = useCallback((message, severity = "info") => {
    setSnackbar({ open: true, message, severity });
  }, []);

  /**
   * Navigate to previous month
   */
  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
  };

  /**
   * Navigate to next month
   */
  const handleNextMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth + 1, 1));
  };

  /**
   * Navigate to today
   */
  const handleToday = () => {
    setCurrentDate(new Date());
  };

  /**
   * Handle day click - open event creation dialog
   */
  const handleDayClick = (date) => {
    setSelectedDate(date);
    setEditingEvent(null);
    setEventDialogOpen(true);
  };

  /**
   * Handle event click - show event details
   */
  const handleEventClick = (event, e) => {
    e.stopPropagation();
    setSelectedEvent(event);
    setEventDetailsOpen(true);
  };

  /**
   * Handle create new event
   */
  const handleCreateEvent = async (eventData) => {
    try {
      await sqlite.createCalendarEvent(eventData);
      await loadEvents();
      showSnackbar("Event created successfully", "success");
      setEventDialogOpen(false);
    } catch (error) {
      console.error("Failed to create event:", error);
      showSnackbar("Failed to create event", "error");
    }
  };

  /**
   * Handle update event
   */
  const handleUpdateEvent = async (id, eventData) => {
    try {
      await sqlite.updateCalendarEvent(id, eventData);
      await loadEvents();
      showSnackbar("Event updated successfully", "success");
      setEventDialogOpen(false);
      setEventDetailsOpen(false);
    } catch (error) {
      console.error("Failed to update event:", error);
      showSnackbar("Failed to update event", "error");
    }
  };

  /**
   * Handle delete event
   */
  const handleDeleteEvent = async (id) => {
    try {
      await sqlite.deleteCalendarEvent(id);
      await loadEvents();
      showSnackbar("Event deleted successfully", "success");
      setEventDetailsOpen(false);
    } catch (error) {
      console.error("Failed to delete event:", error);
      showSnackbar("Failed to delete event", "error");
    }
  };

  /**
   * Handle edit event - open dialog with event data
   */
  const handleEditEvent = (event) => {
    setEditingEvent(event);
    setSelectedDate(new Date(event.start_time));
    setEventDetailsOpen(false);
    setEventDialogOpen(true);
  };

  /**
   * Handle import calendar file
   */
  const handleImportCalendar = async () => {
    try {
      if (!window.electronAPI) {
        showSnackbar("Import is only available in desktop app", "warning");
        return;
      }

      const result = await window.electronAPI.calendarImportFile();

      if (result.canceled) {
        return;
      }

      if (!result.success) {
        showSnackbar(result.error || "Failed to import calendar", "error");
        return;
      }

      // Import the parsed events to database
      const importResult = await sqlite.importCalendarEvents(result.events);

      await loadEvents();
      showSnackbar(
        `Imported ${importResult.imported} new events, updated ${importResult.updated}`,
        "success",
      );
    } catch (error) {
      console.error("Failed to import calendar:", error);
      showSnackbar("Failed to import calendar file", "error");
    } finally {
      setMenuAnchorEl(null);
    }
  };

  /**
   * Handle export calendar file
   */
  const handleExportCalendar = async () => {
    try {
      if (!window.electronAPI) {
        showSnackbar("Export is only available in desktop app", "warning");
        return;
      }

      const allEvents = await sqlite.getAllCalendarEvents();

      if (allEvents.length === 0) {
        showSnackbar("No events to export", "warning");
        return;
      }

      const result = await window.electronAPI.calendarExportFile(allEvents);

      if (result.canceled) {
        return;
      }

      if (!result.success) {
        showSnackbar(result.error || "Failed to export calendar", "error");
        return;
      }

      showSnackbar(
        `Exported ${result.eventCount} events successfully`,
        "success",
      );
    } catch (error) {
      console.error("Failed to export calendar:", error);
      showSnackbar("Failed to export calendar file", "error");
    } finally {
      setMenuAnchorEl(null);
    }
  };

  /**
   * Generate calendar grid data
   */
  const calendarGrid = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
    const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0);
    const startDayOfWeek = firstDayOfMonth.getDay();
    const daysInMonth = lastDayOfMonth.getDate();

    const grid = [];
    let dayCounter = 1;

    // Previous month days
    const prevMonthLastDay = new Date(currentYear, currentMonth, 0).getDate();

    for (let week = 0; week < 6; week++) {
      const weekDays = [];

      for (let day = 0; day < 7; day++) {
        const cellIndex = week * 7 + day;

        if (cellIndex < startDayOfWeek) {
          // Previous month
          const prevDay = prevMonthLastDay - startDayOfWeek + cellIndex + 1;
          weekDays.push({
            date: new Date(currentYear, currentMonth - 1, prevDay),
            day: prevDay,
            isCurrentMonth: false,
            isPrevMonth: true,
            isNextMonth: false,
          });
        } else if (dayCounter > daysInMonth) {
          // Next month
          const nextDay = dayCounter - daysInMonth;
          weekDays.push({
            date: new Date(currentYear, currentMonth + 1, nextDay),
            day: nextDay,
            isCurrentMonth: false,
            isPrevMonth: false,
            isNextMonth: true,
          });
          dayCounter++;
        } else {
          // Current month
          weekDays.push({
            date: new Date(currentYear, currentMonth, dayCounter),
            day: dayCounter,
            isCurrentMonth: true,
            isPrevMonth: false,
            isNextMonth: false,
          });
          dayCounter++;
        }
      }

      grid.push(weekDays);

      // Stop if we've covered all days and completed the week
      if (dayCounter > daysInMonth && weekDays[6].isNextMonth) {
        break;
      }
    }

    return grid;
  }, [currentYear, currentMonth]);

  /**
   * Get events for a specific date
   */
  const getEventsForDate = useCallback(
    (date) => {
      const dateStr = date.toISOString().split("T")[0];
      return events.filter((event) => {
        const eventStart = new Date(event.start_time)
          .toISOString()
          .split("T")[0];
        const eventEnd = new Date(event.end_time).toISOString().split("T")[0];
        return dateStr >= eventStart && dateStr <= eventEnd;
      });
    },
    [events],
  );

  /**
   * Check if date is today
   */
  const isToday = (date) => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 64px)",
        p: 2,
      }}
    >
      {/* Calendar Header */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          {/* Navigation */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <IconButton onClick={handlePrevMonth} size="small">
              <ChevronLeftIcon />
            </IconButton>
            <IconButton onClick={handleNextMonth} size="small">
              <ChevronRightIcon />
            </IconButton>
            <Button
              variant="outlined"
              size="small"
              startIcon={<TodayIcon />}
              onClick={handleToday}
            >
              Today
            </Button>
            <Typography variant="h5" sx={{ ml: 2 }}>
              {MONTH_NAMES[currentMonth]} {currentYear}
            </Typography>
          </Box>

          {/* Actions */}
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setSelectedDate(new Date());
                setEditingEvent(null);
                setEventDialogOpen(true);
              }}
            >
              New Event
            </Button>
            <Tooltip title="More options">
              <IconButton onClick={(e) => setMenuAnchorEl(e.currentTarget)}>
                <MoreVertIcon />
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={menuAnchorEl}
              open={Boolean(menuAnchorEl)}
              onClose={() => setMenuAnchorEl(null)}
            >
              <MenuItem onClick={handleImportCalendar}>
                <ListItemIcon>
                  <FileUploadIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText>Import Calendar (.ics)</ListItemText>
              </MenuItem>
              <MenuItem onClick={handleExportCalendar}>
                <ListItemIcon>
                  <FileDownloadIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText>Export Calendar (.ics)</ListItemText>
              </MenuItem>
            </Menu>
          </Box>
        </Box>
      </Paper>

      {/* Calendar Grid */}
      <Paper
        sx={{
          flex: 1,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {loading ? (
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
        ) : (
          <>
            {/* Day Headers */}
            <Grid container sx={{ borderBottom: 1, borderColor: "divider" }}>
              {DAY_NAMES.map((day) => (
                <Grid item xs key={day} sx={{ p: 1, textAlign: "center" }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    {day}
                  </Typography>
                </Grid>
              ))}
            </Grid>

            {/* Calendar Weeks */}
            <Box sx={{ flex: 1, overflow: "auto" }}>
              {calendarGrid.map((week, weekIndex) => (
                <Grid
                  container
                  key={weekIndex}
                  sx={{
                    minHeight: 120,
                    borderBottom: weekIndex < calendarGrid.length - 1 ? 1 : 0,
                    borderColor: "divider",
                  }}
                >
                  {week.map((cell, dayIndex) => {
                    const dayEvents = getEventsForDate(cell.date);
                    const isTodayCell = isToday(cell.date);

                    return (
                      <Grid
                        item
                        xs
                        key={dayIndex}
                        sx={{
                          p: 0.5,
                          borderRight: dayIndex < 6 ? 1 : 0,
                          borderColor: "divider",
                          bgcolor: cell.isCurrentMonth
                            ? "background.paper"
                            : "action.hover",
                          cursor: "pointer",
                          "&:hover": {
                            bgcolor: "action.selected",
                          },
                          minHeight: 120,
                        }}
                        onClick={() => handleDayClick(cell.date)}
                      >
                        {/* Day Number */}
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "flex-end",
                            mb: 0.5,
                          }}
                        >
                          <Typography
                            variant="body2"
                            sx={{
                              width: 28,
                              height: 28,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: "50%",
                              bgcolor: isTodayCell
                                ? "primary.main"
                                : "transparent",
                              color: isTodayCell
                                ? "primary.contrastText"
                                : cell.isCurrentMonth
                                  ? "text.primary"
                                  : "text.disabled",
                              fontWeight: isTodayCell ? 600 : 400,
                            }}
                          >
                            {cell.day}
                          </Typography>
                        </Box>

                        {/* Events */}
                        <Box
                          sx={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 0.25,
                          }}
                        >
                          {dayEvents.slice(0, 3).map((event) => (
                            <Chip
                              key={event.id}
                              label={event.title}
                              size="small"
                              sx={{
                                height: 20,
                                fontSize: "0.7rem",
                                bgcolor: event.color || "primary.main",
                                color: "white",
                                "& .MuiChip-label": {
                                  px: 0.5,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                },
                                cursor: "pointer",
                              }}
                              onClick={(e) => handleEventClick(event, e)}
                            />
                          ))}
                          {dayEvents.length > 3 && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ pl: 0.5 }}
                            >
                              +{dayEvents.length - 3} more
                            </Typography>
                          )}
                        </Box>
                      </Grid>
                    );
                  })}
                </Grid>
              ))}
            </Box>
          </>
        )}
      </Paper>

      {/* Event Dialog (Create/Edit) */}
      <EventDialog
        open={eventDialogOpen}
        onClose={() => {
          setEventDialogOpen(false);
          setEditingEvent(null);
        }}
        onSave={
          editingEvent
            ? (data) => handleUpdateEvent(editingEvent.id, data)
            : handleCreateEvent
        }
        initialDate={selectedDate}
        event={editingEvent}
      />

      {/* Event Details Dialog */}
      <EventDetailsDialog
        open={eventDetailsOpen}
        onClose={() => setEventDetailsOpen(false)}
        event={selectedEvent}
        onEdit={handleEditEvent}
        onDelete={handleDeleteEvent}
      />

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          variant="filled"
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default Calendar;
