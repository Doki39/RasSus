"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXCHANGE = void 0;
exports.getChannel = getChannel;
exports.publishEvent = publishEvent;
exports.consumeEvents = consumeEvents;
const amqplib_1 = __importDefault(require("amqplib"));
exports.EXCHANGE = "rassus.events";
let connection = null;
let channel = null;
async function getChannel() {
    if (channel) {
        return channel;
    }
    const url = process.env.RABBITMQ_URL ?? "amqp://guest:guest@localhost:5672";
    try {
        connection = await amqplib_1.default.connect(url);
        channel = await connection.createChannel();
        await channel.assertExchange(exports.EXCHANGE, "topic", { durable: true });
        return channel;
    }
    catch {
        return null;
    }
}
async function publishEvent(routingKey, payload) {
    const ch = await getChannel();
    if (!ch) {
        throw new Error("RabbitMQ nedostupan");
    }
    ch.publish(exports.EXCHANGE, routingKey, Buffer.from(JSON.stringify(payload)), {
        persistent: true,
        contentType: "application/json",
    });
}
async function consumeEvents(routingKey, queueName, handler) {
    const ch = await getChannel();
    if (!ch) {
        console.warn("RabbitMQ nedostupan — consumer nije pokrenut:", queueName);
        return;
    }
    await ch.assertQueue(queueName, { durable: true });
    await ch.bindQueue(queueName, exports.EXCHANGE, routingKey);
    void ch.consume(queueName, (msg) => {
        if (!msg) {
            return;
        }
        void (async () => {
            try {
                const body = JSON.parse(msg.content.toString());
                await handler(body);
                ch.ack(msg);
            }
            catch {
                ch.nack(msg, false, true);
            }
        })();
    });
}
