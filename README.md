# VESC Express / ESP32-C3 Web Flasher

A one-click firmware updater for ESP32-C3 based BMS boards (VESC Express). Customers open the page in
Chrome or Edge, pick a firmware version, plug in USB and click **Install**. No software to install.

Customer page: **https://nexusbatterysolutions.com/firmware/**
(served by the Cloudflare Worker in [`cloudflare/worker.js`](cloudflare/worker.js), which proxies the
GitHub Pages build at https://bazing89.github.io/VESCExpressflasher/).

## Publishing a new firmware version

1. Add the firmware to the [`builds/`](builds/) folder, e.g. `builds/v6.05/vesc_express.bin`
   (see [`builds/README.md`](builds/README.md) for the optional files and `info.json`).
2. Commit and push to `main` (the GitHub website's **Add file → Upload files** works fine).
3. The **Deploy flasher to GitHub Pages** action rebuilds the page in about a minute.
   The new version appears on the page automatically.


## How it's hosted on nexusbatterysolutions.com

The domain is on Cloudflare (proxied), so a Worker named `nexus-firmware-updater` handles only
`nexusbatterysolutions.com/firmware*` and `www.nexusbatterysolutions.com/firmware*`. Everything else still
goes to Shopify. The Worker fetches the page from GitHub Pages, so there's nothing to redeploy on
Cloudflare when you add firmware: push to `main` and the domain updates within a couple of minutes.

If you edit `cloudflare/worker.js`, redeploy it from the Cloudflare dashboard (Workers & Pages →
nexus-firmware-updater → Edit code) or with `npx wrangler deploy cloudflare/worker.js --name nexus-firmware-updater`.

Link to it from your Shopify menu or product pages with `/firmware/`, or straight to one version with
`/firmware/?version=v6.05`.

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
