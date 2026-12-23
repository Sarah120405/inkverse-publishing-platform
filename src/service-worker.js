const CACHE_NAME = "inkverse-v1";
import {
  getPendingSyncQueue,
  deleteSyncQueueItem,
  getAuthToken,
  getAuthRecord,
} from "./utils/indexedDB.js";

self.addEventListener("install", (event) => {
  console.log("Service worker installed");

  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      await cache.add("/offline.html");
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  console.log("Service Worker activated");

  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  const data = event.data?.json() || {};

  const notificationPromise = self.registration.showNotification(
    data.title || "Inkverse",
    {
      body: data.body || "You have a new notification.",
      icon: data.icon || "/favicon.ico",
      data: {
        url: data.url || "/",
      },
    },
  );

  event.waitUntil(notificationPromise);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const notificationUrl = new URL(
    event.notification.data?.url || "/",
    self.location.origin,
  );

  if (notificationUrl.origin !== self.location.origin) return;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (new URL(client.url).origin !== self.location.origin) {
          continue;
        }

        try {
          await client.focus();

          if (client.url !== notificationUrl.href) {
            await client.navigate(notificationUrl.href);
          }

          return;
        } catch (error) {
          // A window can become inactive after matchAll() returns it.
          console.log("Notification Error: ", error);
        }
      }

      await self.clients.openWindow(notificationUrl.href);
    })().catch((error) => {
      console.error("Notification click navigation failed:", error);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;

  event.respondWith(
    (async () => {
      try {
        return await fetch(event.request);
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);

        return await cache.match("/offline.html");
      }
    })(),
  );
});

const syncReadingProgress = async () => {
  try {
    // Get the current authenticated user
    console.log("1. Background sync function started");

    const authRecord = await getAuthRecord();

    console.log("2. Auth record found: ", !!authRecord);

    if (!authRecord?.token || !authRecord?.userId) {
      console.log("No authenticated user found. Sync cancelled.");
      return;
    }

    // Get pending reading progress records
    const pendingItems = await getPendingSyncQueue();

    console.log("3. Pending queue items: ", pendingItems.length);

    const userItems = pendingItems.filter(
      (item) =>
        item.type === "READING_PROGRESS" && item.userId === authRecord.userId,
    );

    for (const item of userItems) {
      try {
        console.log("4. Sending request for book: ", item.bookId);

        const response = await fetch(
          `http://localhost:3000/api/book/reading-progress/${item.bookId}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${authRecord.token}`,
            },
            body: JSON.stringify(item.data),
          },
        );

        console.log("5. API response: ", response.status);

        if (response.ok) {
          await deleteSyncQueueItem(item.id);
          console.log(`Reading progress synced: ${item.bookId}`);
          continue;
        }

        // Stop if the failure may be temporary
        if (
          response.status >= 500 ||
          response.status === 408 ||
          response.status === 429
        ) {
          throw new Error(`Temporary sync failure: HTTP ${response.status}`);
        }

        console.error(`Reading progress sync failed: ${response.status}`);
      } catch (error) {
        console.error("Network error while syncing:", error);
        throw error;
      }
    }
  } catch (error) {
    console.error("Background Sync failed:", error);
    throw error;
  }
};

self.addEventListener("sync", (event) => {
  console.log("Background Sync event received:", event.tag);

  if (event.tag === "sync-reading-progress") {
    console.log("Starting reading progress sync");

    event.waitUntil(syncReadingProgress());
  }
});
