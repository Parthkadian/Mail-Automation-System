'use client';

import {
  Megaphone,
  Mail,
  Clock,
  Send,
  AlertTriangle,
  CalendarClock,
} from 'lucide-react';
import { DashboardStats } from '@/lib/api';

interface StatsCardsProps {
  stats: DashboardStats;
}

function MiniSparkline({ color, points }: { color: string; points: string }) {
  return (
    <svg className="w-16 h-8 shrink-0" viewBox="0 0 64 32" fill="none" aria-hidden="true">
      <path
        d={points}
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function StatsCards({ stats }: StatsCardsProps) {
  const deliveryRate =
    stats.sent + stats.failed > 0
      ? Math.round((stats.sent / (stats.sent + stats.failed)) * 100)
      : 100;

  const cards = [
    {
      title: 'Total Campaigns',
      value: stats.totalCampaigns,
      badge: `${stats.activeCampaigns} active`,
      badgeClass: 'text-violet-700 bg-violet-50',
      icon: Megaphone,
      iconClass: 'bg-violet-100 text-violet-600',
      sparkColor: '#8B5CF6',
      sparkPath: 'M4 24 C14 22, 20 14, 30 16 C40 18, 48 8, 60 6',
    },
    {
      title: 'Total Emails',
      value: stats.totalEmails,
      badge: `${stats.sendersCount} senders`,
      badgeClass: 'text-emerald-700 bg-emerald-50',
      icon: Mail,
      iconClass: 'bg-emerald-100 text-emerald-600',
      sparkColor: '#10B981',
      sparkPath: 'M4 26 C14 20, 24 22, 34 12 C44 6, 52 10, 60 4',
    },
    {
      title: 'Scheduled Emails',
      value: stats.scheduled,
      badge: `${stats.processing} active`,
      badgeClass: 'text-sky-700 bg-sky-50',
      icon: CalendarClock,
      iconClass: 'bg-sky-100 text-sky-600',
      sparkColor: '#0EA5E9',
      sparkPath: 'M4 20 C16 24, 24 14, 36 16 C46 18, 52 10, 60 8',
    },
    {
      title: 'Pending Emails',
      value: stats.pending,
      badge: 'Queued',
      badgeClass: 'text-amber-700 bg-amber-50',
      icon: Clock,
      iconClass: 'bg-amber-100 text-amber-600',
      sparkColor: '#F59E0B',
      sparkPath: 'M4 18 C16 14, 26 22, 38 14 C48 10, 54 16, 60 10',
    },
    {
      title: 'Successfully Sent',
      value: stats.sent,
      badge: `${deliveryRate}% success`,
      badgeClass: 'text-emerald-700 bg-emerald-50',
      icon: Send,
      iconClass: 'bg-emerald-100 text-emerald-600',
      sparkColor: '#10B981',
      sparkPath: 'M4 26 C16 22, 26 16, 36 12 C46 8, 54 6, 60 4',
    },
    {
      title: 'Failed Emails',
      value: stats.failed,
      badge: stats.failed > 0 ? 'Needs review' : 'Healthy',
      badgeClass: stats.failed > 0 ? 'text-rose-700 bg-rose-50' : 'text-slate-600 bg-slate-100',
      icon: AlertTriangle,
      iconClass: 'bg-rose-100 text-rose-600',
      sparkColor: '#F43F5E',
      sparkPath: 'M4 12 C16 14, 26 20, 38 18 C48 16, 54 24, 60 22',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.title}
            className="enterprise-card rounded-2xl p-4 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-soft"
          >
            <div className="flex items-center gap-2.5 mb-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${c.iconClass}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-xs font-medium text-slate-500 leading-tight">
                {c.title}
              </span>
            </div>

            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums">
                  {c.value.toLocaleString()}
                </div>
                <span
                  className={`inline-block mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${c.badgeClass}`}
                >
                  {c.badge}
                </span>
              </div>
              <MiniSparkline color={c.sparkColor} points={c.sparkPath} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
