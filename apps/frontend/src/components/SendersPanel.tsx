'use client';

import { useState } from 'react';
import { Users, Plus, ShieldCheck, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { apiClient, SenderStatRecord } from '@/lib/api';

interface SendersPanelProps {
  senderStats: SenderStatRecord[];
  isLoading: boolean;
  onSenderCreated: () => void;
}

export default function SendersPanel({
  senderStats,
  isLoading,
  onSenderCreated,
}: SendersPanelProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleAddSender = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!name.trim()) {
      setErrorMsg('Sender display name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setErrorMsg('Please enter a valid sender email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      await apiClient.post('/senders', { name: name.trim(), email: email.trim() });
      setSuccessMsg(`Added sender account ${email.trim()}.`);
      setName('');
      setEmail('');
      onSenderCreated();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setErrorMsg(apiErr.response?.data?.error || apiErr.message || 'Failed to add sender.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add New Sender Account Card */}
      <div className="enterprise-panel rounded-2xl p-5">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-violet-600" />
            <span>Add Sender Identity</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Each sender tracks its own independent hourly rate limit in Redis.
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleAddSender} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Sender Name (e.g. Jordan Lee)"
            className="enterprise-input rounded-xl px-3.5 py-2.5 text-xs"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="sender@company.com"
            className="enterprise-input rounded-xl px-3.5 py-2.5 text-xs"
          />
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center justify-center gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60 text-white py-2.5 px-4 rounded-xl text-xs font-semibold transition-all shadow-soft"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Adding...' : 'Add Sender Account'}</span>
          </button>
        </form>
      </div>

      {/* Sender-Level Delivery & Rate Limit Table */}
      <div className="enterprise-panel rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200/80">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Sender-Level Delivery &amp; Hourly Rate Limits</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time delivery breakdown and independent UTC hourly quota usage per sender.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50/90 uppercase text-[11px] tracking-wider text-slate-500 border-b border-slate-200/80">
              <tr>
                <th className="py-3 px-4 font-semibold">Sender Account</th>
                <th className="py-3 px-4 font-semibold">Hourly Quota Usage</th>
                <th className="py-3 px-4 font-semibold">Sent</th>
                <th className="py-3 px-4 font-semibold">Pending</th>
                <th className="py-3 px-4 font-semibold">Failed</th>
                <th className="py-3 px-4 font-semibold">Window Reset</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading sender metrics...
                  </td>
                </tr>
              ) : senderStats.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No sender accounts configured yet.
                  </td>
                </tr>
              ) : (
                senderStats.map((sender) => {
                  const used = sender.hourlyQuota?.sentThisHour ?? 0;
                  const limit = sender.hourlyQuota?.hourlyLimit ?? 10;
                  const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));
                  const isAtLimit = used >= limit;
                  const resetDate = sender.hourlyQuota?.resetsAt
                    ? new Date(sender.hourlyQuota.resetsAt)
                    : null;

                  return (
                    <tr key={sender.id} className="hover:bg-violet-50/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{sender.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{sender.email}</div>
                      </td>
                      <td className="py-3.5 px-4 min-w-[190px]">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span
                            className={`font-semibold ${
                              isAtLimit ? 'text-amber-600' : 'text-slate-800'
                            }`}
                          >
                            {used} / {limit} emails
                          </span>
                          <span className="text-slate-500">
                            {Math.max(0, limit - used)} remaining
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all rounded-full ${
                              isAtLimit
                                ? 'bg-amber-500'
                                : pct >= 70
                                ? 'bg-sky-500'
                                : 'bg-violet-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-emerald-600">{sender.sent}</td>
                      <td className="py-3.5 px-4 font-bold text-amber-600">
                        {sender.pending + sender.processing}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-rose-600">{sender.failed}</td>
                      <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                        {resetDate ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {resetDate.toLocaleTimeString()}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
