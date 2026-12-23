import { useState, useContext, useEffect } from "react";
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Divider,
  FormControl,
  FormLabel,
  ToggleButtonGroup,
  ToggleButton,
  Grid,
  InputAdornment,
  IconButton,
  CircularProgress,
  Chip,
  Alert,
  Snackbar,
} from "@mui/material";
import LightModeIcon from "@mui/icons-material/LightMode";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import database from "../../services/database";
import matrixService from "../../services/matrix";
import { ThemeContext } from "../../context/ThemeContext";

function describeLoginStorage(status) {
  if (!status) return "";
  if (!status.encryptionAvailable) {
    return "No system keyring was found, so your login is not saved to disk. You will need to connect again each time you open the app.";
  }
  return "Your login token is saved on this computer, encrypted with a key held by your operating system.";
}

function Settings() {
  const [matrixHomeserver, setMatrixHomeserver] = useState("");
  const [matrixUserId, setMatrixUserId] = useState("");
  const [matrixPassword, setMatrixPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [matrixConnecting, setMatrixConnecting] = useState(false);
  const [matrixConnected, setMatrixConnected] = useState(false);
  const [credentialStatus, setCredentialStatus] = useState(null);
  const { mode, primaryColor, secondaryColor, setMode, updateColors } =
    useContext(ThemeContext);
  const [tempPrimaryColor, setTempPrimaryColor] = useState(primaryColor);
  const [tempSecondaryColor, setTempSecondaryColor] = useState(secondaryColor);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "info",
  });

  useEffect(() => {
    setTempPrimaryColor(primaryColor);
    setTempSecondaryColor(secondaryColor);
  }, [primaryColor, secondaryColor]);

  useEffect(() => {
    const loadSettings = async () => {
      const settings = await database.get("settings");
      if (settings) {
        if (settings.matrix) {
          setMatrixHomeserver(settings.matrix.homeserver || "");
          setMatrixUserId(settings.matrix.userId || "");
        }
      }

      // Check Matrix connection status
      const checkMatrixConnection = async () => {
        try {
          const creds = await database.get("matrix_credentials");
          if (creds && creds.accessToken) {
            setMatrixConnected(true);
          }
          setCredentialStatus(await matrixService.getCredentialStatus());
        } catch (error) {
          console.error("Error checking Matrix connection:", error);
        }
      };
      checkMatrixConnection();
    };
    loadSettings();
  }, []);

  const handleSaveSettings = async () => {
    try {
      const currentSettings = (await database.get("settings")) || {};
      await database.set("settings", {
        ...currentSettings,
        matrix: {
          homeserver: matrixHomeserver,
          userId: matrixUserId,
        },
      });
      setSnackbar({
        open: true,
        message: "Settings saved successfully",
        severity: "success",
      });
    } catch (error) {
      console.error("Error saving settings:", error);
      setSnackbar({
        open: true,
        message: "Failed to save settings",
        severity: "error",
      });
    }
  };

  const handleMatrixConnect = async () => {
    // Validate inputs
    if (!matrixHomeserver || !matrixUserId || !matrixPassword) {
      setSnackbar({
        open: true,
        message:
          "Please fill in all Matrix fields (homeserver, user ID, and password)",
        severity: "warning",
      });
      return;
    }

    // Validate homeserver URL format
    if (
      !matrixHomeserver.startsWith("http://") &&
      !matrixHomeserver.startsWith("https://")
    ) {
      setSnackbar({
        open: true,
        message: "Homeserver URL must start with http:// or https://",
        severity: "warning",
      });
      return;
    }

    // Validate user ID format
    if (!matrixUserId.startsWith("@") || !matrixUserId.includes(":")) {
      setSnackbar({
        open: true,
        message: "User ID must be in format @username:homeserver.com",
        severity: "warning",
      });
      return;
    }

    try {
      setMatrixConnecting(true);

      // Extract username from user ID (remove @ and everything after :)
      const username = matrixUserId.replace("@", "").split(":")[0];

      await matrixService.login(matrixHomeserver, username, matrixPassword);

      // If we get here, login was successful
      setMatrixConnected(true);
      setSnackbar({
        open: true,
        message: "Connected to Matrix successfully!",
        severity: "success",
      });
      setMatrixPassword(""); // Clear password for security

      // Save settings
      await handleSaveSettings();
      setCredentialStatus(await matrixService.getCredentialStatus());
    } catch (error) {
      console.error("Matrix connection error:", error);

      let errorMessage =
        "Matrix connection failed. Please check your credentials and homeserver URL.";

      if (error.data && error.data.error) {
        errorMessage = error.data.error;
      } else if (error.message) {
        errorMessage = error.message;
      }

      setSnackbar({
        open: true,
        message: errorMessage,
        severity: "error",
      });
    } finally {
      setMatrixConnecting(false);
    }
  };

  const handleMatrixDisconnect = async () => {
    try {
      matrixService.disconnect();
      await database.delete("matrix_credentials");
      setMatrixConnected(false);
      setMatrixPassword("");
      setSnackbar({
        open: true,
        message: "Disconnected from Matrix",
        severity: "info",
      });
    } catch (error) {
      console.error("Matrix disconnect error:", error);
      setSnackbar({
        open: true,
        message: "Error disconnecting from Matrix",
        severity: "error",
      });
    }
  };

  const handleTogglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };

  const handleCloseSnackbar = (event, reason) => {
    if (reason === "clickaway") {
      return;
    }
    setSnackbar({ ...snackbar, open: false });
  };

  const handleThemeModeChange = (event, newMode) => {
    if (newMode !== null) {
      setMode(newMode);
    }
  };

  const handleColorChange = () => {
    updateColors(tempPrimaryColor, tempSecondaryColor);
  };

  return (
    <Box sx={{ p: 3, maxWidth: 800, mx: "auto" }}>
      <Typography variant="h4" gutterBottom>
        Settings
      </Typography>

      {/* Matrix Settings */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            mb: 2,
          }}
        >
          <Typography variant="h6">Matrix Protocol</Typography>
          <Chip
            icon={matrixConnected ? <CheckCircleIcon /> : <ErrorIcon />}
            label={
              matrixConnected ? `Connected as ${matrixUserId}` : "Not connected"
            }
            color={matrixConnected ? "success" : "default"}
            size="small"
          />
        </Box>
        <Divider sx={{ mb: 2 }} />

        {matrixConnected && (
          <Alert severity="success" sx={{ mb: 2 }}>
            You are currently connected to Matrix. You can disconnect using the
            button below.
          </Alert>
        )}

        {!matrixConnected && credentialStatus?.savedLoginUnreadable && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Your saved login could not be decrypted. If your system keyring is
            locked, unlock it and restart the app. Otherwise, connect again.
          </Alert>
        )}

        <TextField
          fullWidth
          label="Homeserver URL"
          value={matrixHomeserver}
          onChange={(e) => setMatrixHomeserver(e.target.value)}
          placeholder="https://matrix.org"
          sx={{ mb: 2 }}
          disabled={matrixConnected}
          helperText={
            matrixConnected
              ? "Disconnect to change homeserver"
              : "Enter your Matrix homeserver URL"
          }
        />
        <TextField
          fullWidth
          label="User ID"
          value={matrixUserId}
          onChange={(e) => setMatrixUserId(e.target.value)}
          placeholder="@user:matrix.org"
          sx={{ mb: 2 }}
          disabled={matrixConnected}
          helperText={
            matrixConnected
              ? "Disconnect to change user ID"
              : "Format: @username:homeserver.com"
          }
        />

        {!matrixConnected && (
          <TextField
            fullWidth
            label="Password"
            type={showPassword ? "text" : "password"}
            value={matrixPassword}
            onChange={(e) => setMatrixPassword(e.target.value)}
            placeholder="Enter your Matrix password"
            sx={{ mb: 2 }}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label="toggle password visibility"
                    onClick={handleTogglePasswordVisibility}
                    edge="end"
                  >
                    {showPassword ? <VisibilityOff /> : <Visibility />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
            helperText="Your password is used only for authentication and is not stored"
          />
        )}

        <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
          {!matrixConnected ? (
            <Button
              variant="contained"
              color="primary"
              onClick={handleMatrixConnect}
              disabled={
                matrixConnecting ||
                !matrixHomeserver ||
                !matrixUserId ||
                !matrixPassword
              }
              startIcon={
                matrixConnecting ? (
                  <CircularProgress size={20} color="inherit" />
                ) : null
              }
            >
              {matrixConnecting ? "Connecting..." : "Connect to Matrix"}
            </Button>
          ) : (
            <Button
              variant="outlined"
              color="error"
              onClick={handleMatrixDisconnect}
            >
              Disconnect from Matrix
            </Button>
          )}
        </Box>

        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Connect your Matrix account to send and receive messages.{" "}
          {describeLoginStorage(credentialStatus)} Messages saved on this
          computer are not encrypted.
        </Typography>
      </Paper>

      {/* Appearance Settings */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Appearance
        </Typography>
        <Divider sx={{ mb: 2 }} />

        {/* Theme Mode Toggle */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            Theme Mode
          </Typography>
          <ToggleButtonGroup
            value={mode}
            exclusive
            onChange={handleThemeModeChange}
            aria-label="theme mode"
            fullWidth
          >
            <ToggleButton value="light" aria-label="light mode">
              <LightModeIcon sx={{ mr: 1 }} />
              Light
            </ToggleButton>
            <ToggleButton value="dark" aria-label="dark mode">
              <DarkModeIcon sx={{ mr: 1 }} />
              Dark
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {/* Color Customization */}
        <Box>
          <Typography variant="subtitle2" gutterBottom>
            Theme Colors
          </Typography>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <FormLabel>Primary Color</FormLabel>
                <Box
                  sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}
                >
                  <input
                    type="color"
                    value={tempPrimaryColor}
                    onChange={(e) => setTempPrimaryColor(e.target.value)}
                    style={{
                      width: "60px",
                      height: "40px",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  />
                  <TextField
                    size="small"
                    value={tempPrimaryColor}
                    onChange={(e) => setTempPrimaryColor(e.target.value)}
                    placeholder="#1976d2"
                    fullWidth
                  />
                </Box>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <FormLabel>Secondary Color</FormLabel>
                <Box
                  sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}
                >
                  <input
                    type="color"
                    value={tempSecondaryColor}
                    onChange={(e) => setTempSecondaryColor(e.target.value)}
                    style={{
                      width: "60px",
                      height: "40px",
                      border: "none",
                      borderRadius: "4px",
                      cursor: "pointer",
                    }}
                  />
                  <TextField
                    size="small"
                    value={tempSecondaryColor}
                    onChange={(e) => setTempSecondaryColor(e.target.value)}
                    placeholder="#dc004e"
                    fullWidth
                  />
                </Box>
              </FormControl>
            </Grid>
          </Grid>
          <Button variant="outlined" onClick={handleColorChange} sx={{ mt: 1 }}>
            Apply Colors
          </Button>
          <Typography
            variant="caption"
            display="block"
            color="text.secondary"
            sx={{ mt: 1 }}
          >
            Primary: AppBar, buttons, chips. Secondary: Tab indicator, selected
            tabs, switches, progress bars.
          </Typography>
        </Box>
      </Paper>

      <Button variant="contained" size="large" onClick={handleSaveSettings}>
        Save Settings
      </Button>

      {/* Snackbar for user feedback */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={handleCloseSnackbar}
          severity={snackbar.severity}
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default Settings;
