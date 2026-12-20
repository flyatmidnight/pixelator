let pendingFile = null;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "STORE_FILE") {
    pendingFile = data.file ?? null;
    if (event.ports?.[0]) {
      event.ports[0].postMessage({ ok: true });
    }
    return;
  }

  if (data.type === "TAKE_FILE") {
    const file = pendingFile;
    pendingFile = null;
    if (event.ports?.[0]) {
      event.ports[0].postMessage({ file });
    }
    return;
  }

  if (data.type === "CLEAR_FILE") {
    pendingFile = null;
  }
});
