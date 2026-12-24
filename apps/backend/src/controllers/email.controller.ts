import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { config } from '../config/env';
import { generateIdempotencyKey, addEmailJobToQueue } from '../queue/email.queue';
import { rateLimiterService } from '../services/rate-limiter.service';
import { listCampaignsWithStats, reconcileCampaignStatus } from '../services/campaign.service';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

const scheduleEmailSchema = z.object({
  campaignName: z.string().trim().min(1).max(160).optional(),
  recipients: z.array(z.string()).min(1, 'At least one recipient is required'),
  subject: z.string().trim().min(1, 'Subject is required').max(255),
  body: z.string().trim().min(1, 'Email body is required'),
  scheduledAt: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Valid ISO scheduledAt date/time is required',
  }),
  senderIds: z.array(z.string()).optional(),
  senderId: z.string().optional(),
  multiSenderMode: z.enum(['round-robin', 'single-sender']).default('round-robin'),
  delayBetweenEmailsMs: z.number().nonnegative().default(config.minDelayBetweenSendsMs),
  createdByEmail: z.string().email().optional(),
});

function partitionRecipients(rawRecipients: string[]) {
  const validSet = new Set<string>();
  const invalidEmails: string[] = [];
  let duplicateCount = 0;

  for (const raw of rawRecipients) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const normalized = trimmed.toLowerCase();
    if (!EMAIL_REGEX.test(normalized)) {
      invalidEmails.push(trimmed);
      continue;
    }

    if (validSet.has(normalized)) {
      duplicateCount++;
      continue;
    }

    validSet.add(normalized);
  }

  return {
    validEmails: Array.from(validSet),
    invalidEmails,
    duplicateCount,
  };
}

export async function scheduleEmailsHandler(req: Request, res: Response) {
  try {
    const body = scheduleEmailSchema.parse(req.body);
    const { validEmails, invalidEmails, duplicateCount } = partitionRecipients(body.recipients);

    if (validEmails.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No valid recipient email addresses found.',
        invalidEmails,
      });
    }

    // 1. Resolve Senders
    let senders: Array<{ id: string; name: string; email: string }> = [];

    if (body.multiSenderMode === 'single-sender' && body.senderId) {
      const s = await prisma.sender.findUnique({ where: { id: body.senderId } });
      if (s && s.isActive) senders.push(s);
    } else if (body.senderIds && body.senderIds.length > 0) {
      senders = await prisma.sender.findMany({
        where: { id: { in: body.senderIds }, isActive: true },
      });
    } else if (body.senderId) {
      const s = await prisma.sender.findUnique({ where: { id: body.senderId } });
      if (s && s.isActive) senders.push(s);
    }

    if (senders.length === 0) {
      let activeSenders = await prisma.sender.findMany({ where: { isActive: true } });
      if (activeSenders.length === 0) {
        const defaultSender = await prisma.sender.create({
          data: {
            name: 'MailEngine Outreach',
            email: 'outreach@mailengine.io',
            smtpIdentity: 'ethereal-default',
          },
        });
        activeSenders = [defaultSender];
      }
      senders = activeSenders;
    }

    const baseScheduledDate = new Date(body.scheduledAt);
    const sourceBatchId = `batch-${Date.now()}`;
    const campaignName =
      body.campaignName || `${body.subject.slice(0, 60)}${body.subject.length > 60 ? '...' : ''}`;

    // 2. Create Campaign record
    const campaign = await prisma.campaign.create({
      data: {
        name: campaignName,
        subject: body.subject,
        body: body.body,
        scheduledAt: baseScheduledDate,
        status: 'SCHEDULED',
        multiSenderMode: body.multiSenderMode,
        delayBetweenEmailsMs: body.delayBetweenEmailsMs,
        totalRecipients: validEmails.length + invalidEmails.length,
        validRecipients: validEmails.length,
        invalidRecipients: invalidEmails.length,
        invalidEmailsJson: invalidEmails.length > 0 ? JSON.stringify(invalidEmails.slice(0, 200)) : null,
        createdByEmail: body.createdByEmail || null,
      },
    });

    // 3. Batch-persist Leads (skipping duplicates)
    await prisma.lead.createMany({
      data: validEmails.map((email) => ({
        email,
        sourceBatchId,
      })),
      skipDuplicates: true,
    });

    // 4. Schedule individual emails with SHA-256 idempotency
    const results: Array<{
      id: string;
      recipientEmail: string;
      senderId: string;
      scheduledAt: Date;
      status: string;
      idempotencyKey: string;
      bullmqJobId: string | null;
    }> = [];

    let deduplicatedCount = 0;

    for (let i = 0; i < validEmails.length; i++) {
      const recipientEmail = validEmails[i];
      const selectedSender =
        body.multiSenderMode === 'round-robin' ? senders[i % senders.length] : senders[0];

      const itemScheduledAt = new Date(
        baseScheduledDate.getTime() + i * body.delayBetweenEmailsMs
      );

      const idempotencyKey = generateIdempotencyKey(
        selectedSender.id,
        recipientEmail,
        body.subject,
        itemScheduledAt
      );

      let scheduledEmail = await prisma.scheduledEmail.findUnique({
        where: { idempotencyKey },
      });

      if (scheduledEmail) {
        deduplicatedCount++;
      } else {
        scheduledEmail = await prisma.scheduledEmail.create({
          data: {
            campaignId: campaign.id,
            senderId: selectedSender.id,
            recipientEmail,
            subject: body.subject,
            body: body.body,
            scheduledAt: itemScheduledAt,
            status: 'PENDING',
            idempotencyKey,
          },
        });

        const delayMs = Math.max(0, itemScheduledAt.getTime() - Date.now());
        const job = await addEmailJobToQueue(
          {
            scheduledEmailId: scheduledEmail.id,
            campaignId: campaign.id,
            senderId: selectedSender.id,
            senderName: selectedSender.name,
            senderEmail: selectedSender.email,
            recipientEmail,
            subject: body.subject,
            body: body.body,
            scheduledAt: itemScheduledAt.toISOString(),
            idempotencyKey,
          },
          delayMs
        );

        scheduledEmail = await prisma.scheduledEmail.update({
          where: { id: scheduledEmail.id },
          data: { bullmqJobId: job.id },
        });
      }

      results.push({
        id: scheduledEmail.id,
        recipientEmail: scheduledEmail.recipientEmail,
        senderId: scheduledEmail.senderId,
        scheduledAt: scheduledEmail.scheduledAt,
        status: scheduledEmail.status,
        idempotencyKey: scheduledEmail.idempotencyKey,
        bullmqJobId: scheduledEmail.bullmqJobId,
      });
    }

    await reconcileCampaignStatus(campaign.id);

    return res.status(201).json({
      success: true,
      message: `Scheduled ${results.length - deduplicatedCount} new email(s) across ${senders.length} sender(s).`,
      campaignId: campaign.id,
      batchId: sourceBatchId,
      scheduledCount: results.length,
      deduplicatedCount,
      invalidCount: invalidEmails.length,
      duplicateCount,
      invalidEmails,
      data: results,
    });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        details: error.errors,
      });
    }
    const message = error instanceof Error ? error.message : 'Internal Server Error';
    console.error('Error in scheduleEmailsHandler:', error);
    return res.status(500).json({ success: false, error: message });
  }
}

