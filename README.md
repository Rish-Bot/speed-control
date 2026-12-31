# Speed Control

A Chrome extension that controls video speed, remembers it per site, and shows the time you save.

## Features

- Speeds from 0.1× to 16×, using a slider, presets or keys
- One shared speed, or a remembered speed for each site
- Picture in picture
- Time saved today, this week and by site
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

## How it works

1. `popup/` saves the speed you choose in Chrome's local storage.
2. `content/content.js` reads that speed on each page and handles the shortcut keys.
3. `content/hook.js` runs inside the page, finds its video and audio players, and applies the speed.
4. `background/` updates the icon badge, adds up the time saved and handles the picture in picture shortcut.
5. `shared/` holds code used by more than one part.

Some players keep resetting their own speed. After 5 tries in 3 seconds, the extension leaves them alone.

## Privacy

Settings and time saved stay in your browser. The extension makes no network requests. It asks for access to all sites so that it can find video players on any page.

## License

[MIT](LICENSE)
