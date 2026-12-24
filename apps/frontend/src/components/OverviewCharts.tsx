'use client';

import { useMemo } from 'react';
import { DashboardStats } from '@/lib/api';
import { ScheduledEmailItem } from '@/components/ScheduledTable';
import { SentEmailItem } from '@/components/SentTable';

interface OverviewChartsProps {
  stats: DashboardStats;
  scheduledEmails: ScheduledEmailItem[];
  sentEmails: SentEmailItem[];
}

export default function OverviewCharts({
  stats,
  scheduledEmails,
  sentEmails,
}: OverviewChartsProps) {
  // Build real timeline buckets from sent + scheduled emails across the last 6 hours or days
  const chartBuckets = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ label: string; count: number }> = [];

    for (let i = 5; i >= 0; i--) {
      const slot = new Date(now.getTime() - i * 3600 * 1000);
      const label = slot.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      buckets.push({ label, count: 0 });
    }

    const allEvents = [
      ...sentEmails.map((e) => new Date(e.sentAt || e.updatedAt).getTime()),
      ...scheduledEmails.map((e) => new Date(e.scheduledAt).getTime()),
    ];

    for (const ts of allEvents) {
      if (Number.isNaN(ts)) continue;
      const diffHours = Math.floor((now.getTime() - ts) / 3600000);
      if (diffHours >= 0 && diffHours <= 5) {
        const idx = 5 - diffHours;
        if (buckets[idx]) buckets[idx].count += 1;
      } else if (diffHours < 0) {
        // Upcoming scheduled emails count into the latest bucket edge
        buckets[5].count += 1;
      }
    }

    return buckets;
  }, [sentEmails, scheduledEmails]);

  const maxBucket = Math.max(4, ...chartBuckets.map((b) => b.count));
  const width = 560;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = chartBuckets.map((b, i) => {
    const x = padX + (i / Math.max(1, chartBuckets.length - 1)) * innerW;
    const y = padY + innerH - (b.count / maxBucket) * innerH;
    return { x, y, ...b };
  });

  const linePath = coords
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    padY + innerH
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;

  // Donut Chart Calculations
  const total = Math.max(0, stats.totalEmails);
  const slices = [
    { label: 'Sent', value: stats.sent, color: '#10B981', dot: 'bg-emerald-500' },
    { label: 'Pending', value: stats.pending, color: '#F59E0B', dot: 'bg-amber-500' },
    { label: 'Processing', value: stats.processing, color: '#8B5CF6', dot: 'bg-violet-500' },
    { label: 'Failed', value: stats.failed, color: '#F43F5E', dot: 'bg-rose-500' },
  ];

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
      {/* Left 2/3: Delivery Activity Area Chart */}
      <div className="lg:col-span-2 enterprise-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Delivery Activity</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Total processed &amp; scheduled volume:{' '}
              <span className="font-semibold text-slate-800">{stats.totalEmails}</span> emails
              across {stats.totalCampaigns} campaign(s)
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-violet-50 text-violet-700 text-[11px] font-semibold border border-violet-100">
            Last 6 Hours &amp; Upcoming
          </span>
        </div>

        <div className="w-full overflow-hidden">
          <svg viewBox={`0 0 ${width} ${height + 24}`} className="w-full h-52">
            <defs>
              <linearGradient id="mailengineArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((step) => {
              const y = padY + innerH * step;
              const val = Math.round(maxBucket * (1 - step));
              return (
                <g key={step}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={width - padX}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={4}
                    y={y + 4}
                    fontSize="10"
                    fill="#94A3B8"
                    fontFamily="sans-serif"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            <path d={areaPath} fill="url(#mailengineArea)" />
            <path
              d={linePath}
              fill="none"
              stroke="#7C3AED"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {coords.map((p, idx) => (
              <g key={idx}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="4"
                  fill="#FFFFFF"
                  stroke="#7C3AED"
                  strokeWidth="2.2"
                />
                <text
                  x={p.x}
                  y={height + 12}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748B"
                  fontFamily="sans-serif"
                >
                  {p.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* Right 1/3: Emails by Status Donut Chart */}
      <div className="enterprise-panel rounded-2xl p-5 flex flex-col justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">Emails by Status</h2>
          <p className="text-xs text-slate-500 mt-0.5">Live queue &amp; delivery distribution</p>
        </div>

        <div className="flex items-center justify-between gap-4 my-4">
          <div className="relative w-36 h-36 shrink-0">
            <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth="16"
              />
              {total > 0 &&
                slices.map((slice) => {
                  if (slice.value <= 0) return null;
                  const segLength = (slice.value / total) * circumference;
                  const dashArray = `${segLength} ${circumference - segLength}`;
                  const dashOffset = -runningOffset;
                  runningOffset += segLength;

                  return (
                    <circle
                      key={slice.label}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={slice.color}
                      strokeWidth="16"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {total}
              </span>
              <span className="text-[11px] font-medium text-slate-400">Emails</span>
            </div>
          </div>

          <div className="flex-1 space-y-2.5">
            {slices.map((slice) => {
              const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
              return (
                <div
                  key={slice.label}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="flex items-center gap-2 text-slate-600 font-medium">
                    <span className={`w-2.5 h-2.5 rounded-full ${slice.dot}`} />
                    <span>{slice.label}</span>
                  </span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {pct}% <span className="text-slate-400 font-normal">({slice.value})</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>Hourly Limit</span>
          <span className="font-semibold text-violet-700">
            {stats.config?.hourlyLimitPerSender ?? 10} emails / sender / hr
          </span>
        </div>
      </div>
    </div>
  );
}
