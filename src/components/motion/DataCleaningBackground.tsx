import React from 'react';
import { ArrowRight, Check } from '@phosphor-icons/react';

interface CleaningTrack {
  id: string;
  messy: string;
  clean: string;
  rule: string;
  durationSec: number;
  delaySec: number;
  topClass: string;
}

const TRACKS: CleaningTrack[] = [
  {
    id: 't1',
    messy: '  ANANYA@FINCORE.IN ',
    clean: 'ananya@fincore.in',
    rule: 'Trimmed & lowercased',
    durationSec: 22,
    delaySec: -2,
    topClass: 'top-8',
  },
  {
    id: 't2',
    messy: '18/11/2026',
    clean: '2026-11-18 ISO',
    rule: 'Date verified',
    durationSec: 25,
    delaySec: -9,
    topClass: 'top-24',
  },
  {
    id: 't3',
    messy: '=HYPERLINK("http://x")',
    clean: "'=HYPERLINK(...)",
    rule: 'Formula guarded',
    durationSec: 23,
    delaySec: -14,
    topClass: 'top-44',
  },
  {
    id: 't4',
    messy: 'row #402 duplicate',
    clean: 'Row merged',
    rule: 'Key deduplicated',
    durationSec: 26,
    delaySec: -5,
    topClass: 'top-64',
  },
  {
    id: 't5',
    messy: '98201 11234',
    clean: '+91 98201 11234',
    rule: 'Phone formatted',
    durationSec: 21,
    delaySec: -12,
    topClass: 'top-80',
  },
];

export const DataCleaningBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none opacity-40"
    >
      <svg
        className="absolute inset-0 h-full w-full text-outline/30"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="sheet-grid-pattern" width="64" height="48" patternUnits="userSpaceOnUse">
            <path d="M 64 0 L 0 0 0 48" fill="none" stroke="currentColor" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sheet-grid-pattern)" />
      </svg>

      <div className="clean-scan-beam absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-primary/50 to-transparent" />

      <div className="relative mx-auto h-full max-w-[1200px]">
        {TRACKS.map((track) => (
          <div
            key={track.id}
            style={{
              animationDuration: `${track.durationSec}s`,
              animationDelay: `${track.delaySec}s`,
            }}
            className={`clean-bg-track absolute left-0 flex items-center gap-3 whitespace-nowrap ${track.topClass}`}
          >
            <div className="flex items-center gap-2 rounded border border-error/30 bg-error-tint/70 px-3 py-1 font-mono text-mono-sm text-on-error-tint">
              <span>{track.messy}</span>
            </div>

            <ArrowRight size={13} weight="bold" className="text-text-muted" />

            <div className="flex items-center gap-2 rounded border border-outline bg-surface/80 px-3 py-1 font-mono text-mono-sm text-olive-light">
              <Check size={12} weight="bold" className="text-primary" />
              <span>{track.clean}</span>
              <span className="font-sans text-caption text-text-muted">· {track.rule}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Radial vignette so hero heading and copy maintain crystal contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(0, 0, 0, 0.72) 0%, rgba(0, 0, 0, 0.88) 55%, #000000 100%)',
        }}
      />
    </div>
  );
};
