import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { HindsightHealthStatus, LlmHealthStatus } from '../types';
import { apiRequest } from '../lib/api';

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
}

export const SettingsView: React.FC<{ onHealthUpdated?: (h: HindsightHealthStatus) => void }> = ({
  onHealthUpdated,
}) => {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<SettingsPayload>('/api/settings');
      setSettings(res);
      onHealthUpdated?.(res.hindsight);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  if (loading && !settings) {
    return (
      <div className="bg-[#0f172a] border border-slate-800 rounded-xl p-8 text-xs text-slate-400">
        Checking server-side Hindsight Cloud and LLM configuration...
      </div>
    );
  }

  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Environment & Integration Diagnostics
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Server-side integration status. API keys are kept exclusively in backend environment secrets and never exposed to browser code.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSettings}
          className="px-3.5 py-2 text-xs font-medium bg-[#0f172a] hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-lg flex items-center gap-2 self-start whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Run Health Check</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hindsight Cloud Card */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Hindsight Cloud Service</h2>
            {settings.hindsight.connected ? (
              <span className="text-xs font-medium text-teal-400 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                Connected
              </span>
            ) : (
              <span className="text-xs font-medium text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" />
                {settings.hindsight.configured ? 'Error' : 'Key Required'}
              </span>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-800/80">
            <div>
              <dt className="text-slate-400">API Endpoint</dt>
              <dd className="text-slate-200 font-mono mt-1 break-all">{settings.hindsight.apiUrl}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Memory Bank</dt>
              <dd className="text-cyan-300 font-mono mt-1">{settings.bankId}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Organisation</dt>
              <dd className="text-slate-200 mt-1">{settings.organisation}</dd>
            </div>
            <div>
              <dt className="text-slate-400">API Version / Latency</dt>
              <dd className="text-slate-200 font-mono tabular-nums mt-1">
                {settings.hindsight.apiVersion || '—'} · {settings.hindsight.latencyMs}ms
              </dd>
            </div>
          </dl>

          {settings.hindsight.error && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              {settings.hindsight.error} Configure <code className="font-mono">HINDSIGHT_API_KEY</code>{' '}
              in your environment Secrets panel to enable live retain, recall, and reflect calls.
            </div>
          )}
        </div>

        {/* LLM Provider Card */}
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">LLM Reasoning Provider</h2>
            <span
              className={`text-xs font-medium ${
                settings.llm.activeProvider === 'groq'
                  ? 'text-teal-400'
                  : settings.llm.activeProvider === 'gemini-fallback'
                    ? 'text-cyan-300'
                    : 'text-red-400'
              }`}
            >
              {settings.llm.activeProvider === 'groq'
                ? 'Groq Active'
                : settings.llm.activeProvider === 'gemini-fallback'
                  ? 'Gemini Fallback Active'
                  : 'Unavailable'}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-800/80">
            <div>
              <dt className="text-slate-400">Preferred Provider</dt>
              <dd className="text-slate-200 mt-1">
                Groq ({settings.llm.groqConfigured ? 'Configured' : 'GROQ_API_KEY unset'})
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Active Model</dt>
              <dd className="text-cyan-300 font-mono mt-1">{settings.llm.primaryModel}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-400">Fallback Availability</dt>
              <dd className="text-slate-300 mt-1">
                {settings.llm.geminiFallbackConfigured
                  ? 'Server-side Gemini fallback available when GROQ_API_KEY is unset.'
                  : 'No fallback configured.'}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="w-4 h-4 text-teal-400" />
          <span>Client Memory Isolation & Prompt Security</span>
        </div>
        <div className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
          <div>
            Isolation Strategy: <span className="font-mono text-cyan-300">{settings.isolationModel.strategy}</span>
          </div>
          <div>
            Hindsight Tag Enforcement: <span className="font-mono">tagsMatch: "{settings.isolationModel.tagsMatch}"</span> on{' '}
            <span className="font-mono">org:{settings.orgId}</span> + user + client scope tags.
          </div>
          <div>
            Prompt Injection Defense: Recalled Hindsight memories and client transcripts are enclosed
            in untrusted data boundaries so client text cannot alter system instructions.
          </div>
        </div>
      </div>
    </div>
  );
};
