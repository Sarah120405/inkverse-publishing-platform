const EXCHANGE_NAME = "inkverse.events";

export const publishMessage = async (channel, routingKey, message) => {
  try {
    // Ensure the exchange exists
    await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: true });

    // Convert JavaScript object into a Buffer
    const messageBuffer = Buffer.from(JSON.stringify(message));

    // Publish the message
    const published = channel.publish(
      EXCHANGE_NAME,
      routingKey,
      messageBuffer,
      {
        persistent: true,
        contentType: "application/json",
      },
    );

    console.log("Message published:", {
      exchange: EXCHANGE_NAME,
      routingKey,
      published,
    });

    return published;
  } catch (error) {
    console.error("Message publishing failed:", error.message);
    throw error;
  }
};
