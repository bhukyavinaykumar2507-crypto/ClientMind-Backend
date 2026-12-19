import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  RefreshCw,
  ArrowUpRight,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  Database,
  Sparkles,
  Users,
  CalendarClock,
  MessageSquare,
  Activity,
} from 'lucide-react';
import type { DashboardPayload, HindsightHealthStatus, NavSection } from '../types';
import { apiRequest, formatDateTime, formatShortDate } from '../lib/api';
import { useTheme } from '../lib/theme';
import { useCountUp } from '../lib/useCountUp';

const AnimatedKpiValue: React.FC<{ value: number }> = ({ value }) => {
  const display = useCountUp(value);
  return <>{display}</>;
};

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
  onSelectClient: (clientId: string) => void;
  hindsightHealth: HindsightHealthStatus | null;
  refreshSignal?: number;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectClient,
  hindsightHealth,
  refreshSignal = 0,
}) => {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasDataRef = useRef(false);
  const { resolvedTheme } = useTheme();

  const loadDashboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else if (!hasDataRef.current) setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardPayload>('/api/dashboard');
      hasDataRef.current = true;
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshSignal]);

  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        loadDashboard();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="space-y-8 view-enter">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-72 rounded-lg cm-skeleton" />
            <div className="h-4 w-96 max-w-full rounded cm-skeleton" />
          </div>
          <div className="flex gap-3">
            <div className="h-9 w-24 rounded-[10px] cm-skeleton" />
            <div className="h-9 w-32 rounded-[10px] cm-skeleton" />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className={`h-24 cm-card cm-skeleton cm-stagger-${idx + 1}`} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-80 lg:col-span-2 cm-card-elevated cm-skeleton cm-stagger-2" />
          <div className="h-80 cm-card cm-skeleton cm-stagger-3" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="cm-card p-6 border-[var(--cm-error)]/40 text-sm text-[var(--cm-error)] flex flex-wrap items-center justify-between gap-3">
        <span>{error}</span>
        <button
          type="button"
          onClick={() => loadDashboard(true)}
          className="cm-btn-secondary px-3 py-1.5 text-xs"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const isDark = resolvedTheme === 'dark';
  const chartColors = {
    indigo: isDark ? '#6366F1' : '#4F46E5',
    lavender: isDark ? '#818CF8' : '#7C3AED',
    amber: isDark ? '#F59E0B' : '#D97706',
    red: isDark ? '#F87171' : '#DC2626',
    grid: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(23, 25, 35, 0.08)',
    axis: isDark ? '#94A3B8' : '#475569',
    tooltipBg: isDark ? '#141622' : '#FFFFFF',
    tooltipBorder: isDark ? '#373B50' : '#E2E8F0',
    tooltipText: isDark ? '#F8FAFC' : '#171923',
  };

  const hasRecordedOperations = data.operationSummary.totalRecorded > 0;

  const metrics: Array<{
    label: string;
    value: number;
    subtext?: string;
    accent?: 'indigo' | 'success' | 'warning' | 'ai';
  }> = [
    {
      label: 'Total Clients',
      value: data.metrics.totalClients,
      subtext:
        data.metrics.sampleClientsCount > 0
          ? `${data.metrics.sampleClientsCount} sample · ${data.metrics.realClientsCount} custom`
          : undefined,
      accent: 'indigo',
    },
    { label: 'Active Opportunities', value: data.metrics.activeOpportunities },
    {
      label: 'Won Proposals',
      value: data.metrics.wonProposals,
      accent: data.metrics.wonProposals > 0 ? 'success' : undefined,
    },
    {
      label: 'Lost / Rejected',
      value: data.metrics.lostProposals,
      accent: data.metrics.lostProposals > 0 ? 'warning' : undefined,
    },
    { label: 'Open Commitments', value: data.metrics.openCommitments },
    {
      label: 'Retained Memories',
      value: data.metrics.retainedMemoriesCount,
      subtext:
        data.metrics.retainedMemoriesCount === 0 && data.metrics.failedOperationsCount > 0
          ? `${data.metrics.failedOperationsCount} retain error(s)`
          : data.metrics.pendingOperationsCount > 0
            ? `${data.metrics.pendingOperationsCount} pending`
            : undefined,
      accent: 'ai',
    },
  ];

  const statusIndicators = [
    {
      label: 'Succeeded',
      count: data.operationSummary.succeeded,
      icon: CheckCircle2,
      colorVar: 'var(--cm-success)',
      bgVar: 'var(--cm-success-soft)',
    },
    {
      label: 'Failed',
      count: data.operationSummary.failed,
      icon: XCircle,
      colorVar: 'var(--cm-error)',
      bgVar: 'var(--cm-error-soft)',
    },
    {
      label: 'Pending',
      count: data.operationSummary.pending,
      icon: Clock,
      colorVar: 'var(--cm-warning)',
      bgVar: 'var(--cm-warning-soft)',
    },
    {
      label: 'Guarded / Skipped',
      count: data.operationSummary.blockedOrSkipped,
      icon: ShieldAlert,
      colorVar: 'var(--cm-ai)',
      bgVar: 'var(--cm-ai-soft)',
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Executive Intelligence Overview
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            Live client pipeline metrics, Hindsight memory operations, and outcome-informed intelligence.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadDashboard(true)}
            className="cm-btn-secondary px-3.5 py-2 text-xs flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('clients')}
            className="cm-btn-primary px-4 py-2 text-xs whitespace-nowrap"
          >
            Log Interaction
          </button>
        </div>
      </div>

      {hindsightHealth && !hindsightHealth.connected && (
        <div className="cm-card p-4 border-[var(--cm-warning)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[var(--cm-warning)] shrink-0 mt-0.5" />
            <div className="text-sm min-w-0">
              <div className="font-medium text-[var(--cm-warning)]">
                Hindsight Cloud connection requires attention
              </div>
              <div className="text-xs text-[var(--cm-text-secondary)] mt-0.5 break-words">
                {hindsightHealth.error || 'Verify HINDSIGHT_API_KEY in environment secrets.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="cm-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap self-start sm:self-center shrink-0"
          >
            View Diagnostics
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {metrics.map((m, idx) => (
          <div
            key={m.label}
            className={`cm-card cm-card-interactive p-4 flex flex-col justify-between min-h-[108px] min-w-0 cm-stagger-${Math.min(idx + 1, 6)}`}
          >
            <div className="text-xs font-medium text-[var(--cm-text-muted)] leading-snug">{m.label}</div>
            <div className="mt-2.5 space-y-1">
              <div
                className="text-2xl font-display font-bold leading-none tabular-nums font-mono"
                style={{
                  color:
                    m.accent === 'indigo'
                      ? 'var(--cm-accent)'
                      : m.accent === 'success'
                        ? 'var(--cm-success)'
                        : m.accent === 'warning'
                          ? 'var(--cm-warning)'
                          : m.accent === 'ai'
                            ? 'var(--cm-ai)'
                            : 'var(--cm-text)',
                }}
              >
                <AnimatedKpiValue value={m.value} />
              </div>
              <div className="text-[11px] text-[var(--cm-text-muted)] min-h-[16px] truncate">
                {m.subtext || ''}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Main Analytics + Insights Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Left 2/3: Hindsight Memory Operations */}
        <div className="lg:col-span-2 cm-card-elevated p-5 sm:p-6 space-y-5 min-w-0 flex flex-col cm-stagger-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--cm-text)]">
                Hindsight Memory Operations
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-1 font-mono tabular-nums">
                Retain: {data.metrics.retainOpsCount ?? data.opBreakdown.find((o) => o.operation === 'Retain')?.total ?? 0}{' '}
                · Recall: {data.metrics.recallOpsCount ?? data.opBreakdown.find((o) => o.operation === 'Recall')?.total ?? 0}{' '}
                · Reflect: {data.metrics.reflectOpsCount ?? data.opBreakdown.find((o) => o.operation === 'Reflect')?.total ?? 0}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="text-xs font-medium text-[var(--cm-accent)] dark:text-[var(--cm-highlight)] hover:opacity-80 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Open Explorer</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {refreshing && <div className="cm-memory-loader" aria-label="Refreshing memory operations" />}

          {/* Operation Status Breakdown Indicators */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {statusIndicators.map((ind) => {
              const Icon = ind.icon;
              return (
                <div
                  key={ind.label}
                  className="cm-surface-secondary px-3 py-2.5 flex items-center justify-between gap-2 min-w-0 hover:translate-y-[-1px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: ind.bgVar, color: ind.colorVar }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs text-[var(--cm-text-secondary)] truncate">
                      {ind.label}
                    </span>
                  </div>
                  <span
                    className="text-sm font-mono font-semibold tabular-nums shrink-0"
                    style={{ color: ind.colorVar }}
                  >
                    <AnimatedKpiValue value={ind.count} />
                  </span>
                </div>
              );
            })}
          </div>

          {hasRecordedOperations && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--cm-text-muted)] font-mono tabular-nums">
                <span>Hindsight Operation Reliability</span>
                <span>
                  {Math.round(
                    (data.operationSummary.succeeded /
                      Math.max(1, data.operationSummary.totalRecorded)) *
                      100
                  )}
                  % succeeded ({data.operationSummary.succeeded}/{data.operationSummary.totalRecorded})
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--cm-bg-secondary)] overflow-hidden">
                <div
                  className="cm-progress-fill h-full rounded-full"
                  style={{
                    width: `${Math.round(
                      (data.operationSummary.succeeded /
                        Math.max(1, data.operationSummary.totalRecorded)) *
                        100
                    )}%`,
                    background: 'linear-gradient(90deg, var(--cm-accent), var(--cm-success))',
                  }}
                />
              </div>
            </div>
          )}

          {!hasRecordedOperations ? (
            <div className="cm-surface-secondary p-6 sm:p-8 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl mx-auto flex items-center justify-center bg-[var(--cm-accent-soft)] text-[var(--cm-accent)]">
                <Database className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-sm font-semibold text-[var(--cm-text)]">
                  No Retain, Recall, or Reflect operations recorded yet
                </h3>
                <p className="text-xs text-[var(--cm-text-muted)] leading-relaxed">
                  Capture a client interaction, query the AI Assistant, or run a verification check to generate live Hindsight memory operations.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('clients')}
                  className="cm-btn-primary px-3.5 py-2 text-xs whitespace-nowrap"
                >
                  Capture Client Interaction
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('live-memory')}
                  className="cm-btn-secondary px-3.5 py-2 text-xs whitespace-nowrap"
                >
                  Open Live Memory
                </button>
              </div>
            </div>
          ) : (
            <div className="h-64 w-full mt-auto">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.opBreakdown} barGap={6} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                  <XAxis
                    dataKey="operation"
                    stroke={chartColors.axis}
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke={chartColors.axis}
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{
                      fill: isDark ? 'rgba(99, 102, 241, 0.08)' : 'rgba(79, 70, 229, 0.06)',
                    }}
                    contentStyle={{
                      backgroundColor: chartColors.tooltipBg,
                      border: `1px solid ${chartColors.tooltipBorder}`,
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: chartColors.tooltipText,
                      boxShadow: isDark
                        ? '0 10px 28px rgba(0, 0, 0, 0.35)'
                        : '0 10px 28px rgba(15, 23, 42, 0.08)',
                    }}
                    labelStyle={{
                      color: chartColors.tooltipText,
                      fontWeight: 600,
                      marginBottom: '4px',
                    }}
                    itemStyle={{
                      color: chartColors.tooltipText,
                    }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: '11px', color: chartColors.axis, paddingTop: '8px' }}
                  />
                  <Bar
                    dataKey="success"
                    name="Succeeded"
                    fill={chartColors.indigo}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive
                    animationDuration={650}
                  />
                  <Bar
                    dataKey="pending"
                    name="Pending"
                    fill={chartColors.amber}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive
                    animationDuration={650}
                  />
                  <Bar
                    dataKey="failed"
                    name="Failed"
                    fill={chartColors.red}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive
                    animationDuration={650}
                  />
                  <Bar
                    dataKey="blockedOrSkipped"
                    name="Guarded / Skipped"
                    fill={chartColors.lavender}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive
                    animationDuration={650}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right 1/3: Client Intelligence Insights (Overlap-free responsive vertical layout) */}
        <div className="cm-card cm-card-interactive p-5 sm:p-6 flex flex-col min-w-0 cm-stagger-3">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--cm-text)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--cm-ai)] shrink-0" />
                <span>Client Intelligence Insights</span>
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Derived directly from recorded client interactions and outcomes
              </p>
            </div>
          </div>

          {data.insights.length === 0 ? (
            <div className="flex-1 cm-surface-secondary p-6 flex flex-col items-center justify-center text-center gap-2.5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--cm-ai-soft)] text-[var(--cm-ai)]">
                <Sparkles className="w-4 h-4" />
              </div>
              <p className="text-xs text-[var(--cm-text-muted)] max-w-[220px] leading-relaxed">
                Add a client or capture an interaction to generate grounded insights.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--cm-border)]">
              {data.insights.slice(0, 4).map((ins, idx) => (
                <button
                  key={`${ins.clientId}-${idx}`}
                  type="button"
                  onClick={() => {
                    onSelectClient(ins.clientId);
                    onNavigate(ins.type === 'warning' ? 'proposals' : 'assistant');
                  }}
                  className="w-full text-left py-3 first:pt-2 last:pb-2 px-2.5 hover:bg-[var(--cm-bg-secondary)] transition-colors rounded-[10px] flex flex-col gap-1.5 min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 min-w-0">
                    <span className="text-xs font-semibold text-[var(--cm-accent)] break-words">
                      {ins.clientName}
                    </span>
                    {ins.isSample && (
                      <span className="text-[11px] font-mono text-[var(--cm-ai)] shrink-0">
                        Demo Sample
                      </span>
                    )}
                  </div>
                  <div
                    className="text-xs font-medium leading-snug break-words"
                    style={{
                      color:
                        ins.type === 'warning'
                          ? 'var(--cm-warning)'
                          : ins.type === 'info'
                            ? 'var(--cm-ai)'
                            : 'var(--cm-text)',
                    }}
                  >
                    {ins.title}
                  </div>
                  <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed break-words">
                    {ins.detail}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Risk Indicators & Commitments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cm-card cm-card-interactive p-5 sm:p-6 min-w-0 cm-stagger-4">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">
              Client Relationship Risk
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="text-xs font-medium text-[var(--cm-accent)] hover:opacity-80 whitespace-nowrap"
            >
              Manage Clients
            </button>
          </div>
          {data.riskIndicators.length === 0 ? (
            <div className="cm-surface-secondary p-6 text-center space-y-2.5">
              <div className="w-9 h-9 rounded-xl mx-auto flex items-center justify-center bg-[var(--cm-accent-soft)] text-[var(--cm-accent)]">
                <Users className="w-4 h-4" />
              </div>
              <p className="text-xs text-[var(--cm-text-muted)]">No active clients found.</p>
              <button
                type="button"
                onClick={() => onNavigate('clients')}
                className="cm-btn-secondary px-3 py-1.5 text-xs"
              >
                Add First Client
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--cm-border)] text-[var(--cm-text-muted)]">
                    <th className="pb-2.5 font-medium pr-3">Client</th>
                    <th className="pb-2.5 font-medium pr-3">Risk</th>
                    <th className="pb-2.5 font-medium text-right whitespace-nowrap pr-3">
                      Follow-ups
                    </th>
                    <th className="pb-2.5 font-medium text-right whitespace-nowrap">Rejections</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cm-border)]">
                  {data.riskIndicators.map((r) => (
                    <tr
                      key={r.clientId}
                      onClick={() => {
                        onSelectClient(r.clientId);
                        onNavigate('clients');
                      }}
                      className="hover:bg-[var(--cm-bg-secondary)] cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3 min-w-[140px]">
                        <div className="font-medium text-[var(--cm-text)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{r.clientName}</span>
                          {r.isSample && (
                            <span className="text-[11px] font-mono font-normal text-[var(--cm-ai)]">
                              · Demo Sample
                            </span>
                          )}
                        </div>
                        <div className="text-[var(--cm-text-muted)] mt-0.5">{r.company}</div>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className="font-medium"
                          style={{
                            color:
                              r.riskLevel === 'high'
                                ? 'var(--cm-error)'
                                : r.riskLevel === 'medium'
                                  ? 'var(--cm-warning)'
                                  : 'var(--cm-success)',
                          }}
                        >
                          {r.riskLevel.charAt(0).toUpperCase() + r.riskLevel.slice(1)}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums font-mono text-[var(--cm-text-secondary)]">
                        {r.openFollowups}
                      </td>
                      <td className="py-3 text-right tabular-nums font-mono text-[var(--cm-text-secondary)]">
                        {r.rejectedOutcomes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="cm-card cm-card-interactive p-5 sm:p-6 min-w-0 cm-stagger-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">Upcoming Commitments</h2>
            <button
              type="button"
              onClick={() => onNavigate('followups')}
              className="text-xs font-medium text-[var(--cm-accent)] hover:opacity-80 whitespace-nowrap"
            >
              View All
            </button>
          </div>
          {data.upcomingCommitments.length === 0 ? (
            <div className="cm-surface-secondary p-6 text-center space-y-2.5">
              <div className="w-9 h-9 rounded-xl mx-auto flex items-center justify-center bg-[var(--cm-accent-soft)] text-[var(--cm-accent)]">
                <CalendarClock className="w-4 h-4" />
              </div>
              <p className="text-xs text-[var(--cm-text-muted)] max-w-xs mx-auto leading-relaxed">
                No open commitments yet. Confirmed commitments extracted from interactions appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--cm-border)]">
              {data.upcomingCommitments.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--cm-text)] break-words">
                      {item.title}
                    </span>
                    <span className="text-[var(--cm-text-muted)] font-mono tabular-nums whitespace-nowrap shrink-0">
                      {formatShortDate(item.dueDate)}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--cm-text-muted)]">
                    {item.clientName}
                    {item.isSample ? ' (Demo Sample)' : ''} · {item.category}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Interactions + Recent Memory Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cm-card cm-card-interactive p-5 sm:p-6 min-w-0 cm-stagger-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">
              Recent Interactions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="text-xs font-medium text-[var(--cm-accent)] hover:opacity-80 whitespace-nowrap"
            >
              Log Interaction
            </button>
          </div>
          {data.recentInteractions.length === 0 ? (
            <div className="cm-surface-secondary p-6 text-center space-y-2.5">
              <div className="w-9 h-9 rounded-xl mx-auto flex items-center justify-center bg-[var(--cm-accent-soft)] text-[var(--cm-accent)]">
                <MessageSquare className="w-4 h-4" />
              </div>
              <p className="text-xs text-[var(--cm-text-muted)]">No interactions captured yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('clients')}
                className="cm-btn-secondary px-3 py-1.5 text-xs"
              >
                Capture First Interaction
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--cm-border)]">
              {data.recentInteractions.slice(0, 5).map((intItem) => (
                <div key={intItem.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--cm-text)] break-words">
                      {intItem.title}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 font-medium whitespace-nowrap shrink-0"
                      style={{
                        color:
                          intItem.hindsightStatus === 'retained'
                            ? 'var(--cm-success)'
                            : intItem.hindsightStatus === 'failed'
                              ? 'var(--cm-error)'
                              : 'var(--cm-warning)',
                      }}
                    >
                      {intItem.hindsightStatus === 'retained' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : intItem.hindsightStatus === 'failed' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>Hindsight: {intItem.hindsightStatus}</span>
                    </span>
                  </div>
                  <div className="text-xs text-[var(--cm-text-muted)]">
                    {intItem.clientName}
                    {intItem.isSample ? ' (Demo Sample)' : ''} · {intItem.channel} ·{' '}
                    {formatDateTime(intItem.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="cm-card cm-card-interactive p-5 sm:p-6 min-w-0 cm-stagger-7">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">
              Recent Hindsight Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('live-memory')}
              className="text-xs font-medium text-[var(--cm-accent)] hover:opacity-80 whitespace-nowrap"
            >
              Live Stream
            </button>
          </div>
          {data.recentMemoryActivity.length === 0 ? (
            <div className="cm-surface-secondary p-6 text-center space-y-2.5">
              <div className="w-9 h-9 rounded-xl mx-auto flex items-center justify-center bg-[var(--cm-ai-soft)] text-[var(--cm-ai)]">
                <Activity className="w-4 h-4" />
              </div>
              <p className="text-xs text-[var(--cm-text-muted)]">
                No Hindsight API calls logged yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--cm-border)]">
              {data.recentMemoryActivity.slice(0, 6).map((op, idx) => (
                <div
                  key={op.id}
                  style={{ animationDelay: `${idx * 45}ms` }}
                  className="cm-list-item-enter py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-xs hover:bg-[var(--cm-bg-secondary)]/60 rounded-lg px-2 transition-colors min-w-0"
                >
                  <div className="min-w-0">
                    <div className="text-[var(--cm-text)] font-medium truncate">
                      {op.operation.toUpperCase()} · {op.clientName}
                      {op.isSample ? ' (Demo Sample)' : ''}
                    </div>
                    <div className="text-[var(--cm-text-muted)] truncate">
                      {op.queryPreview || op.documentId || op.bankId}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div
                      className="inline-flex items-center gap-1 justify-end"
                      style={{
                        color:
                          op.status === 'success'
                            ? 'var(--cm-success)'
                            : op.status === 'blocked' || op.status === 'skipped'
                              ? 'var(--cm-warning)'
                              : 'var(--cm-error)',
                      }}
                    >
                      {op.status === 'success' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : op.status === 'blocked' || op.status === 'skipped' ? (
                        <ShieldAlert className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      <span>
                        {op.status} ({op.resultCount})
                      </span>
                    </div>
                    <div className="text-[var(--cm-text-muted)]">{op.durationMs}ms</div>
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
