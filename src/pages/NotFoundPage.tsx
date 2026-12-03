import React from 'react';
import { ArrowLeft, FileX } from '@phosphor-icons/react';
import { AppLink, type AppRoute } from '../lib/router';

interface NotFoundPageProps {
  onNavigate: (to: AppRoute) => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({ onNavigate }) => {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-start gap-space-300 px-space-200 py-space-700 sm:px-space-300">
      <div className="bg-surface border border-outline rounded-md p-space-400 space-y-space-300 w-full">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded border border-outline bg-surface-elevated text-primary">
          <FileX size={24} weight="duotone" aria-hidden="true" />
        </div>

        <div className="space-y-space-100 max-w-[680px]">
          <p className="font-label text-label-sm text-primary">Error 404</p>
          <h1 className="font-heading text-heading-card text-text-primary">Page not found</h1>
          <p className="font-body text-body-sm text-text-secondary">
            The route you requested does not exist in CleanData Studio. Return to the main overview or open the browser cleaner directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-100">
          <AppLink
            to="/"
            onNavigate={onNavigate}
            className="glass-btn-primary inline-flex min-h-[40px] items-center gap-2 rounded px-space-200 py-space-75 font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft size={16} weight="bold" aria-hidden="true" />
            <span>Back to home</span>
          </AppLink>
          <AppLink
            to="/cleaner"
            onNavigate={onNavigate}
            className="glass-btn-secondary inline-flex min-h-[40px] items-center rounded px-space-200 py-space-75 font-label text-label-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Open browser cleaner
          </AppLink>
        </div>
      </div>
    </section>
  );
};
