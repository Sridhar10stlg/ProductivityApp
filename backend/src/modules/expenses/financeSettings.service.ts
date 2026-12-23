import prisma from '../../shared/db/prisma';
import { z } from 'zod';

// ISO codes offered in the Finance settings. The browser's Intl does the symbol and number format.
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY', 'CHF', 'CNY', 'SAR', 'MYR', 'ZAR'] as const;

export const updateFinanceSettingsSchema = z.object({
  currency: z.enum(CURRENCIES),
});

export async function getFinanceSettings() {
  const row = await prisma.financeSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  return { currency: row.currency, currencies: CURRENCIES };
}

// Used by the Excel export
export async function getCurrencyCode(): Promise<string> {
  return (await getFinanceSettings()).currency;
}

export async function updateFinanceSettings(data: z.infer<typeof updateFinanceSettingsSchema>) {
  await prisma.financeSettings.upsert({ where: { id: 1 }, update: { currency: data.currency }, create: { id: 1, currency: data.currency } });
  return getFinanceSettings();
}
