import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import { TrendingUp, FlaskConical, Presentation } from 'lucide-react';
import type { ClientRecord, MemoryScorecard, NavSection } from '../types';
import { OutcomesView } from './OutcomesView';
import { EvaluationView } from './EvaluationView';
import { JudgingView } from './JudgingView';
import { apiRequest } from '../lib/api';
import { useTheme } from '../lib/theme';

export type AnalyticsTab = 'outcomes' | 'evaluation' | 'judging';

interface AnalyticsViewProps {
  client: ClientRecord | null;
  initialTab?: AnalyticsTab;
  onNavigate: (section: NavSection) => void;
  onSelectClient: (clientId: string) => void;
  onMemoryActivity?: () => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  client,
  initialTab = 'outcomes',
  onNavigate,
  onSelectClient,
  onMemoryActivity,
}) => {
  const [tab, setTab] = useState<AnalyticsTab>(initialTab);
  const [scorecard, setScorecard] = useState<MemoryScorecard | null>(null);
  const [scorecardError, setScorecardError] = useState<string | null>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let cancelled = false;
    setScorecardError(null);
    apiRequest<{ scorecard: MemoryScorecard }>('/api/evaluation/scorecard')
      .then((r) => {
        if (!cancelled) setScorecard(r.scorecard);
      })
      .catch((err) => {
        if (!cancelled) {
          setScorecardError(
            err instanceof Error ? err.message : 'Unable to load workspace intelligence scorecard'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [tab, client?.id]);

  const isDark = resolvedTheme === 'dark';
  const chartColors = {
    indigo: isDark ? '#6366F1' : '#4F46E5',
    lavender: isDark ? '#818CF8' : '#7C3AED',
    purple: isDark ? '#A78BFA' : '#8B5CF6',
    green: isDark ? '#22C55E' : '#16A34A',
    amber: isDark ? '#F59E0B' : '#D97706',
    grid: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(23, 25, 35, 0.08)',
    axis: isDark ? '#94A3B8' : '#475569',
    tooltipBg: isDark ? '#141622' : '#FFFFFF',
    tooltipBorder: isDark ? '#373B50' : '#E2E8F0',
    tooltipText: isDark ? '#F8FAFC' : '#171923',
  };

  const chartSeries = scorecard
    ? [
        { name: 'Facts Retained', value: scorecard.factsRetainedSuccessfully, color: chartColors.indigo },
        { name: 'Memories Recalled', value: scorecard.relevantMemoriesRetrieved, color: chartColors.lavender },
        { name: 'AI Answers', value: scorecard.contextualAnswersGenerated, color: chartColors.purple },
        { name: 'Outcome Proposals', value: scorecard.outcomeInformedRecommendations, color: chartColors.green },
        { name: 'Retrieval Alerts', value: scorecard.memoryRetrievalFailures, color: chartColors.amber },
      ]
    : [];

  const hasChartData = chartSeries.some((s) => s.value > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Analytics, Outcomes & Verification
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            Workspace memory intelligence metrics, closed-loop outcome learning, evaluation laboratory, and executive presentation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 cm-surface-secondary self-start">
          {(
            [
              { id: 'outcomes', label: 'Outcome Learning', icon: TrendingUp },
              { id: 'evaluation', label: 'Evaluation Lab', icon: FlaskConical },
              { id: 'judging', label: 'Judging Mode', icon: Presentation },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] dark:text-[var(--cm-highlight)] border border-[var(--cm-accent-border)]'
                    : 'text-[var(--cm-text-secondary)] hover:text-[var(--cm-text)] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {scorecardError && (
        <div className="p-3.5 rounded-xl bg-[var(--cm-warning-soft)] border border-[var(--cm-warning)]/30 text-xs text-[var(--cm-warning)]">
          {scorecardError}
        </div>
      )}

      {/* Coordinated Enterprise Chart */}
      {scorecard && (
        <div className="cm-card-elevated cm-card-interactive cm-stagger-1 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)]">
                Workspace Memory & AI Intelligence Breakdown
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Indigo: Retained · Lavender: Recalled · Purple: AI Synthesis · Green: Outcomes · Amber: Alerts
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-[var(--cm-text-secondary)]">
              Suite Pass Rate:{' '}
              <span className="font-semibold text-[var(--cm-accent)]">
                {scorecard.executedSuccessRatePct !== null
                  ? `${scorecard.executedSuccessRatePct}%`
                  : 'Not Run'}
              </span>
            </div>
          </div>

          {!hasChartData ? (
            <div className="cm-surface-secondary p-6 text-center text-xs text-[var(--cm-text-muted)]">
              No memory operations, AI answers, or outcome proposals recorded yet. Run the Evaluation Lab suite or capture client interactions to populate live metrics.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartSeries} barSize={36}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} />
                  <XAxis
                    dataKey="name"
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
                    contentStyle={{
                      backgroundColor: chartColors.tooltipBg,
                      border: `1px solid ${chartColors.tooltipBorder}`,
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: chartColors.tooltipText,
                    }}
                  />
                  <Bar dataKey="value" name="Count" radius={[6, 6, 0, 0]} isAnimationActive animationDuration={650}>
                    {chartSeries.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      <div key={tab} className="cm-tab-panel">
        {tab === 'outcomes' && (
          <OutcomesView
            client={client}
            onNavigate={onNavigate}
            onMemoryActivity={onMemoryActivity}
          />
        )}
        {tab === 'evaluation' && (
          <EvaluationView client={client} onMemoryActivity={onMemoryActivity} />
        )}
        {tab === 'judging' && (
          <JudgingView onNavigate={onNavigate} onSelectClient={onSelectClient} />
        )}
      </div>
    </div>
  );
};
