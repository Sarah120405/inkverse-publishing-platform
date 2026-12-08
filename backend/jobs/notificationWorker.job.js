import { runOutboxCleanup } from "../events/outbox/outbox.cleanup.js";
import recoverStaleNotifications, {
  processNextNotification,
} from "../modules/Notification/notification.worker.js";
import { drainOutbox } from "../events/outbox/outbox.dispatcher.js";
const POLL_INTERVAL = 5000;

let isRunning = false;

const runWorker = async () => {
  if (isRunning) return;

  isRunning = true;

  try {
    const result = await processNextNotification();

    if (result.processed) {
      console.log("Notification worker:", result);
    }
  } catch (error) {
    console.error("Notification worker error:", error);
  } finally {
    isRunning = false;
  }
};

const RECOVERY_INTERVAL = 15000;

let isRecovering = false;

export const runRecovery = async () => {
  if (isRecovering) return;

  isRecovering = true;

  try {
    const result = await recoverStaleNotifications();

    if (result.totalStale > 0) {
      console.log("Notification recovery:", result);
    }
  } catch (error) {
    console.error("Notification recovery error:", error);
  } finally {
    isRecovering = false;
  }
};

let isDrainingOutbox = false;

const runOutboxWorker = async () => {
  if (isDrainingOutbox) return;

  isDrainingOutbox = true;

  try {
    await drainOutbox();
  } catch (error) {
    console.error("Outbox worker error:", error);
  } finally {
    isDrainingOutbox = false;
  }
};

const CLEANUP_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
const startNotificationWorker = () => {
  console.log("Notification worker started");

  setInterval(runWorker, POLL_INTERVAL);
  runWorker();

  setInterval(runRecovery, RECOVERY_INTERVAL);
  runRecovery();

  setInterval(runOutboxWorker, POLL_INTERVAL);
  runOutboxWorker();

  setInterval(runOutboxCleanup, CLEANUP_INTERVAL);
  runOutboxCleanup();
};

export default startNotificationWorker;
