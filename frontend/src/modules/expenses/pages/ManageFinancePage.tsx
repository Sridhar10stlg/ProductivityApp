import { useState } from 'react';
import {
  Box,
  Button,
  Card,
  Chip,
  IconButton,
  MenuItem,
  TextField,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { getIcon } from '../../../shared/components/IconPicker';
import { CategoryFormDialog } from '../components/CategoryFormDialog';
import { AccountFormDialog } from '../components/AccountFormDialog';
import {
  useDeleteAccountMutation,
  useDeleteCategoryMutation,
  useGetAccountsQuery,
  useGetCategoriesQuery,
  useGetFinanceSettingsQuery,
  useUpdateFinanceSettingsMutation,
} from '../store/expenseApi';
import type { Account, Category, TransactionType } from '../types/expense.types';
import { useCurrency } from '../hooks/useCurrency';

type TabKey = 'EXPENSE' | 'INCOME' | 'ACCOUNTS';

export function ManageFinancePage() {
  const { data: currencySettings } = useGetFinanceSettingsQuery();
  const [updateCurrency] = useUpdateFinanceSettingsMutation();
  const { fmt } = useCurrency();
  const [tab, setTab] = useState<TabKey>('EXPENSE');

  const [categoryDialog, setCategoryDialog] = useState<{ open: boolean; category: Category | null }>({
    open: false,
    category: null,
  });
  const [accountDialog, setAccountDialog] = useState<{ open: boolean; account: Account | null }>({
    open: false,
    account: null,
  });
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<Category | null>(null);
  const [deleteAccountTarget, setDeleteAccountTarget] = useState<Account | null>(null);

  const { data: categories = [], isLoading: loadingCategories } = useGetCategoriesQuery();
  const { data: accounts = [], isLoading: loadingAccounts } = useGetAccountsQuery();
  const [deleteCategory] = useDeleteCategoryMutation();
  const [deleteAccount] = useDeleteAccountMutation();

  if (loadingCategories || loadingAccounts) return <LoadingSpinner />;

  const categoryType: TransactionType = tab === 'INCOME' ? 'INCOME' : 'EXPENSE';
  const shownCategories = categories.filter((c) => c.type === categoryType);

  const confirmDeleteCategory = async () => {
    if (!deleteCategoryTarget) return;
    await deleteCategory(deleteCategoryTarget.id); // a 409 (still in use) is shown by the error notice
    setDeleteCategoryTarget(null);
  };
  const confirmDeleteAccount = async () => {
    if (!deleteAccountTarget) return;
    await deleteAccount(deleteAccountTarget.id);
    setDeleteAccountTarget(null);
  };

  const usageLabel = (n: number, what: string) => (n === 0 ? `Unused` : `${n} ${what}${n === 1 ? '' : 's'}`);

  return (
    <Box>
      <PageHeader title="Categories & Accounts" subtitle="Rename, recolour or remove the lists you pick from" />

      <Card sx={{ mb: 2, p: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <TextField
          select
          size="small"
          label="Currency"
          value={currencySettings?.currency ?? 'INR'}
          onChange={(e) => updateCurrency({ currency: e.target.value })}
          sx={{ minWidth: 200 }}
          inputProps={{ 'data-testid': 'currency-select' }}
        >
          {(currencySettings?.currencies ?? ['INR']).map((c) => (
            <MenuItem key={c} value={c}>{c} ({new Intl.NumberFormat('en-US', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value})</MenuItem>
          ))}
        </TextField>
        <Typography variant="body2" color="text.secondary">
          Used to show and export every amount. Existing amounts are not converted: change it only if they were already in that currency.
        </Typography>
      </Card>

      <Tabs value={tab} onChange={(_, v: TabKey) => setTab(v)} sx={{ mb: 2 }}>
        <Tab value="EXPENSE" label={`Expense categories (${categories.filter((c) => c.type === 'EXPENSE').length})`} />
        <Tab value="INCOME" label={`Income categories (${categories.filter((c) => c.type === 'INCOME').length})`} />
        <Tab value="ACCOUNTS" label={`Accounts (${accounts.length})`} />
      </Tabs>

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
        {tab === 'ACCOUNTS' ? (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAccountDialog({ open: true, account: null })}>
            New account
          </Button>
        ) : (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCategoryDialog({ open: true, category: null })}>
            New {categoryType === 'EXPENSE' ? 'expense' : 'income'} category
          </Button>
        )}
      </Box>

      <Card>
        {tab === 'ACCOUNTS' ? (
          accounts.length === 0 ? (
            <Typography sx={{ p: 3 }} color="text.secondary">No accounts yet</Typography>
          ) : (
            <List disablePadding>
              {accounts.map((a) => {
                const count = (a._count?.transactions ?? 0) + (a._count?.transfersIn ?? 0);
                return (
                  <ListItem
                    key={a.id}
                    sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
                    secondaryAction={
                      <Box>
                        <IconButton aria-label={`Edit ${a.name}`} size="small" onClick={() => setAccountDialog({ open: true, account: a })}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <Tooltip title={count > 0 ? 'In use: it has transactions, so it cannot be deleted' : 'Delete'}>
                          <span>
                            <IconButton
                              aria-label={`Delete ${a.name}`}
                              size="small"
                              disabled={count > 0}
                              onClick={() => setDeleteAccountTarget(a)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </Box>
                    }
                  >
                    <ListItemIcon sx={{ color: a.color || 'text.secondary' }}>{getIcon(a.icon)}</ListItemIcon>
                    <ListItemText primary={a.name} secondary={`Balance ${fmt(a.balance ?? 0)}`} secondaryTypographyProps={{ 'data-testid': `balance-${a.name}` } as object} />
                    <Chip size="small" label={usageLabel(count, 'transaction')} sx={{ mr: 8 }} />
                  </ListItem>
                );
              })}
            </List>
          )
        ) : shownCategories.length === 0 ? (
          <Typography sx={{ p: 3 }} color="text.secondary">No categories yet</Typography>
        ) : (
          <List disablePadding>
            {shownCategories.map((c) => {
              const tx = c._count?.transactions ?? 0;
              const budgets = c._count?.budgets ?? 0;
              const inUse = tx > 0 || budgets > 0;
              return (
                <ListItem
                  key={c.id}
                  sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
                  secondaryAction={
                    <Box>
                      <IconButton aria-label={`Edit ${c.name}`} size="small" onClick={() => setCategoryDialog({ open: true, category: c })}>
                        <EditIcon fontSize="small" />
                      </IconButton>
                      <Tooltip title={inUse ? 'In use by transactions or budgets, so it cannot be deleted' : 'Delete'}>
                        <span>
                          <IconButton
                            aria-label={`Delete ${c.name}`}
                            size="small"
                            disabled={inUse}
                            onClick={() => setDeleteCategoryTarget(c)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Box>
                  }
                >
                  <ListItemIcon sx={{ color: c.color || 'text.secondary' }}>{getIcon(c.icon)}</ListItemIcon>
                  <ListItemText primary={c.name} />
                  <Chip size="small" label={usageLabel(tx, 'transaction')} sx={{ mr: budgets > 0 ? 1 : 8 }} />
                  {budgets > 0 && <Chip size="small" variant="outlined" label={`${budgets} budget${budgets === 1 ? '' : 's'}`} sx={{ mr: 8 }} />}
                </ListItem>
              );
            })}
          </List>
        )}
      </Card>

      <CategoryFormDialog
        open={categoryDialog.open}
        onClose={() => setCategoryDialog({ open: false, category: null })}
        type={categoryType}
        category={categoryDialog.category}
      />
      <AccountFormDialog
        open={accountDialog.open}
        onClose={() => setAccountDialog({ open: false, account: null })}
        account={accountDialog.account}
      />

      <ConfirmDialog
        open={!!deleteCategoryTarget}
        title="Delete Category"
        message={`Delete the category "${deleteCategoryTarget?.name}"?`}
        onConfirm={confirmDeleteCategory}
        onCancel={() => setDeleteCategoryTarget(null)}
      />
      <ConfirmDialog
        open={!!deleteAccountTarget}
        title="Delete Account"
        message={`Delete the account "${deleteAccountTarget?.name}"?`}
        onConfirm={confirmDeleteAccount}
        onCancel={() => setDeleteAccountTarget(null)}
      />
    </Box>
  );
}
