import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import App from "./App";
import { ThemeProvider, ThemeContext } from "./context/ThemeContext";
import ErrorBoundary from "./components/ErrorBoundary";
import "./index.css";

function AppWrapper() {
  return (
    <ThemeProvider>
      <ThemedApp />
    </ThemeProvider>
  );
}

function ThemedApp() {
  const { theme, loading } = React.useContext(ThemeContext);

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
          backgroundColor: "#121212",
          color: "#fff",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontSize: "16px",
        }}
      >
        <div>Loading Personal Dashboard...</div>
      </div>
    );
  }

  return (
    <MuiThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </MuiThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      {/* The packaged app loads from file://, where the URL path is a location on
          disk. Hash routing keeps the route separate from that path. */}
      <HashRouter>
        <AppWrapper />
      </HashRouter>
    </ErrorBoundary>
  </React.StrictMode>,
);
