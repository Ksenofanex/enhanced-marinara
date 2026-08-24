import React from "react";
import { createRoot } from "react-dom/client";
import { PomodoroProvider } from "../context/PomodoroContext";
import PhaseCompletion from "./phaseCompletion";
import { applyTheme, getStoredTheme, watchSystemTheme } from "../shared/theme";
import "../styles/tailwind.css";

// This page opens full-screen the instant a phase ends. Without applying the
// theme it would flash bright white at the end of a late-night focus session.
applyTheme(getStoredTheme());
watchSystemTheme();

const root = createRoot(document.getElementById("root")!);

root.render(
  <PomodoroProvider>
    <PhaseCompletion />
  </PomodoroProvider>
); 