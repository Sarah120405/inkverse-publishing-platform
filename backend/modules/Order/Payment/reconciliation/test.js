import "dotenv/config";
import { connectRabbitMQ } from "../../../../config/rabbitmq.config.js";
const setupDeadLetterQueue = async () => {
  const { channel } = await connectRabbitMQ();

  // Create Dead Letter Exchange
  await channel.assertExchange("inkverse.dlx", "direct", { durable: true });

  // Create Dead Letter Queue
  await channel.assertQueue("inkverse.test.dlq", { durable: true });

  // Bind DLQ to DLX
  await channel.bindQueue("inkverse.test.dlq", "inkverse.dlx", "failed");

  // Create main queue with DLX configuration
  await channel.assertQueue("inkverse.test.dlx.queue", {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": "inkverse.dlx",
      "x-dead-letter-routing-key": "failed",
    },
  });

  console.log("DLX and DLQ configured successfully");

  // Publish a test message to the main queue
  channel.sendToQueue(
    "inkverse.test.dlx.queue",
    Buffer.from(
      JSON.stringify({
        event: "order.completed",
        orderId: "test-order-123",
        message: "Testing dead letter routing",
      }),
    ),
    {
      persistent: true,
      contentType: "application/json",
    },
  );

  console.log("Test message published");
};
setupDeadLetterQueue();
/* import prisma from "../../../../config/db.config.js";
import { processNextNotification } from "../../../Notification/notification.worker.js";

import { publishMessage } from "../../../../messaging/rabbitmq.publisher.js";
import { connectRabbitMQ } from "../../../../config/rabbitmq.config.js";
const testPublisher = async () => {
  try {
    const { channel } = await connectRabbitMQ();

    // STEP 1: Declare exchange first
    await channel.assertExchange("inkverse.events", "topic", { durable: true });

    // STEP 2: Create queue
    await channel.assertQueue("inkverse.test.queue", {
      durable: true,
    });

    // STEP 3: Bind queue
    await channel.bindQueue(
      "inkverse.test.queue",
      "inkverse.events",
      "order.completed",
    );

    // STEP 4: Publish message
    await publishMessage(channel, "order.completed", {
      event: "order.completed",
      orderId: "test-order-123",
      userId: "test-user-456",
      message: "Testing RabbitMQ message publishing",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Test failed:", error);
  }
};

testPublisher();
 */
/* const createFailedDeliveryTest = async () => {
  try {
    // 1. Get an existing subscription to reuse its valid keys.
    const existingSubscription = await prisma.pushSubscription.findFirst();

    if (!existingSubscription) {
      throw new Error("No existing push subscription found.");
    }

    // 2. Create a temporary subscription with an invalid domain.
    const testSubscription = await prisma.pushSubscription.create({
      data: {
        userId: existingSubscription.userId,
        endpoint: `https://test-${Date.now()}.invalid/push`,
        p256dh: existingSubscription.p256dh,
        auth: existingSubscription.auth,
      },
    });

    // 3. Create a notification delivery for this subscription.
    const delivery = await prisma.notificationDelivery.create({
      data: {
        deliveryKey: `test-failure-${Date.now()}`,
        eventId: `test-event-${Date.now()}`,
        type: "test.failure",
        channel: "push",
        userId: testSubscription.userId,
        subscriptionId: testSubscription.id,
        payload: {
          title: "Failure Test",
          body: "Testing durable notification retries",
        },
        maxAttempts: 3,
        nextAttemptAt: new Date(),
      },
    });

    console.log("Temporary subscription:", testSubscription.id);
    console.log("Test delivery created:", delivery.id);
    console.log("Initial status:", delivery.status);
    console.log("Maximum attempts:", delivery.maxAttempts);
  } catch (error) {
    console.error("Test setup failed:", error);
  } finally {
    await prisma.$disconnect();
  }
};

createFailedDeliveryTest(); */

/* const result = await processNextNotification();

console.log("Worker result:", result); */

