import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config.js';
import { smsWebhookSender } from './outbox.service.js';
import type { OutboxMessageDoc } from '../db/models/OutboxMessage.js';

const originalFetch = global.fetch;
const originalUrl = env.SMS_WEBHOOK_URL;
const originalToken = env.SMS_WEBHOOK_TOKEN;

const message = {
  channel: 'sms',
  recipient: '+911234567890',
  body: 'Appointment confirmed for 10:30.',
  dedupeKey: 'appointment:sms:1'
} as OutboxMessageDoc;

afterEach(() => {
  global.fetch = originalFetch;
  env.SMS_WEBHOOK_URL = originalUrl;
  env.SMS_WEBHOOK_TOKEN = originalToken;
  vi.restoreAllMocks();
});

describe('SMS webhook outbox sender', () => {
  it('posts the recipient, body, dedupe key and bearer token', async () => {
    env.SMS_WEBHOOK_URL = 'https://sms.example.test/send';
    env.SMS_WEBHOOK_TOKEN = 'hook-token';
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    global.fetch = fetchMock as typeof fetch;

    await smsWebhookSender(message);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://sms.example.test/send');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer hook-token');
    expect(JSON.parse(init.body)).toEqual({
      to: '+911234567890',
      body: 'Appointment confirmed for 10:30.',
      dedupeKey: 'appointment:sms:1'
    });
  });

  it('throws when the webhook is not configured or returns an error', async () => {
    env.SMS_WEBHOOK_URL = undefined;
    await expect(smsWebhookSender(message)).rejects.toThrow('SMS_WEBHOOK_URL');

    env.SMS_WEBHOOK_URL = 'https://sms.example.test/send';
    global.fetch = vi.fn().mockResolvedValue(new Response('nope', { status: 502 })) as typeof fetch;
    await expect(smsWebhookSender(message)).rejects.toThrow('SMS webhook failed (502)');
  });
});
