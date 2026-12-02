import "dotenv/config";
import { connectRabbitMQ } from "../config/rabbitmq.config.js";
import { consumeMessages } from "./rabbitmq.consumer.js";

const testConsumer = async () => {
  try {
    const { channel } = await connectRabbitMQ();

    await consumeMessages(channel, "inkverse.test.queue");
  } catch (error) {
    console.error("Consumer test failed:", error);
  }
};

testConsumer();
