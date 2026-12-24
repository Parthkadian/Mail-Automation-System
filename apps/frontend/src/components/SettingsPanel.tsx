'use client';

import { Database, Server, Mail, ShieldCheck, CheckCircle2, XCircle } from 'lucide-react';
import { HealthStatus } from '@/lib/api';

interface SettingsPanelProps {
  health: HealthStatus | null;
}

export default function SettingsPanel({ health }: SettingsPanelProps) {
  const checks = [
    {
      name: 'MySQL Database (Prisma)',
      ok: health?.checks.database ?? false,
      detail: 'Port 13306 • Persistent campaigns, senders, and send logs',
      icon: Database,
    },
    {
      name: 'Redis Queue & Rate Limiter',
      ok: health?.checks.redis ?? false,
      detail: 'Port 16379 • BullMQ delayed queue & atomic Lua hourly limiter',
      icon: Server,
    },
    {
      name: 'Ethereal / Nodemailer SMTP',
      ok: health?.checks.smtp ?? false,
      detail: 'Automated SMTP transport with preview links',
      icon: Mail,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="enterprise-panel rounded-2xl p-6">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
          <ShieldCheck className="w-4 h-4 text-violet-600" />
          <span>Infrastructure &amp; Engine Health</span>
        </h2>
        <p className="text-xs text-slate-500 mb-5">
          Live connectivity checks reported by the MailEngine Express API.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {checks.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.name}
                className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  {item.ok ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3" />
                      Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                      <XCircle className="w-3 h-3" />
                      Offline
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">{item.name}</div>
                  <div className="text-[11px] text-slate-500 mt-1">{item.detail}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="enterprise-panel rounded-2xl p-6">
        <h3 className="text-base font-bold text-slate-900 mb-1">Active Engine Configuration</h3>
        <p className="text-xs text-slate-500 mb-4">
          Runtime parameters loaded from environment variables.
        </p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
            <div className="text-[11px] text-slate-500 font-medium">Backend API Port</div>
            <div className="text-lg font-bold text-slate-900 mt-1 font-mono">
              {health?.config.port ?? 3001}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
            <div className="text-[11px] text-slate-500 font-medium">Per-Sender Hourly Limit</div>
            <div className="text-lg font-bold text-violet-700 mt-1 font-mono">
              {health?.config.perSenderHourlyLimit ?? 10} / hr
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
            <div className="text-[11px] text-slate-500 font-medium">Send Delay</div>
            <div className="text-lg font-bold text-slate-900 mt-1 font-mono">
              {health?.config.minDelayMsBetweenSends ?? 1000} ms
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5">
            <div className="text-[11px] text-slate-500 font-medium">Worker Concurrency</div>
            <div className="text-lg font-bold text-slate-900 mt-1 font-mono">
              {health?.config.workerConcurrency ?? 5} slots
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
