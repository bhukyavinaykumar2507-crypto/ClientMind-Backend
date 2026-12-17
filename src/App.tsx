import { useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { AssistantView } from './components/AssistantView';
import { MemoryExplorerView } from './components/MemoryExplorerView';
import { BriefsView } from './components/BriefsView';
import { ProposalsView } from './components/ProposalsView';
import { OutcomesView } from './components/OutcomesView';
import { FollowupsView } from './components/FollowupsView';
import { EvaluationView } from './components/EvaluationView';
import { JudgingView } from './components/JudgingView';
import { SettingsView } from './components/SettingsView';
import { apiRequest, setAuthToken } from './lib/api';
import type {
  AuthStatus,
  AuthUser,
  ClientRecord,
  HindsightHealthStatus,
  NavSection,
} from './types';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [hindsightHealth, setHindsightHealth] = useState<HindsightHealthStatus | null>(null);

  const loadAuthStatus = async () => {
    const status = await apiRequest<AuthStatus>('/api/auth/status');
    setAuthStatus(status);
    if (status.authenticated && status.user) {
      setUser(status.user);
    }
  };

  const loadClients = async () => {
    const res = await apiRequest<{ clients: ClientRecord[] }>('/api/clients');
    setClients(res.clients);
    if (res.clients.length > 0) {
      setSelectedClientId((prev) =>
        res.clients.some((c) => c.id === prev) ? prev : res.clients[0].id
      );
    } else {
      setSelectedClientId('');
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
    setSelectedClientId('');
    loadAuthStatus();
  };

  if (!authStatus) {
    return (
      <div className="min-h-screen bg-[#080d18] flex items-center justify-center text-sm text-slate-400">
        Initializing ClientMind AI workspace...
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
      hindsightConnected={hindsightHealth ? hindsightHealth.connected : null}
    >
      {activeSection === 'dashboard' && (
        <DashboardView
          onNavigate={setActiveSection}
          onSelectClient={setSelectedClientId}
          hindsightHealth={hindsightHealth}
        />
      )}
      {activeSection === 'clients' && (
        <ClientsView
          clients={clients}
          selectedClientId={selectedClientId}
          onSelectClient={setSelectedClientId}
          onRefreshClients={loadClients}
          onNavigate={setActiveSection}
        />
      )}
      {activeSection === 'assistant' && <AssistantView client={selectedClient} />}
      {activeSection === 'memory' && <MemoryExplorerView client={selectedClient} />}
      {activeSection === 'briefs' && <BriefsView client={selectedClient} />}
      {activeSection === 'proposals' && <ProposalsView client={selectedClient} />}
      {activeSection === 'outcomes' && (
        <OutcomesView client={selectedClient} onNavigate={setActiveSection} />
      )}
      {activeSection === 'followups' && (
        <FollowupsView clients={clients} selectedClientId={selectedClientId} />
      )}
      {activeSection === 'evaluation' && <EvaluationView client={selectedClient} />}
      {activeSection === 'judging' && (
        <JudgingView
          onNavigate={setActiveSection}
          onSelectClient={setSelectedClientId}
        />
      )}
      {activeSection === 'settings' && (
        <SettingsView onHealthUpdated={(h) => setHindsightHealth(h)} />
      )}
    </Layout>
  );
}
