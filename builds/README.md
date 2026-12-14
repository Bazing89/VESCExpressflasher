# Firmware builds

Every firmware you put in this folder shows up on the flasher page as a version
customers can click to install. Push to `main`, wait about a minute for the
"Deploy flasher to GitHub Pages" action to finish, and the new version is live.

## Adding a version (recommended way)

Make one folder per version and copy the files from your ESP-IDF `build/` folder:

```
builds/
  v6.05/
    vesc_express.bin          <- required (the app)
    bootloader.bin            <- optional (build/bootloader/bootloader.bin)
    partition-table.bin       <- optional (build/partition_table/partition-table.bin)
    ota_data_initial.bin      <- optional (build/ota_data_initial.bin)
    flasher_args.json         <- optional but recommended (build/flasher_args.json)
    info.json                 <- optional, see below
    notes.md                  <- optional release notes shown to customers
```

Including `flasher_args.json` makes the flasher use the exact flash addresses
from your build, so nothing is guessed. Without it these defaults are used
(they match the stock VESC Express `partition_ota_*.csv` layout):

| File                   | Address   |
|------------------------|-----------|
| bootloader.bin         | 0x0       |
| partition-table.bin    | 0x8000    |
| ota_data_initial.bin   | 0xf000    |
| any other `.bin` (app) | 0x20000   |
| name contains `merged` / `full` / `factory` | 0x0 (whole image) |

If you ship only the app `.bin`, the flasher also resets the OTA data
(0xf000) so the board boots the new firmware even if it was previously updated
over the air. Customer settings (NVS, Lisp and QML scripts) are **not** erased.

> Note: a `merged` image made with `esptool merge_bin` fills the gaps between
> partitions with blank data, which wipes the NVS settings area. Prefer the
> separate files above if customers should keep their settings.

## Adding a version (quickest way)

Drop a single file straight into `builds/`, e.g. `builds/vesc_express_v6.05.bin`.
It is flashed as the app at 0x20000.

## info.json (optional)

```json
{
  "title": "Nexus BMS v6.05",
  "description": "Stable release. Recommended for all Pint packs.",
  "date": "2026-12-14",
  "recommended": true,
  "hidden": false
}
```

- `recommended: true` puts a "Recommended" badge on the card and pre-selects it.
  If no version is marked, the newest one is recommended.
- `hidden: true` keeps the files in the repo but removes the version from the page.
- `offsets` lets you pin an address for any file: `{ "offsets": { "my_app.bin": "0x20000" } }`.

## Removing a version

Delete its folder (or set `"hidden": true` in its `info.json`) and push.

## Preview locally

```
npm install
npm run site       # builds the page into dist/
npx serve dist     # open the printed http://localhost address in Chrome
```

`index.json` in this folder is generated automatically; don't edit it by hand.
