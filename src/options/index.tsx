import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router";
import Options from "./options";
import { applyTheme, getStoredTheme, watchSystemTheme } from "../shared/theme";
import "../styles/tailwind.css";

// The inline script in options.html has already applied the class to avoid a
// flash; this re-asserts it and keeps it current if the OS preference changes
// while the page is open.
applyTheme(getStoredTheme());
watchSystemTheme();

const root = createRoot(document.getElementById("root")!);

root.render(
  <React.StrictMode>
    <HashRouter>
      <Options />
    </HashRouter>
  </React.StrictMode>
);