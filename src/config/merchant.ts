export interface PendingLegalDisclosure {
  id: string;
  label: string;
  status: string;
}

export const MERCHANT_INFO = {
  brandName: 'CleanData Studio',
  supportEmail: 'rayyankhaan@zohomail.in',
  supportLabel: 'Contact CleanData Studio Support',
  websiteUrl: 'https://cleandata-studio.vercel.app/',
  websiteHost: 'cleandata-studio.vercel.app',
  policyLastUpdated: '2026-12-11',
  pendingLegalDisclosures: [
    {
      id: 'contracting-entity',
      label: 'Contracting legal entity and business structure',
      status: 'Pending owner / legal counsel confirmation before production Live Mode completeness',
    },
    {
      id: 'registered-address',
      label: 'Registered business or correspondence address',
      status: 'Pending owner / legal counsel confirmation before production Live Mode completeness',
    },
    {
      id: 'grievance-officer',
      label: 'Grievance Officer designation and contact details',
      status: 'Pending owner / legal counsel confirmation (support email rayyankhaan@zohomail.in requires explicit designation before grievance use)',
    },
    {
      id: 'gst-status',
      label: 'GST registration status and GSTIN (if applicable)',
      status: 'Pending owner / legal counsel confirmation before production Live Mode completeness',
    },
    {
      id: 'governing-law',
      label: 'Governing-law jurisdiction',
      status: 'Pending owner / legal counsel confirmation before production Live Mode completeness',
    },
  ] as readonly PendingLegalDisclosure[],
} as const;
