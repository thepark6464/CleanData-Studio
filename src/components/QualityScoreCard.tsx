import React from 'react';
import type { QualityScoreBreakdown } from '../lib/cleaner';

interface QualityScoreCardProps {
  title: string;
  breakdown: QualityScoreBreakdown;
  comparisonScore?: number;
}

export const QualityScoreCard: React.FC<QualityScoreCardProps> = ({
  title,
  breakdown,
  comparisonScore,
}) => {
  const delta =
    comparisonScore !== undefined
      ? Math.round((breakdown.score - comparisonScore) * 10) / 10
      : null;

  const scoreColor =
    breakdown.score >= 90
      ? { text: 'text-accent-light', stroke: '#A3A77A', track: '#313131' }
      : breakdown.score >= 70
      ? { text: 'text-on-warning-tint', stroke: '#C48A3A', track: '#313131' }
      : { text: 'text-on-error-tint', stroke: '#B85450', track: '#313131' };

  const hasPassMetrics =
    breakdown.passingCells !== undefined && breakdown.totalCells > 0;
  const passPct =
    breakdown.validationPassRate !== undefined
      ? Math.round(breakdown.validationPassRate * 1000) / 10
      : breakdown.score;

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clampedScore = Math.max(0, Math.min(100, breakdown.score));
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;

  const components = [
    {
      label: 'Missing cells',
      weight: '30 pts',
      rate: breakdown.missingRate,
      countText: `${breakdown.missingCount} / ${breakdown.totalCells} cells`,
      penalty: Math.round(30 * breakdown.missingRate * 10) / 10,
    },
    {
      label: 'Invalid syntax / dates / numbers',
      weight: '30 pts',
      rate: breakdown.invalidRate,
      countText: `${breakdown.invalidCount} / ${breakdown.totalCells} cells`,
      penalty: Math.round(30 * breakdown.invalidRate * 10) / 10,
    },
    {
      label: 'Duplicate rows',
      weight: '25 pts',
      rate: breakdown.duplicateRate,
      countText: `${breakdown.duplicateRowCount} / ${breakdown.totalRows} rows`,
      penalty: Math.round(25 * breakdown.duplicateRate * 10) / 10,
    },
    {
      label: 'Type inconsistency',
      weight: '15 pts',
      rate: breakdown.typeInconsistencyRate,
      countText: `${breakdown.typeInconsistentCount} inconsistent`,
      penalty: Math.round(15 * breakdown.typeInconsistencyRate * 10) / 10,
    },
  ];

  return (
    <div className="bg-surface border border-outline rounded-md p-space-300">
      <div className="flex items-center justify-between gap-space-200 border-b border-outline pb-space-200">
        <div className="min-w-0">
          <h3 className="font-title text-title-md text-text-primary">{title}</h3>
          <p className="mt-0.5 font-caption text-caption text-text-secondary">
            {hasPassMetrics
              ? `Measured passing cells: ${breakdown.passingCells?.toLocaleString()} / ${breakdown.totalCells.toLocaleString()} (${passPct}%)`
              : 'Measured validation & deduplication score (0–100)'}
          </p>
          {delta !== null && delta !== 0 && (
            <p
              className={`mt-1 font-mono text-mono-sm font-semibold tabular-nums ${
                delta > 0 ? 'text-accent-light' : 'text-on-error-tint'
              }`}
            >
              {delta > 0 ? `+${delta}` : delta} pts vs. input
            </p>
          )}
        </div>

        {/* Crisp SVG radial quality gauge */}
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
          <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke={scoreColor.track}
              strokeWidth="5.5"
            />
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke={scoreColor.stroke}
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            />
          </svg>
          <span
            className={`absolute font-mono text-sm font-bold tabular-nums ${scoreColor.text}`}
          >
            {breakdown.score}
          </span>
        </div>
      </div>

      <dl className="mt-space-200 space-y-space-100 text-xs">
        {components.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-space-200">
            <dt className="text-text-secondary">
              <span className="font-medium text-text-primary">{item.label}</span>
              <span className="text-text-muted"> · weight {item.weight}</span>
            </dt>
            <dd className="flex items-center gap-space-100 font-mono tabular-nums text-text-secondary">
              <span className="text-text-muted">{item.countText}</span>
              <span className="w-16 text-right font-semibold text-text-primary">
                -{item.penalty}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
