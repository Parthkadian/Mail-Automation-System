'use client';

import { Megaphone, Search, CheckCircle2, AlertTriangle, Clock, Filter } from 'lucide-react';
import { useState } from 'react';
import { CampaignRecord } from '@/lib/api';

interface CampaignsTableProps {
  campaigns: CampaignRecord[];
  isLoading: boolean;
  onSelectCampaign?: (campaignId: string, targetTab: 'scheduled' | 'sent') => void;
  globalSearch?: string;
}

const STATUS_BADGE: Record<CampaignRecord['status'], string> = {
  SCHEDULED: 'bg-amber-50 text-amber-700 border-amber-200',
  PROCESSING: 'bg-sky-50 text-sky-700 border-sky-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIAL_FAILURE: 'bg-orange-50 text-orange-700 border-orange-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function CampaignsTable({
  campaigns,
  isLoading,
  onSelectCampaign,
  globalSearch = '',
}: CampaignsTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const query = (searchTerm || globalSearch).trim().toLowerCase();

  const filtered = campaigns.filter(
    (c) =>
      !query ||
      c.name.toLowerCase().includes(query) ||
      c.subject.toLowerCase().includes(query)
  );

  return (
    <div className="enterprise-panel rounded-2xl overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-violet-600" />
            <span>Email Campaigns &amp; Progress</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track campaign execution, valid vs. invalid recipients, and completion rates.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter campaigns..."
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
              <th className="py-3 px-4 font-semibold">Campaign</th>
              <th className="py-3 px-4 font-semibold">Recipients</th>
              <th className="py-3 px-4 font-semibold">Delivery Progress</th>
              <th className="py-3 px-4 font-semibold">Scheduled Start</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500">
                  Loading campaigns...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-500">
                  <Megaphone className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="font-semibold text-slate-700">No email campaigns found</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Click &ldquo;New Campaign&rdquo; to upload a CSV/TXT list and schedule emails.
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((campaign) => {
                const scheduledDate = new Date(campaign.scheduledAt);
                const { sent, pending, processing, failed, progressPercent } = campaign.counts;

                return (
                  <tr key={campaign.id} className="hover:bg-violet-50/40 transition-colors">
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-semibold text-slate-900 truncate">{campaign.name}</div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        Subject: {campaign.subject}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-800">
                        {campaign.validRecipients} valid
                      </div>
                      {campaign.invalidRecipients > 0 && (
                        <div
                          className="text-[11px] text-amber-600 mt-0.5"
                          title={campaign.invalidEmails.join(', ')}
                        >
                          {campaign.invalidRecipients} invalid skipped
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 min-w-[210px]">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-slate-700 font-semibold">
                          {progressPercent}% complete
                        </span>
                        <span className="text-slate-500 font-mono">
                          {sent} sent / {pending + processing} queued / {failed} failed
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            failed > 0 && sent === 0
                              ? 'bg-rose-500'
                              : failed > 0
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {scheduledDate.toLocaleDateString()} {scheduledDate.toLocaleTimeString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          STATUS_BADGE[campaign.status]
                        }`}
                      >
                        {campaign.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3" />}
                        {(campaign.status === 'FAILED' || campaign.status === 'PARTIAL_FAILURE') && (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {(campaign.status === 'SCHEDULED' || campaign.status === 'PROCESSING') && (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>{campaign.status.replace('_', ' ')}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {onSelectCampaign && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectCampaign(
                              campaign.id,
                              pending + processing > 0 ? 'scheduled' : 'sent'
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-violet-50 text-slate-700 border border-slate-200 text-[11px] font-semibold transition-colors shadow-xs"
                        >
                          <Filter className="w-3 h-3 text-violet-600" />
                          <span>View Emails</span>
                        </button>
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
