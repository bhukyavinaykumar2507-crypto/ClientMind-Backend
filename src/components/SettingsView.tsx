import React, { useEffect, useRef, useState } from 'react';
import {
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Sun,
  Moon,
  Monitor,
  RotateCcw,
  Trash2,
  ShieldAlert,
} from 'lucide-react';
import type { HindsightHealthStatus, LlmHealthStatus } from '../types';
import { apiRequest } from '../lib/api';
import { useTheme, type ThemePreference } from '../lib/theme';
import { useToast } from '../lib/toast';

interface SettingsPayload {
  organisation: string;
  orgId: string;
  bankId: string;
  hindsight: HindsightHealthStatus;
  llm: LlmHealthStatus;
  isolationModel: {
    strategy: string;
    tagsMatch: string;
  };
  securityStatus?: {
    sessionSecretConfigured: boolean;
    corsPolicy: string;
    rateLimiting: string;
  };
}

interface SettingsViewProps {
  onHealthUpdated?: (h: HindsightHealthStatus) => void;
  onResetDemo?: () => Promise<void>;
  onDeleteAccount?: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onHealthUpdated,
  onResetDemo,
  onDeleteAccount,
}) => {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [closingConfirm, setClosingConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const { preference, setPreference } = useTheme();
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  const closeConfirmModal = () => {
    if (closingConfirm || busy) return;
    setClosingConfirm(true);
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    exitTimerRef.current = setTimeout(() => {
      setConfirmDelete(false);
      setClosingConfirm(false);
    }, 200);
  };

  const loadSettings = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<SettingsPayload>('/api/settings');
      setSettings(res);
      onHealthUpdated?.(res.hindsight);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load workspace settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  if (loading && !settings) {
    return (
      <div className="space-y-6">
        <div className="cm-memory-loader" aria-label="Loading workspace settings" />
        <div className="h-36 rounded-[14px] cm-skeleton" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-44 rounded-[14px] cm-skeleton" />
          <div className="h-44 rounded-[14px] cm-skeleton" />
        </div>
      </div>
    );
  }

  if (loadError && !settings) {
    return (
      <div className="cm-card p-6 border-[var(--cm-error)]/40 text-xs text-[var(--cm-error)] flex flex-wrap items-center justify-between gap-3">
        <span>{loadError}</span>
        <button type="button" onClick={loadSettings} className="cm-btn-secondary px-3 py-1.5 text-xs">
          Retry
        </button>
      </div>
    );
  }

  if (!settings) return null;

  const themes: Array<{
    id: ThemePreference;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'dark',
      title: 'Midnight Charcoal (Dark)',
      desc: 'Primary enterprise charcoal palette with royal indigo and soft lavender AI accents.',
      icon: Moon,
    },
    {
      id: 'light',
      title: 'Premium Light',
      desc: 'High-clarity light canvas with crisp slate typography and royal indigo accents.',
      icon: Sun,
    },
    {
      id: 'system',
      title: 'System Preference',
      desc: 'Automatically tracks your operating system appearance.',
      icon: Monitor,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Workspace Settings & Diagnostics
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            Appearance preferences, server-side Hindsight Cloud status, security posture, and workspace data governance.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSettings}
          className="cm-btn-secondary px-3.5 py-2 text-xs flex items-center gap-2 self-start whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'cm-ai-spin-slow' : ''}`} />
          <span>Run Health Check</span>
        </button>
      </div>

      {banner && (
        <div
          className={`cm-expand-enter p-3.5 rounded-xl border text-xs ${
            banner.type === 'success'
              ? 'bg-[var(--cm-success-soft)] border-[var(--cm-success)]/30 text-[var(--cm-success)]'
              : 'bg-[var(--cm-error-soft)] border-[var(--cm-error)]/30 text-[var(--cm-error)]'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Theme Appearance Preferences */}
      <div className="cm-card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--cm-text)]">
            Interface Theme Preference
          </h2>
          <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
            Applies across every workspace page, chart, modal, and notification. Persisted in local application settings.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {themes.map((t) => {
            const Icon = t.icon;
            const active = preference === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreference(t.id)}
                className={`cm-card-interactive text-left p-4 rounded-[12px] border space-y-1.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cm-accent)] ${
                  active
                    ? 'bg-[var(--cm-accent-soft)] border-[var(--cm-accent-border)]'
                    : 'bg-[var(--cm-bg-secondary)] border-[var(--cm-border)] hover:border-[var(--cm-accent)]/50'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--cm-text)]">
                  <span className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[var(--cm-accent)]" />
                    <span>{t.title}</span>
                  </span>
                  {active && (
                    <span className="text-[11px] font-mono text-[var(--cm-accent)]">ACTIVE</span>
                  )}
                </div>
                <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed">{t.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hindsight Cloud Card */}
        <div className="cm-card cm-card-interactive cm-stagger-1 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">Hindsight Cloud Service</h2>
            {settings.hindsight.connected ? (
              <span className="text-xs font-medium text-[var(--cm-success)] flex items-center gap-1.5">
                <span className="cm-status-pulse" />
                Connected
              </span>
            ) : (
              <span className="text-xs font-medium text-[var(--cm-warning)] flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" />
                {settings.hindsight.configured ? 'Error' : 'Key Required'}
              </span>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-4 text-xs pt-3 border-t border-[var(--cm-border)]">
            <div>
              <dt className="text-[var(--cm-text-muted)]">API Endpoint</dt>
              <dd className="text-[var(--cm-text)] font-mono mt-1 break-all">{settings.hindsight.apiUrl}</dd>
            </div>
            <div>
              <dt className="text-[var(--cm-text-muted)]">Memory Bank</dt>
              <dd className="text-[var(--cm-accent)] font-mono mt-1">{settings.bankId}</dd>
            </div>
            <div>
              <dt className="text-[var(--cm-text-muted)]">Organisation</dt>
              <dd className="text-[var(--cm-text)] mt-1">{settings.organisation}</dd>
            </div>
            <div>
              <dt className="text-[var(--cm-text-muted)]">API Version / Latency</dt>
              <dd className="text-[var(--cm-text)] font-mono tabular-nums mt-1">
                {settings.hindsight.apiVersion || '—'} · {settings.hindsight.latencyMs}ms
              </dd>
            </div>
          </dl>

          {settings.hindsight.error && (
            <div className="p-3 rounded-lg bg-[var(--cm-warning-soft)] border border-[var(--cm-warning)]/30 text-xs text-[var(--cm-warning)]">
              {settings.hindsight.error} Configure <code className="font-mono">HINDSIGHT_API_KEY</code>{' '}
              in your environment Secrets panel to enable live retain, recall, and reflect calls.
            </div>
          )}
        </div>

        {/* LLM Provider Card */}
        <div className="cm-card cm-card-interactive cm-stagger-2 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">LLM Reasoning Provider</h2>
            <span
              className={`text-xs font-medium ${
                settings.llm.activeProvider === 'groq'
                  ? 'text-[var(--cm-success)]'
                  : settings.llm.activeProvider === 'gemini-fallback'
                    ? 'text-[var(--cm-info)]'
                    : 'text-[var(--cm-error)]'
              }`}
            >
              {settings.llm.activeProvider === 'groq'
                ? 'Groq Active'
                : settings.llm.activeProvider === 'gemini-fallback'
                  ? 'Gemini Fallback Active'
                  : 'Unavailable'}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-4 text-xs pt-3 border-t border-[var(--cm-border)]">
            <div>
              <dt className="text-[var(--cm-text-muted)]">Preferred Provider</dt>
              <dd className="text-[var(--cm-text)] mt-1">
                Groq ({settings.llm.groqConfigured ? 'Configured' : 'GROQ_API_KEY unset'})
              </dd>
            </div>
            <div>
              <dt className="text-[var(--cm-text-muted)]">Active Model</dt>
              <dd className="text-[var(--cm-accent)] font-mono mt-1">{settings.llm.primaryModel}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[var(--cm-text-muted)]">Fallback Availability</dt>
              <dd className="text-[var(--cm-text-secondary)] mt-1">
                {settings.llm.geminiFallbackConfigured
                  ? 'Server-side Gemini fallback available when GROQ_API_KEY is unset.'
                  : 'No fallback configured.'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Security & Data Governance */}
      <div className="cm-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--cm-text)]">
          <ShieldCheck className="w-4 h-4 text-[var(--cm-accent)]" />
          <span>Security Posture, Isolation & Data Retention Policy</span>
        </div>
        <div className="text-xs text-[var(--cm-text-secondary)] space-y-2 leading-relaxed">
          <div>
            Isolation Strategy:{' '}
            <span className="font-mono text-[var(--cm-accent)]">{settings.isolationModel.strategy}</span>
          </div>
          <div>
            Hindsight Tag Enforcement:{' '}
            <span className="font-mono">tagsMatch: "{settings.isolationModel.tagsMatch}"</span> on{' '}
            <span className="font-mono">org:{settings.orgId}</span> + user + client scope tags.
          </div>
          {settings.securityStatus && (
            <div>
              Transport & Auth Guardrails:{' '}
              <span className="font-mono">
                CORS: {settings.securityStatus.corsPolicy} · Rate Limiting:{' '}
                {settings.securityStatus.rateLimiting} · Session Secret:{' '}
                {settings.securityStatus.sessionSecretConfigured ? 'Configured' : 'Ephemeral'}
              </span>
            </div>
          )}
          <div>
            Data Retention Policy: Archiving a client preserves isolated Hindsight memories while hiding them from active pipelines. Permanent deletion removes SQLite records and dispatches scoped document deletion to Hindsight Cloud.
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--cm-border)] flex flex-wrap items-center justify-between gap-3">
          {onResetDemo && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setBanner(null);
                try {
                  await onResetDemo();
                  setBanner({
                    type: 'success',
                    text: 'Sample clients reset cleanly. All user-created clients remain untouched.',
                  });
                  pushToast({ kind: 'success', title: 'Sample clients reset' });
                } catch (err) {
                  const msg = err instanceof Error ? err.message : 'Failed to reset sample data';
                  setBanner({ type: 'error', text: msg });
                  pushToast({ kind: 'error', title: 'Reset failed', detail: msg });
                } finally {
                  setBusy(false);
                }
              }}
              className="cm-btn-secondary px-3.5 py-2 text-xs flex items-center gap-2 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Sample Demo Data</span>
            </button>
          )}

          {onDeleteAccount && (
            <button
              type="button"
              onClick={() => {
                setClosingConfirm(false);
                setConfirmDelete(true);
              }}
              className="cm-btn-danger px-3.5 py-2 text-xs font-medium rounded-[10px] border border-[var(--cm-error)]/30 bg-[var(--cm-error-soft)] text-[var(--cm-error)] hover:opacity-90 flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Workspace Account</span>
            </button>
          )}
        </div>
      </div>

      {confirmDelete && onDeleteAccount && (
        <div
          className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4 ${
            closingConfirm ? 'cm-backdrop-exit' : 'cm-backdrop-enter'
          }`}
        >
          <div
            className={`cm-card-elevated max-w-md w-full p-6 space-y-4 ${
              closingConfirm ? 'cm-modal-exit' : 'cm-modal-enter'
            }`}
          >
            <div className="flex items-center gap-2.5 text-[var(--cm-error)]">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-semibold text-[var(--cm-text)]">
                Confirm Account Deletion
              </h3>
            </div>
            <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed">
              This will permanently delete your account, all clients, interactions, proposals, outcomes, and associated Hindsight memory documents. This cannot be undone.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={closeConfirmModal}
                className="cm-btn-secondary px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onDeleteAccount();
                    setConfirmDelete(false);
                    pushToast({ kind: 'info', title: 'Workspace account deleted' });
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : 'Unable to delete account';
                    setBanner({ type: 'error', text: msg });
                    pushToast({ kind: 'error', title: 'Account deletion failed', detail: msg });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="cm-btn-danger px-3.5 py-2 text-xs font-semibold rounded-[10px] bg-[#DC2626] text-white hover:opacity-90 disabled:opacity-50"
              >
                {busy ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
