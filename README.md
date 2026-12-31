# Speed Control

A Chrome extension that controls video speed, remembers it per site, and shows the time you save.

<p>
  <img src="docs/screenshots/home.png" width="200" alt="Popup with a speed dial at 1.5×, a slider and eight presets">
  <img src="docs/screenshots/time-saved.png" width="200" alt="Time saved today, this week, all time, per day and by site">
  <img src="docs/screenshots/settings.png" width="200" alt="Settings for shortcut keys, presets and remembered sites">
  <img src="docs/screenshots/light.png" width="200" alt="Popup in the light theme">
</p>

## Features

- Speeds from 0.1× to 16×, using a slider, keys or your own presets
- One shared speed, or a remembered speed for each site, with a list to edit them
- Shortcut keys you can change, or turn off for a site
- Picture in picture
- Time saved today, this week, all time and by site, with a button to clear it
- Light and dark themes

## Install

1. Download or clone this repo.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the `extension` folder.
4. Refresh any video tabs that were already open.

Needs Chrome 119 or later.

## Shortcuts

| Key | Action |
|---|---|
| `S` / `D` | Slower / faster |
| `R` | Reset to 1× |
| `Alt+P` (`Option+P` on Mac) | Picture in picture |
| `T` / `P` | Theme / picture in picture, with the popup open |

If a site needs `S`, `D` or `R` itself, such as a browser game, open **Settings** (⚙) in the popup to change the keys or turn them off there.

## How it works

1. `popup/` saves the speed you choose in Chrome's local storage.
2. `content/content.js` reads that speed on each page and handles the shortcut keys.
3. `content/hook.js` runs inside the page, finds its video and audio players, and applies the speed.
4. `background/` updates the icon badge, adds up the time saved and handles the picture in picture shortcut.
5. `shared/` holds code used by more than one part.

Some players keep resetting their own speed. After 5 tries in 3 seconds, the extension leaves them alone.

Time saved leaves out live streams, clips under 30 seconds, and silent videos that loop or start by themselves.

## Tests

```bash
node tests/run.mjs
```

Needs Node.js 22 and Chrome, and nothing to install. The tests use a temporary Chrome profile and also run on GitHub for each push to `main` and each pull request. To retake the screenshots, run `node tests/screenshots.mjs`.

## Privacy

Settings and time saved stay in your browser. Time saved includes the names of sites you watched, and you can clear it at any time. The extension makes no network requests. It asks for access to all sites so that it can find video players on any page.

## License

[MIT](LICENSE)
