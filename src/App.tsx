import { useEffect, useState } from 'react';
import { Brain } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { AssistantView } from './components/AssistantView';
import { LiveMemoryView } from './components/LiveMemoryView';
import { MemoryExplorerView } from './components/MemoryExplorerView';
import { BriefsView } from './components/BriefsView';
import { ProposalsView } from './components/ProposalsView';
import { FollowupsView } from './components/FollowupsView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';
import { apiRequest, setAuthToken } from './lib/api';
import { useToast } from './lib/toast';
import type {
  AuthStatus,
  AuthUser,
  ClientRecord,
  HindsightHealthStatus,
  NavSection,
} from './types';

export default function App() {
  const { pushToast } = useToast();
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [clientsError, setClientsError] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [hindsightHealth, setHindsightHealth] = useState<HindsightHealthStatus | null>(null);
  const [dashboardRefreshTick, setDashboardRefreshTick] = useState(0);

  const notifyMemoryActivity = () => {
    setDashboardRefreshTick((n) => n + 1);
  };

  const loadAuthStatus = async () => {
    setStartupError(null);
    try {
      const status = await apiRequest<AuthStatus>('/api/auth/status');
      setAuthStatus(status);
      if (status.authenticated && status.user) {
        setUser(status.user);
      }
    } catch (err) {
      setStartupError(err instanceof Error ? err.message : 'Unable to reach ClientMind AI server');
    }
  };

  const loadClients = async () => {
    setClientsError(null);
    try {
      const res = await apiRequest<{ clients: ClientRecord[] }>('/api/clients');
      setClients(res.clients);
      if (res.clients.length > 0) {
        setSelectedClientId((prev) =>
          res.clients.some((c) => c.id === prev) ? prev : res.clients[0].id
        );
      } else {
        setSelectedClientId('');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load workspace clients';
      setClientsError(msg);
      pushToast({ kind: 'error', title: 'Workspace sync issue', detail: msg });
    }
  };

  const loadHealth = async () => {
    try {
      const res = await apiRequest<{ hindsight: HindsightHealthStatus }>('/api/health');
      setHindsightHealth(res.hindsight);
    } catch {
      setHindsightHealth(null);
    }
  };

  useEffect(() => {
    loadAuthStatus();
    loadHealth();
  }, []);

  useEffect(() => {
    if (user) {
      loadClients();
    }
  }, [user?.id]);

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setClients([]);
    setClientsError(null);
    setSelectedClientId('');
    loadAuthStatus();
  };

  const handleResetDemo = async () => {
    await apiRequest('/api/demo/reset', { method: 'POST' });
    await loadClients();
    notifyMemoryActivity();
  };

  const handleDeleteAccount = async () => {
    await apiRequest('/api/auth/account', { method: 'DELETE' });
    handleLogout();
  };

  if (startupError && !authStatus) {
    return (
      <div className="min-h-screen bg-[var(--cm-bg)] flex items-center justify-center p-4">
        <div className="cm-card p-6 max-w-md w-full space-y-4">
          <div className="text-base font-semibold text-[var(--cm-error)]">
            Workspace initialization failed
          </div>
          <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed">{startupError}</p>
          <button
            type="button"
            onClick={() => {
              loadAuthStatus();
              loadHealth();
            }}
            className="cm-btn-primary px-4 py-2 text-xs"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-[var(--cm-bg)] flex items-center justify-center p-6">
        <div className="cm-card-elevated cm-modal-enter max-w-sm w-full p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-[10px] flex items-center justify-center text-white shrink-0"
              style={{ background: 'linear-gradient(135deg, var(--cm-accent), var(--cm-ai))' }}
            >
              <Brain className="w-4 h-4 cm-ai-spin-slow" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="text-sm font-semibold text-[var(--cm-text)]">
                Initializing ClientMind AI
              </div>
              <div className="cm-memory-loader" aria-label="Loading workspace" />
            </div>
          </div>
          <div className="space-y-2 pt-1">
            <div className="h-3 w-3/4 rounded cm-skeleton" />
            <div className="h-3 w-1/2 rounded cm-skeleton" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        status={authStatus}
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          loadHealth();
        }}
      />
    );
  }

  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;

  return (
    <Layout
      user={user}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      clients={clients}
      selectedClientId={selectedClientId}
      onSelectClient={setSelectedClientId}
      onLogout={handleLogout}
      onResetDemo={handleResetDemo}
      onDeleteAccount={handleDeleteAccount}
      hindsightConnected={hindsightHealth ? hindsightHealth.connected : null}
    >
      {clientsError && (
        <div className="mb-5 p-3.5 rounded-xl bg-[var(--cm-error-soft)] border border-[var(--cm-error)]/30 text-xs text-[var(--cm-error)] flex flex-wrap items-center justify-between gap-3">
          <span>Unable to sync client directory: {clientsError}</span>
          <button
            type="button"
            onClick={loadClients}
            className="cm-btn-secondary px-3 py-1 text-xs"
          >
            Retry
          </button>
        </div>
      )}
      <ErrorBoundary resetKey={activeSection}>
        {activeSection === 'dashboard' && (
          <DashboardView
            onNavigate={setActiveSection}
            onSelectClient={setSelectedClientId}
            hindsightHealth={hindsightHealth}
            refreshSignal={dashboardRefreshTick}
          />
        )}
        {activeSection === 'clients' && (
          <ClientsView
            clients={clients}
            selectedClientId={selectedClientId}
            onSelectClient={setSelectedClientId}
            onRefreshClients={loadClients}
            onNavigate={setActiveSection}
            onMemoryActivity={notifyMemoryActivity}
          />
        )}
        {activeSection === 'assistant' && (
          <AssistantView
            client={selectedClient}
            onSelectClient={setSelectedClientId}
            onNavigate={setActiveSection}
            onMemoryActivity={notifyMemoryActivity}
          />
        )}
        {activeSection === 'live-memory' && (
          <LiveMemoryView
            clients={clients}
            selectedClient={selectedClient}
            onSelectClient={setSelectedClientId}
            onRefreshClients={loadClients}
            onMemoryActivity={notifyMemoryActivity}
          />
        )}
        {activeSection === 'memory' && (
          <MemoryExplorerView
            client={selectedClient}
            onMemoryActivity={notifyMemoryActivity}
          />
        )}
        {activeSection === 'briefs' && (
          <BriefsView client={selectedClient} onMemoryActivity={notifyMemoryActivity} />
        )}
        {activeSection === 'proposals' && (
          <ProposalsView client={selectedClient} onMemoryActivity={notifyMemoryActivity} />
        )}
        {activeSection === 'followups' && (
          <FollowupsView
            clients={clients}
            selectedClientId={selectedClientId}
            onMemoryActivity={notifyMemoryActivity}
          />
        )}
        {(activeSection === 'analytics' ||
          activeSection === 'outcomes' ||
          activeSection === 'evaluation' ||
          activeSection === 'judging') && (
          <AnalyticsView
            client={selectedClient}
            initialTab={
              activeSection === 'evaluation'
                ? 'evaluation'
                : activeSection === 'judging'
                  ? 'judging'
                  : 'outcomes'
            }
            onNavigate={setActiveSection}
            onSelectClient={setSelectedClientId}
            onMemoryActivity={notifyMemoryActivity}
          />
        )}
        {activeSection === 'settings' && (
          <SettingsView
            onHealthUpdated={(h) => setHindsightHealth(h)}
            onResetDemo={handleResetDemo}
            onDeleteAccount={handleDeleteAccount}
          />
        )}
      </ErrorBoundary>
    </Layout>
  );
}
