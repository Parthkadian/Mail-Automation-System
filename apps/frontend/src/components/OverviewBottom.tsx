'use client';

import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  Zap,
  CalendarClock,
  Send,
  Users,
} from 'lucide-react';
import { CampaignRecord, SenderStatRecord } from '@/lib/api';
import { ScheduledEmailItem } from '@/components/ScheduledTable';

interface OverviewBottomProps {
  campaigns: CampaignRecord[];
  scheduledEmails: ScheduledEmailItem[];
  senderStats: SenderStatRecord[];
  onSelectCampaign: (campaignId: string, targetTab: 'scheduled' | 'sent') => void;
  onViewAllCampaigns: () => void;
}

export default function OverviewBottom({
  campaigns,
  scheduledEmails,
  senderStats,
  onSelectCampaign,
  onViewAllCampaigns,
}: OverviewBottomProps) {
  const columns = [
    {
      title: 'Scheduled',
      items: campaigns.filter((c) => c.status === 'SCHEDULED'),
      headerBg: 'bg-violet-50/90 border-violet-100 text-violet-800',
      badgeBg: 'bg-white text-violet-700',
      icon: Clock,
    },
    {
      title: 'Processing',
      items: campaigns.filter((c) => c.status === 'PROCESSING'),
      headerBg: 'bg-sky-50/90 border-sky-100 text-sky-800',
      badgeBg: 'bg-white text-sky-700',
      icon: Zap,
    },
    {
      title: 'Completed',
      items: campaigns.filter((c) => c.status === 'COMPLETED'),
      headerBg: 'bg-emerald-50/90 border-emerald-100 text-emerald-800',
      badgeBg: 'bg-white text-emerald-700',
      icon: CheckCircle2,
    },
    {
      title: 'Attention',
      items: campaigns.filter(
        (c) =>
          c.status === 'PARTIAL_FAILURE' ||
          c.status === 'FAILED' ||
          c.status === 'CANCELLED'
      ),
      headerBg: 'bg-amber-50/90 border-amber-100 text-amber-800',
      badgeBg: 'bg-white text-amber-700',
      icon: AlertTriangle,
    },
  ];

  const sortedSenders = [...senderStats].sort((a, b) => b.sent - a.sent);
  const maxSenderSent = Math.max(1, ...sortedSenders.map((s) => s.sent));
  const upcomingDispatches = scheduledEmails.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Campaign Pipeline (Kanban Cards matching reference) */}
      <div className="enterprise-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Campaign Pipeline</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live campaign stages grouped by execution status
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAllCampaigns}
            className="text-xs font-semibold text-violet-600 hover:text-violet-700"
          >
            View All Campaigns →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {columns.map((col) => {
            const Icon = col.icon;
            const totalRecipients = col.items.reduce(
              (sum, c) => sum + c.validRecipients,
              0
            );

            return (
              <div
                key={col.title}
                className={`rounded-2xl border p-3 ${col.headerBg} flex flex-col min-h-[180px]`}
              >
                <div className="flex items-center justify-between mb-2 px-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Icon className="w-3.5 h-3.5" />
                    <span>{col.title}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold shadow-xs ${col.badgeBg}`}
                  >
                    {col.items.length}
                  </span>
                </div>
                <div className="text-[11px] opacity-80 px-1 mb-3 font-medium">
                  {totalRecipients} valid recipient(s)
                </div>

                <div className="space-y-2 flex-1">
                  {col.items.length === 0 ? (
                    <div className="rounded-xl bg-white/60 border border-white/80 p-3 text-center text-[11px] text-slate-400">
                      No campaigns in {col.title.toLowerCase()}
                    </div>
                  ) : (
                    col.items.slice(0, 3).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          onSelectCampaign(
                            c.id,
                            c.counts.pending + c.counts.processing > 0 ? 'scheduled' : 'sent'
                          )
                        }
                        className="w-full text-left rounded-xl bg-white/95 hover:bg-white border border-slate-200/70 p-3 shadow-xs transition-all"
                      >
                        <div className="text-xs font-semibold text-slate-800 truncate">
                          {c.name}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                          <span>
                            {c.counts.sent}/{c.counts.totalScheduled} sent
                          </span>
                          <span className="font-semibold text-violet-600">
                            {c.counts.progressPercent}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                          <div
                            className="h-full bg-violet-500 rounded-full"
                            style={{ width: `${c.counts.progressPercent}%` }}
                          />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Row: Dispatch Timeline + Sender Delivery Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Upcoming Dispatch Schedule */}
        <div className="enterprise-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-violet-600" />
                <span>Upcoming Dispatch Schedule</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Next emails queued in BullMQ for delivery
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
              {scheduledEmails.length} queued
            </span>
          </div>

          {upcomingDispatches.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              <Send className="w-7 h-7 mx-auto mb-2 text-slate-300" />
              No upcoming dispatches in queue.
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingDispatches.map((item) => {
                const dt = new Date(item.scheduledAt);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/80 border border-slate-200/70"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {item.recipientEmail}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {item.subject} • From {item.sender.name}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] font-mono font-semibold text-violet-700">
                        {dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {dt.toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sender Delivery & Hourly Quota Leaderboard */}
        <div className="enterprise-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Sender Delivery &amp; Hourly Quotas</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Independent 10/hr Redis rate limits &amp; total delivered emails
              </p>
            </div>
          </div>

          {sortedSenders.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No sender accounts configured yet.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedSenders.map((sender, idx) => {
                const used = sender.hourlyQuota?.sentThisHour ?? 0;
                const limit = sender.hourlyQuota?.hourlyLimit ?? 10;
                const barPct = Math.round((sender.sent / maxSenderSent) * 100);
                const initials = sender.name
                  .split(' ')
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('');

                return (
                  <div
                    key={sender.id}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/60"
                  >
                    <span className="w-5 h-5 rounded-full bg-violet-100 text-violet-700 text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {initials || 'S'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 truncate">
                          {sender.name}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                          {sender.sent} sent •{' '}
                          <span className="text-violet-700">
                            {used}/{limit} hr
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200/70 rounded-full overflow-hidden mt-1.5">
                        <div
                          className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 rounded-full transition-all"
                          style={{ width: `${Math.max(sender.sent > 0 ? 8 : 0, barPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
