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
            <div className="flex items-center gap-2 rounded-lg border border-error/35 bg-error-tint px-3 py-1 backdrop-blur-md font-mono text-mono-sm text-on-error-tint">
              <span>{track.messy}</span>
            </div>

            <ArrowRight size={13} weight="bold" className="text-text-muted" />

            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-surface/75 px-3 py-1 backdrop-blur-md font-mono text-mono-sm text-accent-light">
              <Check size={12} weight="bold" className="text-primary" />
              <span>{track.clean}</span>
              <span className="font-sans text-caption text-text-muted">· {track.rule}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Soft translucent edge vignette preserving crystal contrast while letting aurora glass glow through */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(5, 7, 17, 0.56) 0%, rgba(5, 7, 17, 0.78) 62%, rgba(5, 7, 17, 0.94) 100%)',
        }}
      />
    </div>
  );
};
