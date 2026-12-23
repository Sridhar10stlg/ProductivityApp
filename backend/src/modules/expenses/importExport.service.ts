import { splitNewAndDuplicate, normText } from '../../shared/utils/dedupe';
import * as XLSX from 'xlsx';
import prisma from '../../shared/db/prisma';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { HttpError } from '../../shared/utils/httpError';
import { buildTransactionWhere, TransactionFilter } from './transaction.service';
import { getCurrencyCode } from './financeSettings.service';
import { TransactionExportQuery } from './transaction.types';

dayjs.extend(customParseFormat);

// Map Excel category names to icons
const CATEGORY_ICON_MAP: Record<string, string> = {
  breakfast: 'LocalCafe',
  lunch: 'Restaurant',
  dinner: 'Restaurant',
  tea: 'LocalCafe',
  'snack / fastfood': 'Restaurant',
  'meat/chicken/fish': 'Restaurant',
  fruit: 'Restaurant',
  vegetables: 'ShoppingCart',
  juice: 'LocalCafe',
  groceries: 'ShoppingCart',
  petrol: 'DirectionsCar',
  transportation: 'DirectionsCar',
  'bike accessories or service': 'DirectionsCar',
  rent: 'Home',
  electronics: 'PhoneAndroid',
  shopping: 'ShoppingBag',
  movie: 'Movie',
  ott: 'Movie',
  recharge: 'PhoneAndroid',
  medicines: 'LocalHospital',
  haircut: 'MoreHoriz',
  beauty: 'MoreHoriz',
  furniture: 'Home',
  family: 'Home',
  sport: 'FitnessCenter',
  party: 'LocalCafe',
  gift: 'CardGiftcard',
  savings: 'Savings',
  'gold sip': 'Savings',
  salary: 'Work',
  bonus: 'Work',
  dividends: 'TrendingUp',
  cashback: 'Replay',
  refunds: 'Replay',
  brokerage: 'TrendingUp',
  'banking charges': 'AccountBalance',
  'self transfer': 'Replay',
  'self-transfer': 'Replay',
};

const CATEGORY_COLOR_MAP: Record<string, string> = {
  breakfast: '#4caf50', lunch: '#4caf50', dinner: '#4caf50', tea: '#795548',
  'snack / fastfood': '#ff9800', groceries: '#8bc34a', petrol: '#2196f3',
  transportation: '#2196f3', rent: '#f44336', electronics: '#9c27b0',
  shopping: '#e91e63', movie: '#9c27b0', medicines: '#f44336', salary: '#4caf50',
  savings: '#00bcd4', family: '#3f51b5', recharge: '#607d8b',
};

interface ExcelRow {
  date: string;
  category: string;
  remark: string;
  amountOut: number | null;
  amountIn: number | null;
  wallet: string;
}

// Accepted header names (lowercased, non-alphanumerics stripped) for each logical column.
const HEADER_ALIASES: Record<string, string[]> = {
  date: ['date', 'transactiondate', 'txndate', 'day'],
  category: ['category', 'categoryname'],
  remark: ['remark', 'remarks', 'description', 'note', 'notes', 'memo', 'details'],
  out: ['amountout', 'expense', 'expenses', 'debit', 'withdrawal', 'out'],
  in: ['amountin', 'income', 'credit', 'deposit', 'in'],
  amount: ['amount', 'amt', 'value'],
  type: ['type', 'transactiontype'],
  wallet: ['wallet', 'account', 'accountname', 'paymentmethod'],
};

const normalizeHeader = (h: unknown) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

function mapColumns(headerRow: unknown[]): Record<string, number> {
  const normalized = headerRow.map(normalizeHeader);
  const cols: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = normalized.findIndex((h) => aliases.includes(h));
    if (idx >= 0) cols[field] = idx;
  }
  return cols;
}

function toNumber(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
  return Number.isNaN(n) ? null : n;
}

