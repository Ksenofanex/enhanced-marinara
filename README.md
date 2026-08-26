<h1><img src="./marketing/promotional-images/store-icon.png" alt="A green tomato-style app icon with a subtle kitchen timer motif, representing the Enhanced Marinara™ extension" width="32" height="32" align="absmiddle"> Enhanced Marinara™: Pomodoro® Assistant</h1>

> [!NOTE]
> Enhanced Marinara is an independent Marinara version. It is not affiliated with, endorsed by, or supported by the authors of the projects it builds on.

## 🌿 Lineage 

This extension is a continuation of two earlier projects, both MIT licensed:

- **[Marinara: Pomodoro® Assistant](https://github.com/schmich/marinara)** by
  Chris Schmich — the original extension, and the source of the Pomodoro
  workflow, the audio assets, and the history storage format.
- **[Marinara for Manifest V3](https://github.com/vintageplayer/marinara)** by
  vintageplayer — the React and TypeScript rewrite for Manifest V3, from which
  substantially all of this application's code was derived.

See [THIRD PARTY LICENSES](THIRD_PARTY_LICENSES.md) for the full licence
texts and [ATTRIBUTION](ATTRIBUTION.md) for per-file credits.

## ✅ Features

* **Popup**: A visual control panel to access everything the extension offers
* **Timer Management**: Focus sessions, short breaks, and long breaks
* **History**: Personalized statistics and visual charts
* **Customizable Settings**: Timer durations, notification preferences, light/dark themes, shortcuts and audio alerts
* **Data Export/Import**: Backup and restore your Pomodoro history
* **Offline**: No account, no server, no analytics, no network requests
* **Modern Architecture**: Built with Manifest V3, React, and TypeScript

## 📺 Screenshots
![Popup Window](/marketing/screenshots/popup-window.png)
![Focus](/marketing/screenshots/focus.png)
![Settings](/marketing/screenshots/settings-1.png)
![Settings 2](/marketing/screenshots/settings-2.png)
![Stats](/marketing/screenshots/stats-1.png)
![Stats 2](/marketing/screenshots/stats-2.png)

## ❗ Prerequisites

* [Node.js](https://nodejs.org/) 20 or newer, with npm 10 or newer

The exact version this project is developed against is pinned in
[.nvmrc](.nvmrc). With [nvm](https://github.com/nvm-sh/nvm) or
[fnm](https://github.com/Schniz/fnm) installed, `nvm use` in the project root
switches to it.

## 🧰 Tech Stack

* **TypeScript** - Type-safe development
* **React** - Modern UI framework
* **Webpack** - Module bundling
* **Tailwind CSS** - Utility-first styling
* **Chrome Manifest V3** - Latest extension architecture

## ⚙️ Development Setup

```bash
npm ci
```

Installs exactly the versions recorded in `package-lock.json`. Use `npm install`
only when you intend to add or update a dependency.

## 🏗️ Build

```bash
npm run build
```

## 💿 Load Extension in the Browser

1. Build the extension: `npm run build`
2. Open the browser and go to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `dist` directory

## 🎯 How to Use
* Pin the extension

  <img src="./marketing/screenshots/pinning-extension.png" alt="Popup Window" width="250" style="max-width: 100%; height: auto">

* Either start using by clicking left mouse button on the extension icon

  <img src="./marketing/screenshots/popup-window.png" alt="Popup Window" width="250" style="max-width: 100%; height: auto;">

* Or right mouse button on the icon

  <img src="./marketing/screenshots/menu.png" alt="Extension Menu" width="450" style="max-width: 100%; height: auto;">

* Start a 25-minute focus session
* Take a 5-minute short break
* After 4 focus sessions, enjoy a longer 15-minute break

## 🧪 Testing

```bash
npm run test
```

## 💭 Suggestions & Feedback
If you have any suggestions or feedback, feel free to open an [issue](https://github.com/Ksenofanex/enhanced-marinara/issues/new).

## 🌟 Credits

Thanks to [Chris Schmich](https://github.com/schmich/) for the 
[original Marinara](https://github.com/schmich/marinara), and to
[vintageplayer](https://github.com/vintageplayer/) for the
[Manifest V3 port](https://github.com/vintageplayer/marinara).

The sound files come from Creative Commons and public domain sources, credited
file by file in [ATTRIBUTION](ATTRIBUTION.md).

## 📃 License

BSD 3-Clause License - see [LICENSE](LICENSE) file for details.

## 📌 Trademark Notice

Pomodoro® and The Pomodoro Technique® are trademarks of Francesco Cirillo. This extension is not affiliated with or endorsed by Francesco Cirillo.
