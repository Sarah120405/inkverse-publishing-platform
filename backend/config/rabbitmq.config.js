import amqp from "amqplib";
const rabbitMQConfig = {
  host: process.env.RABBITMQ_HOST,
  port: Number(process.env.RABBITMQ_PORT),
  username: process.env.RABBITMQ_USERNAME,
  password: process.env.RABBITMQ_PASSWORD,
  vhost: process.env.RABBITMQ_VHOST,
};

const connectionURL =
  `amqp://${encodeURIComponent(rabbitMQConfig.username)}:` +
  `${encodeURIComponent(rabbitMQConfig.password)}@` +
  `${rabbitMQConfig.host}:${rabbitMQConfig.port}/` +
  `${encodeURIComponent(rabbitMQConfig.vhost)}`;

let connection, channel;

export const connectRabbitMQ = async () => {
  try {
    connection = await amqp.connect(connectionURL);

    channel = await connection.createChannel();

    console.log("RabbitMQ connected successfully");

    return { connection, channel };
  } catch (error) {
    console.error("RabbitMQ connection failed:", error.message);
    throw error;
  }
};
