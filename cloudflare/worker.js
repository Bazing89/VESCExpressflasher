// Cloudflare Worker: serves the firmware flasher at nexusbatterysolutions.com/firmware/
// It proxies the GitHub Pages build of this repo, so pushing new firmware to builds/
// updates the page on your domain automatically. Every other URL goes to Shopify untouched.
//
// Deployed as Worker "nexus-firmware-updater" with routes:
//   nexusbatterysolutions.com/firmware*
//   www.nexusbatterysolutions.com/firmware*

const PREFIX = "/firmware";
const UPSTREAM = "https://bazing89.github.io/VESCExpressflasher";

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // Not ours (e.g. /firmware-something on Shopify): pass straight through.
    if (url.pathname !== PREFIX && !url.pathname.startsWith(PREFIX + "/")) {
      return fetch(request);
    }
    // Relative links in the page need the trailing slash.
    if (url.pathname === PREFIX) {
      return Response.redirect(url.origin + PREFIX + "/" + url.search, 301);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }

    let path = url.pathname.slice(PREFIX.length); // starts with "/"
    if (path.endsWith("/")) path += "index.html";

    const upstream = await fetch(UPSTREAM + path, {
      method: request.method,
      cf: { cacheTtl: path.endsWith("index.json") ? 0 : 120, cacheEverything: true },
    });

    const headers = new Headers(upstream.headers);
    for (const h of ["x-github-request-id", "x-served-by", "x-fastly-request-id", "via", "x-proxy-cache", "x-cache", "x-cache-hits", "x-timer", "access-control-allow-origin", "set-cookie"]) {
      headers.delete(h);
    }
    // Firmware list must always be fresh; everything else can be cached briefly.
    headers.set("cache-control", path.endsWith("index.json") ? "no-store" : "public, max-age=120");
    headers.set("permissions-policy", "serial=(self), usb=(self)");
    headers.set("x-content-type-options", "nosniff");

    if (upstream.status === 404 && path.endsWith("index.html")) {
      return new Response(
        `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Firmware Updater</title><body style="font:16px system-ui;max-width:560px;margin:80px auto;padding:0 20px"><h1>Firmware Updater</h1><p>The updater is being set up. Please check back shortly.</p><p><a href="/">Back to the store</a></p>`,
        { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
      );
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
