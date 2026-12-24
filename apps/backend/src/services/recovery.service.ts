import { prisma } from '../lib/prisma';
import { emailQueue, addEmailJobToQueue } from '../queue/email.queue';
import { reconcileAllActiveCampaigns } from './campaign.service';

export interface RecoveryAuditSummary {
  auditedProcessing: number;
  resetStuckProcessing: number;
  auditedPending: number;
  recoveredCount: number;
  reconciledSent: number;
  reconciledCampaigns: number;
}

const ACTIVE_OR_QUEUED_STATES = new Set([
  'delayed',
  'waiting',
  'active',
  'prioritized',
  'waiting-children',
]);

export async function runServerRecoveryAudit(): Promise<RecoveryAuditSummary> {
  console.log('🔍 Starting MailEngine Startup Recovery & Reconciliation Audit...');

  // 1. Reconcile any records left in PROCESSING after an unclean shutdown
  const stuckProcessing = await prisma.scheduledEmail.findMany({
    where: { status: 'PROCESSING' },
    include: {
      sendLogs: { where: { status: 'SENT' }, take: 1 },
    },
  });

  let resetStuckProcessing = 0;
  let reconciledSent = 0;

  for (const email of stuckProcessing) {
    if (email.sendLogs.length > 0) {
      await prisma.scheduledEmail.update({
        where: { id: email.id },
        data: { status: 'SENT', sentAt: email.sendLogs[0].attemptedAt },
      });
      reconciledSent++;
      continue;
    }

    const jobKey = email.bullmqJobId || email.idempotencyKey;
    const existingJob = await emailQueue.getJob(jobKey);
    const state = existingJob ? await existingJob.getState() : null;

    if (!state || !ACTIVE_OR_QUEUED_STATES.has(state)) {
      await prisma.scheduledEmail.update({
        where: { id: email.id },
        data: { status: 'PENDING' },
      });
      resetStuckProcessing++;
    }
  }

  // 2. Audit all PENDING emails against BullMQ
  const pendingEmails = await prisma.scheduledEmail.findMany({
    where: { status: 'PENDING' },
    include: {
      sender: true,
      sendLogs: { where: { status: 'SENT' }, take: 1 },
    },
  });

  let recoveredCount = 0;

  for (const email of pendingEmails) {
    try {
      // Guard: if a SENT log already exists, reconcile DB without re-sending
      if (email.sendLogs.length > 0) {
        await prisma.scheduledEmail.update({
          where: { id: email.id },
          data: { status: 'SENT', sentAt: email.sendLogs[0].attemptedAt },
        });
        reconciledSent++;
        continue;
      }

      const lookupIds = Array.from(
        new Set([email.bullmqJobId, email.idempotencyKey].filter((v): v is string => Boolean(v)))
      );

      let isScheduledInQueue = false;

      for (const jobId of lookupIds) {
        const existingJob = await emailQueue.getJob(jobId);
        if (!existingJob) continue;

        const state = await existingJob.getState();
        if (ACTIVE_OR_QUEUED_STATES.has(state)) {
          isScheduledInQueue = true;
          break;
        }

        // Remove stale completed/failed job with same idempotency jobId so recovery can re-enqueue safely
        if (state === 'completed' || state === 'failed') {
          await existingJob.remove();
        }
      }

      if (!isScheduledInQueue) {
        const delayMs = Math.max(0, new Date(email.scheduledAt).getTime() - Date.now());

        const job = await addEmailJobToQueue(
          {
            scheduledEmailId: email.id,
            campaignId: email.campaignId,
            senderId: email.senderId,
            senderName: email.sender.name,
            senderEmail: email.sender.email,
            recipientEmail: email.recipientEmail,
            subject: email.subject,
            body: email.body,
            scheduledAt: email.scheduledAt.toISOString(),
            idempotencyKey: email.idempotencyKey,
          },
          delayMs
        );

        await prisma.scheduledEmail.update({
          where: { id: email.id },
          data: { bullmqJobId: job.id },
        });

        recoveredCount++;
        console.log(
          `   ♻️ Recovered PENDING email ${email.id} (Job ID: ${job.id}, Delay: ${Math.round(
            delayMs / 1000
          )}s)`
        );
      }
    } catch (err) {
      console.error(`   ❌ Failed to audit email ${email.id}:`, err);
    }
  }

  // 3. Reconcile campaign statuses
  const reconciledCampaigns = await reconcileAllActiveCampaigns();

  console.log(
    `✅ Recovery Audit complete: StuckReset=${resetStuckProcessing}, AuditedPending=${pendingEmails.length}, Recovered=${recoveredCount}, ReconciledSent=${reconciledSent}, CampaignsUpdated=${reconciledCampaigns}`
  );

  return {
    auditedProcessing: stuckProcessing.length,
    resetStuckProcessing,
    auditedPending: pendingEmails.length,
    recoveredCount,
    reconciledSent,
    reconciledCampaigns,
  };
}
