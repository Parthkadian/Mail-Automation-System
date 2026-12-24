import { CampaignStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';

export async function reconcileCampaignStatus(campaignId: string): Promise<CampaignStatus | null> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: { id: true, status: true },
  });

  if (!campaign) return null;

  const grouped = await prisma.scheduledEmail.groupBy({
    by: ['status'],
    where: { campaignId },
    _count: { _all: true },
  });

  const counts = {
    PENDING: 0,
    PROCESSING: 0,
    SENT: 0,
    FAILED: 0,
    CANCELLED: 0,
  };

  for (const row of grouped) {
    counts[row.status] = row._count._all;
  }

  let nextStatus: CampaignStatus = 'SCHEDULED';
  const activeCount = counts.PENDING + counts.PROCESSING;

  if (activeCount === 0) {
    if (counts.SENT > 0 && counts.FAILED === 0) {
      nextStatus = 'COMPLETED';
    } else if (counts.SENT > 0 && counts.FAILED > 0) {
      nextStatus = 'PARTIAL_FAILURE';
    } else if (counts.SENT === 0 && counts.FAILED > 0) {
      nextStatus = 'FAILED';
    } else if (counts.CANCELLED > 0) {
      nextStatus = 'CANCELLED';
    }
  } else if (counts.PROCESSING > 0 || counts.SENT > 0 || counts.FAILED > 0) {
    nextStatus = 'PROCESSING';
  }

  if (campaign.status !== nextStatus) {
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: nextStatus },
    });
  }

  return nextStatus;
}

export async function reconcileAllActiveCampaigns(): Promise<number> {
  const activeCampaigns = await prisma.campaign.findMany({
    where: { status: { in: ['SCHEDULED', 'PROCESSING'] } },
    select: { id: true, status: true },
  });

  let updated = 0;
  for (const campaign of activeCampaigns) {
    const nextStatus = await reconcileCampaignStatus(campaign.id);
    if (nextStatus && nextStatus !== campaign.status) {
      updated++;
    }
  }
  return updated;
}

export async function listCampaignsWithStats() {
  const campaigns = await prisma.campaign.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  if (campaigns.length === 0) return [];

  const campaignIds = campaigns.map((c) => c.id);
  const grouped = await prisma.scheduledEmail.groupBy({
    by: ['campaignId', 'status'],
    where: { campaignId: { in: campaignIds } },
    _count: { _all: true },
  });

  const statsMap: Record<
    string,
    { pending: number; processing: number; sent: number; failed: number; cancelled: number }
  > = {};

  for (const id of campaignIds) {
    statsMap[id] = { pending: 0, processing: 0, sent: 0, failed: 0, cancelled: 0 };
  }

  for (const row of grouped) {
    if (!row.campaignId || !statsMap[row.campaignId]) continue;
    const target = statsMap[row.campaignId];
    if (row.status === 'PENDING') target.pending = row._count._all;
    else if (row.status === 'PROCESSING') target.processing = row._count._all;
    else if (row.status === 'SENT') target.sent = row._count._all;
    else if (row.status === 'FAILED') target.failed = row._count._all;
    else if (row.status === 'CANCELLED') target.cancelled = row._count._all;
  }

  return campaigns.map((c) => {
    const counts = statsMap[c.id];
    const totalScheduled =
      counts.pending + counts.processing + counts.sent + counts.failed + counts.cancelled;
    const completed = counts.sent + counts.failed + counts.cancelled;
    const progressPercent = totalScheduled > 0 ? Math.round((completed / totalScheduled) * 100) : 0;

    let invalidEmails: string[] = [];
    if (c.invalidEmailsJson) {
      try {
        invalidEmails = JSON.parse(c.invalidEmailsJson);
      } catch {
        invalidEmails = [];
      }
    }

    return {
      ...c,
      invalidEmails,
      counts: {
        ...counts,
        totalScheduled,
        completed,
        progressPercent,
      },
    };
  });
}
