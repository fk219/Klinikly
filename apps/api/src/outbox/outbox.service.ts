import { env } from '../config.js';
import { OutboxMessageModel, type OutboxChannel, type OutboxMessageDoc } from '../db/models/OutboxMessage.js';

export type OutboxInput = {
  channel: OutboxChannel;
  recipient: string;
  subject: string;
  body: string;
  dedupeKey: string;
  availableAt?: Date;
};

export type OutboxSender = (message: OutboxMessageDoc) => Promise<void>;

const isDuplicateKey = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;

/**
 * Default sender for the demo. It deliberately logs instead of calling an
 * external provider; the outbox contract is real, the delivery adapter is not.
 */
export const logOutboxSender: OutboxSender = async (message) => {
  process.stdout.write(
    JSON.stringify({
      level: 'info',
      event: 'outbox.delivery',
      channel: message.channel,
      recipient: message.recipient,
      subject: message.subject,
      dedupeKey: message.dedupeKey
    }) + '\n'
  );
};

const resendEmail = async (message: OutboxMessageDoc) => {
  if (message.channel !== 'email') {
    process.stdout.write(
      `[outbox] ${message.channel} delivery is not configured; message ${message.dedupeKey} kept as a log entry.\n`
    );
    return;
  }

  if (!env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is not configured for email delivery');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [message.recipient],
      subject: message.subject,
      text: message.body,
      ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {})
    })
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Resend email failed (${response.status}): ${detail.slice(0, 200)}`);
  }
};

export const resendOutboxSender: OutboxSender = async (message) => {
  await resendEmail(message);
};

const sendSmsWebhook = async (message: OutboxMessageDoc) => {
  if (message.channel !== 'sms') {
    throw new Error('SMS webhook sender received a non-SMS message');
  }
  if (!env.SMS_WEBHOOK_URL) {
    throw new Error('SMS_WEBHOOK_URL is not configured for SMS delivery');
  }

  const response = await fetch(env.SMS_WEBHOOK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(env.SMS_WEBHOOK_TOKEN
        ? { Authorization: `Bearer ${env.SMS_WEBHOOK_TOKEN}` }
        : {})
    },
    body: JSON.stringify({
      to: message.recipient,
      body: message.body,
      dedupeKey: message.dedupeKey
    })
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`SMS webhook failed (${response.status}): ${detail.slice(0, 200)}`);
  }
};

export const smsWebhookSender: OutboxSender = async (message) => {
  await sendSmsWebhook(message);
};

const configuredSender: OutboxSender = async (message) => {
  if (message.channel === 'sms' && env.SMS_MODE === 'webhook') {
    await sendSmsWebhook(message);
    return;
  }

  if (message.channel === 'email' && env.OUTBOX_MODE === 'resend') {
    await resendEmail(message);
    return;
  }

  await logOutboxSender(message);
};

export const defaultOutboxSender: OutboxSender = configuredSender;

export const enqueueOutbox = async (input: OutboxInput): Promise<OutboxMessageDoc | null> => {
  try {
    return await OutboxMessageModel.create({
      ...input,
      status: 'pending',
      attempts: 0,
      availableAt: input.availableAt ?? new Date()
    });
  } catch (error) {
    if (isDuplicateKey(error)) return null;
    throw error;
  }
};

export const processOutboxBatch = async ({
  limit = 20,
  sender = defaultOutboxSender,
  now = new Date()
}: {
  limit?: number;
  sender?: OutboxSender;
  now?: Date;
} = {}) => {
  if (env.OUTBOX_MODE === 'disabled') {
    return { processed: 0, sent: 0, retried: 0, failed: 0 };
  }

  const messages = await OutboxMessageModel.find({
    status: 'pending',
    availableAt: { $lte: now }
  })
    .sort({ availableAt: 1, createdAt: 1 })
    .limit(Math.min(Math.max(limit, 1), 100));

  let sent = 0;
  let retried = 0;
  let failed = 0;

  for (const message of messages) {
    message.attempts += 1;

    try {
      await sender(message);
      message.status = 'sent';
      message.sentAt = new Date();
      message.lastError = null;
      sent += 1;
    } catch (error) {
      message.lastError = error instanceof Error ? error.message : 'Delivery failed';

      if (message.attempts >= env.OUTBOX_MAX_ATTEMPTS) {
        message.status = 'failed';
        failed += 1;
      } else {
        const backoffMs = Math.min(60_000, 2 ** message.attempts * 1_000);
        message.availableAt = new Date(Date.now() + backoffMs);
        retried += 1;
      }
    }

    await message.save();
  }

  return { processed: messages.length, sent, retried, failed };
};

export const startOutboxWorker = () => {
  if (env.OUTBOX_MODE === 'disabled') return null;

  const timer = setInterval(() => {
    void processOutboxBatch().catch((error) => {
      process.stderr.write(`Outbox worker failed: ${String(error)}\n`);
    });
  }, env.OUTBOX_INTERVAL_MS);

  timer.unref();
  return timer;
};

export const outboxStats = async () => {
  const rows = await OutboxMessageModel.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);
  return Object.fromEntries(rows.map((row) => [row._id, row.count]));
};
