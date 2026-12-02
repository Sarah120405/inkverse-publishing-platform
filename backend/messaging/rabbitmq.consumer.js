export const consumeMessages = async (channel, queueName) => {
  try {
    // Ensure the queue exists
    await channel.assertQueue(queueName, {
      durable: true,
    });

    console.log(`Waiting for messages in ${queueName}...`);

    // Start consuming messages
    await channel.consume(
      queueName,
      async (message) => {
        if (message !== null) {
          try {
            const data = JSON.parse(message.content.toString());

            console.log("Message received:", data);

            // Simulate successful message processing
            console.log("Message processed successfully");

            // Acknowledge only after successful processing
            channel.ack(message);

            console.log("Message acknowledged");
          } catch (error) {
            console.error("Message processing failed:", error);
            channel.nack(message, false, true);
            console.log("Message requeued");
          }
        }
      },
      {
        noAck: false,
      },
    );
  } catch (error) {
    console.error("Message consumption failed:", error.message);
    throw error;
  }
};
