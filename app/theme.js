"use client";

import { createTheme } from "@mui/material/styles";

// One dark theme for everyone. The invisible-text bug came from MUI's light
// theme (dark text) sitting on the page's dark background in OS dark mode.
export const colors = {
  bg: "#07090c",
  panel: "#0d1218",
  border: "#1c2631",
  text: "#e6edf3",
  muted: "#7d8b99",
  green: "#3dff8f", // the vault holding
  cyan: "#5ee7ff", // the attacker
  amber: "#ffb020", // an attack caught
  red: "#ff4d5e", // errors
};

export const theme = createTheme({
  palette: {
    mode: "dark",
    background: { default: colors.bg, paper: colors.panel },
    primary: { main: colors.green, contrastText: colors.bg },
    warning: { main: colors.amber },
    error: { main: colors.red },
    text: { primary: colors.text, secondary: colors.muted },
    divider: colors.border,
  },
  typography: { fontFamily: "var(--font-geist-mono), ui-monospace, monospace" },
  shape: { borderRadius: 6 },
});
