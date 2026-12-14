// Edit these to rebrand the flasher page. Nothing else needs to change.
export const CONFIG = {
  brand: "Nexus Battery Solutions",
  title: "BMS Firmware Updater",
  // Chip the firmware is built for. Flashing stops if a different chip is plugged in.
  expectedChip: "ESP32-C3",
  // Where the "Need help?" link points.
  supportUrl: "https://nexusbatterysolutions.com/pages/contact",
  // Link back to your store.
  homeUrl: "https://nexusbatterysolutions.com",
  // 460800 works with native USB and the common USB-serial chips.
  baudrate: 460800,
  // USB devices shown in the browser's port picker. Empty array = show every port.
  usbFilters: [
    { usbVendorId: 0x303a }, // Espressif native USB (ESP32-C3 USB-Serial/JTAG)
    { usbVendorId: 0x10c4 }, // Silicon Labs CP210x
    { usbVendorId: 0x1a86 }, // WCH CH340/CH9102
    { usbVendorId: 0x0403 }, // FTDI
  ],
};