function parseExcelRows(buffer: Buffer): ExcelRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawData = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true });

  // Find the header row (tolerates title rows above it): first row with both Date and Category.
  let headerIdx = -1;
  let cols: Record<string, number> = {};
  for (let i = 0; i < Math.min(rawData.length, 10); i++) {
    const candidate = mapColumns((rawData[i] as unknown[]) || []);
    if (candidate.date !== undefined && candidate.category !== undefined) {
      headerIdx = i;
      cols = candidate;
      break;
    }
  }
  if (headerIdx < 0) {
    throw HttpError.badRequest('Could not find a header row with "Date" and "Category" columns');
  }
  const hasAmounts = cols.out !== undefined || cols.in !== undefined || cols.amount !== undefined;
  if (!hasAmounts) {
    throw HttpError.badRequest('No amount column found (expected "Amount In"/"Amount Out" or "Amount")');
  }

  const cell = (row: unknown[], field: string) => (cols[field] !== undefined ? row[cols[field]] : undefined);

  const rows: ExcelRow[] = [];
  for (let i = headerIdx + 1; i < rawData.length; i++) {
    const row = rawData[i] as unknown[];
    const rawDate = row && cell(row, 'date');
    if (!rawDate) continue;

    let amountOut = toNumber(cell(row, 'out'));
    let amountIn = toNumber(cell(row, 'in'));

    // Single "Amount" column: use a Type column if present, otherwise the sign (negative = expense).
    const single = toNumber(cell(row, 'amount'));
    if (amountOut == null && amountIn == null && single != null) {
      const typeText = String(cell(row, 'type') ?? '').toLowerCase();
      const isIncome = typeText ? typeText.startsWith('inc') || typeText.startsWith('cr') : single > 0;
      if (isIncome) amountIn = Math.abs(single);
      else amountOut = Math.abs(single);
    }

    const category = cell(row, 'category');
    const remark = cell(row, 'remark');
    const wallet = cell(row, 'wallet');

    rows.push({
      date: rawDate instanceof Date ? dayjs(rawDate).format('YYYY-MM-DD') : String(rawDate).trim(),
      category: category ? String(category).trim() : 'Unknown',
      remark: remark ? String(remark).trim() : '',
      amountOut: amountOut != null ? Math.abs(amountOut) : null,
      amountIn,
      wallet: wallet ? String(wallet).trim() : 'Cash',
    });
  }

  return rows;
}

const DATE_FORMATS = ['DD/MMM/YYYY', 'DD-MMM-YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY', 'DD-MM-YYYY', 'MM/DD/YYYY'];

// A day as "YYYY-MM-DD", or null when the text is not a date
function parseDate(dateStr: string): string | null {
  const parsed = dayjs(dateStr, DATE_FORMATS, true);
  if (parsed.isValid()) return parsed.format('YYYY-MM-DD');
  const loose = dayjs(new Date(dateStr));
  return loose.isValid() ? loose.format('YYYY-MM-DD') : null;
}

type ParsedRow = ReturnType<typeof parseExcelRows>[number];

// One rule for the type of a row, used everywhere below: money in means income, anything else is an expense
const rowType = (row: ParsedRow) => (row.amountIn != null && row.amountIn > 0 ? 'INCOME' : 'EXPENSE');
const rowAmount = (row: ParsedRow) => (rowType(row) === 'INCOME' ? row.amountIn! : row.amountOut ?? 0);

