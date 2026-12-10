import { buildDefaultOperations, type DefaultOperationPreferences } from './engine';
import type {
  CleaningOperationConfig,
  DatasetInspection,
  OperationId,
} from './types';

export type BuiltInPresetId =
  | 'customer_crm'
  | 'sales_orders'
  | 'inventory_catalog'
  | 'quick_tidy';

export interface SmartPresetDefinition {
  id: BuiltInPresetId;
  name: string;
  tagline: string;
  description: string;
  idealFor: string;
  protectsNote: string;
}

export interface PresetApplicationPreview {
  preset: SmartPresetDefinition;
  operations: CleaningOperationConfig[];
  enabledRulesSummary: string[];
  matchedColumns: {
    protectedCodes: string[];
    emails: string[];
    phones: string[];
    dates: string[];
    textNames: string[];
    numericMetrics: string[];
    coupons: string[];
    dedupeMergeKeys: string[];
  };
}

export const BUILT_IN_PRESETS: SmartPresetDefinition[] = [
  {
    id: 'customer_crm',
    name: 'Customer / CRM List',
    tagline: 'Clean contacts before CRM import',
    description:
      'Fixes extra spaces, Title Cases names and cities, validates emails and phones, standardizes dates, and merges duplicate contacts.',
    idealFor: 'Leads, subscribers, HubSpot/Salesforce contact lists',
    protectsNote: 'Preserves IDs, emails, and PIN/ZIP codes',
  },
  {
    id: 'sales_orders',
    name: 'Sales & Orders',
    tagline: 'Prepare transactions and promo codes',
    description:
      'Deduplicates repeat order exports, checks quantities and prices, standardizes order dates, and uppercases coupon codes.',
    idealFor: 'Shopify/WooCommerce orders, invoices, settlement exports',
    protectsNote: 'Protects order IDs, SKUs, PIN codes, and valid +91 phones',
  },
  {
    id: 'inventory_catalog',
    name: 'Inventory & Catalog',
    tagline: 'Tidy SKUs, titles, stock, and prices',
    description:
      'Trims spaces, cleans product titles and categories, validates stock counts and MRP, while keeping SKU codes and leading zeros exact.',
    idealFor: 'Warehouse feeds, SKU master sheets, marketplace listings',
    protectsNote: 'Never alters SKU casing, PIN/ZIP codes, or leading zeros',
  },
  {
    id: 'quick_tidy',
    name: 'Quick Tidy',
    tagline: 'Safe minimal cleanup with zero surprises',
    description:
      'Removes blank rows, drops exact duplicate rows, trims extra spaces, and clears "N/A" placeholders without changing formats.',
    idealFor: 'Any spreadsheet when you want minimal, non-destructive cleanup',
    protectsNote: 'Leaves dates, phone formats, capitalization, and headers untouched',
  },
];

const CODE_OR_ID_HEADER_RE =
  /(^id$|_id$|uuid|guid|sku|barcode|upc|ean|hsn|gst|pan|pin|pincode|pin_code|zip|zipcode|zip_code|postal|code$|reference|ref_no|invoice_no|tracking)/i;
const NAME_OR_LABEL_TEXT_RE =
  /(name|first_name|last_name|full_name|customer|company|city|state|region|country|category|brand|product|title|department|segment|warehouse)/i;
const EMAIL_HEADER_RE = /(email|e_mail|mail)/i;
const PHONE_HEADER_RE = /(phone|mobile|tel|contact_no|whatsapp)/i;
const DATE_HEADER_RE = /(date|created_at|updated_at|signup|joined|order_at|ordered|dob)/i;
const COUPON_HEADER_RE = /(coupon|promo|voucher)/i;
const QUANTITY_OR_PRICE_HEADER_RE =
  /^(qty|quantity|units|stock|inventory|price|unit_price|item_price|mrp|cost|unit_cost|selling_price|amount|total)$/i;
const ORDER_OR_CUSTOMER_ID_RE = /^(order_id|customer_id|record_id|account_id|user_id)$/i;

