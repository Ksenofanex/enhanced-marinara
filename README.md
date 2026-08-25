# Enhanced Marinara™: Pomodoro® Assistant

> **Note**: Enhanced Marinara is an independent Marinara version. It is not affiliated with,
> endorsed by, or supported by the authors of the projects it builds on.

## Lineage

This extension is a continuation of two earlier projects, both MIT licensed:

- **[Marinara: Pomodoro® Assistant](https://github.com/schmich/marinara)** by
  Chris Schmich — the original extension, and the source of the Pomodoro
  workflow, the audio assets, and the history storage format.
- **[Marinara for Manifest V3](https://github.com/vintageplayer/marinara)** by
  vintageplayer — the React and TypeScript rewrite for Manifest V3, from which
  substantially all of this application's code was derived.

See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for the full licence
texts and [ATTRIBUTION.md](ATTRIBUTION.md) for per-file credits.

## Features

* **Popup**: A visual control panel to access everything the extension offers from the toolbar
* **Timer Management**: Focus sessions, short breaks, and long breaks
* **History Tracking**: Personalized statistics and visual charts
* **Customizable Settings**: Timer durations, notification preferences, light/dark themes, shortcuts and audio alerts
* **Data Export/Import**: Backup and restore your Pomodoro history
* **Offline**: No account, no server, no analytics, no network requests
* **Modern Architecture**: Built with Manifest V3, React, and TypeScript

## Prerequisites

* [Node.js](https://nodejs.org/) 20 or newer, with npm 10 or newer

The exact version this project is developed against is pinned in
[.nvmrc](.nvmrc). With [nvm](https://github.com/nvm-sh/nvm) or
[fnm](https://github.com/Schniz/fnm) installed, `nvm use` in the project root
switches to it.

## Tech Stack

* **TypeScript** - Type-safe development
* **React** - Modern UI framework
* **Webpack** - Module bundling
* **Tailwind CSS** - Utility-first styling
* **Chrome Manifest V3** - Latest extension architecture

## Development Setup

```bash
npm ci
```

Installs exactly the versions recorded in `package-lock.json`. Use `npm install`
only when you intend to add or update a dependency.

## Build

```bash
npm run build
```

## Development Mode

```bash
npm run watch
```

## Load Extension in Chrome

1. Build the extension: `npm run build`
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `dist` directory

## Testing

```bash
npm run test
```

## Credits

Thanks to Chris Schmich for the original Marinara, and to vintageplayer for the
Manifest V3 port.

The sound files come from Creative Commons and public domain sources, credited
file by file in [ATTRIBUTION.md](ATTRIBUTION.md).

## License

BSD 3-Clause License - see [LICENSE](LICENSE) file for details.

## Trademark Notice

Pomodoro® and The Pomodoro Technique® are trademarks of Francesco Cirillo. This extension is not affiliated with or endorsed by Francesco Cirillo.
