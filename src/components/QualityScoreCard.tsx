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
      ? { text: 'text-on-success-tint', stroke: '#10B981', track: '#E2E8F0', label: 'Ready for import' }
      : breakdown.score >= 70
      ? { text: 'text-on-warning-tint', stroke: '#F59E0B', track: '#E2E8F0', label: 'Needs review' }
      : { text: 'text-on-error-tint', stroke: '#F43F5E', track: '#E2E8F0', label: 'Needs cleanup' };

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
      label: 'Blank / missing cells',
      weight: '30 pts',
      countText: `${breakdown.missingCount} / ${breakdown.totalCells} cells`,
      penalty: Math.round(30 * breakdown.missingRate * 10) / 10,
    },
    {
      label: 'Invalid formats (emails, dates, numbers)',
      weight: '30 pts',
      countText: `${breakdown.invalidCount} / ${breakdown.totalCells} cells`,
      penalty: Math.round(30 * breakdown.invalidRate * 10) / 10,
    },
    {
      label: 'Duplicate rows',
      weight: '25 pts',
      countText: `${breakdown.duplicateRowCount} / ${breakdown.totalRows} rows`,
      penalty: Math.round(25 * breakdown.duplicateRate * 10) / 10,
    },
    {
      label: 'Mixed column types',
      weight: '15 pts',
      countText: `${breakdown.typeInconsistentCount} inconsistent`,
      penalty: Math.round(15 * breakdown.typeInconsistencyRate * 10) / 10,
    },
  ];

  const remainingReviewItems = breakdown.invalidCount + breakdown.duplicateRowCount;

  return (
    <div
      data-testid="quality-score"
      className="bg-surface border border-outline rounded-lg p-space-300 shadow-xs"
    >
      <div className="flex items-center justify-between gap-space-200 border-b border-outline pb-space-200">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-title text-title-md text-text-primary">{title}</h3>
            <span
              className={`rounded px-2 py-0.5 font-label text-[11px] ${
                breakdown.score >= 90
                  ? 'bg-success-tint text-on-success-tint'
                  : breakdown.score >= 70
                  ? 'bg-warning-tint text-on-warning-tint'
                  : 'bg-error-tint text-on-error-tint'
              }`}
            >
              {scoreColor.label}
            </span>
          </div>
          <p className="mt-0.5 font-caption text-caption text-text-secondary">
            {hasPassMetrics
              ? `${breakdown.passingCells?.toLocaleString()} of ${breakdown.totalCells.toLocaleString()} cells pass checks (${passPct}%)`
              : 'Based on completeness, valid formats, uniqueness, and consistent column types.'}
          </p>
          {delta !== null && delta !== 0 && (
            <p
              className={`mt-1 font-mono text-mono-sm font-semibold tabular-nums ${
                delta > 0 ? 'text-on-success-tint' : 'text-on-error-tint'
              }`}
            >
              {delta > 0 ? `+${delta}` : delta} pts improvement after cleaning
            </p>
          )}
        </div>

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
              <span className="text-text-muted"> · {item.weight}</span>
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

      <p className="mt-space-200 border-t border-outline pt-space-100 font-caption text-[11px] text-text-secondary leading-relaxed">
        {remainingReviewItems === 0 && breakdown.missingCount === 0
          ? 'All checked cells pass format and uniqueness rules with no remaining blanks.'
          : `${breakdown.missingCount.toLocaleString()} blank cell(s) remain${
              remainingReviewItems > 0
                ? `, and ${remainingReviewItems.toLocaleString()} item(s) still need quick human review or edits.`
                : ' (intentionally kept blank or cleared from invalid entries).'
            }`}
      </p>
    </div>
  );
};
