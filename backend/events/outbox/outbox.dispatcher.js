// events/outbox/outbox.dispatcher.js
// Adjust the import paths to match your folders.
import prisma from "../../config/db.config.js";
import { handleOrderCompleted } from "../consumer/order.consumer.js";

// event name -> handlers. Adding a consumer means adding a line here.
const handlers = {
  "order.completed": [handleOrderCompleted],
};

/* ---------- dispatching ---------- */

const LOCK_TIMEOUT_MS = 60_000;
const BACKOFF_MS = [5_000, 60_000, 5 * 60_000, 30 * 60_000];

export const dispatchOutboxEvent = async (id) => {
  // Only one dispatcher can win this claim. attempts counts from the claim,
  // so an event that keeps crashing the process still ends up FAILED.
  const claimed = await prisma.outboxEvent.updateMany({
    where: { id, status: "PENDING", nextAttemptAt: { lte: new Date() } },
    data: {
      status: "PROCESSING",
      lockedAt: new Date(),
      attempts: { increment: 1 },
    },
  });
  if (claimed.count !== 1) return { dispatched: false };

  const row = await prisma.outboxEvent.findUnique({ where: { id } });
  const lockedAt = row.lockedAt;

  try {
    const event = {
      eventId: row.id,
      eventName: row.event,
      version: 1,
      occurredAt: row.createdAt,
      data: row.payload,
    };

    for (const handle of handlers[row.event] ?? []) {
      await handle(event);
    }

    // conditional on the lock we hold, so we never overwrite a later owner
    await prisma.outboxEvent.updateMany({
      where: { id, status: "PROCESSING", lockedAt },
      data: {
        status: "PROCESSED",
        processedAt: new Date(),
        lockedAt: null,
        lastError: null,
      },
    });
    return { dispatched: true };
  } catch (error) {
    const exhausted = row.attempts >= row.maxAttempts;
    const delay = BACKOFF_MS[Math.min(row.attempts, BACKOFF_MS.length) - 1];

    await prisma.outboxEvent.updateMany({
      where: { id, status: "PROCESSING", lockedAt },
      data: {
        status: exhausted ? "FAILED" : "PENDING",
        lockedAt: null,
        lastError: error.message,
        nextAttemptAt: new Date(Date.now() + delay),
      },
    });
    return { dispatched: false, error: error.message };
  }
};

// Safety net. Call at startup and on an interval.
export const drainOutbox = async () => {
  const now = new Date();

  const staleTime = new Date(now.getTime() - LOCK_TIMEOUT_MS);

  // free rows whose dispatcher died mid-flight
  await prisma.outboxEvent.updateMany({
    where: {
      status: "PROCESSING",
      lockedAt: { lt: staleTime },
    },
    data: { status: "PENDING", lockedAt: null, nextAttemptAt: now },
  });

  // Mark exhausted stale events as FAILED.
  await prisma.outboxEvent.updateMany({
    where: {
      status: "PROCESSING",
      lockedAt: { lt: staleTime },
      attempts: { gte: 10 },
    },
    data: {
      status: "FAILED",
      lockedAt: null,
      lastError: "Maximum attempts reached after stale lock",
    },
  });

  // Find eligible pending events
  const rows = await prisma.outboxEvent.findMany({
    where: { status: "PENDING", nextAttemptAt: { lte: now } },
    orderBy: { createdAt: "asc" },
    take: 100,
    select: { id: true },
  });

  for (const { id } of rows) {
    await dispatchOutboxEvent(id);
  }
  return { found: rows.length };
};

export const manualOutboxRecovery = async (id) => {
  const result = await prisma.outboxEvent.updateMany({
    where: {
      id,
      status: "FAILED",
    },
    data: {
      status: "PENDING",
      attempts: 0,
      nextAttemptAt: new Date(),
      lockedAt: null,
      lastError: null,
    },
  });

  return { recovered: result.count === 1 };
};
