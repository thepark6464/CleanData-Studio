import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Footer } from './components/Footer';
import { TopBar } from './components/TopBar';
import { AuroraBackdrop } from './components/motion/AuroraBackdrop';
import { CursorLight } from './components/motion/CursorLight';
import { AuthProvider, useAuth } from './lib/auth/AuthContext';
import { useAppRouter } from './lib/router';
import { clearManagedSeoMetadata, syncRouteSeoMetadata } from './lib/seo/routeMeta';
import messyCustomersFixture from '../fixtures/messy_customers.csv?raw';
import { LandingPage } from './pages/LandingPage';

const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const ApiKeysPage = lazy(() => import('./pages/ApiKeysPage').then((m) => ({ default: m.ApiKeysPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const BillingPage = lazy(() => import('./pages/BillingPage').then((m) => ({ default: m.BillingPage })));
const CleanerPage = lazy(() => import('./pages/CleanerPage').then((m) => ({ default: m.CleanerPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const CsvToolsComparisonPage = lazy(() =>
  import('./pages/CsvToolsComparisonPage').then((m) => ({ default: m.CsvToolsComparisonPage })),
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const DevelopersPage = lazy(() =>
  import('./pages/DevelopersPage').then((m) => ({ default: m.DevelopersPage })),
);
const ExcelCleaningGuidePage = lazy(() =>
  import('./pages/ExcelCleaningGuidePage').then((m) => ({ default: m.ExcelCleaningGuidePage })),
);
const PrivacyPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const RefundPolicyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.RefundPolicyPage })),
);
const TermsPage = lazy(() => import('./pages/LegalPages').then((m) => ({ default: m.TermsPage })));
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function RouteLoadingFallback() {
  return (
    <div
      className="mx-auto flex min-h-[40vh] max-w-[1200px] items-center justify-center px-space-200 py-space-600 text-sm text-text-secondary"
      role="status"
      aria-live="polite"
    >
      Loading page…
    </div>
  );
}

function AppShell() {
  const { route, navigate } = useAppRouter();
  const { user, signOut } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingQuickFile, setPendingQuickFile] = useState<File | null>(null);

  useEffect(() => {
    syncRouteSeoMetadata(route);
    return () => {
      clearManagedSeoMetadata();
    };
  }, [route]);

  const handlePrimaryTopBarAction = () => {
    if (route === '/cleaner') {
      fileInputRef.current?.click();
    } else if (user || route === '/auth') {
      navigate('/cleaner');
    } else {
      navigate('/auth');
    }
  };

  const handleSignOut = async () => {
    await signOut();
    if (route.startsWith('/dashboard')) {
      navigate('/auth');
    } else {
      navigate('/');
    }
  };

  const handleTrySampleFile = () => {
    const sampleFile = new File([messyCustomersFixture], 'messy_customers.csv', {
      type: 'text/csv',
    });
    setPendingQuickFile(sampleFile);
    navigate('/cleaner');
  };

  const isAppShellRoute = route === '/cleaner' || route.startsWith('/dashboard');

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-background text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-on-primary"
      >
        Skip to content
      </a>

      <AuroraBackdrop />
      <CursorLight />

      {isAppShellRoute ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          {route === '/cleaner' && (
            <CleanerPage
              fileInputRef={fileInputRef}
              onNavigate={navigate}
              initialFile={pendingQuickFile}
              onConsumeInitialFile={() => setPendingQuickFile(null)}
            />
          )}
          {route === '/dashboard' && (
            <DashboardPage
              onNavigate={navigate}
              onQuickUploadFile={(file) => {
                setPendingQuickFile(file);
                navigate('/cleaner');
              }}
            />
          )}
          {route === '/dashboard/billing' && <BillingPage onNavigate={navigate} />}
          {route === '/dashboard/api-keys' && <ApiKeysPage onNavigate={navigate} />}
          {route === '/dashboard/settings' && <SettingsPage onNavigate={navigate} />}
        </Suspense>
      ) : (
        <>
          <TopBar
            currentRoute={route}
            onNavigate={navigate}
            onPrimaryAction={handlePrimaryTopBarAction}
            hasDataset={false}
            isSignedIn={Boolean(user)}
            userEmail={user?.email ?? null}
            onSignOut={handleSignOut}
          />

          <main id="main-content" className="relative z-10 flex-1">
            {route === '/' && (
              <LandingPage onNavigate={navigate} onTrySampleFile={handleTrySampleFile} />
            )}
            <Suspense fallback={<RouteLoadingFallback />}>
              {route === '/pricing' && <PricingPage onNavigate={navigate} />}
              {route === '/developers' && <DevelopersPage onNavigate={navigate} />}
              {route === '/guides/clean-messy-excel-data' && (
                <ExcelCleaningGuidePage
                  onNavigate={navigate}
                  onTrySampleFile={handleTrySampleFile}
                />
              )}
              {route === '/compare/browser-csv-cleaning-tools' && (
                <CsvToolsComparisonPage onNavigate={navigate} />
              )}
              {route === '/about' && <AboutPage onNavigate={navigate} />}
              {route === '/contact' && <ContactPage onNavigate={navigate} />}
              {route === '/privacy' && <PrivacyPage onNavigate={navigate} />}
              {route === '/terms' && <TermsPage onNavigate={navigate} />}
              {route === '/refund-policy' && <RefundPolicyPage onNavigate={navigate} />}
              {route === '/auth' && <AuthPage onNavigate={navigate} />}
              {route === '/404' && <NotFoundPage onNavigate={navigate} />}
            </Suspense>
          </main>

          <Footer onNavigate={navigate} />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </MotionConfig>
  );
}
