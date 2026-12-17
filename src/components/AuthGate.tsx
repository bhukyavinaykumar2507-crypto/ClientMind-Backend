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
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#0f172a] border border-slate-800/80 rounded-xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">ClientMind AI</h1>
            <p className="text-xs text-slate-400">
              Every conversation remembered. Every decision smarter.
            </p>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-lg font-medium text-slate-100">
            {mode === 'bootstrap'
              ? 'Claim Workspace Admin'
              : mode === 'register'
                ? 'Create Workspace Account'
                : 'Sign In to Workspace'}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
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
          <div className="flex items-center gap-1 p-1 bg-[#090e1a] border border-slate-800 rounded-lg mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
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
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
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
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Your Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Organisation
                </label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Work Email
            </label>
            <input
              type="email"
              required={!status.passcodeEnabled}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full px-3.5 py-2.5 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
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
                className="w-full px-3.5 py-2.5 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-cyan-500 pr-10"
              />
              <Lock className="w-4 h-4 text-slate-500 absolute right-3 top-3" />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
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
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800/80 flex items-start gap-2.5 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
          <span>
            Sessions use signed in-memory Bearer tokens scoped to your organisation and client
            memories.
          </span>
        </div>
      </div>
    </div>
  );
};
