import React, { useEffect, useRef, useState } from 'react';
import {
  CaretDown,
  CreditCard,
  Gauge,
  GearSix,
  Key,
  List,
  SignOut,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { AppLink, type AppRoute } from '../lib/router';

interface TopBarProps {
  currentRoute: AppRoute;
  onNavigate: (to: AppRoute) => void;
  onPrimaryAction: () => void;
  hasDataset: boolean;
  isSignedIn: boolean;
  userEmail?: string | null;
  onSignOut?: () => Promise<void> | void;
}

const NAV_LINKS: Array<{ to: AppRoute; label: string }> = [
  { to: '/cleaner', label: 'Cleaner' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/developers', label: 'Developers' },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/contact', label: 'Contact' },
];

const MOBILE_POLICY_LINKS: Array<{ to: AppRoute; label: string }> = [
  { to: '/about', label: 'About Us' },
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/terms', label: 'Terms of Service' },
  { to: '/refund-policy', label: 'Refund Policy' },
];

export const TopBar: React.FC<TopBarProps> = ({
  currentRoute,
  onNavigate,
  onPrimaryAction,
  hasDataset,
  isSignedIn,
  userEmail,
  onSignOut,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const ctaLabel =
    currentRoute === '/cleaner'
      ? hasDataset
        ? 'Upload new file'
        : 'Upload file'
      : isSignedIn || currentRoute === '/auth'
      ? 'Open cleaner'
      : 'Start cleaning free';

  const handleMenuNavigate = (to: AppRoute) => {
    setMenuOpen(false);
    setMobileOpen(false);
    onNavigate(to);
  };

  const handleSignOutClick = async () => {
    setMenuOpen(false);
    setMobileOpen(false);
    if (onSignOut) {
      await onSignOut();
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 px-space-200 pt-space-200">
        <nav
          aria-label="Primary navigation"
          className="glass-nav mx-auto flex w-full max-w-[1160px] items-center justify-between gap-space-200 rounded-2xl px-space-200 py-space-100"
        >
          <AppLink
            to="/"
            onNavigate={(to) => {
              setMobileOpen(false);
              setMenuOpen(false);
              onNavigate(to);
            }}
            className="inline-flex items-center gap-space-100 rounded-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <img
              src="/favicon.svg"
              alt="CleanData Studio logo"
              width={32}
              height={32}
              className="h-8 w-8 rounded object-cover"
            />
            <span className="font-title text-title-md text-text-primary whitespace-nowrap">
              CleanData Studio
            </span>
          </AppLink>

          <div className="hidden lg:flex items-center gap-space-300">
            {NAV_LINKS.map((link) => {
              const active =
                currentRoute === link.to ||
                (link.to === '/dashboard' && currentRoute.startsWith('/dashboard'));
              return (
                <AppLink
                  key={link.to}
                  to={link.to}
                  onNavigate={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={`font-label text-label-md whitespace-nowrap shrink-0 rounded-sm px-space-75 py-space-50 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'text-accent-light bg-accent-dark/60'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {link.label}
                </AppLink>
              );
            })}
          </div>

          <div className="flex items-center gap-space-100 shrink-0">
            {isSignedIn && userEmail ? (
              <div ref={menuRef} className="relative hidden sm:block">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Account menu"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-space-75 rounded border border-outline bg-surface-elevated px-space-100 py-space-50 text-text-primary transition-colors hover:bg-surface-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  <UserCircle size={17} weight="fill" className="text-primary shrink-0" aria-hidden="true" />
                  <span className="max-w-[136px] truncate font-mono text-mono-sm">{userEmail}</span>
                  <CaretDown
                    size={12}
                    weight="bold"
                    className={`text-text-muted transition-transform duration-200 ${
                      menuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    aria-label="Account options"
                    className="glass-surface-elevated absolute right-0 mt-2 w-64 rounded-md p-space-75 z-50"
                  >
                    <div className="border-b border-outline px-space-100 py-space-75 mb-space-50">
                      <p className="text-caption text-on-success-tint font-medium">Signed in</p>
                      <p className="truncate font-mono text-mono-sm text-text-primary">
                        {userEmail}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleMenuNavigate('/dashboard')}
                      className="flex w-full items-center gap-space-100 rounded px-space-100 py-space-75 text-left font-label text-label-sm text-text-secondary hover:bg-surface-elevated hover:text-text-primary cursor-pointer"
                    >
                      <Gauge size={15} aria-hidden="true" />
                      <span>Dashboard</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleMenuNavigate('/dashboard/settings')}
                      className="flex w-full items-center gap-space-100 rounded px-space-100 py-space-75 text-left font-label text-label-sm text-text-secondary hover:bg-surface-elevated hover:text-text-primary cursor-pointer"
                    >
                      <GearSix size={15} aria-hidden="true" />
                      <span>Account Settings</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleMenuNavigate('/dashboard/billing')}
                      className="flex w-full items-center gap-space-100 rounded px-space-100 py-space-75 text-left font-label text-label-sm text-text-secondary hover:bg-surface-elevated hover:text-text-primary cursor-pointer"
                    >
                      <CreditCard size={15} aria-hidden="true" />
                      <span>Billing &amp; Credits</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleMenuNavigate('/dashboard/api-keys')}
                      className="flex w-full items-center gap-space-100 rounded px-space-100 py-space-75 text-left font-label text-label-sm text-text-secondary hover:bg-surface-elevated hover:text-text-primary cursor-pointer"
                    >
                      <Key size={15} aria-hidden="true" />
                      <span>API Keys</span>
                    </button>

                    <div className="my-space-50 border-t border-outline" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleSignOutClick()}
                      className="flex w-full items-center gap-space-100 rounded px-space-100 py-space-75 text-left font-label text-label-sm text-on-error-tint hover:bg-error-tint cursor-pointer"
                    >
                      <SignOut size={15} aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <AppLink
                to="/auth"
                onNavigate={onNavigate}
                className="hidden lg:inline-flex px-space-100 py-space-75 rounded font-label text-label-md text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors duration-300"
              >
                Login
              </AppLink>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setMenuOpen(false);
                onPrimaryAction();
              }}
              className="glass-btn-primary inline-flex min-h-[36px] items-center justify-center rounded px-space-100 py-space-75 font-label text-label-lg whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {ctaLabel}
            </button>

            <button
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="lg:hidden relative inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-elevated border border-outline text-text-primary hover:bg-surface-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <List
                size={20}
                weight="bold"
                aria-hidden="true"
                className={`absolute transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  mobileOpen ? 'rotate-90 scale-75 opacity-0' : 'rotate-0 scale-100 opacity-100'
                }`}
              />
              <X
                size={20}
                weight="bold"
                aria-hidden="true"
                className={`absolute transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  mobileOpen ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-75 opacity-0'
                }`}
              />
            </button>
          </div>
        </nav>
      </header>

      {/* Full Height Frosted Glass Mobile Navigation Drawer */}
      <div
        id="mobile-navigation-drawer"
        aria-hidden={!mobileOpen}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        className={`fixed inset-0 z-50 bg-background/90 backdrop-blur-2xl transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden flex flex-col justify-between p-space-300 ${
          mobileOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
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
            tabIndex={mobileOpen ? 0 : -1}
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex items-center justify-center w-10 h-10 rounded bg-surface-elevated border border-outline text-text-primary cursor-pointer"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <nav
          aria-label="Mobile navigation links"
          className="flex flex-col gap-space-100 py-space-300 overflow-y-auto"
        >
          {isSignedIn && userEmail && (
            <div className="rounded-md bg-surface border border-outline px-space-200 py-space-100 mb-space-100">
              <p className="text-caption text-on-success-tint font-medium">Signed in</p>
              <p className="truncate font-mono text-mono-sm text-text-primary">{userEmail}</p>
            </div>
          )}

          {NAV_LINKS.map((link, index) => {
            const active =
              currentRoute === link.to ||
              (link.to === '/dashboard' && currentRoute.startsWith('/dashboard'));
            const delayMs = mobileOpen ? Math.min(index * 60, 360) : 0;
            return (
              <AppLink
                key={link.to}
                to={link.to}
                tabIndex={mobileOpen ? 0 : -1}
                aria-current={active ? 'page' : undefined}
                onNavigate={(to) => {
                  setMobileOpen(false);
                  onNavigate(to);
                }}
                style={{ transitionDelay: `${delayMs}ms` }}
                className={`flex min-h-[48px] items-center rounded-xl border px-space-200 py-space-100 title-2 transition-[transform,opacity,background-color,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  mobileOpen ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
                } ${
                  active
                    ? 'border-primary/40 bg-accent-dark/60 text-accent-light'
                    : 'border-outline bg-surface text-text-primary hover:bg-surface-elevated'
                }`}
              >
                {link.label}
              </AppLink>
            );
          })}

          <div className="mt-space-200 grid grid-cols-2 gap-space-75">
            {MOBILE_POLICY_LINKS.map((link) => (
              <AppLink
                key={link.to}
                to={link.to}
                tabIndex={mobileOpen ? 0 : -1}
                onNavigate={(to) => {
                  setMobileOpen(false);
                  onNavigate(to);
                }}
                className="flex min-h-[42px] items-center justify-center rounded border border-outline bg-surface-elevated px-space-100 py-space-75 text-center font-label text-label-sm text-text-secondary hover:text-text-primary"
              >
                {link.label}
              </AppLink>
            ))}
          </div>
        </nav>

        <div className="pt-space-200 border-t border-outline">
          {isSignedIn ? (
            <div className="grid grid-cols-2 gap-space-100">
              <button
                type="button"
                tabIndex={mobileOpen ? 0 : -1}
                onClick={() => handleMenuNavigate('/dashboard/settings')}
                className="glass-btn-secondary min-h-[44px] rounded px-space-200 py-space-100 font-label text-label-md cursor-pointer"
              >
                Account Settings
              </button>
              <button
                type="button"
                tabIndex={mobileOpen ? 0 : -1}
                onClick={() => void handleSignOutClick()}
                className="min-h-[44px] rounded border border-error/40 bg-error-tint px-space-200 py-space-100 font-label text-label-md text-on-error-tint cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              tabIndex={mobileOpen ? 0 : -1}
              onClick={() => handleMenuNavigate('/auth')}
              className="glass-btn-primary w-full min-h-[46px] rounded px-space-200 py-space-100 font-label text-label-lg cursor-pointer"
            >
              Sign in or Create account
            </button>
          )}
        </div>
      </div>
    </>
  );
};
