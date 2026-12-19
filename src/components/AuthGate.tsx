import React, { useState } from 'react';
import { Lock, ArrowRight, ShieldCheck, Brain } from 'lucide-react';
import type { AuthStatus, AuthUser } from '../types';
import { apiRequest, setAuthToken } from '../lib/api';

interface AuthGateProps {
  status: AuthStatus;
  onAuthenticated: (user: AuthUser) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ status, onAuthenticated }) => {
  const [mode, setMode] = useState<'bootstrap' | 'login' | 'register'>(
    status.requiresBootstrap ? 'bootstrap' : 'login'
  );
  const [name, setName] = useState('Workspace Lead');
  const [orgName, setOrgName] = useState('ClientMind AI');
  const [email, setEmail] = useState('demo@clientmind.ai');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        mode === 'bootstrap'
          ? '/api/auth/bootstrap'
          : mode === 'register'
            ? '/api/auth/register'
            : '/api/auth/login';

      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, password, orgName };

      const res = await apiRequest<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--cm-bg)] text-[var(--cm-text)] flex items-center justify-center p-6">
      <div className="cm-card-elevated cm-modal-enter w-full max-w-md p-8">
        <div className="flex items-center gap-3.5 mb-6">
          <div
            className="w-11 h-11 rounded-[12px] flex items-center justify-center text-white shadow-md shrink-0"
            style={{ background: 'linear-gradient(135deg, var(--cm-accent), var(--cm-ai))' }}
          >
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-[var(--cm-text)]">
              ClientMind AI
            </h1>
            <p className="text-xs text-[var(--cm-ai)] font-medium mt-0.5">
              Every conversation remembered. Every decision smarter.
            </p>
          </div>
        </div>

        <div key={mode} className="mb-6 cm-tab-panel">
          <h2 className="text-lg font-medium text-[var(--cm-text)]">
            {mode === 'bootstrap'
              ? 'Claim Workspace Admin'
              : mode === 'register'
                ? 'Create Workspace Account'
                : 'Sign In to Workspace'}
          </h2>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            {mode === 'bootstrap'
              ? 'Set your initial admin password to secure this instance and seed sample clients.'
              : mode === 'register'
                ? 'Create an isolated workspace to test multi-tenant memory boundaries.'
                : status.passcodeEnabled
                  ? 'Enter your account credentials or configured workspace passcode.'
                  : 'Sign in with your workspace credentials.'}
          </p>
        </div>

        {!status.requiresBootstrap && (
          <div className="flex items-center gap-1 p-1 cm-surface-secondary mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)]'
                  : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)]'
                  : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)]'
              }`}
            >
              New Workspace
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {(mode === 'bootstrap' || mode === 'register') && (
            <>
              <div>
                <label className="block text-xs font-medium text-[var(--cm-text-secondary)] mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="cm-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cm-text-secondary)] mb-1.5">
                  Organisation
                </label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="cm-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--cm-text-secondary)] mb-1.5">
              Work Email
            </label>
            <input
              type="email"
              required={!status.passcodeEnabled}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="cm-input w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--cm-text-secondary)] mb-1.5">
              {status.passcodeEnabled && mode === 'login' ? 'Password or Passcode' : 'Password'}
            </label>
            <div className="relative">
              <input
                type="password"
                required
                minLength={mode === 'login' ? 1 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? 'Enter password' : 'Minimum 6 characters'}
                className="cm-input w-full px-3.5 py-2.5 text-sm pr-10"
              />
              <Lock className="w-4 h-4 text-[var(--cm-text-muted)] absolute right-3 top-3" />
            </div>
          </div>

          {error && (
            <div className="cm-expand-enter p-3 rounded-lg bg-[var(--cm-error-soft)] border border-[var(--cm-error)]/30 text-xs text-[var(--cm-error)]">
              {error}
            </div>
          )}

          {loading && <div className="cm-memory-loader" aria-label="Authenticating workspace" />}

          <button
            type="submit"
            disabled={loading}
            className="cm-btn-primary w-full py-2.5 px-4 text-sm disabled:opacity-50 flex items-center justify-center gap-2 group"
          >
            <span>
              {loading
                ? 'Verifying...'
                : mode === 'bootstrap'
                  ? 'Initialize Workspace'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Sign In'}
            </span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[var(--cm-border)] flex items-start gap-2.5 text-xs text-[var(--cm-text-muted)]">
          <ShieldCheck className="w-4 h-4 text-[var(--cm-success)] shrink-0 mt-0.5" />
          <span>
            Sessions use signed in-memory Bearer tokens scoped to your organisation and client
            memories.
          </span>
        </div>
      </div>
    </div>
  );
};
