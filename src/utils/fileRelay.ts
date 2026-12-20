const SW_URL = "/file-relay-sw.js";

export function registerFileRelay(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }
  navigator.serviceWorker.register(SW_URL, { scope: "/" }).catch(() => {});
}

async function getActiveRelayWorker(): Promise<ServiceWorker | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  const registration = await navigator.serviceWorker.ready;
  return registration.active ?? navigator.serviceWorker.controller ?? null;
}

export async function sendVideoToRelay(file: File): Promise<boolean> {
  const worker = await getActiveRelayWorker();
  if (!worker) return false;

  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve(true);
    worker.postMessage({ type: "STORE_FILE", file }, [channel.port2]);
  });
}

export async function takeVideoFromRelay(): Promise<File | null> {
  const worker = await getActiveRelayWorker();
  if (!worker) return null;

  return new Promise<File | null>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => {
      resolve((event.data?.file as File | null | undefined) ?? null);
    };
    worker.postMessage({ type: "TAKE_FILE" }, [channel.port2]);
  });
}
