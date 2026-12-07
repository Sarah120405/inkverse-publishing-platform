import eventEmitter from "../eventEmitter.js";
import { enqueuePushNotification } from "../../modules/Notification/notification.service.js";
eventEmitter.on("order.completed", (event) => {
  console.log("Order completed event received");
  console.log("Order ID: ", event.data.orderId);
});

/* eventEmitter.on("order.completed", async (event) => {
  try {
    console.log("Preparing purchase notification...");

    const result = await sendPushNotification(event.data.userId, {
      title: "Purchase Successful!",
      body: "Your book purchase has been completed successfully.",
      url: "http://localhost:5173/dashboard/reader",
    });

    console.log("Purchase notification result:", result);
  } catch (error) {
    console.error("Purchase notification failed:", error);
  }
}); */

eventEmitter.on("order.completed", async (event) => {
  try {
    console.log("Enqueuing purchase notification...");

    const result = await enqueuePushNotification({
      eventId: event.eventId,
      userId: event.data.userId,
      type: "order.receipt",
      payload: {
        title: "Purchase Successful!",
        body: "Your book purchase has been completed successfully.",
        url: "http://localhost:5173/dashboard/reader",
      },
    });

    console.log("Notification enqueue result:", result);
  } catch (error) {
    console.error("Notification enqueue failed:", error);
  }
});

/* ---------- consumers ----------
   A handler MUST throw when it fails. The outbox only retries what throws,
   so never wrap a handler body in a try/catch that swallows the error. */

export const handleOrderCompleted = async (event) => {
  const count = event.data.purchaseOrderIds.length;

  await enqueuePushNotification({
    eventId: event.eventId, // the outbox row id: stable across retries, so deliveryKey dedupes
    userId: event.data.userId,
    type: "order.receipt",
    payload: {
      title: "Purchase successful",
      body:
        count === 1
          ? "Your book is ready to read."
          : `Your ${count} books are ready to read.`,
      url: "http://localhost:5173/dashboard/reader", // relative; the service worker resolves it against its own origin
    },
  });
};