function classifyColumnsForPresets(inspection: DatasetInspection) {
  const protectedCodes: string[] = [];
  const emails: string[] = [];
  const phones: string[] = [];
  const dates: string[] = [];
  const textNames: string[] = [];
  const numericMetrics: string[] = [];
  const coupons: string[] = [];
  const dedupeMergeKeys: string[] = [];

  for (const col of inspection.columnProfiles) {
    const h = col.name.trim();

    if (COUPON_HEADER_RE.test(h)) {
      coupons.push(col.name);
      continue;
    }

    const isCodeOrId = CODE_OR_ID_HEADER_RE.test(h);

    if (isCodeOrId) {
      protectedCodes.push(col.name);
      if (ORDER_OR_CUSTOMER_ID_RE.test(h)) {
        dedupeMergeKeys.push(col.name);
      }
      continue;
    }

    if (col.detectedType === 'email' || EMAIL_HEADER_RE.test(h)) {
      emails.push(col.name);
      continue;
    }

    if (col.detectedType === 'phone' || PHONE_HEADER_RE.test(h)) {
      phones.push(col.name);
      continue;
    }

    if (col.detectedType === 'date' || DATE_HEADER_RE.test(h)) {
      dates.push(col.name);
      continue;
    }

    if (
      QUANTITY_OR_PRICE_HEADER_RE.test(h) ||
      (/\b(qty|quantity|price|mrp|stock|amount|total)\b/i.test(h) &&
        (col.detectedType === 'integer' || col.detectedType === 'decimal' || col.detectedType === 'mixed'))
    ) {
      numericMetrics.push(col.name);
      continue;
    }

    if (
      col.detectedType === 'text' &&
      (NAME_OR_LABEL_TEXT_RE.test(h) || !/^(note|notes|comment|comments|description|address)$/i.test(h))
    ) {
      textNames.push(col.name);
    }
  }

  return {
    protectedCodes,
    emails,
    phones,
    dates,
    textNames,
    numericMetrics,
    coupons,
    dedupeMergeKeys,
  };
}

function getRuleLabel(id: OperationId): string {
  switch (id) {
    case 'remove_empty_rows':
      return 'Remove blank rows';
    case 'trim_whitespace':
      return 'Trim extra spaces';
    case 'placeholder_to_null':
      return 'Clean placeholder values (N/A, null, -)';
    case 'canonicalize_coupons':
      return 'Standardize coupon codes';
    case 'normalize_text':
      return 'Fix text capitalization & merge variants';
    case 'normalize_emails':
      return 'Normalize & check emails';
    case 'normalize_phone_numbers':
      return 'Format phone numbers';
    case 'standardize_dates':
      return 'Standardize dates to YYYY-MM-DD';
    case 'validate_numbers':
      return 'Validate quantities & prices';
    case 'remove_duplicates':
      return 'Remove duplicate rows';
    case 'handle_missing_values':
      return 'Handle blank cells';
    case 'rename_columns':
      return 'Rename column headers';
  }
}