export async function getScheduledEmailsHandler(req: Request, res: Response) {
  try {
    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    const limitParam = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 200;
    const take = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 1000) : 200;

    const scheduled = await prisma.scheduledEmail.findMany({
      where: {
        status: { in: ['PENDING', 'PROCESSING'] },
        ...(campaignId ? { campaignId } : {}),
      },
      include: {
        sender: true,
        campaign: { select: { id: true, name: true } },
      },
      orderBy: { scheduledAt: 'asc' },
      take,
    });

    return res.json({ success: true, data: scheduled });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch scheduled emails';
    return res.status(500).json({ success: false, error: message });
  }
}

export async function getSentEmailsHandler(req: Request, res: Response) {
  try {
    const campaignId = typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    const limitParam = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 200;
    const take = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 1000) : 200;

    const sent = await prisma.scheduledEmail.findMany({
      where: {
        status: { in: ['SENT', 'FAILED'] },
        ...(campaignId ? { campaignId } : {}),
      },
      include: {
        sender: true,
        campaign: { select: { id: true, name: true } },
        sendLogs: {
          orderBy: { attemptedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { updatedAt: 'desc' },
      take,
    });

    return res.json({ success: true, data: sent });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch sent emails';
    return res.status(500).json({ success: false, error: message });
  }
}

export async function getStatsHandler(req: Request, res: Response) {
  try {
    const [
      pendingCount,
      processingCount,
      sentCount,
      failedCount,
      totalCampaigns,
      activeCampaigns,
      completedCampaigns,
      senders,
      senderGrouped,
    ] = await Promise.all([
      prisma.scheduledEmail.count({ where: { status: 'PENDING' } }),
      prisma.scheduledEmail.count({ where: { status: 'PROCESSING' } }),
      prisma.scheduledEmail.count({ where: { status: 'SENT' } }),
      prisma.scheduledEmail.count({ where: { status: 'FAILED' } }),
      prisma.campaign.count(),
      prisma.campaign.count({ where: { status: { in: ['SCHEDULED', 'PROCESSING'] } } }),
      prisma.campaign.count({ where: { status: 'COMPLETED' } }),
      prisma.sender.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.scheduledEmail.groupBy({
        by: ['senderId', 'status'],
        _count: { _all: true },
      }),
    ]);

    const quotaMap = await rateLimiterService.getSendersQuotaMap(senders.map((s) => s.id));

    const senderCountsMap: Record<
      string,
      { pending: number; processing: number; sent: number; failed: number }
    > = {};
    for (const s of senders) {
      senderCountsMap[s.id] = { pending: 0, processing: 0, sent: 0, failed: 0 };
    }
    for (const row of senderGrouped) {
      const bucket = senderCountsMap[row.senderId];
      if (!bucket) continue;
      if (row.status === 'PENDING') bucket.pending = row._count._all;
      else if (row.status === 'PROCESSING') bucket.processing = row._count._all;
      else if (row.status === 'SENT') bucket.sent = row._count._all;
      else if (row.status === 'FAILED') bucket.failed = row._count._all;
    }

    const senderStats = senders.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      isActive: s.isActive,
      ...senderCountsMap[s.id],
      hourlyQuota: quotaMap[s.id] || {
        senderId: s.id,
        sentThisHour: 0,
        hourlyLimit: config.maxEmailsPerHourPerSender,
        remaining: config.maxEmailsPerHourPerSender,
        resetsAt: new Date().toISOString(),
      },
    }));

    const totalEmails = pendingCount + processingCount + sentCount + failedCount;

    return res.json({
      success: true,
      data: {
        totalCampaigns,
        activeCampaigns,
        completedCampaigns,
        totalEmails,
        totalScheduled: totalEmails,
        scheduled: pendingCount + processingCount,
        pending: pendingCount,
        processing: processingCount,
        sent: sentCount,
        failed: failedCount,
        sendersCount: senders.length,
        config: {
          hourlyLimitPerSender: config.maxEmailsPerHourPerSender,
          minDelayMs: config.minDelayBetweenSendsMs,
          workerConcurrency: config.workerConcurrency,
        },
        senderStats,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load telemetry stats';
    return res.status(500).json({ success: false, error: message });
  }
}

export async function getCampaignsHandler(req: Request, res: Response) {
  try {
    const campaigns = await listCampaignsWithStats();
    return res.json({ success: true, data: campaigns });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch campaigns';
    return res.status(500).json({ success: false, error: message });
  }
}

export async function getSendersHandler(req: Request, res: Response) {
  try {
    let senders = await prisma.sender.findMany({ orderBy: { createdAt: 'asc' } });

    if (senders.length === 0) {
      await prisma.sender.createMany({
        data: [
          {
            name: 'Alex Rivers (Growth Lead)',
            email: 'alex.rivers@mailengine.io',
            smtpIdentity: 'ethereal-1',
          },
          {
            name: 'Sarah Chen (Sales Ops)',
            email: 'sarah.chen@mailengine.io',
            smtpIdentity: 'ethereal-2',
          },
          {
            name: 'David Miller (Outreach)',
            email: 'david.miller@mailengine.io',
            smtpIdentity: 'ethereal-3',
          },
        ],
      });
      senders = await prisma.sender.findMany({ orderBy: { createdAt: 'asc' } });
    }

    const quotaMap = await rateLimiterService.getSendersQuotaMap(senders.map((s) => s.id));
    const enriched = senders.map((s) => ({
      ...s,
      hourlyQuota: quotaMap[s.id],
    }));

    return res.json({ success: true, data: enriched });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch senders';
    return res.status(500).json({ success: false, error: message });
  }
}

export async function createSenderHandler(req: Request, res: Response) {
  try {
    const createSenderSchema = z.object({
      name: z.string().trim().min(1, 'Sender name is required').max(120),
      email: z.string().trim().email('Valid sender email is required').toLowerCase(),
    });

    const body = createSenderSchema.parse(req.body);

    const existing = await prisma.sender.findUnique({ where: { email: body.email } });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: `A sender account with email ${body.email} already exists.`,
      });
    }

    const sender = await prisma.sender.create({
      data: {
        name: body.name,
        email: body.email,
        smtpIdentity: 'ethereal-custom',
      },
    });

    const hourlyQuota = await rateLimiterService.getSenderQuota(sender.id);
    return res.status(201).json({ success: true, data: { ...sender, hourlyQuota } });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: error.errors[0]?.message || 'Validation error',
        details: error.errors,
      });
    }
    const message = error instanceof Error ? error.message : 'Failed to create sender';
    return res.status(400).json({ success: false, error: message });
  }
}
