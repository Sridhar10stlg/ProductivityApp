import { useCallback, useMemo } from 'react';
import { useGetFinanceSettingsQuery } from '../store/expenseApi';

// The Finance currency (Categories & Accounts > Currency). Amounts are stored without a currency; this only
// decides how they are shown. INR is used until the setting has loaded.
export function useCurrency() {
  const { data } = useGetFinanceSettingsQuery();
  const code = data?.currency ?? 'INR';
  const locale = code === 'INR' ? 'en-IN' : 'en-US';

  const symbol = useMemo(() => {
    const part = new Intl.NumberFormat(locale, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0)
      .find((p) => p.type === 'currency');
    return part?.value ?? code;
  }, [code, locale]);

  // decimals: leave out for the currency's usual number (2, or 0 for yen), or pass 0 for whole amounts
  const fmt = useCallback(
    (n: number, decimals?: number) =>
      new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: code,
        currencyDisplay: 'narrowSymbol',
        ...(decimals !== undefined && { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
      }).format(n),
    [code, locale]
  );

  return { code, symbol, fmt };
}
