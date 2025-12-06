import React from "react";
import { Box, Typography, Button, Paper } from "@mui/material";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Error caught by boundary:", error, errorInfo);
    this.setState({
      error,
      errorInfo,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: "100vh",
            backgroundColor: "#121212",
            color: "#fff",
            p: 3,
          }}
        >
          <Paper sx={{ p: 4, maxWidth: 600, backgroundColor: "#1e1e1e" }}>
            <Typography variant="h5" gutterBottom color="error">
              Something went wrong
            </Typography>
            <Typography variant="body1" sx={{ mb: 2, color: "#ccc" }}>
              {this.state.error?.message || "An unexpected error occurred"}
            </Typography>
            {process.env.NODE_ENV === "development" && this.state.errorInfo && (
              <Box
                sx={{
                  mt: 2,
                  p: 2,
                  backgroundColor: "#000",
                  borderRadius: 1,
                  overflow: "auto",
                  maxHeight: 300,
                }}
              >
                <Typography
                  variant="caption"
                  component="pre"
                  sx={{ color: "#ff6b6b", fontSize: "0.75rem" }}
                >
                  {this.state.error?.stack}
                  {"\n\n"}
                  {this.state.errorInfo.componentStack}
                </Typography>
              </Box>
            )}
            <Button
              variant="contained"
              color="primary"
              onClick={() => window.location.reload()}
              sx={{ mt: 2 }}
            >
              Reload App
            </Button>
          </Paper>
        </Box>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