export async function importFromExcel(buffer: Buffer) {
  const rows = parseExcelRows(buffer);

  if (rows.length === 0) {
    throw HttpError.badRequest('No data rows found in the Excel file');
  }

  // Rows that can be imported: a positive amount and a readable date. The rest are counted as skipped.
  const usable: { row: ParsedRow; date: string }[] = [];
  let skipped = 0;
  for (const row of rows) {
    const date = parseDate(row.date);
    if (rowAmount(row) <= 0 || !date) {
      skipped++;
      continue;
    }
    usable.push({ row, date });
  }

  // Everything is written in one transaction, so a failure part-way leaves the database as it was
  return prisma.$transaction(
    async (tx) => {
      // Accounts and categories are matched ignoring case ("Food" and "food" are one category)
      const accountMap = new Map<string, number>();
      for (const a of await tx.account.findMany()) accountMap.set(a.name.toLowerCase(), a.id);
      const categoryMap = new Map<string, number>();
      for (const c of await tx.category.findMany()) categoryMap.set(`${c.name.toLowerCase()}::${c.type}`, c.id);

      let accountsCreated = 0;
      let categoriesCreated = 0;
      for (const { row } of usable) {
        if (!accountMap.has(row.wallet.toLowerCase())) {
          const account = await tx.account.create({ data: { name: row.wallet, icon: 'AccountBalance', color: '#607d8b' } });
          accountMap.set(row.wallet.toLowerCase(), account.id);
          accountsCreated++;
        }
        const key = `${row.category.toLowerCase()}::${rowType(row)}`;
        if (!categoryMap.has(key)) {
          const nameLower = row.category.toLowerCase();
          const category = await tx.category.create({
            data: {
              name: row.category,
              type: rowType(row),
              icon: CATEGORY_ICON_MAP[nameLower] || 'MoreHoriz',
              color: CATEGORY_COLOR_MAP[nameLower] || '#607d8b',
            },
          });
          categoryMap.set(key, category.id);
          categoriesCreated++;
        }
      }

      const transactionsToCreate = usable.map(({ row, date }) => ({
        type: rowType(row),
        amount: rowAmount(row),
        description: row.remark || null,
        date,
        categoryId: categoryMap.get(`${row.category.toLowerCase()}::${rowType(row)}`)!,
        accountId: accountMap.get(row.wallet.toLowerCase())!,
      }));

      // Skip rows already in the database (same date, type, amount, account, category and description),
      // so importing the same file twice does not double every transaction.
      type NewTransaction = (typeof transactionsToCreate)[number];
      let duplicates = 0;
      let toInsert = transactionsToCreate;
      if (transactionsToCreate.length > 0) {
        const days = transactionsToCreate.map((t) => t.date).sort();
        const existing = await tx.transaction.findMany({
          where: { date: { gte: days[0], lte: days[days.length - 1] } },
          select: { type: true, amount: true, description: true, date: true, categoryId: true, accountId: true },
        });
        const keyOf = (t: NewTransaction) =>
          [t.type, t.date, t.amount.toFixed(2), t.accountId, t.categoryId, normText(t.description)].join('|');
        const split = splitNewAndDuplicate(transactionsToCreate, existing.map(keyOf), keyOf);
        toInsert = split.fresh;
        duplicates = split.duplicates;
      }

      const result = await tx.transaction.createMany({ data: toInsert });

      return {
        totalRows: rows.length,
        imported: result.count,
        duplicates,
        skipped,
        accountsCreated,
        categoriesCreated,
      };
    },
    { timeout: 120_000, maxWait: 10_000 }
  );
}

export async function exportToExcel(query: TransactionExportQuery) {
  // Older callers pass year / month / accountId; turn them into the shared filter
  const filter: TransactionFilter = { ...query };
  if (query.year && !query.startDate && !query.endDate) {
    const from = dayjs(new Date(query.year, (query.month ?? 1) - 1, 1));
    const to = query.month ? from.endOf('month') : from.endOf('year');
    filter.startDate = from.format('YYYY-MM-DD');
    filter.endDate = to.format('YYYY-MM-DD');
  }
  if (query.accountId && !query.accountIds) filter.accountIds = String(query.accountId);
  const where = await buildTransactionWhere(filter);

  // Transfers are not exported: the sheet has no column for a second account, and re-importing one would turn it into an expense or income
  const transactions = await prisma.transaction.findMany({
    where: { AND: [where, { type: { not: 'TRANSFER' } }] },
    include: { category: true, account: true },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  });

  const currency = await getCurrencyCode();
  const excelData = transactions.map((t) => ({
    Date: dayjs(t.date).format('DD/MMM/YYYY'),
    Category: t.category.name,
    Remark: t.description || '',
    'Amount out': t.type === 'EXPENSE' ? -t.amount : null,
    CCY: currency,
    'Amount in': t.type === 'INCOME' ? t.amount : null,
    'CCY ': currency,
    Wallet: t.account.name,
  }));

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(excelData);

  // Set column widths
  sheet['!cols'] = [
    { wch: 14 }, // Date
    { wch: 25 }, // Category
    { wch: 30 }, // Remark
    { wch: 14 }, // Amount out
    { wch: 6 },  // CCY
    { wch: 14 }, // Amount in
    { wch: 6 },  // CCY
    { wch: 14 }, // Wallet
  ];

  XLSX.utils.book_append_sheet(workbook, sheet, 'Money Tracker');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}
