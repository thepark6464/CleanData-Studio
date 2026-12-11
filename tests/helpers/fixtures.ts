import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

export interface TestFixtures {
  csv: string;
  xlsx: string;
  browserBoundary: string;
  serverBoundary: string;
}

const outputDirectory = path.resolve(
  process.cwd(),
  'test-results',
  'cleandata-fixtures',
);

function baseRows(): Record<string, string>[] {
  return [
    {
      customer_id: 'C001',
      customer_name: '  Rahul Sharma  ',
      email: 'rahul@example.com',
      phone: '+919876543210',
      pin_code: '00451',
      zip_code: '001234',
      sku: '000789',
      coupon_code: 'SAVE10',
      promo_code: '',
      order_date: '2026-11-20',
      quantity: '2',
      price: '499',
    },
    {
      customer_id: 'C002',
      customer_name: 'Priya Singh',
      email: 'priya@example.com',
      phone: '+919876543211',
      pin_code: '00501',
      zip_code: '000987',
      sku: '000456',
      coupon_code: 'NONE',
      promo_code: 'WELCOME',
      order_date: '2026-11-21',
      quantity: '1',
      price: '799',
    },
    {
      customer_id: 'C003',
      customer_name: 'Amit Kumar',
      email: 'invalid-email',
      phone: '+919876543212',
      pin_code: '00601',
      zip_code: '000123',
      sku: '000111',
      coupon_code: 'N/A',
      promo_code: '',
      order_date: 'invalid-date',
      quantity: '',
      price: '299',
    },
    {
      customer_id: 'C004',
      customer_name: '  Neha Patel ',
      email: '',
      phone: '+919876543213',
      pin_code: '00701',
      zip_code: '000456',
      sku: '000222',
      coupon_code: '',
      promo_code: 'SUMMER',
      order_date: '2026-11-23',
      quantity: '3',
      price: '',
    },
  ];
}

function writeCsv(filePath: string, rows: Record<string, string>[]) {
  const headers = Object.keys(rows[0]);

  const escape = (value: string) =>
    `"${String(value).replace(/"/g, '""')}"`;

  const content = [
    headers.map(escape).join(','),
    ...rows.map((row) =>
      headers.map((header) => escape(row[header] ?? '')).join(','),
    ),
  ].join('\n');

  fs.writeFileSync(filePath, content, 'utf8');
}

function createLargeCsv(filePath: string, targetBytes: number) {
  const header =
    'customer_id,customer_name,email,phone,pin_code,zip_code,sku,coupon_code,promo_code,order_date,quantity,price\n';

  const row =
    'C001,Rahul Sharma,rahul@example.com,+919876543210,00451,001234,000789,SAVE10,,2026-11-20,2,499\n';

  let content = header;

  while (Buffer.byteLength(content) < targetBytes) {
    content += row;
  }

  fs.writeFileSync(filePath, content, 'utf8');
}

export function createFixtures(): TestFixtures {
  fs.mkdirSync(outputDirectory, { recursive: true });

  const csv = path.join(outputDirectory, 'clean-data-test.csv');
  const xlsx = path.join(outputDirectory, 'clean-data-test.xlsx');

  const browserBoundary = path.join(
    outputDirectory,
    'browser-under-5mb.csv',
  );

  const serverBoundary = path.join(
    outputDirectory,
    'server-over-5mb.csv',
  );

  const rows = baseRows();

  // Duplicate row intentionally included.
  rows.push({ ...rows[0] });

  writeCsv(csv, rows);

  const workbook = XLSX.utils.book_new();

  const worksheet = XLSX.utils.json_to_sheet(rows, {
    cellDates: false,
  });

  // Explicitly preserve identifier columns as text across all data rows.
  for (let rowNumber = 2; rowNumber <= rows.length + 1; rowNumber++) {
    for (const colLetter of ['E', 'F', 'G']) {
      const cellAddress = `${colLetter}${rowNumber}`;
      if (worksheet[cellAddress]) {
        worksheet[cellAddress].t = 's';
      }
    }
  }

  XLSX.utils.book_append_sheet(workbook, worksheet, 'Customers');

  XLSX.writeFile(workbook, xlsx, {
    bookType: 'xlsx',
    cellStyles: true,
  });

  // 4.8 MiB and 5.2 MiB.
  createLargeCsv(browserBoundary, 4.8 * 1024 * 1024);
  createLargeCsv(serverBoundary, 5.2 * 1024 * 1024);

  return {
    csv,
    xlsx,
    browserBoundary,
    serverBoundary,
  };
}
