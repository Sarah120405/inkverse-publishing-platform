import prisma from "../../config/db.config.js";
const oldDate = new Date(Date.now() - 35 * 24 * 60 * 60 * 1000);

const recentDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

const testEvents = await prisma.outboxEvent.createMany({
  data: [
    {
      eventKey: `cleanup-test-old-${Date.now()}`,
      event: "cleanup.test",
      aggregateType: "Test",
      aggregateId: "test-1",
      payload: {},
      status: "PROCESSED",
      processedAt: oldDate,
    },
    {
      eventKey: `cleanup-test-old-2-${Date.now()}`,
      event: "cleanup.test",
      aggregateType: "Test",
      aggregateId: "test-2",
      payload: {},
      status: "PROCESSED",
      processedAt: oldDate,
    },
    {
      eventKey: `cleanup-test-failed-${Date.now()}`,
      event: "cleanup.test",
      aggregateType: "Test",
      aggregateId: "test-3",
      payload: {},
      attempts: 10,
      maxAttempts: 10,
      lastError: "Notification service unavailable",
      status: "FAILED",
      processedAt: oldDate,
    },
    {
      eventKey: `cleanup-test-pending-${Date.now()}`,
      event: "cleanup.test",
      aggregateType: "Test",
      aggregateId: "test-4",
      payload: {},
      status: "PENDING",
    },
  ],
});

console.log("Test records created:", testEvents.count);

/* 
Recovery Logic Test
import { manualOutboxRecovery } from "./outbox.dispatcher.js";
const result = await manualOutboxRecovery("cmxecy3gz0000up384vgxjgav");
console.log("Manual recovery result:", result); */
