import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { RefreshCw, ArrowUpRight, AlertTriangle } from 'lucide-react';
import type { DashboardPayload, HindsightHealthStatus, NavSection } from '../types';
import { apiRequest, formatDateTime, formatShortDate } from '../lib/api';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
  onSelectClient: (clientId: string) => void;
  hindsightHealth: HindsightHealthStatus | null;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectClient,
  hindsightHealth,
}) => {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardPayload>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-[#0f172a] border border-slate-800/80 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-72 lg:col-span-2 bg-[#0f172a] border border-slate-800/80 rounded-xl" />
          <div className="h-72 bg-[#0f172a] border border-slate-800/80 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-[#0f172a] border border-red-500/30 rounded-xl text-sm text-red-300 flex items-center justify-between">
        <span>{error}</span>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg text-xs font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const metrics = [
    { label: 'Total Clients', value: data.metrics.totalClients },
    { label: 'Active Opportunities', value: data.metrics.activeOpportunities },
    { label: 'Won Proposals', value: data.metrics.wonProposals },
    { label: 'Lost / Rejected', value: data.metrics.lostProposals },
    { label: 'Open Commitments', value: data.metrics.openCommitments },
    { label: 'Retained Memories', value: data.metrics.retainedMemoriesCount },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Executive Intelligence Overview
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Live client pipeline metrics, Hindsight memory operations, and outcome-informed risks.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#0f172a] hover:bg-slate-800 border border-slate-800 rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('clients')}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 rounded-lg transition-colors whitespace-nowrap"
          >
            Log Interaction
          </button>
        </div>
      </div>

      {hindsightHealth && !hindsightHealth.connected && (
        <div className="p-4 bg-[#0f172a] border border-amber-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <div className="font-medium text-amber-200">
                Hindsight Cloud connection requires configuration
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {hindsightHealth.error || 'Verify HINDSIGHT_API_KEY in environment secrets.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg whitespace-nowrap self-start sm:self-center"
          >
            View Diagnostics
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4"
          >
            <div className="text-xs text-slate-400 truncate">{m.label}</div>
            <div className="text-2xl font-semibold text-white mt-2 tabular-nums font-mono">
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {/* Main Analytics + Insights Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#0f172a] border border-slate-800/80 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-white">Hindsight Memory Operations</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Actual recorded retain, recall, and reflect calls in this workspace
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 flex items-center gap-1 whitespace-nowrap"
            >
              <span>Open Explorer</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.opBreakdown} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis
                  dataKey="operation"
                  stroke="#94a3b8"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#090e1a',
                    border: '1px solid rgba(148,163,184,0.2)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                />
                <Bar dataKey="success" name="Succeeded" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="error" name="Failed / Blocked" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-white">Client Intelligence Insights</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Derived directly from recorded client interactions and outcomes
          </p>

          {data.insights.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 text-center py-8">
              Add a client or capture an interaction to generate grounded insights.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {data.insights.slice(0, 4).map((ins, idx) => (
                <button
                  key={`${ins.clientId}-${idx}`}
                  type="button"
                  onClick={() => {
                    onSelectClient(ins.clientId);
                    onNavigate(ins.type === 'warning' ? 'proposals' : 'assistant');
                  }}
                  className="w-full text-left py-3 first:pt-0 last:pb-0 hover:bg-slate-800/25 transition-colors rounded"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-cyan-300">{ins.clientName}</span>
                    <span
                      className={
                        ins.type === 'warning'
                          ? 'text-amber-400'
                          : ins.type === 'action'
                            ? 'text-slate-400'
                            : 'text-teal-400'
                      }
                    >
                      {ins.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{ins.detail}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Risk Indicators & Commitments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">Client Relationship Risk</h2>
            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              Manage Clients
            </button>
          </div>
          {data.riskIndicators.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">No active clients found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2.5 font-medium">Client</th>
                    <th className="pb-2.5 font-medium">Risk</th>
                    <th className="pb-2.5 font-medium text-right">Follow-ups</th>
                    <th className="pb-2.5 font-medium text-right">Rejections</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {data.riskIndicators.map((r) => (
                    <tr
                      key={r.clientId}
                      onClick={() => {
                        onSelectClient(r.clientId);
                        onNavigate('clients');
                      }}
                      className="hover:bg-slate-800/35 cursor-pointer"
                    >
                      <td className="py-3 pr-3">
                        <div className="font-medium text-slate-200">
                          {r.clientName}
                          {r.isSample && (
                            <span className="text-slate-500 font-normal"> · Sample</span>
                          )}
                        </div>
                        <div className="text-slate-500">{r.company}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={
                            r.riskLevel === 'high'
                              ? 'text-red-400 font-medium'
                              : r.riskLevel === 'medium'
                                ? 'text-amber-400 font-medium'
                                : 'text-teal-400 font-medium'
                          }
                        >
                          {r.riskLevel.charAt(0).toUpperCase() + r.riskLevel.slice(1)}
                        </span>
                      </td>
                      <td className="py-3 text-right tabular-nums font-mono text-slate-300">
                        {r.openFollowups}
                      </td>
                      <td className="py-3 text-right tabular-nums font-mono text-slate-300">
                        {r.rejectedOutcomes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">Upcoming Commitments</h2>
            <button
              type="button"
              onClick={() => onNavigate('followups')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              View All
            </button>
          </div>
          {data.upcomingCommitments.length === 0 ? (
            <div className="py-6 text-xs text-slate-500">
              No open commitments yet. Confirmed commitments from interactions appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {data.upcomingCommitments.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200">{item.title}</span>
                    <span className="text-slate-400 font-mono tabular-nums whitespace-nowrap">
                      {formatShortDate(item.dueDate)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {item.clientName} · {item.category}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Interactions + Recent Memory Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6">
          <h2 className="text-base font-semibold text-white mb-4">Recent Interactions</h2>
          {data.recentInteractions.length === 0 ? (
            <div className="py-6 text-xs text-slate-500 space-y-3">
              <p>No interactions captured yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('clients')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium"
              >
                Capture First Interaction
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {data.recentInteractions.slice(0, 5).map((intItem) => (
                <div key={intItem.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200">{intItem.title}</span>
                    <span
                      className={
                        intItem.hindsightStatus === 'retained'
                          ? 'text-teal-400'
                          : intItem.hindsightStatus === 'failed'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }
                    >
                      Hindsight: {intItem.hindsightStatus}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {intItem.clientName} · {intItem.channel} · {formatDateTime(intItem.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6">
          <h2 className="text-base font-semibold text-white mb-4">Recent Hindsight Activity</h2>
          {data.recentMemoryActivity.length === 0 ? (
            <p className="text-xs text-slate-500 py-6">
              No Hindsight API calls logged yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {data.recentMemoryActivity.slice(0, 6).map((op) => (
                <div key={op.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="text-slate-200 font-medium truncate">
                      {op.operation.toUpperCase()} · {op.clientName}
                    </div>
                    <div className="text-slate-500 truncate">
                      {op.queryPreview || op.documentId || op.bankId}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className={op.status === 'success' ? 'text-teal-400' : 'text-amber-400'}>
                      {op.status} ({op.resultCount})
                    </div>
                    <div className="text-slate-500">{op.durationMs}ms</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
