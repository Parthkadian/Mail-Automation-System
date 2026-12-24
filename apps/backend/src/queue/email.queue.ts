import { Queue } from 'bullmq';
import crypto from 'crypto';
import { config } from '../config/env';
import { getRedisOptions } from '../lib/redis';

export interface EmailJobPayload {
  scheduledEmailId: string;
  campaignId?: string | null;
  senderId: string;
  senderName: string;
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  body: string;
  scheduledAt: string; // ISO date string
  idempotencyKey: string;
}

export const EMAIL_QUEUE_NAME = 'mailengine-email-queue';

export const emailQueue = new Queue<EmailJobPayload>(EMAIL_QUEUE_NAME, {
  connection: getRedisOptions(),
  defaultJobOptions: {
    attempts: config.jobAttempts,
    backoff: {
      type: 'exponential',
      delay: config.jobBackoffMs,
    },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  },
});

emailQueue.on('error', (err) => {
  console.error('[BullMQ Queue] Redis connection error:', err.message);
});

export function generateIdempotencyKey(
  senderId: string,
  recipientEmail: string,
  subject: string,
  scheduledAt: string | Date
): string {
  const dateStr = typeof scheduledAt === 'string' ? scheduledAt : scheduledAt.toISOString();
  const raw = `${senderId}:${recipientEmail.trim().toLowerCase()}:${subject.trim()}:${dateStr}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function addEmailJobToQueue(payload: EmailJobPayload, delayMs: number) {
  // Use deterministic SHA-256 idempotencyKey as BullMQ jobId for strict deduplication
  const job = await emailQueue.add('send-scheduled-email', payload, {
    jobId: payload.idempotencyKey,
    delay: Math.max(0, delayMs),
  });

  return job;
}
