import { createContext, useState, useEffect, useMemo } from "react";
import { createTheme } from "@mui/material/styles";
import database from "../services/database";

export const ThemeContext = createContext();

const getContrastText = (hexColor) => {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? "#000000" : "#ffffff";
};

// Helper to lighten/darken colors
const adjustColor = (hexColor, amount) => {
  const clamp = (val) => Math.min(255, Math.max(0, val));
  const r = clamp(parseInt(hexColor.slice(1, 3), 16) + amount);
  const g = clamp(parseInt(hexColor.slice(3, 5), 16) + amount);
  const b = clamp(parseInt(hexColor.slice(5, 7), 16) + amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
};

export const ThemeProvider = ({ children }) => {
  const [mode, setMode] = useState("dark");
  const [primaryColor, setPrimaryColor] = useState("#1976d2");
  const [secondaryColor, setSecondaryColor] = useState("#dc004e");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadThemeSettings = async () => {
      try {
        const settings = await database.get("settings");
        if (settings?.appearance) {
          const {
            mode: savedMode,
            primaryColor: savedPrimary,
            secondaryColor: savedSecondary,
          } = settings.appearance;
          if (savedMode) setMode(savedMode);
          if (savedPrimary) setPrimaryColor(savedPrimary);
          if (savedSecondary) setSecondaryColor(savedSecondary);
        }
      } catch (error) {
        console.error("Failed to load theme settings:", error);
      } finally {
        setLoading(false);
      }
    };

    loadThemeSettings();

    const timeoutId = setTimeout(() => setLoading(false), 2000);

    return () => clearTimeout(timeoutId);
  }, []);

  const saveThemeSettings = async (newMode, newPrimary, newSecondary) => {
    try {
      const currentSettings = (await database.get("settings")) || {};
      await database.set("settings", {
        ...currentSettings,
        appearance: {
          mode: newMode,
          primaryColor: newPrimary,
          secondaryColor: newSecondary,
        },
      });
    } catch (error) {
      console.error("Failed to save theme settings:", error);
    }
  };

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode,
          primary: {
            main: primaryColor,
            light: adjustColor(primaryColor, 40),
            dark: adjustColor(primaryColor, -40),
            contrastText: getContrastText(primaryColor),
          },
          secondary: {
            main: secondaryColor,
            light: adjustColor(secondaryColor, 40),
            dark: adjustColor(secondaryColor, -40),
            contrastText: getContrastText(secondaryColor),
          },
          background:
            mode === "dark"
              ? {
                  default: "#121212",
                  paper: "#1e1e1e",
                }
              : {
                  default: "#f5f5f5",
                  paper: "#ffffff",
                },
        },
        components: {
          MuiAppBar: {
            styleOverrides: {
              root: {
                backgroundColor: primaryColor,
              },
            },
          },
          MuiButton: {
            styleOverrides: {
              contained: {
                "&:hover": {
                  backgroundColor: adjustColor(
                    primaryColor,
                    mode === "dark" ? 20 : -20,
                  ),
                },
              },
              containedSecondary: {
                backgroundColor: secondaryColor,
                color: getContrastText(secondaryColor),
                "&:hover": {
                  backgroundColor: adjustColor(
                    secondaryColor,
                    mode === "dark" ? 20 : -20,
                  ),
                },
              },
              outlinedSecondary: {
                borderColor: secondaryColor,
                color: secondaryColor,
                "&:hover": {
                  borderColor: adjustColor(secondaryColor, -20),
                  backgroundColor: `${secondaryColor}10`,
                },
              },
            },
          },
          MuiChip: {
            styleOverrides: {
              filled: {
                backgroundColor:
                  mode === "dark"
                    ? adjustColor(primaryColor, -20)
                    : primaryColor,
              },
              colorSecondary: {
                backgroundColor: secondaryColor,
                color: getContrastText(secondaryColor),
              },
            },
          },
          MuiTabs: {
            styleOverrides: {
              indicator: {
                backgroundColor: secondaryColor,
              },
            },
          },
          MuiTab: {
            styleOverrides: {
              root: {
                "&.Mui-selected": {
                  color: secondaryColor,
                },
              },
            },
          },
          MuiSwitch: {
            styleOverrides: {
              switchBase: {
                "&.Mui-checked": {
                  color: secondaryColor,
                  "& + .MuiSwitch-track": {
                    backgroundColor: secondaryColor,
                  },
                },
              },
            },
          },
          MuiFab: {
            styleOverrides: {
              secondary: {
                backgroundColor: secondaryColor,
                color: getContrastText(secondaryColor),
                "&:hover": {
                  backgroundColor: adjustColor(secondaryColor, -20),
                },
              },
            },
          },
          MuiLinearProgress: {
            styleOverrides: {
              barColorSecondary: {
                backgroundColor: secondaryColor,
              },
            },
          },
          MuiCircularProgress: {
            styleOverrides: {
              colorSecondary: {
                color: secondaryColor,
              },
            },
          },
        },
      }),
    [mode, primaryColor, secondaryColor],
  );

  const toggleMode = () => {
    const newMode = mode === "light" ? "dark" : "light";
    setMode(newMode);
    saveThemeSettings(newMode, primaryColor, secondaryColor);
  };

  const updateColors = (primary, secondary) => {
    setPrimaryColor(primary);
    setSecondaryColor(secondary);
    saveThemeSettings(mode, primary, secondary);
  };

  const contextValue = {
    theme,
    mode,
    primaryColor,
    secondaryColor,
    toggleMode,
    setMode: (newMode) => {
      setMode(newMode);
      saveThemeSettings(newMode, primaryColor, secondaryColor);
    },
    updateColors,
    loading,
  };

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
};
