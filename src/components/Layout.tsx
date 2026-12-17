import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  Database,
  FileText,
  Briefcase,
  TrendingUp,
  CheckSquare,
  FlaskConical,
  Presentation,
  Settings,
  LogOut,
  Menu,
  X,
  Brain,
  ChevronDown,
} from 'lucide-react';
import type { AuthUser, ClientRecord, NavSection } from '../types';

interface LayoutProps {
  user: AuthUser;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  clients: ClientRecord[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onLogout: () => void;
  hindsightConnected: boolean | null;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'memory', label: 'Memory Explorer', icon: Database },
  { id: 'briefs', label: 'Meeting Briefs', icon: FileText },
  { id: 'proposals', label: 'Proposals', icon: Briefcase },
  { id: 'outcomes', label: 'Outcome Learning', icon: TrendingUp },
  { id: 'followups', label: 'Follow-ups', icon: CheckSquare },
  { id: 'evaluation', label: 'Evaluation', icon: FlaskConical },
  { id: 'judging', label: 'Judging Mode', icon: Presentation },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  user,
  activeSection,
  onSelectSection,
  clients,
  selectedClientId,
  onSelectClient,
  onLogout,
  hindsightConnected,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;
  const activeNav = NAV_ITEMS.find((n) => n.id === activeSection);

  const renderNav = () => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.id === activeSection;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectSection(item.id);
              setMobileOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              active
                ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/25'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-800/80 bg-[#0b1120] shrink-0">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
            <Brain className="w-4 h-4" />
          </div>
          <span className="font-display font-semibold text-base tracking-tight text-white whitespace-nowrap">
            ClientMind AI
          </span>
        </div>

        {renderNav()}

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="text-xs text-slate-400 space-y-1">
            <div className="text-slate-200 font-medium truncate">{user.orgName}</div>
            <div className="truncate">{user.email}</div>
            <div className="text-slate-500">
              Hindsight:{' '}
              <span
                className={
                  hindsightConnected === true
                    ? 'text-teal-400'
                    : hindsightConnected === false
                      ? 'text-amber-400'
                      : 'text-slate-400'
                }
              >
                {hindsightConnected === true
                  ? 'Connected'
                  : hindsightConnected === false
                    ? 'Attention Needed'
                    : 'Checking'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0b1120] border-r border-slate-800 flex flex-col h-full z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="font-display font-semibold text-base text-white">ClientMind AI</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-400 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav()}
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-slate-800/80 bg-[#0b1120]/90 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {user.orgName}
              </span>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <span className="font-medium text-slate-100 whitespace-nowrap">
                {activeNav?.label}
              </span>
              {selectedClient && (
                <>
                  <span className="text-slate-600 hidden md:inline">/</span>
                  <span className="text-cyan-400 font-medium truncate hidden md:inline">
                    {selectedClient.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative">
              <label htmlFor="global-client-selector" className="sr-only">
                Active Client
              </label>
              <select
                id="global-client-selector"
                value={selectedClientId}
                onChange={(e) => onSelectClient(e.target.value)}
                className="appearance-none bg-[#0f172a] border border-slate-700/80 hover:border-slate-600 text-slate-100 text-xs sm:text-sm font-medium rounded-lg pl-3 pr-8 py-2 focus:outline-none focus:border-cyan-500 max-w-[200px] sm:max-w-[240px] truncate"
              >
                {clients.length === 0 ? (
                  <option value="">No active clients</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.isSample ? '(Sample)' : ''}
                    </option>
                  ))
                )}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-2.5" />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div key={activeSection} className="max-w-7xl mx-auto view-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
