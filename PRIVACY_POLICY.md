# Privacy Policy for Enhanced Marinara™

**Last updated**: 25 August 2026
**Applies to**: version 1.2

## Overview

Enhanced Marinara™ is a Pomodoro timer that runs entirely on your own computer.

This policy is short because there is very little to describe: the extension has
no server, no account, no analytics, and no network access of any kind. Every
statement below is checkable against the source code, and this document points at
the specific files where each claim can be verified.

## Data Collection

**We do not collect, store, or transmit any personal data.**

The extension:

- Does not collect personal information
- Does not track user behaviour
- Does not use analytics, telemetry, or crash reporting
- Does not contain any advertising or tracking code
- Does not communicate with any external server
- Has no account, sign-in, or sync feature

### No network access

The extension requests **no host permissions** and makes **no network requests**.

There are exactly two `fetch()` calls in the entire codebase
(`src/offscreen/offscreen.ts` and `src/shared/audio-preview.ts`). Both load a
sound file that ships inside the extension itself, via
`chrome.runtime.getURL('audio/....mp3')`. Neither can reach the internet.

You can confirm this yourself: open `chrome://extensions`, click **service
worker** under this extension, and watch the Network tab while a timer runs.

## Local Data Storage

All data stays in your browser profile on your own device. Nothing is uploaded.

### Extension storage (`chrome.storage.local`)

| Key | What it holds |
|---|---|
| `pomodoroHistory` | Completed sessions: completion timestamp, session length, and UTC offset |
| `settings` | Durations, long-break interval, ticking sound, and notification preferences for each phase |
| `timer` | The current timer: which phase, when it ends, and how many sessions have passed since the last long break |
| `lastRecordedPhaseEnd` | The end time of the last recorded session, used to avoid recording the same session twice |
| `completionTabIds` | The tab IDs of any open "phase complete" pages, so they can be closed when they are no longer needed |
| `optionsTabId` | The tab ID of the options page this extension last opened, so returning to it reuses that tab instead of opening duplicates |

Session history records **only** when a session finished, how long it was, and
your timezone offset. It does not record what you were working on, what sites you
visited, or what any window contained — the extension has no ability to see any
of that.

### Browser storage (`localStorage`)

Three interface preferences:

| Key | What it holds |
|---|---|
| `marinara-theme` | System, light, or dark appearance |
| `marinara-heatmap-ramp` | The accent colour chosen for the statistics page |
| `marinara-heatmap-range` | The time range last selected on the heatmap |

### Removing your data

- **Clear History** on the History page permanently deletes all recorded sessions.
- Removing the extension deletes everything above, including settings.

## Permissions

The extension requests five permissions and no host permissions:

| Permission | Why |
|---|---|
| `storage` | Save your settings and session history locally |
| `alarms` | Wake the timer when a phase ends. This is what allows a timer to finish even after Chrome has suspended the extension in the background |
| `notifications` | Show the desktop notification when a phase completes |
| `contextMenus` | Provide the right-click menu for starting and stopping timers |
| `offscreen` | Play ticking and notification sounds. Chrome's background service workers cannot play audio directly, so a hidden local page is used purely for playback |

The extension does **not** request the `tabs` permission. It can open its own
options and history pages, which requires no permission, but it cannot read your
tabs, browsing history, or the contents of any page.

### Keyboard shortcuts

Four optional shortcuts are declared (`toggle-timer`, `start-focus`,
`stop-timer`, `open-history`). Chrome — not this extension — controls which keys
are assigned, and you can change or remove any of them at
`chrome://extensions/shortcuts`. The extension can only read its own shortcut
assignments; it cannot see any other keystroke you type.

## Data Export and Import

You can export your session history to a file and import a previously exported
file. Both run entirely on your device and involve no external service. Exported
files are written wherever your browser saves downloads, and what happens to them
afterwards is up to you.

## Third-Party Services

None. There are no third-party analytics, advertising, or tracking services, and
no external URLs anywhere in the source.

The extension is built on open-source libraries (React, d3, recharts, date-fns and
others) that are compiled into it. These run locally and make no network requests.
See `THIRD_PARTY_LICENSES.md` for attribution.

## Source Code

This extension is a fork of
[Marinara](https://github.com/schmich/marinara) by Chris Schmich, via its
[Manifest V3 port](https://github.com/vintageplayer/marinara). Both are MIT
licensed; see `THIRD_PARTY_LICENSES.md`. 

This extension is also open-source and available on [GitHub](https://github.com/Ksenofanex/enhanced-marinara).

## Changes to This Policy

Any change will be recorded in this document, with the "Last updated" date above
revised.

## Compliance

This extension is designed to comply with:

- Chrome Web Store Developer Program Policies
- Data minimisation principles
- Ethical software design principles
- General privacy best practices

---

> [!NOTE]
> Pomodoro® and The Pomodoro Technique® are trademarks of Francesco Cirillo. This extension is not affiliated with or endorsed by Francesco Cirillo.