import React from 'react';
import { createRoot } from 'react-dom/client';
import Popup from './Popup';
import { PomodoroProvider } from '../context/PomodoroContext';
import { applyTheme, getStoredTheme, watchSystemTheme } from '../shared/theme';
import '../styles/tailwind.css';
import './popup.css';

// The inline script in popup.html has already applied the class to avoid a
// flash; this re-asserts it and keeps it current if the OS preference changes
// while the popup is open.
applyTheme(getStoredTheme());
watchSystemTheme();

const root = createRoot(document.getElementById('root')!);

root.render(
  <React.StrictMode>
    <PomodoroProvider>
      <Popup />
    </PomodoroProvider>
  </React.StrictMode>
);
