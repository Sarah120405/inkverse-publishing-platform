import prisma from "../../config/db.config.js";
import webpush from "../../config/pushNotification.config.js";

const savePushSubscription = async (userId, subscription) => {
  const { endpoint, keys } = subscription;

  return await prisma.pushSubscription.upsert({
    where: {
      endpoint,
    },
    update: {
      userId,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
    create: {
      userId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
  });
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sendWithRetry = async (subscription, payload) => {
  try {
    await webpush.sendNotification(subscription, JSON.stringify(payload), {
      TTL: 60,
      urgency: "high",
    });

    return {
      success: true,
    };
  } catch (error) {
    throw error;
  }
};

const sendPushNotification = async (userId, payload) => {
  // Retrieves all possible subscription of a user eg: edge, chrome, firefox etc
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
  });
  // all settled ensure
  const results = await Promise.allSettled(
    subscriptions.map(async (item) => {
      const subscription = {
        endpoint: item.endpoint,
        keys: {
          p256dh: item.p256dh,
          auth: item.auth,
        },
      };

      try {
        // Send notification to each subscription
        /* await webpush.sendNotification(subscription, JSON.stringify(payload), {
          TTL: 60,
          urgency: "high",
        }); */

        await sendWithRetry(subscription, payload);
      } catch (error) {
        // 404 and 410 mean this subscription is no longer valid.
        if (error.statusCode === 404 || error.statusCode === 410) {
          await prisma.pushSubscription.delete({
            where: { id: item.id },
          });
        }

        throw error;
      }
    }),
  );

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(
        `Push notification failed for subscription ${index + 1}:`,
        result.reason,
      );
    }
  });

  return {
    total: subscriptions.length,
    successful: results.filter((result) => result.status === "fulfilled")
      .length,
    failed: results.filter((result) => result.status === "rejected").length,
  };
};

const enqueuePushNotification = async ({ eventId, userId, type, payload }) => {
  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId: userId },
    select: { id: true },
  });
  if (!subscriptions.length) {
    return {
      totalSubscriptions: 0,
      queued: 0,
    };
  }

  const deliveries = subscriptions.map((subscription) => ({
    deliveryKey: `${eventId}:${type}:${userId}:push:${subscription.id}`,
    eventId,
    type,
    channel: "push",
    userId,
    subscriptionId: subscription.id,
    payload,
    maxAttempts: 3,
  }));

  const result = await prisma.notificationDelivery.createMany({
    data: deliveries,
    skipDuplicates: true,
  });

  return {
    totalSubscriptions: subscriptions.length,
    queued: result.count,
  };
};

export {
  savePushSubscription,
  sendPushNotification,
  enqueuePushNotification,
  sendWithRetry,
};
