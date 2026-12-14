import { ESPLoader, Transport } from "./esptool.js";
import { CONFIG } from "./config.js";

const $ = (id) => document.getElementById(id);
const els = {
  list: $("firmwareList"),
  install: $("installBtn"),
  progressWrap: $("progressWrap"),
  status: $("status"),
  bar: $("bar"),
  pct: $("pct"),
  result: $("result"),
  log: $("log"),
  unsupported: $("unsupported"),
};

let firmwares = [];
let selected = null;
let busy = false;

// ---------- Branding ----------
document.title = `${CONFIG.title} · ${CONFIG.brand}`;
$("pageTitle").textContent = CONFIG.title;
$("brand").textContent = CONFIG.brand;
$("brand").href = CONFIG.homeUrl;
$("helpLink").href = CONFIG.supportUrl;
$("footerBrand").textContent = CONFIG.brand;

// ---------- Logging ----------
function log(line) {
  els.log.textContent += line + "\n";
  els.log.scrollTop = els.log.scrollHeight;
}
const terminal = {
  clean() {},
  writeLine(data) {
    log(data);
  },
  write(data) {
    els.log.textContent += data;
  },
};
$("copyLog").onclick = () => navigator.clipboard?.writeText(els.log.textContent);

// ---------- UI helpers ----------
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.round(n / 1024) + " KB");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function setProgress(fraction, text) {
  const p = Math.max(0, Math.min(100, Math.round(fraction * 100)));
  els.bar.style.width = p + "%";
  els.pct.textContent = p + "%";
  if (text) els.status.textContent = text;
}

function showResult(kind, html) {
  els.result.hidden = false;
  els.result.className = "notice " + kind;
  els.result.innerHTML = html;
}

function setBusy(on) {
  busy = on;
  els.list.querySelectorAll(".fw").forEach((b) => b.classList.toggle("disabled", on));
  updateInstallButton();
}

function updateInstallButton() {
  if (!navigator.serial) {
    els.install.disabled = true;
    els.install.textContent = "Browser not supported";
  } else if (busy) {
    els.install.disabled = true;
    els.install.textContent = "Installing…";
  } else if (!selected) {
    els.install.disabled = true;
    els.install.textContent = "Select a version above";
  } else {
    els.install.disabled = false;
    els.install.textContent = `Install ${selected.title}`;
  }
}

function select(fw) {
  selected = fw;
  els.list.querySelectorAll(".fw").forEach((b) => {
    const on = b.dataset.id === fw.id;
    b.classList.toggle("selected", on);
    b.setAttribute("aria-checked", on ? "true" : "false");
  });
  els.result.hidden = true;
  updateInstallButton();
}

function renderList() {
  if (!firmwares.length) {
    els.list.innerHTML = `<p class="muted">No firmware is available yet. Please check back soon.</p>`;
    return;
  }
  els.list.innerHTML = "";
  for (const fw of firmwares) {
    const b = document.createElement("div");
    b.className = "fw";
    b.setAttribute("role", "radio");
    b.tabIndex = 0;
    b.dataset.id = fw.id;
    b.innerHTML = `
      <span class="radio"></span>
      <span class="fw-body">
        <span class="fw-title">${esc(fw.title)}${fw.recommended ? ' <span class="badge">Recommended</span>' : ""}</span>
        ${fw.description ? `<span class="fw-desc">${esc(fw.description)}</span>` : ""}
        <span class="fw-meta">${esc(fw.date)} · ${fmtSize(fw.totalSize)}</span>
        ${fw.notes ? `<details class="notes"><summary>What's new</summary><pre>${esc(fw.notes)}</pre></details>` : ""}
      </span>`;
    b.onclick = (e) => {
      if (!busy && !e.target.closest("summary")) select(fw);
    };
    b.onkeydown = (e) => {
      if ((e.key === "Enter" || e.key === " ") && !busy) {
        e.preventDefault();
        select(fw);
      }
    };
    els.list.appendChild(b);
  }
  const wanted = new URLSearchParams(location.search).get("version");
  select(firmwares.find((f) => f.id === wanted) || firmwares.find((f) => f.recommended) || firmwares[0]);
}

// ---------- Load firmware list ----------
async function loadFirmwares() {
  try {
    const res = await fetch("builds/index.json", { cache: "no-store" });
    if (!res.ok) throw new Error(res.status + " " + res.statusText);
    const data = await res.json();
    firmwares = data.firmwares || [];
    renderList();
  } catch (e) {
    log("Could not load builds/index.json: " + e.message);
    els.list.innerHTML = `<p class="muted">Couldn't load the firmware list. Refresh the page to try again.</p>`;
  }
}

