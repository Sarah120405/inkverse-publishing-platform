import express from "express";
import index_api from "./index_api.js";
import dotenv from "dotenv";
import cors from "cors";
import { stripeWebhookController } from "./modules/Order/order.controller.js";
import { processReconciliationResults } from "./modules/Order/Payment/reconciliation/reconciliation.service.js";
import "./events/consumer/order.consumer.js";
import { connectRabbitMQ } from "./config/rabbitmq.config.js";
import startNotificationWorker from "./jobs/notificationWorker.job.js";
import { consumeMessages } from "./messaging/rabbitmq.consumer.js";
import { drainOutbox } from "./events/outbox/outbox.dispatcher.js";
dotenv.config();
if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error("STRIPE_SECRET_KEY is missing");
}

const { channel } = await connectRabbitMQ();

await consumeMessages(channel, "inkverse.test.queue");

console.log("Stripe configuration loaded");
const app = express();
app.use(cors());
app.post(
  "/api/webhooks/stripe",
  express.raw({ type: "application/json" }),
  stripeWebhookController,
);

app.use(express.json());
app.use("/api", index_api);

app.listen(3000, () => {
  console.log("Server is running on port 3000");
  drainOutbox().catch((err) => {
    console.error("Startup Outbox recovery failed:", err);
  });
  startNotificationWorker();
});

/* const candidates = await getReconcilicationCandidates();

console.log(
  candidates.map((transaction) => ({
    transactionId: transaction.transactionId,
    amount: transaction.amount.toString(),
    paymentIntentId: transaction.stripePaymentIntentId,
    createdAt: transaction.createdAt,
    orders: transaction.checkoutOrders.length,
  })),
);

const results = await retrieveCandidatePaymentIntents();

console.log(
  results.map(({ transaction, paymentIntent, retrievalError }) => ({
    transactionId: transaction.transactionId,
    paymentIntentId: transaction.stripePaymentIntentId,
    stripeStatus: paymentIntent?.status ?? null,
    stripeAmount: paymentIntent?.amount ?? null,
    stripeCurrency: paymentIntent?.currency ?? null,
    error: retrievalError?.message ?? null,
  })),
); */

const reconciliationResults = await processReconciliationResults();

console.log("Reconciliation Results", reconciliationResults);

export default app;
