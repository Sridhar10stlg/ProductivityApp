import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Fab,
  FormControl,
  Grid,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  TablePagination,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import ChecklistIcon from '@mui/icons-material/Checklist';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { ExpenseList } from '../components/ExpenseList';
import { ExpenseFormDialog } from '../components/ExpenseFormDialog';
import { AccountFilter } from '../components/AccountFilter';
import { useGetCategoriesQuery, useSearchTransactionsQuery, useDeleteTransactionsMutation } from '../store/expenseApi';
import type { Transaction, TransactionKind } from '../types/expense.types';
import { useCurrency } from '../hooks/useCurrency';

type TypeFilter = 'ALL' | TransactionKind;

// Wait for the user to stop typing before asking the server
function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

const toNumber = (s: string) => (s.trim() === '' || isNaN(Number(s)) ? undefined : Number(s));

export function TransactionsPage() {
  const { fmt, symbol } = useCurrency();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeFilter>('ALL');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [selectedAccounts, setSelectedAccounts] = useState<number[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [page, setPage] = useState(0); // zero based for TablePagination
  const [pageSize, setPageSize] = useState(25);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  // Select mode: tick several rows, then delete them together
  const [selectMode, setSelectMode] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [deleteMany] = useDeleteTransactionsMutation();
  const togglePick = (id: number) => setPicked((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const leaveSelect = () => { setSelectMode(false); setPicked(new Set()); };

  const debouncedSearch = useDebounced(search.trim());
  const debouncedMin = useDebounced(minAmount);
  const debouncedMax = useDebounced(maxAmount);

  // A changed filter always starts again from page 1
  useEffect(() => {
    setPage(0);
  }, [debouncedSearch, type, categoryId, selectedAccounts, startDate, endDate, debouncedMin, debouncedMax, pageSize]);

  // A selection belongs to what is on screen: changing the page or any filter drops it
  useEffect(() => {
    setPicked(new Set());
  }, [page, debouncedSearch, type, categoryId, selectedAccounts, startDate, endDate, debouncedMin, debouncedMax, pageSize]);

  const { data: categories = [] } = useGetCategoriesQuery();
  const { data, isLoading, isFetching } = useSearchTransactionsQuery({
    q: debouncedSearch || undefined,
    type: type === 'ALL' ? undefined : type,
    categoryId: categoryId === '' ? undefined : categoryId,
    accountIds: selectedAccounts.length > 0 ? selectedAccounts.join(',') : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    minAmount: toNumber(debouncedMin),
    maxAmount: toNumber(debouncedMax),
    page: page + 1,
    pageSize,
  });

  // Excel export of everything the filters match (all pages, not only the one on screen)
  const exportExcel = () => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('q', debouncedSearch);
    if (type !== 'ALL') params.set('type', type);
    if (categoryId !== '') params.set('categoryId', String(categoryId));
    if (selectedAccounts.length > 0) params.set('accountIds', selectedAccounts.join(','));
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const min = toNumber(debouncedMin);
    const max = toNumber(debouncedMax);
    if (min !== undefined) params.set('minAmount', String(min));
    if (max !== undefined) params.set('maxAmount', String(max));
    window.open(`/api/v1/data/export?${params.toString()}`, '_blank');
  };

  const visibleCategories = categories.filter((c) => type === 'ALL' || c.type === type);
  const filtersActive =
    search !== '' || type !== 'ALL' || categoryId !== '' || selectedAccounts.length > 0 ||
    startDate !== '' || endDate !== '' || minAmount !== '' || maxAmount !== '';

  const clearFilters = () => {
    setSearch('');
    setType('ALL');
    setCategoryId('');
    setSelectedAccounts([]);
    setStartDate('');
    setEndDate('');
    setMinAmount('');
    setMaxAmount('');
  };

  const rangeBad = !!startDate && !!endDate && startDate > endDate;

  // Deleting the last row of the last page leaves an empty page: step back
  useEffect(() => {
    if (data && data.items.length === 0 && data.total > 0 && page > 0) setPage(page - 1);
  }, [data, page]);

  if (isLoading) return <LoadingSpinner />;

  const money = fmt;

  return (
    <Box>
      <PageHeader title="Transactions" subtitle="Search and filter every expense and income entry" />

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 2 }}>
        <TextField
          size="small"
          placeholder="Search description, category, account or amount"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 320 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={type}
          onChange={(_, v: TypeFilter | null) => {
            if (!v) return;
            setType(v);
            setCategoryId(''); // the chosen category may not exist for the new type
          }}
        >
          <ToggleButton value="ALL">All</ToggleButton>
          <ToggleButton value="EXPENSE">Expense</ToggleButton>
          <ToggleButton value="INCOME">Income</ToggleButton>
          <ToggleButton value="TRANSFER">Transfer</ToggleButton>
        </ToggleButtonGroup>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="tx-category-label">Category</InputLabel>
          <Select
            labelId="tx-category-label"
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value as number | '')}
          >
            <MenuItem value="">All Categories</MenuItem>
            {visibleCategories.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name}
                {type === 'ALL' ? ` (${c.type === 'EXPENSE' ? 'expense' : 'income'})` : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <AccountFilter value={selectedAccounts} onChange={setSelectedAccounts} />
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 3 }}>
        <TextField
          size="small"
          type="date"
          label="From"
          InputLabelProps={{ shrink: true }}
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          error={rangeBad}
        />
        <TextField
          size="small"
          type="date"
          label="To"
          InputLabelProps={{ shrink: true }}
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          error={rangeBad}
          helperText={rangeBad ? 'Before the start date' : undefined}
        />
        <TextField
          size="small"
          type="number"
          label={`Min ${symbol}`}
          value={minAmount}
          onChange={(e) => setMinAmount(e.target.value)}
          sx={{ width: 110 }}
          inputProps={{ min: 0 }}
        />
        <TextField
          size="small"
          type="number"
          label={`Max ${symbol}`}
          value={maxAmount}
          onChange={(e) => setMaxAmount(e.target.value)}
          sx={{ width: 110 }}
          inputProps={{ min: 0 }}
        />
        {filtersActive && (
          <Button size="small" startIcon={<FilterAltOffIcon />} onClick={clearFilters}>
            Clear filters
          </Button>
        )}
        <Button
          size="small"
          variant="outlined"
          startIcon={<FileDownloadIcon />}
          onClick={exportExcel}
          disabled={!data || data.total === 0}
          aria-label="Export to Excel"
        >
          {filtersActive ? 'Export matches' : 'Export all'}
        </Button>
        <Button
          size="small"
          variant={selectMode ? 'contained' : 'outlined'}
          startIcon={<ChecklistIcon />}
          onClick={() => (selectMode ? leaveSelect() : setSelectMode(true))}
          disabled={!selectMode && (!data || data.total === 0)}
        >
          {selectMode ? 'Stop selecting' : 'Select'}
        </Button>
      </Box>

      {data && (
        <Grid container spacing={2} sx={{ mb: 2, opacity: isFetching ? 0.6 : 1 }}>
          <Grid item xs={12} sm={4}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">Matching entries</Typography>
                <Typography variant="h5" fontWeight={700}>{data.total}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={4}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">Total expense</Typography>
                <Typography variant="h5" fontWeight={700} color="error.main">{money(data.totalExpense)}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={4}>
            <Card>
              <CardContent sx={{ textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">Total income</Typography>
                <Typography variant="h5" fontWeight={700} color="success.main">{money(data.totalIncome)}</Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {data && data.total === 0 ? (
        filtersActive ? (
          <EmptyState message="No transactions match these filters" actionLabel="Clear filters" onAction={clearFilters} />
        ) : (
          <EmptyState message="No transactions yet" actionLabel="Add one" onAction={() => setFormOpen(true)} />
        )
      ) : (
        <Card>
          {selectMode && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
              <Typography variant="body2" fontWeight={600}>{picked.size} selected</Typography>
              <Button size="small" onClick={() => setPicked(new Set((data?.items ?? []).map((t) => t.id)))}>Select this page</Button>
              <Box sx={{ flex: 1 }} />
              <Button size="small" color="error" disabled={picked.size === 0} onClick={() => setConfirmBulk(true)}>Delete selected</Button>
              <Button size="small" onClick={leaveSelect}>Cancel</Button>
            </Box>
          )}
          <ExpenseList
            selection={selectMode ? { selected: picked, onToggle: togglePick } : undefined}
            transactions={data?.items ?? []}
            onEdit={(tx) => {
              setEditing(tx);
              setFormOpen(true);
            }}
          />
          <TablePagination
            component="div"
            count={data?.total ?? 0}
            page={page}
            onPageChange={(_, p) => setPage(p)}
            rowsPerPage={pageSize}
            onRowsPerPageChange={(e) => setPageSize(Number(e.target.value))}
            rowsPerPageOptions={[10, 25, 50, 100]}
          />
        </Card>
      )}

      <Fab
        color="primary"
        sx={{ position: 'fixed', bottom: 24, right: 24 }}
        onClick={() => {
          setEditing(null);
          setFormOpen(true);
        }}
      >
        <AddIcon />
      </Fab>

      <ConfirmDialog
        open={confirmBulk}
        title="Delete selected transactions"
        message={`Delete ${picked.size} transaction${picked.size === 1 ? '' : 's'} (${money((data?.items ?? []).filter((t) => picked.has(t.id)).reduce((sum, t) => sum + t.amount, 0))} in total)? This cannot be undone.`}
        onConfirm={async () => {
          await deleteMany(Array.from(picked));
          setConfirmBulk(false);
          leaveSelect();
        }}
        onCancel={() => setConfirmBulk(false)}
      />

      <ExpenseFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        transaction={editing}
      />
    </Box>
  );
}