// ---------- Flashing ----------
async function sha256Hex(bytes) {
  if (!crypto.subtle) return null;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function downloadFiles(fw) {
  const out = [];
  for (const f of fw.files) {
    log(`Downloading ${f.path} (${fmtSize(f.size)})`);
    const res = await fetch("builds/" + f.path.split("/").map(encodeURIComponent).join("/"), { cache: "no-store" });
    if (!res.ok) throw new Error(`Couldn't download ${f.name} (${res.status})`);
    const data = new Uint8Array(await res.arrayBuffer());
    const hash = await sha256Hex(data);
    if (f.sha256 && hash && hash !== f.sha256) throw new Error(`${f.name} was corrupted while downloading. Please try again.`);
    out.push({ data, address: f.offset, name: f.name });
  }
  if (fw.resetOtaData) {
    // Blank otadata makes the bootloader start the app we just wrote at ota_0.
    out.push({ data: new Uint8Array(0x2000).fill(0xff), address: 0xf000, name: "ota data reset" });
  }
  return out;
}

function friendlyError(e) {
  const msg = (e && (e.message || String(e))) || "Unknown error";
  if (/Failed to open|already open|Access denied|NetworkError/i.test(msg))
    return "Couldn't open the USB port. Close VESC Tool (or any other app using the BMS), unplug and replug the cable, then try again.";
  if (/Failed to connect|Timeout|timed out|Invalid head|No serial data/i.test(msg))
    return "The BMS didn't respond. Unplug it, plug it back in and try again. If your board has a BOOT button, hold it while plugging in.";
  if (/device has been lost|disconnected|The device has been lost/i.test(msg))
    return "The USB connection was lost during the update. Plug the BMS back in and run the install again. It's safe to retry.";
  return msg;
}

async function install() {
  if (!selected || busy) return;
  const fw = selected;
  els.result.hidden = true;
  els.log.textContent = "";

  let port;
  try {
    port = await navigator.serial.requestPort(CONFIG.usbFilters.length ? { filters: CONFIG.usbFilters } : {});
  } catch (e) {
    if (e.name === "NotFoundError") return; // user closed the picker
    showResult("error", esc(friendlyError(e)));
    return;
  }

  setBusy(true);
  els.progressWrap.hidden = false;
  setProgress(0, "Downloading firmware…");
  window.addEventListener("beforeunload", warnLeave);

  let transport;
  try {
    const files = await downloadFiles(fw);
    const totalBytes = files.reduce((n, f) => n + f.data.length, 0);

    setProgress(0.03, "Connecting to the BMS…");
    transport = new Transport(port, true);
    const loader = new ESPLoader({
      transport,
      baudrate: CONFIG.baudrate,
      romBaudrate: 115200,
      terminal,
      debugLogging: false,
    });
    const chipDesc = await loader.main();
    log("Detected: " + chipDesc);

    const chipName = loader.chip?.CHIP_NAME || chipDesc;
    if (CONFIG.expectedChip && chipName !== CONFIG.expectedChip) {
      throw new Error(
        `This firmware is for ${CONFIG.expectedChip}, but the connected device is ${chipName}. Nothing was changed. Make sure you plugged in the right device.`,
      );
    }

    setProgress(0.06, "Installing firmware… don't unplug the cable");
    const sizes = files.map((f) => f.data.length);
    await loader.writeFlash({
      fileArray: files.map(({ data, address }) => ({ data, address })),
      flashMode: "keep",
      flashFreq: "keep",
      flashSize: "keep",
      eraseAll: false,
      compress: true,
      reportProgress: (i, written, total) => {
        const before = sizes.slice(0, i).reduce((a, b) => a + b, 0);
        const done = before + (written / total) * sizes[i];
        setProgress(0.06 + 0.9 * (done / totalBytes), "Installing firmware… don't unplug the cable");
      },
    });

    setProgress(0.98, "Restarting the BMS…");
    await loader.after("hard_reset");
    setProgress(1, "Update complete");
    showResult(
      "success",
      `<strong>Update complete!</strong> ${esc(fw.title)} is installed and the BMS has restarted. You can unplug the cable now.`,
    );
  } catch (e) {
    console.error(e);
    log("ERROR: " + (e && e.message ? e.message : e));
    els.status.textContent = "Update failed";
    showResult("error", `<strong>Update didn't finish.</strong> ${esc(friendlyError(e))}`);
  } finally {
    try {
      if (transport) await transport.disconnect();
    } catch (_) {
      /* already closed */
    }
    window.removeEventListener("beforeunload", warnLeave);
    setBusy(false);
  }
}

function warnLeave(e) {
  e.preventDefault();
  e.returnValue = "";
}

// ---------- Start ----------
if (!("serial" in navigator)) {
  els.unsupported.hidden = false;
}
els.install.onclick = install;
updateInstallButton();
loadFirmwares();
