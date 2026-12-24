'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import {
  Plus,
  Clock,
  AlertCircle,
  CheckCircle2,
  X,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import Sidebar, { NavTab } from '@/components/Sidebar';
import Header from '@/components/Header';
import StatsCards from '@/components/StatsCards';
import OverviewCharts from '@/components/OverviewCharts';
import OverviewBottom from '@/components/OverviewBottom';
import CampaignsTable from '@/components/CampaignsTable';
import ScheduledTable, { ScheduledEmailItem } from '@/components/ScheduledTable';
import SentTable, { SentEmailItem } from '@/components/SentTable';
import SendersPanel from '@/components/SendersPanel';
import SettingsPanel from '@/components/SettingsPanel';
import ComposeModal from '@/components/ComposeModal';
import {
  apiClient,
  CampaignRecord,
  DashboardStats,
  HealthStatus,
  SenderRecord,
} from '@/lib/api';

const INITIAL_STATS: DashboardStats = {
  totalCampaigns: 0,
  activeCampaigns: 0,
  completedCampaigns: 0,
  totalEmails: 0,
  totalScheduled: 0,
  scheduled: 0,
  pending: 0,
  processing: 0,
  sent: 0,
  failed: 0,
  sendersCount: 0,
  senderStats: [],
};

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Overview',
  campaigns: 'Campaigns',
  scheduled: 'Scheduled Queue',
  sent: 'Delivery Logs',
  senders: 'Senders & Quotas',
  settings: 'Engine Settings',
};

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { data: session, status: authStatus } = useSession();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [scheduledEmails, setScheduledEmails] = useState<ScheduledEmailItem[]>([]);
  const [sentEmails, setSentEmails] = useState<SentEmailItem[]>([]);
  const [senders, setSenders] = useState<SenderRecord[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const fetchData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const campaignQuery = selectedCampaignId ? `?campaignId=${selectedCampaignId}` : '';

      const [statsRes, campaignsRes, scheduledRes, sentRes, sendersRes, healthRes] =
        await Promise.all([
          apiClient.get('/emails/stats'),
          apiClient.get('/campaigns'),
          apiClient.get(`/emails/scheduled${campaignQuery}`),
          apiClient.get(`/emails/sent${campaignQuery}`),
          apiClient.get('/senders'),
          apiClient.get('/health').catch(() => null),
        ]);

      if (statsRes.data?.success) setStats(statsRes.data.data);
      if (campaignsRes.data?.success) setCampaigns(campaignsRes.data.data);
      if (scheduledRes.data?.success) setScheduledEmails(scheduledRes.data.data);
      if (sentRes.data?.success) setSentEmails(sentRes.data.data);
      if (sendersRes.data?.success) setSenders(sendersRes.data.data);
      if (healthRes?.data) setHealth(healthRes.data);

      setApiError(null);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach MailEngine backend API.';
      setApiError(`Backend telemetry unavailable: ${message}`);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedCampaignId]);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      fetchData();
      const interval = setInterval(fetchData, 4000);
      return () => clearInterval(interval);
    }
  }, [authStatus, fetchData]);

  const handleSelectCampaign = (campaignId: string, targetTab: 'scheduled' | 'sent') => {
    setSelectedCampaignId(campaignId);
    setActiveTab(targetTab);
  };

  if (authStatus === 'loading') {
    return (
      <div className="min-h-screen text-slate-500 flex items-center justify-center text-sm">
        Verifying session...
      </div>
    );
  }

  const firstName =
    session?.user?.name?.split(' ')[0] ||
    session?.user?.email?.split('@')[0] ||
    'Operator';

  const hourlyLimit = stats.config?.hourlyLimitPerSender ?? 10;
  const selectedCampaignName = selectedCampaignId
    ? campaigns.find((c) => c.id === selectedCampaignId)?.name || selectedCampaignId
    : null;

  return (
    <div className="min-h-screen flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'overview' || tab === 'campaigns') {
            setSelectedCampaignId(null);
          }
        }}
        counts={{
          campaigns: stats.totalCampaigns,
          scheduled: stats.scheduled,
          sent: stats.sent + stats.failed,
          senders: stats.sendersCount,
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          sectionTitle={TAB_TITLES[activeTab]}
          searchQuery={globalSearch}
          onSearchChange={setGlobalSearch}
          onRefresh={fetchData}
          isRefreshing={isRefreshing}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          pendingCount={stats.pending}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full">
          {/* Hero Greeting Banner (inspired by reference aesthetic) */}
          <div className="relative overflow-hidden rounded-3xl enterprise-panel p-6 sm:p-7 mb-6 bg-gradient-to-r from-white/95 via-violet-50/60 to-emerald-50/60">
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[11px] font-semibold mb-3">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>MailEngine Active • {hourlyLimit}/hr Sender Quota Enforced</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  {getTimeGreeting()}, {firstName}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
                  Here&apos;s what&apos;s happening across your email campaigns, BullMQ delayed queues, and sender quotas today.
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsComposeOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-soft transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Campaign</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('scheduled')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold shadow-xs transition-colors"
                  >
                    <Clock className="w-4 h-4 text-violet-600" />
                    <span>View Queue ({stats.scheduled})</span>
                  </button>
                </div>
              </div>

              {/* Crisp Abstract SaaS Vector Cluster */}
              <div className="hidden md:flex items-center gap-3 shrink-0 pr-2">
                <div className="w-36 h-28 rounded-2xl bg-white/85 border border-violet-100 shadow-soft p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center">
                      <Mail className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Live
                    </span>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">Delivered</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums">
                      {stats.sent} emails
                    </div>
                  </div>
                </div>

                <div className="w-36 h-28 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-soft p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                      <Send className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-semibold bg-white/20 px-2 py-0.5 rounded-full">
                      BullMQ
                    </span>
                  </div>
                  <div>
                    <div className="text-[10px] text-violet-100">Active Senders</div>
                    <div className="text-lg font-bold tabular-nums">
                      {stats.sendersCount} accounts
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Success / Error Alerts */}
          {bannerSuccess && (
            <div className="mb-5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{bannerSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerSuccess(null)}
                className="text-emerald-600 hover:text-emerald-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {apiError && (
            <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={fetchData}
                className="px-3 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-semibold"
              >
                Retry
              </button>
            </div>
          )}

          {/* Active Campaign Filter Chip */}
          {selectedCampaignId && (activeTab === 'scheduled' || activeTab === 'sent') && (
            <div className="mb-4 flex items-center gap-2 text-xs">
              <span className="px-3 py-1.5 rounded-full bg-violet-100 text-violet-800 border border-violet-200 inline-flex items-center gap-2 font-semibold">
                <span>Filtered by campaign: {selectedCampaignName}</span>
                <button
                  type="button"
                  onClick={() => setSelectedCampaignId(null)}
                  className="hover:text-violet-950"
                  aria-label="Clear campaign filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            </div>
          )}

          {/* KPI Sparkline Cards */}
          <StatsCards stats={stats} />

          {/* Main Tab Content */}
          {activeTab === 'overview' && (
            <>
              <OverviewCharts
                stats={stats}
                scheduledEmails={scheduledEmails}
                sentEmails={sentEmails}
              />
              <OverviewBottom
                campaigns={campaigns}
                scheduledEmails={scheduledEmails}
                senderStats={stats.senderStats}
                onSelectCampaign={handleSelectCampaign}
                onViewAllCampaigns={() => setActiveTab('campaigns')}
              />
            </>
          )}

          {activeTab === 'campaigns' && (
            <CampaignsTable
              campaigns={campaigns}
              isLoading={isLoading}
              onSelectCampaign={handleSelectCampaign}
              globalSearch={globalSearch}
            />
          )}

          {activeTab === 'scheduled' && (
            <ScheduledTable
              emails={scheduledEmails}
              isLoading={isLoading}
              globalSearch={globalSearch}
            />
          )}

          {activeTab === 'sent' && (
            <SentTable
              emails={sentEmails}
              isLoading={isLoading}
              globalSearch={globalSearch}
            />
          )}

          {activeTab === 'senders' && (
            <SendersPanel
              senderStats={stats.senderStats}
              isLoading={isLoading}
              onSenderCreated={fetchData}
            />
          )}

          {activeTab === 'settings' && <SettingsPanel health={health} />}
        </main>
      </div>

      <ComposeModal
        isOpen={isComposeOpen}
        onClose={() => setIsComposeOpen(false)}
        onSuccess={(msg) => {
          if (msg) setBannerSuccess(msg);
          fetchData();
        }}
        senders={senders}
      />
    </div>
  );
}
