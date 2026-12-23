import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
} from '@mui/material';
import { IconPicker } from '../../../shared/components/IconPicker';
import { useCreateAccountMutation, useUpdateAccountMutation } from '../store/expenseApi';
import type { Account } from '../types/expense.types';

interface AccountFormDialogProps {
  open: boolean;
  onClose: () => void;
  // When given, the dialog edits this account
  account?: Account | null;
}

const COLOR_OPTIONS = [
  '#4caf50', '#2196f3', '#e91e63', '#ff9800', '#9c27b0',
  '#f44336', '#00bcd4', '#607d8b', '#795548', '#3f51b5',
];

export function AccountFormDialog({ open, onClose, account }: AccountFormDialogProps) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('AccountBalance');
  const [color, setColor] = useState('#2196f3');
  const [opening, setOpening] = useState('');
  const [createAccount, { isLoading: creating }] = useCreateAccountMutation();
  const [updateAccount, { isLoading: updating }] = useUpdateAccountMutation();
  const isLoading = creating || updating;
  const isEditing = !!account;

  useEffect(() => {
    if (!open) return;
    setName(account?.name ?? '');
    setIcon(account?.icon ?? 'AccountBalance');
    setColor(account?.color ?? '#2196f3');
    setOpening(account?.openingBalance ? String(account.openingBalance) : '');
  }, [open, account]);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    const openingBalance = opening.trim() === '' ? 0 : Number(opening);
    if (!Number.isFinite(openingBalance)) return;
    const result = account
      ? await updateAccount({ id: account.id, data: { name: name.trim(), icon, color, openingBalance } })
      : await createAccount({ name: name.trim(), icon, color, openingBalance });
    if ('error' in result) return; // the error notice explains it, keep the dialog open
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{isEditing ? 'Edit Account' : 'New Account'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <TextField
            label="Account Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            fullWidth
            autoFocus
            placeholder="e.g., SBI Bank, HDFC, PayTM"
          />
          <TextField
            label="Opening balance"
            type="number"
            value={opening}
            onChange={(e) => setOpening(e.target.value)}
            helperText="What the account held before your first transaction here (can be negative). Leave empty for 0."
            inputProps={{ step: 0.01 }}
            fullWidth
          />
          <IconPicker value={icon} onChange={setIcon} />
          <Box>
            <Box component="span" sx={{ fontSize: '0.875rem', color: 'text.secondary' }}>
              Color:
            </Box>
            <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
              {COLOR_OPTIONS.map((c) => (
                <Box
                  key={c}
                  onClick={() => setColor(c)}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    bgcolor: c,
                    cursor: 'pointer',
                    border: color === c ? '3px solid' : '2px solid transparent',
                    borderColor: color === c ? 'text.primary' : 'transparent',
                  }}
                />
              ))}
            </Box>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSubmit} variant="contained" disabled={isLoading || !name.trim()}>
          {isEditing ? 'Save' : 'Create'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
