import { renderToStaticMarkup } from 'react-dom/server';
import { MotionConfig } from 'motion/react';
import { Footer } from './components/Footer';
import { TopBar } from './components/TopBar';
import { AuthProvider } from './lib/auth/AuthContext';
import type { AppRoute } from './lib/router';
import {
  buildRouteJsonLd,
  DEFAULT_SOCIAL_IMAGE,
  getCanonicalUrl,
  getRouteMetadata,
  isNoIndexRoute,
  ROUTE_JSONLD_SCRIPT_ID,
  ROUTE_METADATA,
} from './lib/seo/routeMeta';
import { AboutPage } from './pages/AboutPage';
import { AuthPage } from './pages/AuthPage';
import { CleanerPage } from './pages/CleanerPage';
import { ContactPage } from './pages/ContactPage';
import { CsvToolsComparisonPage } from './pages/CsvToolsComparisonPage';
import { DevelopersPage } from './pages/DevelopersPage';
import { ExcelCleaningGuidePage } from './pages/ExcelCleaningGuidePage';
import { LandingPage } from './pages/LandingPage';
import { PrivacyPage, RefundPolicyPage, TermsPage } from './pages/LegalPages';
import { NotFoundPage } from './pages/NotFoundPage';
import { PricingPage } from './pages/PricingPage';

export {
  buildRouteJsonLd,
  DEFAULT_SOCIAL_IMAGE,
  getCanonicalUrl,
  getRouteMetadata,
  isNoIndexRoute,
  ROUTE_JSONLD_SCRIPT_ID,
  ROUTE_METADATA,
};

const noopNavigate = (_to: AppRoute) => {};

function DashboardNoIndexShell({ route }: { route: AppRoute }) {
  const meta = getRouteMetadata(route);
  return (
    <section className="mx-auto max-w-[760px] px-space-200 py-space-700 text-center">
      <h1 className="heading-2 text-text-primary">{meta.breadcrumbLabel}</h1>
      <p className="mt-space-100 body-3 text-text-secondary">{meta.description}</p>
      <p className="mt-space-200 caption-2 text-text-muted">
        Sign in is required to access workspace tools.
      </p>
    </section>
  );
}

export function renderRouteHtml(route: AppRoute): string {
  const dummyFileInputRef = { current: null };
  const isAppShellRoute = route === '/cleaner' || route.startsWith('/dashboard');

  const appTree = isAppShellRoute ? (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-background text-text-primary">
      {route === '/cleaner' ? (
        <CleanerPage fileInputRef={dummyFileInputRef} onNavigate={noopNavigate} />
      ) : (
        <main id="main-content" className="relative z-10 flex-1">
          <DashboardNoIndexShell route={route} />
        </main>
      )}
    </div>
  ) : (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-background text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-on-primary"
      >
        Skip to content
      </a>

      <TopBar
        currentRoute={route}
        onNavigate={noopNavigate}
        onPrimaryAction={() => {}}
        hasDataset={false}
        isSignedIn={false}
        userEmail={null}
        onSignOut={() => {}}
      />

      <main id="main-content" className="relative z-10 flex-1">
        {route === '/' && <LandingPage onNavigate={noopNavigate} />}
        {route === '/pricing' && <PricingPage onNavigate={noopNavigate} />}
        {route === '/developers' && <DevelopersPage onNavigate={noopNavigate} />}
        {route === '/guides/clean-messy-excel-data' && (
          <ExcelCleaningGuidePage onNavigate={noopNavigate} />
        )}
        {route === '/compare/browser-csv-cleaning-tools' && (
          <CsvToolsComparisonPage onNavigate={noopNavigate} />
        )}
        {route === '/about' && <AboutPage onNavigate={noopNavigate} />}
        {route === '/contact' && <ContactPage onNavigate={noopNavigate} />}
        {route === '/privacy' && <PrivacyPage onNavigate={noopNavigate} />}
        {route === '/terms' && <TermsPage onNavigate={noopNavigate} />}
        {route === '/refund-policy' && <RefundPolicyPage onNavigate={noopNavigate} />}
        {route === '/auth' && <AuthPage onNavigate={noopNavigate} />}
        {route === '/404' && <NotFoundPage onNavigate={noopNavigate} />}
      </main>

      <Footer onNavigate={noopNavigate} />
    </div>
  );

  return renderToStaticMarkup(
    <MotionConfig reducedMotion="user">
      <AuthProvider>{appTree}</AuthProvider>
    </MotionConfig>,
  );
}
