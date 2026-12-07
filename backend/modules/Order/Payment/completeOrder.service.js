import response from "../../../utils/response.js";
import {
  claimWebhookEvent,
  markWebhookEventProcessed,
  markWebhookEventFailed,
  markWebhookEventIgnored,
} from "./webhookEvent.service.js";
import fulfillSuccessfulPayment from "./paymentFulfilled.service.js";
import { dispatchOutboxEvent } from "../../../events/outbox/outbox.dispatcher.js";
/* import { publishedOrderCompleted } from "../../../events/producer/order.producer.js"; */

const completeOrder = async (paymentIntent, event) => {
  let eventClaimed = false;

  try {
    // 1. Validate webhook event.
    if (!event?.id || !event?.type) {
      throw new Error("Invalid webhook event information");
    }

    if (event.data?.object?.id !== paymentIntent.id) {
      throw new Error("Webhook PaymentIntent mismatch");
    }
    // 2. Claim the event to prevent concurrent processing.
    const claim = await claimWebhookEvent(event);

    if (!claim.claimed) {
      return response(
        200,
        true,
        "Webhook event already handled",
        {
          status: claim.status,
        },
        null,
      );
    }

    eventClaimed = true;

    if (event.type !== "payment_intent.succeeded") {
      await markWebhookEventIgnored(event.id);

      return response(200, true, "Webhook event ignored", null, null);
    }

    const result = await fulfillSuccessfulPayment(paymentIntent);

    // 9. If another request completed the transaction first.
    if (result.alreadyProcessed) {
      await markWebhookEventProcessed(event.id);

      return response(200, true, "Payment already processed", result, null);
    }

    // 10. Mark event processed only after the DB transaction commits.
    await markWebhookEventProcessed(event.id);

    /* publishedOrderCompleted(result); */
    dispatchOutboxEvent(result.outboxEventId).catch((error) => {
      console.error(
        `Failed to dispatch outbox event ${result.outboxEventId}:`,
        error,
      );
    });

    return response(201, true, "Order successful", result, null);
  } catch (error) {
    // Only mark an event failed if this request successfully claimed it.
    if (eventClaimed) {
      try {
        await markWebhookEventFailed(event.id, error);
      } catch (trackingError) {
        console.error("Failed to update webhook event:", trackingError);
      }
    }

    throw error;
  }
};

export default completeOrder;
