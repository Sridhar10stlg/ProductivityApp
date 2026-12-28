import { useState } from 'react';
import { Alert, Box, Card, CardContent, Chip, Fab, IconButton, Switch, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import dayjs from 'dayjs';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { RecurringFormDialog } from '../components/RecurringFormDialog';
import { useDeleteRecurringMutation, useGetRecurringQuery, useUpdateRecurringMutation } from '../store/expenseApi';
import { useCurrency } from '../hooks/useCurrency';
import type { RecurringTransaction } from '../types/expense.types';

const STATUS_COLOR = { ACTIVE: 'success', PAUSED: 'warning', ENDED: 'default' } as const;
const STATUS_LABEL = { ACTIVE: 'Active', PAUSED: 'Paused', ENDED: 'Ended' } as const;

export function RecurringPage() {
  const { fmt } = useCurrency();
  const { data: rules } = useGetRecurringQuery();
  const [update] = useUpdateRecurringMutation();
  const [remove] = useDeleteRecurringMutation();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringTransaction | null>(null);
  const [deleting, setDeleting] = useState<RecurringTransaction | null>(null);

  if (!rules) return <LoadingSpinner />;

  const openForm = (rule: RecurringTransaction | null) => {
    setEditing(rule);
    setFormOpen(true);
  };

  return (
    <Box>
      <PageHeader title="Repeating transactions" subtitle="Rent, salary, subscriptions: written to your transactions on the day they are due" />
      <Alert severity="info" sx={{ mb: 2 }}>
        Each one becomes an ordinary transaction you can edit or delete. If the app was not opened on the due day, it is still dated on the
        day it was due. Changing a rule only affects the ones not yet written.
      </Alert>

      {rules.length === 0 ? (
        <EmptyState message="No repeating transactions yet" actionLabel="Add one" onAction={() => openForm(null)} />
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
          {rules.map((r) => (
            <Card key={r.id} data-testid="rec-card" sx={{ opacity: r.status === 'ACTIVE' ? 1 : 0.75 }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  {r.type === 'TRANSFER' && <SwapHorizIcon fontSize="small" color="action" />}
                  <Typography variant="subtitle1" fontWeight={700} sx={{ flexGrow: 1 }} noWrap>
                    {r.description || (r.type === 'TRANSFER' ? 'Transfer' : r.category.name)}
                  </Typography>
                  <Typography fontWeight={700} color={r.type === 'EXPENSE' ? 'error.main' : r.type === 'INCOME' ? 'success.main' : 'text.primary'}>
                    {fmt(r.amount)}
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary">
                  {r.type === 'TRANSFER' ? `${r.account.name} → ${r.toAccount?.name ?? '?'}` : `${r.category.name} · ${r.account.name}`}
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.5 }}>{r.summary}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {r.status === 'ENDED'
                    ? `Ended ${dayjs(r.endDate).format('D MMM YYYY')}`
                    : `Next: ${dayjs(r.nextDate).format('ddd, D MMM YYYY')}${r.endDate ? ` · until ${dayjs(r.endDate).format('D MMM YYYY')}` : ''}`}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                  <Chip size="small" label={STATUS_LABEL[r.status]} color={STATUS_COLOR[r.status]} sx={{ mr: 1 }} />
                  <Tooltip title={r.active ? 'Pause' : 'Resume'}>
                    <span>
                      <Switch
                        size="small"
                        checked={r.active}
                        disabled={r.status === 'ENDED'}
                        onChange={(_, checked) => update({ id: r.id, data: { active: checked } })}
                        inputProps={{ 'aria-label': `${r.active ? 'Pause' : 'Resume'} ${r.description || r.category.name}` }}
                      />
                    </span>
                  </Tooltip>
                  <Box sx={{ flexGrow: 1 }} />
                  <IconButton size="small" onClick={() => openForm(r)} aria-label="Edit"><EditIcon fontSize="small" /></IconButton>
                  <IconButton size="small" onClick={() => setDeleting(r)} aria-label="Delete"><DeleteIcon fontSize="small" /></IconButton>
                </Box>
              </CardContent>
            </Card>
          ))}
        </Box>
      )}

      <Fab color="primary" sx={{ position: 'fixed', bottom: 24, right: 24 }} onClick={() => openForm(null)} aria-label="Add repeating transaction">
        <AddIcon />
      </Fab>

      <RecurringFormDialog open={formOpen} onClose={() => setFormOpen(false)} rule={editing} />
      <ConfirmDialog
        open={!!deleting}
        title="Delete repeating transaction"
        message={`Stop "${deleting?.description || deleting?.category.name}" repeating? The transactions it already wrote stay in your records.`}
        onConfirm={async () => {
          if (deleting) await remove(deleting.id);
          setDeleting(null);
        }}
        onCancel={() => setDeleting(null)}
      />
    </Box>
  );
}
