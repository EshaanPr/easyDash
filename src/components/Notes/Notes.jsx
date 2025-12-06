import { useState, useEffect } from "react";
import {
  Box,
  Paper,
  TextField,
  Typography,
  Button,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  IconButton,
  Chip,
  Stack,
  Snackbar,
  Alert,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import PushPinIcon from "@mui/icons-material/PushPin";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import sqlite from "../../services/sqlite";

function Notes() {
  const [notes, setNotes] = useState([]);
  const [selectedNote, setSelectedNote] = useState(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [category, setCategory] = useState("");
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNotes();
  }, []);

  const loadNotes = async () => {
    try {
      setLoading(true);
      const loadedNotes = await sqlite.getNotes();
      setNotes(loadedNotes);
    } catch (error) {
      console.error("Failed to load notes:", error);
      setSnackbar({
        open: true,
        message: "Failed to load notes",
        severity: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleNewNote = async () => {
    try {
      const id = await sqlite.createNote("New Note", "");
      const newNote = await sqlite.getNote(id);
      setNotes([newNote, ...notes]);
      setSelectedNote(newNote);
      setNoteTitle(newNote.title);
      setNoteContent(newNote.content);
      setCategory(newNote.category || "");
      setSnackbar({ open: true, message: "Note created", severity: "success" });
    } catch (error) {
      console.error("Failed to create note:", error);
      setSnackbar({
        open: true,
        message: "Failed to create note",
        severity: "error",
      });
    }
  };

  const handleSelectNote = (note) => {
    setSelectedNote(note);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setCategory(note.category || "");
  };

  const handleSaveNote = async () => {
    if (!selectedNote) return;

    try {
      await sqlite.updateNote(selectedNote.id, {
        title: noteTitle,
        content: noteContent,
        category: category || null,
      });

      const updatedNotes = notes.map((n) =>
        n.id === selectedNote.id
          ? { ...n, title: noteTitle, content: noteContent, category }
          : n,
      );
      setNotes(updatedNotes);
      setSnackbar({ open: true, message: "Note saved", severity: "success" });
    } catch (error) {
      console.error("Failed to save note:", error);
      setSnackbar({
        open: true,
        message: "Failed to save note",
        severity: "error",
      });
    }
  };

  const handleDeleteNote = async (noteId) => {
    try {
      await sqlite.deleteNote(noteId);
      const updatedNotes = notes.filter((n) => n.id !== noteId);
      setNotes(updatedNotes);

      if (selectedNote?.id === noteId) {
        setSelectedNote(null);
        setNoteTitle("");
        setNoteContent("");
        setCategory("");
      }

      setSnackbar({ open: true, message: "Note deleted", severity: "success" });
    } catch (error) {
      console.error("Failed to delete note:", error);
      setSnackbar({
        open: true,
        message: "Failed to delete note",
        severity: "error",
      });
    }
  };

  const handleTogglePin = async (noteId) => {
    try {
      await sqlite.togglePinNote(noteId);
      await loadNotes();
      setSnackbar({
        open: true,
        message: "Note pin toggled",
        severity: "success",
      });
    } catch (error) {
      console.error("Failed to toggle pin:", error);
      setSnackbar({
        open: true,
        message: "Failed to toggle pin",
        severity: "error",
      });
    }
  };

  return (
    <>
      <Box sx={{ display: "flex", height: "calc(100vh - 64px)" }}>
        {/* Notes List */}
        <Paper sx={{ width: 300, p: 2, borderRadius: 0 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Typography variant="h6">Notes</Typography>
            <IconButton color="primary" onClick={handleNewNote}>
              <AddIcon />
            </IconButton>
          </Box>
          <List>
            {loading ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                Loading notes...
              </Typography>
            ) : notes.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                No notes yet. Create one!
              </Typography>
            ) : (
              notes.map((note) => (
                <ListItem
                  key={note.id}
                  disablePadding
                  secondaryAction={
                    <Stack direction="row" spacing={0}>
                      <IconButton
                        size="small"
                        onClick={() => handleTogglePin(note.id)}
                      >
                        {note.is_pinned ? (
                          <PushPinIcon fontSize="small" />
                        ) : (
                          <PushPinOutlinedIcon fontSize="small" />
                        )}
                      </IconButton>
                      <IconButton
                        size="small"
                        edge="end"
                        onClick={() => handleDeleteNote(note.id)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  }
                >
                  <ListItemButton
                    selected={selectedNote?.id === note.id}
                    onClick={() => handleSelectNote(note)}
                  >
                    <ListItemText
                      primary={note.title}
                      secondary={
                        <Box
                          component="span"
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <span>
                            {new Date(note.created_at).toLocaleDateString()}
                          </span>
                          {note.category && (
                            <Chip label={note.category} size="small" />
                          )}
                        </Box>
                      }
                      secondaryTypographyProps={{ component: "div" }}
                    />
                  </ListItemButton>
                </ListItem>
              ))
            )}
          </List>
        </Paper>

        {/* Note Editor */}
        <Box sx={{ flex: 1, p: 3 }}>
          {selectedNote ? (
            <>
              <TextField
                fullWidth
                variant="outlined"
                label="Title"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                variant="outlined"
                label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Work, Personal, Ideas..."
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                multiline
                rows={18}
                variant="outlined"
                label="Content"
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                sx={{ mb: 2 }}
              />
              <Stack direction="row" spacing={2}>
                <Button variant="contained" onClick={handleSaveNote}>
                  Save Note
                </Button>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ alignSelf: "center" }}
                >
                  Last updated:{" "}
                  {new Date(selectedNote.updated_at).toLocaleString()}
                </Typography>
              </Stack>
            </>
          ) : (
            <Typography variant="h6" color="text.secondary">
              Select a note or create a new one
            </Typography>
          )}
        </Box>
      </Box>

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          severity={snackbar.severity}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}

export default Notes;
