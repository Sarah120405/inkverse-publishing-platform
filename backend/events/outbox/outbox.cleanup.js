import prisma from "../../config/db.config.js";
const RETENTION_DAYS = 30;
const BATCH_SIZE = 100;

export const cleanupProcessedOutboxEvents = async () => {
  const retentionDate = new Date(
    Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000,
  );

  const oldEvent = await prisma.outboxEvent.findMany({
    where: {
      status: "PROCESSED",
      processedAt: { lt: retentionDate },
    },
    orderBy: { processedAt: "asc" },
    take: BATCH_SIZE,
    select: { id: true },
  });

  if (oldEvent.length === 0) {
    return { deleted: 0 };
  }
  const result = await prisma.outboxEvent.deleteMany({
    where: {
      id: { in: oldEvent.map((event) => event.id) },
      status: "PROCESSED",
      processedAt: { lt: retentionDate },
    },
  });

  return { deleted: result.count };
};

let isCleanupRunning = false;

export const runOutboxCleanup = async () => {
  if (isCleanupRunning) return;

  isCleanupRunning = true;
  try {
    const result = await cleanupProcessedOutboxEvents();
    console.log("Outbox cleanup:", result);
  } catch (error) {
    console.error("Outbox cleanup error:", error);
  } finally {
    isCleanupRunning = false;
  }
};
