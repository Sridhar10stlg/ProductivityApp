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
import { useCreateCategoryMutation, useUpdateCategoryMutation } from '../store/expenseApi';
import type { Category, TransactionType } from '../types/expense.types';

interface CategoryFormDialogProps {
  open: boolean;
  onClose: () => void;
  type: TransactionType;
  // When given, the dialog edits this category (its type cannot change)
  category?: Category | null;
}

const COLOR_OPTIONS = [
  '#4caf50', '#2196f3', '#e91e63', '#ff9800', '#9c27b0',
  '#f44336', '#00bcd4', '#607d8b', '#795548', '#3f51b5',
];

export function CategoryFormDialog({ open, onClose, type, category }: CategoryFormDialogProps) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('MoreHoriz');
  const [color, setColor] = useState('#607d8b');
  const [createCategory, { isLoading: creating }] = useCreateCategoryMutation();
  const [updateCategory, { isLoading: updating }] = useUpdateCategoryMutation();
  const isLoading = creating || updating;
  const isEditing = !!category;
  const shownType = category?.type ?? type;

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setIcon(category?.icon ?? 'MoreHoriz');
    setColor(category?.color ?? '#607d8b');
  }, [open, category]);

  const handleSubmit = async () => {
    if (!name.trim()) return;
    const result = category
      ? await updateCategory({ id: category.id, data: { name: name.trim(), icon, color } })
      : await createCategory({ name: name.trim(), type, icon, color });
    if ('error' in result) return; // the error notice explains it, keep the dialog open
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {isEditing ? 'Edit' : 'New'} {shownType === 'EXPENSE' ? 'Expense' : 'Income'} Category
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <TextField
            label="Category Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            fullWidth
            autoFocus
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
