import React, { useMemo, Suspense, lazy } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import {
  Box,
  AppBar,
  Toolbar,
  Tabs,
  Tab,
  Typography,
  CircularProgress,
} from "@mui/material";
import MessageIcon from "@mui/icons-material/Message";
import NoteIcon from "@mui/icons-material/Note";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import SettingsIcon from "@mui/icons-material/Settings";
import ErrorBoundary from "./components/ErrorBoundary";

const Messaging = lazy(() => import("./components/Messaging/Messaging"));
const Notes = lazy(() => import("./components/Notes/Notes"));
const Calendar = lazy(() => import("./components/Calendar/Calendar"));
const Settings = lazy(() => import("./components/Settings/Settings"));

const LoadingFallback = () => (
  <Box
    sx={{
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      height: "100%",
    }}
  >
    <CircularProgress />
  </Box>
);

function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const tabValue = useMemo(() => {
    const path = location.pathname;
    if (path.startsWith("/messaging")) return 0;
    if (path.startsWith("/calendar")) return 1;
    if (path.startsWith("/notes")) return 2;
    if (path.startsWith("/settings")) return 3;
    return 0;
  }, [location.pathname]);

  const routes = useMemo(
    () => ["/messaging", "/calendar", "/notes", "/settings"],
    [],
  );

  const handleTabChange = React.useCallback(
    (event, newValue) => {
      navigate(routes[newValue]);
    },
    [navigate, routes],
  );

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100vh" }}>
      <AppBar position="static" elevation={1}>
        <Toolbar variant="dense">
          <Typography variant="h6" component="div" sx={{ mr: 4 }}>
            Personal Dashboard
          </Typography>
          <Tabs
            value={tabValue}
            onChange={handleTabChange}
            textColor="inherit"
            indicatorColor="secondary"
          >
            <Tab icon={<MessageIcon />} label="Messaging" />
            <Tab icon={<CalendarMonthIcon />} label="Calendar" />
            <Tab icon={<NoteIcon />} label="Notes" />
            <Tab icon={<SettingsIcon />} label="Settings" />
          </Tabs>
        </Toolbar>
      </AppBar>

      <Box sx={{ flexGrow: 1, overflow: "auto" }}>
        <ErrorBoundary>
          <Suspense fallback={<LoadingFallback />}>
            <Routes>
              <Route path="/" element={<Messaging />} />
              <Route path="/messaging" element={<Messaging />} />
              <Route path="/calendar" element={<Calendar />} />
              <Route path="/notes" element={<Notes />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </Box>
    </Box>
  );
}

export default App;
