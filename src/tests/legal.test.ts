import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Footer } from '../components/Footer';
import { MERCHANT_INFO } from '../config/merchant';
import { normalizeRoute } from '../lib/router';
import { AboutPage } from '../pages/AboutPage';
import { ContactPage } from '../pages/ContactPage';
import { PrivacyPage, RefundPolicyPage, TermsPage } from '../pages/LegalPages';

const ROOT_DIR = path.resolve(__dirname, '../..');
const noopNavigate = () => {};

function listFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__pycache__' || entry.name === 'node_modules') continue;
      results.push(...listFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe('CleanData Studio branding, support contact & compliance routes', () => {
  it('resolves all public compliance and support routes cleanly', () => {
    expect(normalizeRoute('/about')).toBe('/about');
    expect(normalizeRoute('/about-us')).toBe('/about');
    expect(normalizeRoute('/contact')).toBe('/contact');
    expect(normalizeRoute('/contact-us')).toBe('/contact');
    expect(normalizeRoute('/support')).toBe('/contact');
    expect(normalizeRoute('/privacy')).toBe('/privacy');
    expect(normalizeRoute('/privacy-policy')).toBe('/privacy');
    expect(normalizeRoute('/terms')).toBe('/terms');
    expect(normalizeRoute('/terms-and-conditions')).toBe('/terms');
    expect(normalizeRoute('/terms-of-service')).toBe('/terms');
    expect(normalizeRoute('/refund-policy')).toBe('/refund-policy');
    expect(normalizeRoute('/refunds')).toBe('/refund-policy');
    expect(normalizeRoute('/refund-and-cancellation-policy')).toBe('/refund-policy');
    expect(normalizeRoute('/cancellation-policy')).toBe('/refund-policy');
  });

  it('exposes CleanData Studio brand, official support email, and pending legal disclosures without personal name or invented details', () => {
    expect(MERCHANT_INFO.brandName).toBe('CleanData Studio');
    expect(MERCHANT_INFO.supportEmail).toBe('rayyankhaan@zohomail.in');
    expect(MERCHANT_INFO.supportLabel).toBe('Contact CleanData Studio Support');
    expect(MERCHANT_INFO.websiteUrl).toBe('https://cleandata-studio.vercel.app/');
    expect('legalName' in MERCHANT_INFO).toBe(false);
    expect('contactEmail' in MERCHANT_INFO).toBe(false);
    expect('contactPhone' in MERCHANT_INFO).toBe(false);
    expect('registeredAddress' in MERCHANT_INFO).toBe(false);
    expect('gstin' in MERCHANT_INFO).toBe(false);

    const disclosureIds = MERCHANT_INFO.pendingLegalDisclosures.map((d) => d.id);
    expect(disclosureIds).toEqual([
      'contracting-entity',
      'registered-address',
      'grievance-officer',
      'gst-status',
      'governing-law',
    ]);
  });

  it('renders working support mailto links and brand identity across Footer, About, Contact, and Legal pages without personal name', () => {
    const pages = [
      { name: 'Footer', html: renderToStaticMarkup(React.createElement(Footer, { onNavigate: noopNavigate })) },
      { name: 'AboutPage', html: renderToStaticMarkup(React.createElement(AboutPage, { onNavigate: noopNavigate })) },
      { name: 'ContactPage', html: renderToStaticMarkup(React.createElement(ContactPage, { onNavigate: noopNavigate })) },
      { name: 'PrivacyPage', html: renderToStaticMarkup(React.createElement(PrivacyPage, { onNavigate: noopNavigate })) },
      { name: 'TermsPage', html: renderToStaticMarkup(React.createElement(TermsPage, { onNavigate: noopNavigate })) },
      { name: 'RefundPolicyPage', html: renderToStaticMarkup(React.createElement(RefundPolicyPage, { onNavigate: noopNavigate })) },
    ];

    for (const page of pages) {
      expect(page.html, `${page.name} should show CleanData Studio`).toContain('CleanData Studio');
      expect(page.html, `${page.name} should include mailto:rayyankhaan@zohomail.in`).toContain(
        'href="mailto:rayyankhaan@zohomail.in"',
      );
      expect(page.html, `${page.name} should use consistent support link label`).toContain(
        'Contact CleanData Studio Support',
      );
      expect(page.html.toLowerCase(), `${page.name} must not expose personal name`).not.toContain(
        'pathan rayyan khan',
      );
    }

    for (const legalName of ['PrivacyPage', 'TermsPage', 'RefundPolicyPage']) {
      const legalHtml = pages.find((p) => p.name === legalName)!.html;
      expect(legalHtml).toContain('Statutory Disclosures Pending Owner / Legal Counsel Confirmation');
      for (const disclosure of MERCHANT_INFO.pendingLegalDisclosures) {
        expect(legalHtml).toContain(disclosure.label);
      }
      expect(legalHtml).toContain('not represented here as an incorporated company');
    }

    const billingSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/pages/BillingPage.tsx'),
      'utf8',
    );
    expect(billingSource).toContain('MERCHANT_INFO.brandName');
    expect(billingSource).toContain('MERCHANT_INFO.supportEmail');
    expect(billingSource).toContain('MERCHANT_INFO.supportLabel');
    expect(billingSource).not.toContain('MERCHANT_INFO.legalName');
    expect(billingSource.toLowerCase()).not.toContain('pathan rayyan khan');
  });

  it('keeps Dodo Payments intact and removes personal-name and active Cashfree code from runtime source', () => {
    const backendConfig = fs.readFileSync(
      path.join(ROOT_DIR, 'backend/app/config.py'),
      'utf8',
    );
    expect(backendConfig).toContain('payment_provider: str = "dodo"');

    const activeRuntimeFiles = [
      ...listFilesRecursive(path.join(ROOT_DIR, 'src')),
      ...listFilesRecursive(path.join(ROOT_DIR, 'backend/app')),
    ].filter((filePath) => !filePath.endsWith('.test.ts') && !filePath.endsWith('.spec.ts'));

    for (const filePath of activeRuntimeFiles) {
      const content = fs.readFileSync(filePath, 'utf8').toLowerCase();
      expect(content, `${filePath} must not contain personal name`).not.toContain(
        'pathan rayyan khan',
      );
      expect(content, `${filePath} must not contain active Cashfree code`).not.toContain('cashfree');
    }
  });
});

