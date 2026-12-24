'use client';

import { useState } from 'react';
import { Send, Search, ExternalLink, CheckCircle2, XCircle } from 'lucide-react';

export interface SentEmailItem {
  id: string;
  recipientEmail: string;
  subject: string;
  scheduledAt: string;
  updatedAt: string;
  sentAt?: string | null;
  lastError?: string | null;
  status: 'SENT' | 'FAILED';
  campaignId?: string | null;
  campaign?: { id: string; name: string } | null;
  sender: {
    name: string;
    email: string;
  };
  sendLogs: Array<{
    id: string;
    attemptedAt: string;
    attemptNumber: number;
    status: 'SENT' | 'FAILED';
    error?: string | null;
    previewUrl?: string | null;
  }>;
}

interface SentTableProps {
  emails: SentEmailItem[];
  isLoading: boolean;
  globalSearch?: string;
}

export default function SentTable({
  emails,
  isLoading,
  globalSearch = '',
}: SentTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const query = (searchTerm || globalSearch).trim().toLowerCase();

  const filteredEmails = emails.filter(
    (item) =>
      !query ||
      item.recipientEmail.toLowerCase().includes(query) ||
      item.subject.toLowerCase().includes(query) ||
      item.sender.email.toLowerCase().includes(query) ||
      (item.campaign?.name || '').toLowerCase().includes(query)
  );

  return (
    <div className="enterprise-panel rounded-2xl overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Send className="w-4 h-4 text-emerald-600" />
            <span>Delivery Execution Logs</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Completed and failed deliveries with Ethereal SMTP preview links and diagnostics.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter recipient, subject, campaign..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full enterprise-input rounded-xl pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-700">
          <thead className="bg-slate-50/90 uppercase text-[11px] tracking-wider text-slate-500 border-b border-slate-200/80">
            <tr>
              <th className="py-3 px-4 font-semibold">Recipient</th>
              <th className="py-3 px-4 font-semibold">Subject &amp; Campaign</th>
              <th className="py-3 px-4 font-semibold">Sender</th>
              <th className="py-3 px-4 font-semibold">Processed At</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold">Preview / Diagnostics</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500">
                  <div className="inline-flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
                    <span>Loading delivery logs...</span>
                  </div>
                </td>
              </tr>
            ) : filteredEmails.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500">
                  <Send className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="font-semibold text-slate-700">No completed deliveries recorded yet</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Ethereal preview URLs and delivery outcomes appear here after processing.
                  </p>
                </td>
              </tr>
            ) : (
              filteredEmails.map((item) => {
                const latestLog = item.sendLogs[0];
                const processedDate = new Date(item.sentAt || item.updatedAt);
                const failureReason = latestLog?.error || item.lastError;

                return (
                  <tr key={item.id} className="hover:bg-violet-50/40 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {item.recipientEmail}
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="truncate font-medium text-slate-800">{item.subject}</div>
                      {item.campaign?.name && (
                        <div className="text-[10px] text-slate-500 truncate mt-0.5">
                          Campaign: {item.campaign.name}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-violet-700">{item.sender.name}</span>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {item.sender.email}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {processedDate.toLocaleDateString()} {processedDate.toLocaleTimeString()}
                    </td>
                    <td className="py-3.5 px-4">
                      {item.status === 'SENT' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>SENT</span>
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"
                          title={failureReason || 'Delivery failed'}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>FAILED</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {latestLog?.previewUrl ? (
                        <a
                          href={latestLog.previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 text-xs font-semibold transition-colors"
                        >
                          <span>Ethereal Preview</span>
                          <ExternalLink className="w-3.5 h-3.5 text-violet-600" />
                        </a>
                      ) : failureReason ? (
                        <span
                          className="text-[11px] text-rose-600 max-w-[220px] truncate block"
                          title={failureReason}
                        >
                          {failureReason}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">No preview URL</span>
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
  );
}
