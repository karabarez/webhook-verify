import { createServer } from 'node:http';
import { verifyStripeWebhook } from '@mohmad-dev/webhook-verify';

const secret = process.env.STRIPE_WEBHOOK_SECRET;
if (!secret) {
  console.error('Set STRIPE_WEBHOOK_SECRET first.');
  process.exit(1);
}

const MAX_BODY_BYTES = 1024 * 1024;

const server = createServer(async (request, response) => {
  const reply = (status, body, headers = {}) => response.writeHead(status, headers).end(body);

  if (request.method !== 'POST') {
    return reply(405, 'Method not allowed');
  }

  try {
    // Keep the raw bytes. Parsing them and turning them back into JSON would break the signature.
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        return reply(413, 'Payload too large', { connection: 'close' });
      }
      chunks.push(chunk);
    }
    const payload = Buffer.concat(chunks);

    const valid = await verifyStripeWebhook({
      payload,
      signature: request.headers['stripe-signature'],
      secret,
    });
    if (!valid) {
      return reply(400, 'Invalid signature');
    }

    const event = JSON.parse(payload.toString('utf8'));
    console.log(`Verified event: ${event.type}`);
    return reply(200, JSON.stringify({ received: true }), { 'content-type': 'application/json' });
  } catch (error) {
    console.error(error);
    if (!response.headersSent) reply(500, 'Internal error');
  }
});

server.listen(3000, () => console.log('Listening on http://localhost:3000'));