/* import {
  getReconcilicationCandidates,
  retrieveCandidatePaymentIntents,
} from "./reconciliation.service.js";

import { validatePaymentIntent } from "./reconciliation.utils.js";

const testReconciliation = async () => {
  console.log("\n========== STEP 1: CANDIDATES ==========\n");

  const candidates = await getReconcilicationCandidates();

  console.table(
    candidates.map((transaction) => ({
      transactionId: transaction.transactionId,
      amount: transaction.amount.toString(),
      paymentStatus: transaction.paymentStatus,
      paymentIntentId: transaction.stripePaymentIntentId,
      createdAt: transaction.createdAt.toISOString(),
    })),
  );

  console.log("Total candidates:", candidates.length);

  console.log("\n========== STEP 2: STRIPE RETRIEVAL ==========\n");

  const results = await retrieveCandidatePaymentIntents();

  console.table(
    results.map(({ transaction, paymentIntent, retrievalError }) => ({
      transactionId: transaction.transactionId,
      paymentIntentId: paymentIntent?.id ?? null,
      stripeStatus: paymentIntent?.status ?? null,
      stripeAmount: paymentIntent?.amount ?? null,
      stripeCurrency: paymentIntent?.currency ?? null,
      retrievalError: retrievalError?.message ?? null,
    })),
  );

  console.log("\n========== STEP 3: VALIDATION ==========\n");

  for (const { transaction, paymentIntent, retrievalError } of results) {
    if (retrievalError || !paymentIntent) {
      console.log("Skipping validation:", transaction.transactionId);
      continue;
    }

    const validation = validatePaymentIntent(transaction, paymentIntent);

    console.log({
      transactionId: transaction.transactionId,
      isValid: validation.isValid,
      errors: validation.errors,
    });
  }
  const { transaction, paymentIntent } = results[0];

  // Test incorrect amount
  const wrongAmount = validatePaymentIntent(
    {
      ...transaction,
      amount: transaction.amount.plus(100),
    },
    paymentIntent,
  );

  console.log("WRONG AMOUNT:", wrongAmount);

  // Test incorrect user
  const wrongUser = validatePaymentIntent(
    {
      ...transaction,
      userId: "incorrect-user",
    },
    paymentIntent,
  );

  console.log("WRONG USER:", wrongUser);

  // Test incorrect transaction ID
  const wrongTransaction = validatePaymentIntent(
    {
      ...transaction,
      transactionId: "TXN-INCORRECT",
    },
    paymentIntent,
  );

  console.log("WRONG TRANSACTION:", wrongTransaction);
};

testReconciliation()
  .catch(console.error)
  .finally(async () => {
    const { default: prisma } = await import("../../../../config/db.config.js");
    await prisma.$disconnect();
  });
import stripe from "../../../../config/db.config.js";
import fulfillSuccessfulPayment from "../paymentFulfilled.service.js";

const PAYMENT_INTENT_ID = "pi_3UdqUD30zSHzI3pT1bGtjMCn";

const runTest = async () => {
  try {
    const paymentIntent =
      await stripe.paymentIntents.retrieve(PAYMENT_INTENT_ID);

    const results = await Promise.allSettled([
      fulfillSuccessfulPayment(paymentIntent),
      fulfillSuccessfulPayment(paymentIntent),
    ]);

    console.log("Concurrent fulfilment results:");

    results.forEach((result, index) => {
      console.log(`Attempt ${index + 1}:`, result);
    });
  } catch (error) {
    console.error("Test failed:", error);
  }
};

runTest();

 */

/* import prisma from "../../../../config/db.config.js";
import stripe from "../../../../config/stripe.config.js";
import { getOrCreateStripeCustomer } from "../stripeCustomer.service.js";

const userId = "cmwovn2430001upck1bbdhj6v"; */

/* const test = async () => {
  try {
    const customer = await getOrCreateStripeCustomer(userId);

    console.log("\n--- First call ---");
    console.log({
      customerId: customer.id,
      email: customer.email,
      name: customer.name,
    });

    const secondCustomer = await getOrCreateStripeCustomer(userId);

    console.log("\n--- Second call ---");
    console.log({
      customerId: secondCustomer.id,
      sameCustomer: customer.id === secondCustomer.id,
    });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { stripeCustomerId: true },
    });

    console.log("\n--- Database verification ---");
    console.log({
      savedCustomerId: user?.stripeCustomerId,
      matchesStripe: user?.stripeCustomerId === customer.id,
    });
  } catch (error) {
    console.error("Test failed:", error.message);
  } finally {
    await prisma.$disconnect();
  }
};

test(); */
/* const testConcurrentCreation = async () => {
  try {
    const results = await Promise.allSettled([
      getOrCreateStripeCustomer(userId),
      getOrCreateStripeCustomer(userId),
    ]);

    console.log("\n--- Concurrent calls ---");

    results.forEach((result, index) => {
      console.log(`Request ${index + 1}:`);

      if (result.status === "fulfilled") {
        console.log({
          status: result.status,
          customerId: result.value.id,
        });
      } else {
        console.log({
          status: result.status,
          error: result.reason.message,
        });
      }
    });

    const successful = results.filter(
      (result) => result.status === "fulfilled",
    );

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { stripeCustomerId: true },
    });

    console.log("\n--- Database verification ---");
    console.log({
      savedCustomerId: user?.stripeCustomerId,
      bothRequestsSucceeded: successful.length === 2,
      sameCustomer:
        successful.length === 2 &&
        successful[0].value.id === successful[1].value.id,
    });
  } catch (error) {
    console.error("Test failed:", error.message);
  } finally {
    await prisma.$disconnect();
  }
};

testConcurrentCreation(); */
