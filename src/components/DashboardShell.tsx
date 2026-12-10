import React, { useState } from 'react';
import {
  BookOpen,
  CreditCard,
  GearSix,
  Key,
  List,
  SignIn,
  SquaresFour,
  Table,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../lib/auth/AuthContext';
import { AppLink, type AppRoute } from '../lib/router';

interface DashboardShellProps {
  currentRoute: AppRoute;
  onNavigate: (to: AppRoute) => void;
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  fullBleed?: boolean;
  hideHeader?: boolean;
}

const SIDEBAR_ITEMS: Array<{
  to: AppRoute;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { to: '/dashboard', label: 'Dashboard', icon: SquaresFour },
  { to: '/cleaner', label: 'Data cleaner', icon: Table },
  { to: '/dashboard/billing', label: 'Billing & credits', icon: CreditCard },
  { to: '/dashboard/api-keys', label: 'API keys', icon: Key },
  { to: '/dashboard/settings', label: 'Settings', icon: GearSix },
  { to: '/developers', label: 'API documentation', icon: BookOpen },
];

function getInitials(nameOrEmail: string | null | undefined): string {
  if (!nameOrEmail) return 'CD';
  const clean = nameOrEmail.trim();
  const parts = clean.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  currentRoute,
  onNavigate,
  title,
  subtitle,
  actions,
  children,
  fullBleed = false,
  hideHeader = false,
}) => {
  const { activePlan, wallet, profile, user } = useAuth();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const totalCredits =
    (wallet?.subscription_balance ?? 0) + (wallet?.purchased_balance ?? 0);
  const displayName = profile?.full_name || user?.email || 'Local Workspace';
  const displayPlan = user
    ? `${activePlan?.name ?? 'Free'} · ${totalCredits.toLocaleString()} cr`
    : 'Browser-local (≤5 MB)';

  return (
    <div className="relative z-10 min-h-screen flex flex-col lg:flex-row bg-transparent text-text-primary overflow-x-clip">
      {/* Persistent Left Sidebar (240px on Desktop) */}
      <aside
        aria-label="Application navigation"
        className="hidden lg:flex w-[240px] shrink-0 bg-surface border-r border-outline p-space-200 flex-col justify-between sticky top-0 h-screen"
      >
        <div className="flex flex-col gap-space-300">
          <AppLink
            to="/"
            onNavigate={onNavigate}
            className="flex items-center gap-space-100 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <img
              src="/favicon.svg"
              alt="CleanData Studio logo"
              width={32}
              height={32}
              className="w-8 h-8 rounded object-cover"
            />
            <span className="font-title text-title-md text-text-primary truncate">
              CleanData Studio
            </span>
          </AppLink>

          <nav className="flex flex-col gap-space-50">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = currentRoute === item.to;
              return (
                <AppLink
                  key={item.to}
                  to={item.to}
                  onNavigate={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-space-100 px-space-100 py-space-75 rounded font-label text-label-md transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-accent-dark/70 text-accent-light'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-elevated'
                  }`}
                >
                  <Icon size={18} aria-hidden={true} />
                  <span>{item.label}</span>
                </AppLink>
              );
            })}
          </nav>
        </div>

        <div className="space-y-space-100">
          {user ? (
            <AppLink
              to="/dashboard/settings"
              onNavigate={onNavigate}
              className="p-space-100 rounded-md bg-surface-elevated border border-outline flex items-center gap-space-100 hover:border-primary/40 transition-colors"
            >
              <div className="w-8 h-8 shrink-0 rounded-full bg-accent-dark flex items-center justify-center font-label text-label-sm text-text-primary">
                {getInitials(profile?.full_name || user.email)}
              </div>
              <div className="min-w-0">
                <p className="font-label text-label-md text-text-primary truncate">
                  {displayName}
                </p>
                <p className="font-caption text-caption text-text-secondary truncate">
                  {displayPlan}
                </p>
              </div>
            </AppLink>
          ) : (
            <AppLink
              to="/auth"
              onNavigate={onNavigate}
              className="p-space-100 rounded-md bg-surface-elevated border border-outline flex items-center justify-between gap-space-100 hover:border-primary/50 transition-colors"
            >
              <div className="min-w-0">
                <p className="font-label text-label-sm text-text-primary truncate">
                  Sign in / Account
                </p>
                <p className="font-caption text-caption text-text-muted truncate">
                  {displayPlan}
                </p>
              </div>
              <SignIn size={16} className="text-primary shrink-0" aria-hidden="true" />
            </AppLink>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-surface/85 backdrop-blur-md border-b border-outline px-space-200 py-space-100 flex items-center justify-between">
        <AppLink
          to="/"
          onNavigate={onNavigate}
          className="flex items-center gap-space-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
        >
          <img
            src="/favicon.svg"
            alt="CleanData Studio logo"
            width={32}
            height={32}
            className="w-8 h-8 rounded object-cover"
          />
          <span className="font-title text-title-md text-text-primary">
            {title || 'CleanData Studio'}
          </span>
        </AppLink>
        <button
          type="button"
          aria-expanded={mobileDrawerOpen}
          aria-label={mobileDrawerOpen ? 'Close workspace menu' : 'Open workspace menu'}
          onClick={() => setMobileDrawerOpen((prev) => !prev)}
          className="inline-flex items-center justify-center w-10 h-10 rounded bg-surface-elevated border border-outline text-text-primary cursor-pointer"
        >
          {mobileDrawerOpen ? (
            <X size={20} weight="bold" aria-hidden="true" />
          ) : (
            <List size={20} weight="bold" aria-hidden="true" />
          )}
        </button>
      </header>

      {/* Mobile Workspace Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
          className="fixed inset-0 z-50 bg-background/95 backdrop-blur-lg flex flex-col justify-between p-space-300 lg:hidden"
        >
          <div className="flex items-center justify-between pb-space-200 border-b border-outline">
            <div className="flex items-center gap-space-100">
              <img
                src="/favicon.svg"
                alt="CleanData Studio logo"
                width={32}
                height={32}
                className="w-8 h-8 rounded object-cover"
              />
              <span className="font-title text-title-md text-text-primary">CleanData Studio</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close workspace menu"
              className="inline-flex items-center justify-center w-10 h-10 rounded bg-surface-elevated border border-outline text-text-primary cursor-pointer"
            >
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
          </div>

          <nav className="flex flex-col gap-space-100 py-space-300 overflow-y-auto">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = currentRoute === item.to;
              return (
                <AppLink
                  key={item.to}
                  to={item.to}
                  onNavigate={(to) => {
                    setMobileDrawerOpen(false);
                    onNavigate(to);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-space-100 px-space-200 py-space-100 rounded-md border font-title text-title-md ${
                    active
                      ? 'border-primary/40 bg-accent-dark/60 text-accent-light'
                      : 'border-outline bg-surface text-text-primary'
                  }`}
                >
                  <Icon size={20} aria-hidden={true} />
                  <span>{item.label}</span>
                </AppLink>
              );
            })}
          </nav>

          <div className="pt-space-200 border-t border-outline">
            <div className="p-space-100 rounded-md bg-surface-elevated border border-outline flex items-center justify-between">
              <div className="min-w-0">
                <p className="font-label text-label-md text-text-primary truncate">
                  {displayName}
                </p>
                <p className="font-caption text-caption text-text-secondary truncate">
                  {displayPlan}
                </p>
              </div>
              {!user && (
                <AppLink
                  to="/auth"
                  onNavigate={(to) => {
                    setMobileDrawerOpen(false);
                    onNavigate(to);
                  }}
                  className="glass-btn-primary px-space-100 py-space-75 rounded font-label text-label-sm"
                >
                  Sign in
                </AppLink>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 bg-transparent">
        {!hideHeader && title && (
          <div className="px-space-200 lg:px-space-400 pt-space-300 lg:pt-space-400">
            <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-space-200 pb-space-300 border-b border-outline">
              <div className="min-w-0">
                <h1 className="font-heading text-heading-card text-text-primary">{title}</h1>
                {subtitle && (
                  <p className="font-body text-body-sm text-text-secondary mt-space-25">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex flex-wrap items-center gap-space-100 shrink-0">{actions}</div>
              )}
            </div>
          </div>
        )}

        <main
          id="main-content"
          className={
            fullBleed
              ? 'flex-1 flex flex-col min-w-0'
              : 'flex-1 p-space-200 lg:p-space-400 max-w-[1280px] w-full mx-auto flex flex-col gap-space-300'
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
};
