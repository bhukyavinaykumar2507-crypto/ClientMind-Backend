import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  Activity,
  Database,
  FileText,
  Briefcase,
  CheckSquare,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Brain,
  ChevronDown,
  Search,
  Bell,
  Sun,
  Moon,
  Monitor,
  User,
  RotateCcw,
  Trash2,
  ShieldAlert,
} from 'lucide-react';
import type {
  AppNotification,
  AuthUser,
  ClientRecord,
  GlobalSearchResult,
  NavSection,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';
import { useTheme, type ThemePreference } from '../lib/theme';
import { useToast } from '../lib/toast';

interface LayoutProps {
  user: AuthUser;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  clients: ClientRecord[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onLogout: () => void;
  onResetDemo: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  hindsightConnected: boolean | null;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isAiFeature?: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare, isAiFeature: true },
  { id: 'live-memory', label: 'Live Memory', icon: Activity, isAiFeature: true },
  { id: 'memory', label: 'Memory Explorer', icon: Database },
  { id: 'proposals', label: 'Proposals', icon: Briefcase },
  { id: 'briefs', label: 'Meeting Intelligence', icon: FileText, isAiFeature: true },
  { id: 'followups', label: 'Follow-ups', icon: CheckSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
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
  onResetDemo,
  onDeleteAccount,
  hindsightConnected,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [closingMobile, setClosingMobile] = useState(false);
  const { preference, setPreference } = useTheme();
  const { pushToast } = useToast();

  // Global search state
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Notifications state
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // User profile popover & account deletion modal
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [closingDelete, setClosingDelete] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const animTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timers = animTimersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const closeMobileDrawer = () => {
    if (!mobileOpen || closingMobile) return;
    setClosingMobile(true);
    const t = setTimeout(() => {
      animTimersRef.current.delete(t);
      setMobileOpen(false);
      setClosingMobile(false);
    }, 190);
    animTimersRef.current.add(t);
  };

  const closeDeleteModal = () => {
    if (!confirmDeleteOpen || closingDelete || busyAction) return;
    setClosingDelete(true);
    const t = setTimeout(() => {
      animTimersRef.current.delete(t);
      setConfirmDeleteOpen(false);
      setClosingDelete(false);
    }, 190);
    animTimersRef.current.add(t);
  };

  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;
  const resolvedNavId: NavSection =
    activeSection === 'outcomes' || activeSection === 'evaluation' || activeSection === 'judging'
      ? 'analytics'
      : activeSection;
  const activeNav = NAV_ITEMS.find((n) => n.id === resolvedNavId);

  const loadNotifications = async () => {
    setNotifError(null);
    try {
      const res = await apiRequest<{ notifications: AppNotification[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Unable to load notifications');
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [activeSection, selectedClientId]);

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchError(null);
      try {
        const res = await apiRequest<{ results: GlobalSearchResult[] }>(
          `/api/search?q=${encodeURIComponent(trimmed)}`
        );
        setSearchResults(res.results);
        setSearchOpen(true);
      } catch (err) {
        setSearchResults([]);
        setSearchError(err instanceof Error ? err.message : 'Search failed');
        setSearchOpen(true);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const renderNav = () => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.id === resolvedNavId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectSection(item.id);
              closeMobileDrawer();
            }}
            className={`cm-nav-item w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cm-accent)] ${
              active
                ? 'cm-nav-item-active bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] dark:text-[var(--cm-highlight)] border border-[var(--cm-accent-border)] shadow-sm'
                : 'text-[var(--cm-text-secondary)] hover:text-[var(--cm-text)] hover:bg-[var(--cm-elevated)]/70 border border-transparent'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 transition-colors ${
                active
                  ? item.isAiFeature
                    ? 'text-[var(--cm-ai)]'
                    : 'text-[var(--cm-accent)] dark:text-[var(--cm-highlight)]'
                  : item.isAiFeature
                    ? 'text-[var(--cm-ai)]/90'
                    : 'text-[var(--cm-text-muted)]'
              }`}
            />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );

  const themeOptions: Array<{
    id: ThemePreference;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dark', label: 'Dark mode', icon: Moon },
    { id: 'light', label: 'Light mode', icon: Sun },
    { id: 'system', label: 'System preference', icon: Monitor },
  ];

  return (
    <div className="min-h-screen bg-[var(--cm-bg)] text-[var(--cm-text)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-[var(--cm-border)] bg-[var(--cm-sidebar)] shrink-0 transition-colors">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[var(--cm-border)]">
          <div
            className="w-8 h-8 rounded-[10px] flex items-center justify-center text-white shadow-sm shrink-0"
            style={{ background: 'linear-gradient(135deg, var(--cm-accent), var(--cm-ai))' }}
          >
            <Brain className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-[var(--cm-text)] whitespace-nowrap">
            ClientMind AI
          </span>
        </div>

        {renderNav()}

        <div className="p-4 border-t border-[var(--cm-border)] space-y-3">
          <div className="cm-surface-elevated p-3 text-xs text-[var(--cm-text-muted)] space-y-1">
            <div className="text-[var(--cm-text)] font-semibold truncate">{user.orgName}</div>
            <div className="truncate">{user.email}</div>
            <div className="pt-0.5 flex items-center gap-1.5">
              <span>Hindsight:</span>
              <span
                className={`inline-flex items-center gap-1.5 ${
                  hindsightConnected === true
                    ? 'text-[var(--cm-success)] font-medium'
                    : hindsightConnected === false
                      ? 'text-[var(--cm-warning)] font-medium'
                      : 'text-[var(--cm-ai)] cm-sync-active'
                }`}
              >
                {hindsightConnected === true && (
                  <span className="cm-status-pulse text-[var(--cm-success)]" aria-hidden="true" />
                )}
                <span>
                  {hindsightConnected === true
                    ? 'Connected'
                    : hindsightConnected === false
                      ? 'Attention Needed'
                      : 'Checking'}
                </span>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="cm-btn-secondary w-full flex items-center justify-center gap-2 px-3 py-2 text-xs whitespace-nowrap"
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
            className={`fixed inset-0 bg-black/60 backdrop-blur-[2px] ${
              closingMobile ? 'cm-backdrop-exit' : 'cm-backdrop-enter'
            }`}
            onClick={closeMobileDrawer}
          />
          <aside
            className={`${
              closingMobile ? 'cm-drawer-exit' : 'cm-drawer-enter'
            } relative w-64 max-w-[82vw] bg-[var(--cm-sidebar)] border-r border-[var(--cm-border)] flex flex-col h-full z-10`}
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--cm-border)]">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-[8px] flex items-center justify-center text-white shrink-0"
                  style={{ background: 'linear-gradient(135deg, var(--cm-accent), var(--cm-ai))' }}
                >
                  <Brain className="w-3.5 h-3.5" />
                </div>
                <span className="font-display font-bold text-base text-[var(--cm-text)]">
                  ClientMind AI
                </span>
              </div>
              <button
                type="button"
                onClick={closeMobileDrawer}
                className="p-2 text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] active:scale-95 transition-all"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav()}
            <div className="p-4 border-t border-[var(--cm-border)] space-y-3">
              <div className="cm-surface-elevated p-3 text-xs text-[var(--cm-text-muted)] space-y-1">
                <div className="text-[var(--cm-text)] font-semibold truncate">{user.orgName}</div>
                <div className="truncate">{user.email}</div>
                <div className="pt-0.5 flex items-center gap-1.5">
                  <span>Hindsight:</span>
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      hindsightConnected === true
                        ? 'text-[var(--cm-success)] font-medium'
                        : hindsightConnected === false
                          ? 'text-[var(--cm-warning)] font-medium'
                          : 'text-[var(--cm-ai)] cm-sync-active'
                    }`}
                  >
                    {hindsightConnected === true && (
                      <span className="cm-status-pulse text-[var(--cm-success)]" aria-hidden="true" />
                    )}
                    <span>
                      {hindsightConnected === true
                        ? 'Connected'
                        : hindsightConnected === false
                          ? 'Attention Needed'
                          : 'Checking'}
                    </span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="cm-btn-secondary w-full flex items-center justify-center gap-2 px-3 py-2 text-xs min-h-[40px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Account Deletion Modal */}
      {confirmDeleteOpen && (
        <div
          className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4 ${
            closingDelete ? 'cm-backdrop-exit' : 'cm-backdrop-enter'
          }`}
        >
          <div
            className={`cm-card-elevated ${
              closingDelete ? 'cm-modal-exit' : 'cm-modal-enter'
            } max-w-md w-full p-6 space-y-4`}
          >
            <div className="flex items-center gap-2.5 text-[var(--cm-error)]">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-semibold text-[var(--cm-text)]">
                Delete Workspace Account?
              </h3>
            </div>
            <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed">
              This permanently removes your user account ({user.email}), all owned clients, interactions,
              proposals, outcomes, and purges associated Hindsight documents. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={closeDeleteModal}
                className="cm-btn-secondary px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onDeleteAccount();
                    setConfirmDeleteOpen(false);
                    setClosingDelete(false);
                    pushToast({ kind: 'info', title: 'Workspace account deleted' });
                  } catch (err) {
                    pushToast({
                      kind: 'error',
                      title: 'Account deletion failed',
                      detail: err instanceof Error ? err.message : 'Unable to delete account',
                    });
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="cm-btn-danger px-3.5 py-2 text-xs font-semibold rounded-[10px] bg-[#DC2626] hover:opacity-90 text-white disabled:opacity-50"
              >
                {busyAction ? 'Deleting...' : 'Permanently Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-3 sm:px-6 border-b border-[var(--cm-border)] bg-[var(--cm-sidebar)] flex items-center justify-between gap-2 sm:gap-3 shrink-0 transition-colors">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-1.5 text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] rounded-lg shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cm-accent)]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--cm-text-muted)] hidden xl:inline whitespace-nowrap">
                {user.orgName}
              </span>
              <span className="text-[var(--cm-border)] hidden xl:inline">/</span>
              <span className="font-medium text-[var(--cm-text)] whitespace-nowrap truncate">
                {activeNav?.label}
              </span>
              {selectedClient && (
                <>
                  <span className="text-[var(--cm-border)] hidden md:inline">/</span>
                  <span className="text-[var(--cm-accent)] font-medium truncate hidden md:inline max-w-[150px] lg:max-w-[190px]">
                    {selectedClient.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Global Search */}
            <div ref={searchRef} className="relative hidden md:block w-48 lg:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--cm-text-muted)] absolute left-3 top-2.5 pointer-events-none" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
                placeholder="Search clients, proposals..."
                aria-label="Global workspace search"
                className="cm-input w-full pl-8 pr-3 py-1.5 text-xs"
              />
              {searchOpen && (
                <div className="cm-card-elevated cm-dropdown-enter absolute right-0 w-72 lg:w-80 max-w-[90vw] mt-1.5 z-40 max-h-80 overflow-y-auto p-1.5 space-y-1">
                  {searchError ? (
                    <div className="p-3 text-xs text-[var(--cm-error)]">{searchError}</div>
                  ) : searchResults.length === 0 ? (
                    <div className="p-3 text-xs text-[var(--cm-text-muted)]">
                      No matching clients, interactions, or proposals.
                    </div>
                  ) : (
                    searchResults.map((item) => (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        onClick={() => {
                          onSelectClient(item.clientId);
                          onSelectSection(item.section);
                          setSearchOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--cm-bg-secondary)] transition-all duration-150 hover:translate-x-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[var(--cm-text)] truncate">
                            {item.title}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-[var(--cm-accent)] shrink-0">
                            {item.type}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--cm-text-muted)] truncate mt-0.5">
                          {item.subtitle}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Theme Switcher */}
            <div
              className="hidden sm:flex items-center gap-0.5 p-0.5 cm-surface-secondary"
              role="group"
              aria-label="Theme preference"
            >
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = preference === opt.id;
                return (
                  <div key={opt.id} className="cm-tooltip-wrap">
                    <button
                      type="button"
                      aria-label={opt.label}
                      onClick={() => setPreference(opt.id)}
                      className={`p-1.5 rounded-[8px] transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cm-accent)] ${
                        active
                          ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] shadow-xs'
                          : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                    <span className="cm-tooltip-bubble" role="tooltip">
                      {opt.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Notifications */}
            <div ref={notifRef} className="relative cm-tooltip-wrap">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  loadNotifications();
                }}
                aria-label="Workspace notifications"
                className="cm-btn-secondary p-2 relative"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span
                    key={notifications.length}
                    className="cm-badge-enter absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--cm-accent)] text-[var(--cm-accent-contrast)] text-[10px] font-mono font-semibold flex items-center justify-center shadow-sm"
                  >
                    {notifications.length}
                  </span>
                )}
              </button>
              {!notifOpen && (
                <span className="cm-tooltip-bubble" role="tooltip">
                  Alerts & Follow-ups
                </span>
              )}
              {notifOpen && (
                <div className="cm-card-elevated cm-dropdown-enter absolute right-0 mt-1.5 w-80 max-w-[90vw] z-40 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs pb-2 border-b border-[var(--cm-border)]">
                    <span className="font-semibold text-[var(--cm-text)]">
                      Alerts & Open Follow-ups ({notifications.length})
                    </span>
                  </div>
                  {notifError ? (
                    <div className="py-3 text-xs text-[var(--cm-error)]">{notifError}</div>
                  ) : notifications.length === 0 ? (
                    <div className="py-4 text-center text-xs text-[var(--cm-text-muted)]">
                      All clear — no open follow-ups or Hindsight alerts.
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-[var(--cm-border)]">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (n.clientId) onSelectClient(n.clientId);
                            onSelectSection(n.section);
                            setNotifOpen(false);
                          }}
                          className="w-full text-left py-2.5 px-1.5 hover:bg-[var(--cm-bg-secondary)] rounded transition-colors text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-medium truncate ${
                                n.type === 'memory_alert'
                                  ? 'text-[var(--cm-warning)]'
                                  : 'text-[var(--cm-text)]'
                              }`}
                            >
                              {n.title}
                            </span>
                            {n.timestamp && (
                              <span className="text-[10px] font-mono text-[var(--cm-text-muted)] shrink-0">
                                {formatDateTime(n.timestamp).split(',')[0]}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--cm-text-secondary)] truncate mt-0.5">
                            {n.detail}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Active Client Selector */}
            <div className="relative">
              <label htmlFor="global-client-selector" className="sr-only">
                Active Client
              </label>
              <select
                id="global-client-selector"
                value={selectedClientId}
                onChange={(e) => onSelectClient(e.target.value)}
                className="cm-input appearance-none text-xs sm:text-sm font-medium pl-2.5 sm:pl-3 pr-7 sm:pr-8 py-1.5 max-w-[116px] sm:max-w-[195px] lg:max-w-[225px] truncate min-h-[36px]"
              >
                {clients.length === 0 ? (
                  <option value="">No active clients</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.isSample ? '· Demo Sample' : ''}
                    </option>
                  ))
                )}
              </select>
              <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--cm-text-muted)] pointer-events-none absolute right-2 top-2.5" />
            </div>

            {/* User Profile Menu */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                aria-label="Workspace user menu"
                className="cm-btn-secondary px-2.5 py-1.5 text-xs flex items-center gap-1.5"
              >
                <User className="w-3.5 h-3.5 text-[var(--cm-accent)]" />
                <span className="hidden xl:inline max-w-[110px] truncate">{user.name}</span>
              </button>

              {profileOpen && (
                <div className="cm-card-elevated cm-dropdown-enter absolute right-0 mt-1.5 w-64 z-40 p-2 space-y-1 text-xs">
                  <div className="px-2.5 py-2 border-b border-[var(--cm-border)]">
                    <div className="font-semibold text-[var(--cm-text)] truncate">{user.name}</div>
                    <div className="text-[var(--cm-text-muted)] truncate">{user.email}</div>
                    <div className="text-[11px] font-mono text-[var(--cm-accent)] truncate mt-0.5">
                      {user.orgName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      try {
                        await onResetDemo();
                        pushToast({
                          kind: 'success',
                          title: 'Sample clients reset',
                          detail: 'Demo workspace records refreshed cleanly',
                        });
                      } catch (err) {
                        pushToast({
                          kind: 'error',
                          title: 'Reset failed',
                          detail: err instanceof Error ? err.message : 'Unable to reset demo data',
                        });
                      }
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--cm-bg-secondary)] text-[var(--cm-text-secondary)] hover:text-[var(--cm-text)] flex items-center gap-2"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Sample Demo Data</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSelectSection('settings');
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--cm-bg-secondary)] text-[var(--cm-text-secondary)] hover:text-[var(--cm-text)] flex items-center gap-2"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Settings & Diagnostics</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setConfirmDeleteOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--cm-error-soft)] text-[var(--cm-error)] flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Account & Data</span>
                  </button>
                  <div className="pt-1 border-t border-[var(--cm-border)]">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--cm-bg-secondary)] text-[var(--cm-text)] flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
          <div key={activeSection} className="max-w-7xl mx-auto view-enter min-w-0">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
