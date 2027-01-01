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
import cspReportRoute from "./middleware/cs-report-violation.js";
dotenv.config();
if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error("STRIPE_SECRET_KEY is missing");
}

const { channel } = await connectRabbitMQ();

await consumeMessages(channel, "inkverse.test.queue");

console.log("Stripe configuration loaded");
const app = express();
app.use("/api/csp-report", (req, res, next) => {
  console.log(
    "report request:",
    req.method,
    req.headers["content-type"],
    req.headers["content-length"],
  );
  next();
});
app.use(cors());
app.post(
  "/api/webhooks/stripe",
  express.raw({ type: "application/json" }),
  stripeWebhookController,
);
app.use(cspReportRoute);

app.use(express.json());
app.use("/api", index_api);

app.listen(3000, () => {
  console.log("Server is running on port 3000");
  drainOutbox().catch((err) => {
    console.error("Startup Outbox recovery failed:", err);
  });
  startNotificationWorker();
});

const reconciliationResults = await processReconciliationResults();

console.log("Reconciliation Results", reconciliationResults);

export default app;
