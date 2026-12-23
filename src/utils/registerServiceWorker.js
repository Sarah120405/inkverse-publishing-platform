const registerServiceWorkers = async () => {
  if (!("serviceWorker" in navigator)) {
    console.log("Service Workers are not supported");
    return;
  }

  try {
    const registration = await navigator.serviceWorker.register(
      new URL("../service-worker.js", import.meta.url),
      { type: "module", scope: "/" },
    );
    console.log("Service Worker registered:", registration);
  } catch (error) {
    console.error("Service Worker registration failed:", error);
  }
};

const registerBackgroundSync = async () => {
  try {
    if (!("serviceWorker" in navigator)) return;

    const registeration = await navigator.serviceWorker.ready;

    if ("sync" in registeration) {
      await registeration.sync.register("sync-reading-progress");

      console.log("Background Sync registered successfully");
    } else {
      console.log("Background Sync is not supported");
    }
  } catch (error) {
    console.error("Background Sync registration failed:", error);
  }
};

export { registerServiceWorkers, registerBackgroundSync };
