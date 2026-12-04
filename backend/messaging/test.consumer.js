import "dotenv/config";
import { connectRabbitMQ } from "../config/rabbitmq.config.js";
import { consumeMessages } from "./rabbitmq.consumer.js";

const testConsumer = async () => {
  try {
    const { channel } = await connectRabbitMQ();
    await channel.consume(
      "inkverse.test.dlx.queue",
      (message) => {
        if (message !== null) {
          const data = JSON.parse(message.content.toString());

          console.log("Message received:", data);
          console.log("Message headers:", message.properties.headers);
          console.log("Message properties:", message.properties);
          // Reject without requeueing
          channel.nack(message, false, false);

          console.log("Message rejected");
        }
      },
      { noAck: false },
    );
  } catch (error) {
    console.error("Consumer test failed:", error);
  }
};

testConsumer();
