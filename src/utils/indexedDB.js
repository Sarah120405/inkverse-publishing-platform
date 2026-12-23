const DB_NAME = "InkverseDB";
const DB_VERSION = 4;
const STORE_NAME = "readingProgress";

const makeKey = (userId, bookId) => `${userId}:${bookId}`;

export const openDB = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      const oldVersion = event.oldVersion;

      if (oldVersion < 2) {
        if (db.objectStoreNames.contains(STORE_NAME)) {
          db.deleteObjectStore(STORE_NAME);
        }

        db.createObjectStore(STORE_NAME, {
          keyPath: "key",
        });
      }

      // Create the synchronization queue.
      if (!db.objectStoreNames.contains("syncQueue")) {
        db.createObjectStore("syncQueue", {
          keyPath: "id",
        });
      }

      if (!db.objectStoreNames.contains("auth")) {
        db.createObjectStore("auth", { keyPath: "id" });
      }
    };

    req.onsuccess = (event) => {
      const db = event.target.result;
      // Let a newer version in another tab upgrade the database
      db.onversionchange = () => db.close();
      resolve(db);
    };

    req.onerror = (event) => reject(event.target.error);

    // Another open tab still holds the old version
    req.onblocked = () =>
      reject(new Error("IndexedDB upgrade is blocked by another open tab"));
  });

// Opens a transaction, runs one request, and resolves when it has committed.
const withStore = async (storeName, mode, action) => {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    try {
      const transaction = db.transaction(storeName, mode);
      const request = action(transaction.objectStore(storeName));

      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    } catch (error) {
      db.close();
      reject(error);
    }
  });
};

export const getReadingProgress = async (userId, bookId) =>
  (await withStore(STORE_NAME, "readonly", (store) =>
    store.get(makeKey(userId, bookId)),
  )) || null;

export const savedReadingProgress = async (userId, progressData) => {
  await withStore(STORE_NAME, "readwrite", (store) =>
    store.put({
      ...progressData,
      key: makeKey(userId, progressData.bookId),
      userId,
      updatedAt: new Date().toISOString(),
    }),
  );
  return true;
};

export const deleteReadingProgress = async (userId, bookId) => {
  await withStore(STORE_NAME, "readwrite", (store) =>
    store.delete(makeKey(userId, bookId)),
  );
  return true;
};

const SYNC_QUEUE_STORE = "syncQueue";

export const queueReadingProgressSync = async (
  userId,
  bookId,
  progressData,
) => {
  const id = `${userId}:${bookId}`;
  await withStore(SYNC_QUEUE_STORE, "readwrite", (store) =>
    store.put({
      id,
      type: "READING_PROGRESS",
      userId,
      bookId,
      data: progressData,
      updatedAt: new Date().toISOString(),
    }),
  );

  return true;
};

export const getPendingSyncQueue = async () =>
  (await withStore(SYNC_QUEUE_STORE, "readonly", (store) => store.getAll())) ||
  [];

export const deleteSyncQueueItem = async (id) => {
  await withStore(SYNC_QUEUE_STORE, "readwrite", (store) => store.delete(id));

  return true;
};

const AUTH_STORE = "auth";

export const saveAuthToken = async (token, userId) => {
  await withStore(AUTH_STORE, "readwrite", (store) =>
    store.put({
      id: "current",
      token,
      userId,
      updatedAt: new Date().toISOString(),
    }),
  );

  return true;
};

export const getAuthToken = async () => {
  const record = await withStore(AUTH_STORE, "readonly", (store) =>
    store.get("current"),
  );

  return record?.token || null;
};

export const getAuthRecord = async () =>
  (await withStore(AUTH_STORE, "readonly", (store) => store.get("current"))) ||
  null;

export const deleteAuthToken = async () => {
  await withStore(AUTH_STORE, "readwrite", (store) => store.delete("current"));

  return true;
};