export function previewPresetApplication(
  presetId: BuiltInPresetId,
  inspection: DatasetInspection,
  preferences?: DefaultOperationPreferences,
): PresetApplicationPreview {
  const preset =
    BUILT_IN_PRESETS.find((p) => p.id === presetId) ?? BUILT_IN_PRESETS[0];
  const matchedColumns = classifyColumnsForPresets(inspection);
  const baseOps = buildDefaultOperations(inspection, preferences);

  const dayFirstPref = preferences?.dayFirst ?? true;
  const dateFormatPref = preferences?.dateFormat ?? 'YYYY-MM-DD';
  const phoneRegionPref = preferences?.phoneRegion ?? 'IN';

  const operations: CleaningOperationConfig[] = baseOps.map((op) => {
    if (presetId === 'quick_tidy') {
      if (op.id === 'remove_empty_rows') return { ...op, enabled: true };
      if (op.id === 'trim_whitespace') {
        return {
          ...op,
          enabled: true,
          params: { columns: [], collapseInternal: true },
        };
      }
      if (op.id === 'placeholder_to_null') {
        return {
          ...op,
          enabled: true,
          params: { ...op.params, columns: [] },
        };
      }
      if (op.id === 'remove_duplicates') {
        return {
          ...op,
          enabled: true,
          params: {
            keyColumns: [],
            keep: 'first',
            mergeNearDuplicates: false,
            mergeKeyColumns: [],
          },
        };
      }
      return { ...op, enabled: false };
    }

    if (presetId === 'customer_crm') {
      switch (op.id) {
        case 'remove_empty_rows':
        case 'trim_whitespace':
        case 'placeholder_to_null':
          return { ...op, enabled: true };
        case 'normalize_text':
          return {
            ...op,
            enabled: matchedColumns.textNames.length > 0,
            params: {
              columns: matchedColumns.textNames,
              caseMode: 'title',
              collapseWhitespace: true,
              canonicalMerge: true,
            },
          };
        case 'normalize_emails':
          return {
            ...op,
            enabled: matchedColumns.emails.length > 0,
            params: {
              columns: matchedColumns.emails,
              clearInvalid: true,
            },
          };
        case 'normalize_phone_numbers':
          return {
            ...op,
            enabled: matchedColumns.phones.length > 0,
            params: {
              columns: matchedColumns.phones,
              defaultRegion: phoneRegionPref,
              format: 'E.164',
              clearInvalid: true,
            },
          };
        case 'standardize_dates':
          return {
            ...op,
            enabled: matchedColumns.dates.length > 0,
            params: {
              columns: matchedColumns.dates,
              dayFirst: dayFirstPref,
              outputFormat: dateFormatPref,
              clearInvalid: false,
            },
          };
        case 'remove_duplicates': {
          const crmMergeKeys = matchedColumns.dedupeMergeKeys.filter((k) =>
            /customer_id/i.test(k),
          );
          const fallbackKeys =
            crmMergeKeys.length > 0
              ? crmMergeKeys
              : matchedColumns.emails.slice(0, 1);
          return {
            ...op,
            enabled: true,
            params: {
              keyColumns: [],
              keep: 'first',
              mergeNearDuplicates: fallbackKeys.length > 0,
              mergeKeyColumns: fallbackKeys,
            },
          };
        }
        default:
          return { ...op, enabled: false };
      }
    }

    if (presetId === 'sales_orders') {
      switch (op.id) {
        case 'remove_empty_rows':
        case 'trim_whitespace':
        case 'placeholder_to_null':
          return { ...op, enabled: true };
        case 'canonicalize_coupons':
          return {
            ...op,
            enabled: matchedColumns.coupons.length > 0,
            params: {
              columns: matchedColumns.coupons,
              caseMode: 'upper',
            },
          };
        case 'normalize_text':
          return {
            ...op,
            enabled: matchedColumns.textNames.length > 0,
            params: {
              columns: matchedColumns.textNames,
              caseMode: 'title',
              collapseWhitespace: true,
              canonicalMerge: true,
            },
          };
        case 'normalize_emails':
          return {
            ...op,
            enabled: matchedColumns.emails.length > 0,
            params: { columns: matchedColumns.emails, clearInvalid: true },
          };
        case 'normalize_phone_numbers':
          return {
            ...op,
            enabled: matchedColumns.phones.length > 0,
            params: {
              columns: matchedColumns.phones,
              defaultRegion: phoneRegionPref,
              format: 'E.164',
              clearInvalid: true,
            },
          };
        case 'standardize_dates':
          return {
            ...op,
            enabled: matchedColumns.dates.length > 0,
            params: {
              columns: matchedColumns.dates,
              dayFirst: dayFirstPref,
              outputFormat: dateFormatPref,
              clearInvalid: true,
            },
          };
        case 'validate_numbers':
          return {
            ...op,
            enabled: matchedColumns.numericMetrics.length > 0,
            params: {
              columns: matchedColumns.numericMetrics,
              defaultMaxQuantity: 1000,
              clearInvalid: true,
            },
          };
        case 'remove_duplicates': {
          const orderMergeKeys = matchedColumns.dedupeMergeKeys.filter((k) =>
            /order_id/i.test(k),
          );
          return {
            ...op,
            enabled: true,
            params: {
              keyColumns: [],
              keep: 'first',
              mergeNearDuplicates: orderMergeKeys.length > 0,
              mergeKeyColumns: orderMergeKeys,
            },
          };
        }
        default:
          return { ...op, enabled: false };
      }
    }

    // inventory_catalog: protect SKUs, PINs, ZIPs, barcodes, and leading zeros strictly
    switch (op.id) {
      case 'remove_empty_rows':
      case 'trim_whitespace':
      case 'placeholder_to_null':
        return { ...op, enabled: true };
      case 'normalize_text':
        return {
          ...op,
          enabled: matchedColumns.textNames.length > 0,
          params: {
            columns: matchedColumns.textNames,
            caseMode: 'title',
            collapseWhitespace: true,
            canonicalMerge: true,
          },
        };
      case 'validate_numbers':
        return {
          ...op,
          enabled: matchedColumns.numericMetrics.length > 0,
          params: {
            columns: matchedColumns.numericMetrics,
            defaultMaxQuantity: 10000,
            clearInvalid: true,
          },
        };
      case 'standardize_dates':
        return {
          ...op,
          enabled: matchedColumns.dates.length > 0,
          params: {
            columns: matchedColumns.dates,
            dayFirst: dayFirstPref,
            outputFormat: dateFormatPref,
            clearInvalid: false,
          },
        };
      case 'remove_duplicates': {
        const skuCol = inspection.headers.find((h) => /^sku$/i.test(h.trim()));
        return {
          ...op,
          enabled: true,
          params: {
            keyColumns: skuCol ? [skuCol] : [],
            keep: 'first',
            mergeNearDuplicates: false,
            mergeKeyColumns: [],
          },
        };
      }
      default:
        return { ...op, enabled: false };
    }
  });

  const enabledRulesSummary = operations
    .filter((op) => op.enabled)
    .map((op) => getRuleLabel(op.id));

  return {
    preset,
    operations,
    enabledRulesSummary,
    matchedColumns,
  };
}

export function applyBuiltInPreset(
  presetId: BuiltInPresetId,
  inspection: DatasetInspection,
  preferences?: DefaultOperationPreferences,
): CleaningOperationConfig[] {
  return previewPresetApplication(presetId, inspection, preferences).operations;
}
