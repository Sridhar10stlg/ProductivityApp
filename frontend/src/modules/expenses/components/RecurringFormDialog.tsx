import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import {
  useCreateRecurringMutation,
  useGetAccountsQuery,
  useGetCategoriesQuery,
  useUpdateRecurringMutation,
} from '../store/expenseApi';
import { useCurrency } from '../hooks/useCurrency';
import type { RecurringTransaction, RepeatUnit, TransactionKind } from '../types/expense.types';

interface Props {
  open: boolean;
  onClose: () => void;
  rule?: RecurringTransaction | null;
}

const UNITS: { value: RepeatUnit; one: string; many: string }[] = [
  { value: 'DAILY', one: 'day', many: 'days' },
  { value: 'WEEKLY', one: 'week', many: 'weeks' },
  { value: 'MONTHLY', one: 'month', many: 'months' },
  { value: 'YEARLY', one: 'year', many: 'years' },
];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const errorText = (e: unknown, fallback: string) => {
  const err = e as { data?: { error?: string; details?: { message: string }[] } };
  return err?.data?.details?.[0]?.message ?? err?.data?.error ?? fallback;
};

export function RecurringFormDialog({ open, onClose, rule }: Props) {
  const { symbol } = useCurrency();
  const { data: accounts = [] } = useGetAccountsQuery();
  const [type, setType] = useState<TransactionKind>('EXPENSE');
  const { data: categories = [] } = useGetCategoriesQuery({ type: type === 'TRANSFER' ? 'EXPENSE' : type });
  const [create, { isLoading: creating }] = useCreateRecurringMutation();
  const [update, { isLoading: updating }] = useUpdateRecurringMutation();

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [accountId, setAccountId] = useState<number | ''>('');
  const [toAccountId, setToAccountId] = useState<number | ''>('');
  const [unit, setUnit] = useState<RepeatUnit>('MONTHLY');
  const [every, setEvery] = useState('1');
  const [days, setDays] = useState<number[]>([]);
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD')); // first date when adding, next date when editing
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const editing = !!rule;

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (rule) {
      setType(rule.type);
      setAmount(String(rule.amount));
      setDescription(rule.description ?? '');
      setCategoryId(rule.type === 'TRANSFER' ? '' : rule.categoryId);
      setAccountId(rule.accountId);
      setToAccountId(rule.toAccountId ?? '');
      setUnit(rule.repeatUnit);
      setEvery(String(rule.repeatEvery));
      setDays(rule.repeatDays ?? []);
      setDate(rule.nextDate);
      setEndDate(rule.endDate ?? '');
    } else {
      setType('EXPENSE');
      setAmount('');
      setDescription('');
      setCategoryId('');
      setAccountId(accounts[0]?.id ?? '');
      setToAccountId('');
      setUnit('MONTHLY');
      setEvery('1');
      setDays([]);
      setDate(dayjs().format('YYYY-MM-DD'));
      setEndDate('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rule]);

  // a category of the other type no longer fits when the type changes
  useEffect(() => {
    if (categoryId !== '' && categories.length > 0 && !categories.some((c) => c.id === categoryId)) setCategoryId('');
  }, [categories, categoryId]);

  const isTransfer = type === 'TRANSFER';
  const everyNum = Number(every);
  const valid =
    Number(amount) > 0 &&
    accountId !== '' &&
    (isTransfer ? toAccountId !== '' && toAccountId !== accountId : categoryId !== '') &&
    Number.isInteger(everyNum) && everyNum >= 1 &&
    !!date &&
    (!endDate || endDate >= date);

  const submit = async () => {
    setError(null);
    const body = {
      type,
      amount: Number(amount),
      description: description.trim() || undefined,
      ...(isTransfer ? { toAccountId: toAccountId as number } : { categoryId: categoryId as number }),
      accountId: accountId as number,
      repeatUnit: unit,
      repeatEvery: everyNum,
      repeatDays: unit === 'WEEKLY' && days.length ? days : null,
      endDate: endDate || null,
    };
    try {
      if (rule) await update({ id: rule.id, data: { ...body, description: description.trim(), nextDate: date } }).unwrap();
      else await create({ ...body, startDate: date }).unwrap();
      onClose();
    } catch (e) {
      setError(errorText(e, 'Could not save'));
    }
  };

  const pastStart = !editing && date < dayjs().format('YYYY-MM-DD');
  const unitLabel = UNITS.find((u) => u.value === unit);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{editing ? 'Edit repeating transaction' : 'Add repeating transaction'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={type}
            disabled={editing}
            onChange={(_, v) => v && setType(v)}
          >
            <ToggleButton value="EXPENSE">Expense</ToggleButton>
            <ToggleButton value="INCOME">Income</ToggleButton>
            <ToggleButton value="TRANSFER">Transfer</ToggleButton>
          </ToggleButtonGroup>

          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              label={`Amount (${symbol})`}
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputProps={{ min: 0, step: 'any', 'data-testid': 'rec-amount' }}
              fullWidth
            />
            <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} fullWidth inputProps={{ 'data-testid': 'rec-description' }} />
          </Box>

          {!isTransfer && (
            <TextField select label="Category" value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} data-testid="rec-category">
              {categories.map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
              ))}
            </TextField>
          )}

          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField select label={isTransfer ? 'From account' : 'Account'} value={accountId} onChange={(e) => setAccountId(Number(e.target.value))} fullWidth data-testid="rec-account">
              {accounts.map((a) => (
                <MenuItem key={a.id} value={a.id}>{a.name}</MenuItem>
              ))}
            </TextField>
            {isTransfer && (
              <TextField select label="To account" value={toAccountId} onChange={(e) => setToAccountId(Number(e.target.value))} fullWidth data-testid="rec-to-account">
                {accounts.filter((a) => a.id !== accountId).map((a) => (
                  <MenuItem key={a.id} value={a.id}>{a.name}</MenuItem>
                ))}
              </TextField>
            )}
          </Box>

          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
            <Typography variant="body2">Repeat every</Typography>
            <TextField type="number" size="small" value={every} onChange={(e) => setEvery(e.target.value)} sx={{ width: 80 }} inputProps={{ min: 1, 'data-testid': 'rec-every' }} />
            <TextField select size="small" value={unit} onChange={(e) => setUnit(e.target.value as RepeatUnit)} sx={{ width: 130 }} data-testid="rec-unit">
              {UNITS.map((u) => (
                <MenuItem key={u.value} value={u.value}>{everyNum === 1 ? u.one : u.many}</MenuItem>
              ))}
            </TextField>
          </Box>

          {unit === 'WEEKLY' && (
            <Box>
              <Typography variant="caption" color="text.secondary">On these days (none chosen: the weekday of the date below)</Typography>
              <ToggleButtonGroup size="small" value={days} onChange={(_, v) => setDays(v)} sx={{ display: 'flex', flexWrap: 'wrap', mt: 0.5 }}>
                {DAY_LABELS.map((label, i) => (
                  <ToggleButton key={i} value={i} sx={{ flex: 1 }}>{label}</ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>
          )}

          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              type="date"
              label={editing ? 'Next date' : 'First date'}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
              inputProps={{ 'data-testid': 'rec-date' }}
            />
            <TextField
              type="date"
              label="Ends on (optional)"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
              inputProps={{ 'data-testid': 'rec-end' }}
            />
          </Box>

          {pastStart && (
            <Alert severity="info">
              This date is in the past, so every {unitLabel?.one} since then is added to your transactions as soon as you save.
            </Alert>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!valid || creating || updating} data-testid="rec-save">
          {editing ? 'Save' : 'Add'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
