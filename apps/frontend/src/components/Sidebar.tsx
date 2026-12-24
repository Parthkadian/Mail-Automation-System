'use client';

import {
  LayoutDashboard,
  Megaphone,
  Clock,
  Send,
  Users,
  Settings,
  Mail,
  X,
} from 'lucide-react';

export type NavTab =
  | 'overview'
  | 'campaigns'
  | 'scheduled'
  | 'sent'
  | 'senders'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  counts: {
    campaigns: number;
    scheduled: number;
    sent: number;
    senders: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({
  activeTab,
  onSelectTab,
  counts,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'campaigns', label: 'Campaigns', icon: Megaphone, badge: counts.campaigns },
    { id: 'scheduled', label: 'Scheduled Queue', icon: Clock, badge: counts.scheduled },
    { id: 'sent', label: 'Delivery Logs', icon: Send, badge: counts.sent },
    { id: 'senders', label: 'Senders & Quotas', icon: Users, badge: counts.senders },
    { id: 'settings', label: 'Engine Settings', icon: Settings },
  ];

  const content = (
    <div className="flex flex-col h-full justify-between p-4">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between px-2 pt-1 pb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white shadow-soft">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-slate-900 tracking-tight text-base leading-tight">
                MailEngine
              </div>
              <div className="text-[10px] font-semibold text-violet-600 uppercase tracking-wider">
                Enterprise
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-white/80"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-soft'
                    : 'text-slate-600 hover:bg-white/75 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subtle Bottom Vector Card */}
      <div className="mt-6 rounded-2xl bg-white/75 border border-violet-100 p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-xs font-semibold text-slate-800">BullMQ + Redis</span>
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Atomic hourly quotas, SHA-256 deduplication, and crash-safe recovery active.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 enterprise-sidebar sticky top-0 h-screen">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-64 max-w-[80vw] h-full enterprise-sidebar shadow-2xl z-10">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
