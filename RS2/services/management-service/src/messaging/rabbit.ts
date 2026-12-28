import amqp, { type Channel, type Connection } from "amqplib";

export const EXCHANGE = "rassus.events";

let connection: Connection | null = null;
let channel: Channel | null = null;

export function isAsyncMode(): boolean {
  return (process.env.COMMUNICATION_MODE ?? "sync").toLowerCase() === "async";
}

export async function getChannel(): Promise<Channel | null> {
  if (!isAsyncMode()) {
    return null;
  }
  if (channel) {
    return channel;
  }
  const url = process.env.RABBITMQ_URL ?? "amqp://guest:guest@localhost:5672";
  connection = await amqp.connect(url);
  channel = await connection.createChannel();
  await channel.assertExchange(EXCHANGE, "topic", { durable: true });
  return channel;
}

export async function publishEvent(routingKey: string, payload: unknown): Promise<void> {
  const ch = await getChannel();
  if (!ch) {
    return;
  }
  ch.publish(EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
    persistent: true,
    contentType: "application/json",
  });
}

export async function consumeEvents(
  routingKey: string,
  queueName: string,
  handler: (payload: unknown) => Promise<void>,
): Promise<void> {
  const ch = await getChannel();
  if (!ch) {
    return;
  }
  await ch.assertQueue(queueName, { durable: true });
  await ch.bindQueue(queueName, EXCHANGE, routingKey);
  void ch.consume(queueName, (msg) => {
    if (!msg) {
      return;
    }
    void (async () => {
      try {
        const body = JSON.parse(msg.content.toString()) as unknown;
        await handler(body);
        ch.ack(msg);
      } catch {
        ch.nack(msg, false, true);
      }
    })();
  });
}