import { Worker, Job, DelayedError } from 'bullmq';
import { prisma } from '../lib/prisma';
import { getRedisOptions } from '../lib/redis';
import { EMAIL_QUEUE_NAME, EmailJobPayload, emailQueue } from './email.queue';
import { rateLimiterService } from '../services/rate-limiter.service';
import { etherealService } from '../services/ethereal.service';
import { reconcileCampaignStatus } from '../services/campaign.service';
import { config } from '../config/env';

export function createEmailWorker() {
  const worker = new Worker<EmailJobPayload>(
    EMAIL_QUEUE_NAME,
    async (job: Job<EmailJobPayload>, token?: string) => {
      const {
        scheduledEmailId,
        campaignId,
        senderId,
        senderName,
        senderEmail,
        recipientEmail,
        subject,
        body,
      } = job.data;

      console.log(`[Worker Job ${job.id}] Processing email for ${recipientEmail}`);

      // 1. Idempotency & DB State Check
      const scheduledEmail = await prisma.scheduledEmail.findUnique({
        where: { id: scheduledEmailId },
        include: {
          sendLogs: {
            where: { status: 'SENT' },
            take: 1,
          },
        },
      });

      if (!scheduledEmail) {
        console.warn(
          `[Worker Job ${job.id}] Email record ${scheduledEmailId} not found in DB. Skipping.`
        );
        return;
      }

      if (scheduledEmail.status === 'SENT' || scheduledEmail.sendLogs.length > 0) {
        if (scheduledEmail.status !== 'SENT') {
          await prisma.scheduledEmail.update({
            where: { id: scheduledEmailId },
            data: { status: 'SENT', sentAt: scheduledEmail.sendLogs[0].attemptedAt },
          });
        }
        console.log(`[Worker Job ${job.id}] Email ${scheduledEmailId} already SENT. Skipping.`);
        return;
      }

      if (scheduledEmail.status === 'CANCELLED') {
        console.log(`[Worker Job ${job.id}] Email ${scheduledEmailId} was CANCELLED. Skipping.`);
        return;
      }

      const attemptNumber = job.attemptsMade + 1;

      // Mark email as PROCESSING (and campaign if applicable)
      await prisma.scheduledEmail.update({
        where: { id: scheduledEmailId },
        data: { status: 'PROCESSING', attempts: attemptNumber },
      });

      if (campaignId) {
        await prisma.campaign.updateMany({
          where: { id: campaignId, status: 'SCHEDULED' },
          data: { status: 'PROCESSING' },
        });
      }

      // 2. Atomic Hourly Rate Limiter Check (per-sender & global)
      const rateLimitResult = await rateLimiterService.checkAndIncrement(senderId);
      if (!rateLimitResult.allowed) {
        const delayMs = rateLimitResult.delayMs || 3600000;
        console.warn(
          `[Worker Job ${job.id}] Rate limit reached (${rateLimitResult.reason}). Deferring job by ${Math.round(
            delayMs / 1000
          )}s.`
        );

        // Revert DB status to PENDING while deferred to next window
        await prisma.scheduledEmail.update({
          where: { id: scheduledEmailId },
          data: { status: 'PENDING' },
        });

        // Move the exact same job back to delayed queue preserving jobId & idempotency
        if (token) {
          await job.moveToDelayed(Date.now() + delayMs, token);
          throw new DelayedError(rateLimitResult.reason || 'Rate limit exceeded');
        }

        // Fallback if token is unavailable
        const rescheduled = await emailQueue.add('send-scheduled-email', job.data, {
          delay: delayMs,
          jobId: `${job.data.idempotencyKey}-window-${Math.floor((Date.now() + delayMs) / 3600000)}`,
        });
        await prisma.scheduledEmail.update({
          where: { id: scheduledEmailId },
          data: { bullmqJobId: rescheduled.id },
        });
        return;
      }

      // 3. Send Email via SMTP (Ethereal)
      try {
        const fromAddress = `"${senderName}" <${senderEmail}>`;
        const result = await etherealService.sendMail({
          from: fromAddress,
          to: recipientEmail,
          subject,
          html: body,
        });

        const sentAt = new Date();

        await prisma.scheduledEmail.update({
          where: { id: scheduledEmailId },
          data: { status: 'SENT', sentAt, lastError: null },
        });

        await prisma.sendLog.create({
          data: {
            scheduledEmailId,
            attemptNumber,
            status: 'SENT',
            previewUrl: result.previewUrl || null,
            messageId: result.messageId || null,
          },
        });

        if (campaignId) {
          await reconcileCampaignStatus(campaignId);
        }

        console.log(`✅ [Worker Job ${job.id}] Sent email to ${recipientEmail}`);
        if (result.previewUrl) {
          console.log(`   🔗 Ethereal Preview: ${result.previewUrl}`);
        }
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error while sending email';
        const maxAttempts = job.opts.attempts || config.jobAttempts;
        const isFinalAttempt = attemptNumber >= maxAttempts;

        console.error(
          `❌ [Worker Job ${job.id}] Attempt ${attemptNumber}/${maxAttempts} failed for ${recipientEmail}:`,
          errorMessage
        );

        await prisma.scheduledEmail.update({
          where: { id: scheduledEmailId },
          data: {
            status: isFinalAttempt ? 'FAILED' : 'PENDING',
            lastError: errorMessage,
          },
        });

        await prisma.sendLog.create({
          data: {
            scheduledEmailId,
            attemptNumber,
            status: 'FAILED',
            error: errorMessage,
          },
        });

        if (isFinalAttempt && campaignId) {
          await reconcileCampaignStatus(campaignId);
        }

        throw error;
      } finally {
        // Enforce configured minimum delay between send attempts on this worker slot
        if (config.minDelayBetweenSendsMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, config.minDelayBetweenSendsMs));
        }
      }
    },
    {
      connection: getRedisOptions(),
      concurrency: config.workerConcurrency,
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[Worker Event] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
