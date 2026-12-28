import { useState } from 'react';
import {
  List,
  ListItem,
  ListItemText,
  IconButton,
  Chip,
  Typography,
  Box,
  Checkbox,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import RepeatIcon from '@mui/icons-material/Repeat';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import dayjs from 'dayjs';
import { useDeleteTransactionMutation } from '../store/expenseApi';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import type { Transaction } from '../types/expense.types';
import { useCurrency } from '../hooks/useCurrency';

interface TransactionListProps {
  transactions: Transaction[];
  onEdit: (transaction: Transaction) => void;
  showDate?: boolean;
  /** Select mode: a tick box on every row. The page owns the selection. */
  selection?: { selected: Set<number>; onToggle: (id: number) => void };
}

export function ExpenseList({ transactions, onEdit, showDate = true, selection }: TransactionListProps) {
  const { fmt } = useCurrency();
  const [deleteTransaction] = useDeleteTransactionMutation();
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  const handleDelete = async () => {
    if (deleteTarget) {
      await deleteTransaction(deleteTarget.id);
      setDeleteTarget(null);
    }
  };

  return (
    <>
      <List disablePadding>
        {transactions.map((tx) => {
          const isExpense = tx.type === 'EXPENSE';
          const isTransfer = tx.type === 'TRANSFER';
          return (
            <ListItem
              key={tx.id}
              sx={{
                borderBottom: '1px solid',
                borderColor: 'divider',
                py: 1.5,
              }}
              secondaryAction={
                <Box>
                  <IconButton size="small" onClick={() => onEdit(tx)}>
                    <EditIcon fontSize="small" />
                  </IconButton>
                  <IconButton size="small" onClick={() => setDeleteTarget(tx)}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Box>
              }
            >
              {selection && (
                <Checkbox
                  size="small"
                  checked={selection.selected.has(tx.id)}
                  onChange={() => selection.onToggle(tx.id)}
                  inputProps={{ 'aria-label': `Select ${tx.description || 'transaction'} ${tx.amount}` }}
                  sx={{ mr: 1, ml: -1 }}
                />
              )}
              <ListItemText
                primary={
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {isTransfer ? (
                      <SwapHorizIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    ) : isExpense ? (
                      <ArrowDownwardIcon sx={{ fontSize: 16, color: '#d32f2f' }} />
                    ) : (
                      <ArrowUpwardIcon sx={{ fontSize: 16, color: '#2e7d32' }} />
                    )}
                    <Typography
                      variant="body1"
                      fontWeight={600}
                      color={isTransfer ? 'text.primary' : isExpense ? 'error.main' : 'success.main'}
                    >
                      {isTransfer ? '' : isExpense ? '-' : '+'}{fmt(tx.amount)}
                    </Typography>
                    <Chip
                      label={isTransfer ? 'Transfer' : tx.category.name}
                      size="small"
                      sx={{
                        bgcolor: isTransfer ? '#78909c' : tx.category.color || '#607d8b',
                        color: '#fff',
                        fontWeight: 500,
                        fontSize: '0.7rem',
                      }}
                    />
                    <Chip
                      label={isTransfer ? `${tx.account.name} → ${tx.toAccount?.name ?? '?'}` : tx.account.name}
                      size="small"
                      variant="outlined"
                      sx={{ fontSize: '0.7rem' }}
                    />
                  </Box>
                }
                secondary={
                  <Typography variant="body2" color="text.secondary">
                    {tx.recurringId != null && <RepeatIcon titleAccess="Written by a repeating transaction" sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'text-bottom' }} />}
                    {tx.description || 'No description'}
                    {showDate && <> &middot; {dayjs(tx.date).format('MMM D, YYYY')}</>}
                  </Typography>
                }
              />
            </ListItem>
          );
        })}
      </List>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Transaction"
        message={`Are you sure you want to delete this ${fmt(deleteTarget?.amount ?? 0)} ${deleteTarget?.type.toLowerCase()}?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
