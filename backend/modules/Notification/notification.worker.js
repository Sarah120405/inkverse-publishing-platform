import prisma from "../../config/db.config.js";
import { sendWithRetry } from "./notification.service.js";

const isRetryableError = (error) => {
  const retryableStatuses = [408, 429, 500, 502, 503, 504];

  // Network errors without an HTTP response status
  if (!error.statusCode) {
    return true;
  }

  return retryableStatuses.includes(error.statusCode);
};

const calculateNextAttempt = (attempts) => {
  const baseDelay = Math.min(1000 * 2 ** (attempts - 1), 30000);

  const jitter = Math.random() * baseDelay;

  return new Date(Date.now() + jitter);
};

const LOCK_TIMEOUT = 60 * 1000; // 60 seconds

export const recoverStaleNotifications = async () => {
  const staleTime = new Date(Date.now() - LOCK_TIMEOUT);

  // Find notifications whose locks have expired.
  const staleDeliveries = await prisma.notificationDelivery.findMany({
    where: {
      status: "Sending",
      lockedAt: {
        not: null,
        lt: staleTime,
      },
      channel: "push",
    },
  });

  let recovered = 0;
  let movedToDead = 0;

  for (const delivery of staleDeliveries) {
    const hasAttemptsRemaining = delivery.attempts < delivery.maxAttempts;

    const result = await prisma.notificationDelivery.updateMany({
      where: {
        id: delivery.id,
        status: "Sending",
        lockedAt: {
          not: null,
          lt: staleTime,
        },
      },
      data: {
        status: hasAttemptsRemaining ? "Pending" : "Dead",
        lockedAt: null,
        ...(hasAttemptsRemaining && {
          nextAttemptAt: new Date(),
        }),
        lastError: "Worker lock expired. Notification recovered.",
      },
    });

    if (result.count === 1) {
      if (hasAttemptsRemaining) {
        recovered++;
      } else {
        movedToDead++;
      }
    }
  }

  return {
    totalStale: staleDeliveries.length,
    recovered,
    movedToDead,
  };
};

export default recoverStaleNotifications;

export const processNextNotification = async () => {
  // 1. Find the next eligible pending notification.
  const delivery = await prisma.notificationDelivery.findFirst({
    where: {
      status: "Pending",
      channel: "push",
      nextAttemptAt: {
        lte: new Date(),
      },
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  if (!delivery) {
    return { processed: false };
  }

  // 2. Atomically claim the notification.
  const claimed = await prisma.notificationDelivery.updateMany({
    where: {
      id: delivery.id,
      status: "Pending",
    },
    data: {
      status: "Sending",
      lockedAt: new Date(),
    },
  });

  // Another worker may have claimed it already.
  if (claimed.count !== 1) {
    return { processed: false };
  }

  const currentAttempt = delivery.attempts + 1;
  try {
    // 3. Retrieve the subscription.
    if (!delivery.subscriptionId) {
      throw new Error("Push subscription ID is missing");
    }

    const subscriptionRecord = await prisma.pushSubscription.findUnique({
      where: {
        id: delivery.subscriptionId,
      },
    });

    if (!subscriptionRecord) {
      throw new Error("Push subscription not found");
    }

    // 4. Send using the existing retry mechanism.
    const result = await sendWithRetry(
      {
        endpoint: subscriptionRecord.endpoint,
        keys: {
          p256dh: subscriptionRecord.p256dh,
          auth: subscriptionRecord.auth,
        },
      },
      delivery.payload,
    );

    // 5. Mark notification as sent.
    await prisma.notificationDelivery.update({
      where: {
        id: delivery.id,
      },
      data: {
        status: "Sent",
        attempts: currentAttempt,
        sentAt: new Date(),
        lockedAt: null,
        lastError: null,
      },
    });

    return {
      processed: true,
      status: "Sent",
    };
  } catch (error) {
    const isExpiredSubscription = [404, 410].includes(error.statusCode);

    const retryable = isRetryableError(error);

    const hasAttemptsRemaining = currentAttempt < delivery.maxAttempts;

    // 6. Remove expired subscriptions.
    if (isExpiredSubscription) {
      await prisma.pushSubscription.deleteMany({
        where: {
          id: delivery.subscriptionId,
        },
      });
    }

    const shouldRetry =
      retryable && !isExpiredSubscription && hasAttemptsRemaining;

    // 7. Move exhausted/failed deliveries to DLQ.
    await prisma.notificationDelivery.update({
      where: {
        id: delivery.id,
      },
      data: {
        status: shouldRetry ? "Pending" : "Dead",
        attempts: currentAttempt,
        nextAttemptAt: shouldRetry
          ? calculateNextAttempt(currentAttempt)
          : delivery.nextAttemptAt,
        lastError: error.message,
        lockedAt: null,
      },
    });

    return {
      processed: true,
      status: shouldRetry ? "Pending" : "Dead",
      error: error.message,
    };
  }
};
