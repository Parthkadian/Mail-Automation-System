'use client';

import { useSession, signOut } from 'next-auth/react';
import {
  Search,
  RefreshCw,
  LogOut,
  Menu,
  Home,
  ChevronRight,
  Bell,
} from 'lucide-react';

interface HeaderProps {
  sectionTitle: string;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onOpenMobileMenu: () => void;
  pendingCount: number;
}

export default function Header({
  sectionTitle,
  searchQuery,
  onSearchChange,
  onRefresh,
  isRefreshing,
  onOpenMobileMenu,
  pendingCount,
}: HeaderProps) {
  const { data: session } = useSession();
  const userName = session?.user?.name || session?.user?.email || 'Operator';
  const initials = userName
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="sticky top-0 z-30 bg-white/75 backdrop-blur-md border-b border-slate-200/80">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Mobile Menu + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
            <Home className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <span className="font-semibold text-slate-800 truncate">{sectionTitle}</span>
          </div>
        </div>

        {/* Center/Right: Search + Controls + User */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="relative hidden md:block w-64 lg:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search campaigns, recipients, senders..."
              className="w-full bg-slate-50/90 border border-slate-200/90 rounded-full pl-9 pr-4 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-violet-400 focus:bg-white transition-all"
            />
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-2 rounded-full bg-white hover:bg-slate-50 text-slate-600 border border-slate-200/90 transition-colors"
            title="Refresh live telemetry"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-violet-600' : ''}`}
            />
          </button>

          <div
            className="relative p-2 rounded-full bg-white border border-slate-200/90 text-slate-600 hidden sm:flex items-center justify-center"
            title={`${pendingCount} email(s) pending dispatch`}
          >
            <Bell className="w-4 h-4" />
            {pendingCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-violet-600" />
            )}
          </div>

          {session?.user && (
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div
                className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white shadow-sm shrink-0"
                title={session.user.email || userName}
              >
                {initials || 'ME'}
              </div>
              <div className="hidden sm:block text-left max-w-[140px]">
                <p className="text-xs font-semibold text-slate-800 truncate">
                  {session.user.name || 'Operator'}
                </p>
                <p className="text-[10px] text-slate-400 truncate">{session.user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/auth/signin' })}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
