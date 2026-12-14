# VESC Express / ESP32-C3 Web Flasher

A one-click firmware updater for ESP32-C3 based BMS boards (VESC Express). Customers open the page in
Chrome or Edge, pick a firmware version, plug in USB and click **Install**. No software to install.

Live page (after the first deploy): **https://bazing89.github.io/VESCExpressflasher/**

## Publishing a new firmware version

1. Add the firmware to the [`builds/`](builds/) folder, e.g. `builds/v6.05/vesc_express.bin`
   (see [`builds/README.md`](builds/README.md) for the optional files and `info.json`).
2. Commit and push to `main` (the GitHub website's **Add file → Upload files** works fine).
3. The **Deploy flasher to GitHub Pages** action rebuilds the page in about a minute.
   The new version appears on the page automatically.

Link straight to a version with `?version=<folder name>`, e.g. `.../VESCExpressflasher/?version=v6.05`.

## Adding it to your website

Link a button on your store to the page URL above (simplest and most reliable).

To embed it inside a page instead, use an iframe with USB permission:

```html
<iframe src="https://bazing89.github.io/VESCExpressflasher/" allow="serial" style="width:100%;height:1400px;border:0"></iframe>
```

## Customising

Brand name, help link, chip check and USB filters live in [`site/config.js`](site/config.js).
Page text is in [`site/index.html`](site/index.html), colours in [`site/style.css`](site/style.css).

## Project layout

| Path | What it is |
|------|-----------|
| `builds/` | Your firmware files (the only folder you normally touch) |
| `site/` | The customer page (HTML/CSS/JS) |
| `scripts/build-manifest.mjs` | Scans `builds/` and writes `builds/index.json` |
| `scripts/build-site.mjs` | Assembles the page into `dist/` |
| `src/` | The esptool-js flashing library (from Espressif) |

## Local preview

```bash
npm install
npm run site
npx serve dist        # open the printed localhost URL in Chrome
```

## Requirements for customers

Google Chrome or Microsoft Edge on Windows, macOS, Linux or ChromeOS (Web Serial API).
Safari, Firefox and iOS are not supported.

## License

Built on [esptool-js](https://github.com/espressif/esptool-js) by Espressif, Apache-2.0 (see `LICENSE`).
