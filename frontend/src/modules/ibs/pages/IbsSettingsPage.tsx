import { useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { Disclaimer } from '../components/Notes';
import {
  useCreateTriggerMutation,
  useDeleteTriggerMutation,
  useGetTriggersQuery,
  useImportIbsMutation,
  useUpdateTriggerMutation,
} from '../store/ibsApi';
import type { IbsImportResult, TriggerCategory, TriggerTag } from '../types/ibs.types';

const CATEGORIES: TriggerCategory[] = ['FOOD', 'DRINK', 'OTHER'];
const CATEGORY_LABEL: Record<TriggerCategory, string> = { FOOD: 'Food', DRINK: 'Drink', OTHER: 'Other' };

const errorText = (e: unknown, fallback: string) => (e as { data?: { error?: string } }).data?.error || fallback;

export function IbsSettingsPage() {
  const { data: triggers } = useGetTriggersQuery();
  const [createTrigger] = useCreateTriggerMutation();
  const [updateTrigger] = useUpdateTriggerMutation();
  const [deleteTrigger] = useDeleteTriggerMutation();
  const [importIbs, { isLoading: importing }] = useImportIbsMutation();

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<TriggerCategory>('FOOD');
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TriggerTag | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<IbsImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!triggers) return <LoadingSpinner />;

  const add = async () => {
    if (!newName.trim()) return;
    setError(null);
    try {
      await createTrigger({ name: newName.trim(), category: newCategory }).unwrap();
      setNewName('');
    } catch (e) {
      setError(errorText(e, 'Could not add the trigger.'));
    }
  };

  const saveName = async () => {
    if (!editing) return;
    setError(null);
    try {
      await updateTrigger({ id: editing.id, data: { name: editing.name.trim() } }).unwrap();
      setEditing(null);
    } catch (e) {
      setError(errorText(e, 'Could not rename the trigger.'));
    }
  };

  const runImport = async () => {
    if (!file) return;
    setResult(null);
    setImportError(null);
    try {
      setResult(await importIbs(file).unwrap());
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      setImportError(errorText(e, 'Import failed'));
    }
  };

  return (
    <Box>
      <PageHeader title="IBS Settings" subtitle="Trigger tags, backup and how the gut score works" />
      <Disclaimer />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3 }}>
        <Card>
          <CardContent>
            <Typography variant="h6" fontWeight={700}>Trigger tags</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Tags you can put on a meal. The insights compare days with and without each tag. Archive a tag to hide it from the
              meal form without losing its history.
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
              <TextField
                size="small"
                label="New tag"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && add()}
              />
              <TextField select size="small" label="Kind" value={newCategory} onChange={(e) => setNewCategory(e.target.value as TriggerCategory)} sx={{ minWidth: 110 }}>
                {CATEGORIES.map((c) => (
                  <MenuItem key={c} value={c}>{CATEGORY_LABEL[c]}</MenuItem>
                ))}
              </TextField>
              <Button variant="contained" startIcon={<AddIcon />} onClick={add} disabled={!newName.trim()}>Add</Button>
            </Box>
            {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
            <List dense>
              {triggers.map((t) => (
                <ListItem
                  key={t.id}
                  divider
                  sx={{ opacity: t.archived ? 0.55 : 1 }}
                  secondaryAction={
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Tooltip title={t.archived ? 'Archived: hidden from the meal form' : 'Active'}>
                        <Switch size="small" checked={!t.archived} onChange={(e) => updateTrigger({ id: t.id, data: { archived: !e.target.checked } })} />
                      </Tooltip>
                      <IconButton size="small" aria-label="Rename" onClick={() => setEditing({ id: t.id, name: t.name })}><EditIcon fontSize="small" /></IconButton>
                      <IconButton size="small" aria-label="Delete" onClick={() => setDeleteTarget(t)}><DeleteIcon fontSize="small" /></IconButton>
                    </Box>
                  }
                >
                  {editing?.id === t.id ? (
                    <TextField
                      size="small"
                      autoFocus
                      value={editing.name}
                      onChange={(e) => setEditing({ id: t.id, name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveName();
                        if (e.key === 'Escape') setEditing(null);
                      }}
                      onBlur={saveName}
                      sx={{ mr: 20 }}
                    />
                  ) : (
                    <ListItemText
                      sx={{ pr: 14 }}
                      primary={t.name}
                      secondary={
                        <Box component="span" sx={{ display: 'inline-flex', gap: 1, alignItems: 'center' }}>
                          <Chip size="small" variant="outlined" label={CATEGORY_LABEL[t.category]} sx={{ height: 20 }} />
                          <span>{t.mealCount} meal{t.mealCount === 1 ? '' : 's'}</span>
                        </Box>
                      }
                      secondaryTypographyProps={{ component: 'span' }}
                    />
                  )}
                </ListItem>
              ))}
            </List>
          </CardContent>
        </Card>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Card>
            <CardContent>
              <Typography variant="h6" fontWeight={700}>Backup</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Export everything as JSON, or import a file. Importing the same file again adds nothing twice, and a day that already
                exists is left as it is.
              </Typography>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setResult(null);
                    setImportError(null);
                  }}
                />
                <Button variant="outlined" startIcon={<FileUploadIcon />} onClick={() => fileRef.current?.click()}>
                  {file ? file.name : 'Choose JSON file'}
                </Button>
                <Button
                  variant="contained"
                  onClick={runImport}
                  disabled={!file || importing}
                  startIcon={importing ? <CircularProgress size={16} color="inherit" /> : undefined}
                >
                  Import
                </Button>
                <Button variant="outlined" startIcon={<FileDownloadIcon />} component="a" href="/api/v1/ibs/data/export">
                  Export to JSON
                </Button>
              </Box>
              {result && (
                <Alert severity="success" sx={{ mt: 2 }}>
                  Added {result.movementsAdded} movements, {result.mealsAdded} meals and {result.daysAdded} days
                  {result.triggersCreated > 0 ? `, and ${result.triggersCreated} new trigger tags` : ''}.
                  {result.movementsDuplicate + result.mealsDuplicate > 0
                    ? ` ${result.movementsDuplicate + result.mealsDuplicate} entries already existed.`
                    : ''}
                  {result.daysSkipped > 0 ? ` ${result.daysSkipped} days already existed and were left as they were.` : ''}
                </Alert>
              )}
              {importError && <Alert severity="error" sx={{ mt: 2 }}>{importError}</Alert>}
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" fontWeight={700}>How the gut score works</Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>
                Each day gets a 0 to 100 score worked out from what you logged. It is never stored, so it updates whenever you edit a
                log. The parts, by weight:
              </Typography>
              <Typography component="ul" variant="body2" sx={{ pl: 3, my: 1 }}>
                <li>Worst Bristol type of the day: 35%</li>
                <li>Highest pain (movement pain or peak pain): 25%</li>
                <li>Bloating: 15%</li>
                <li>Urgency: 10%</li>
                <li>Blood or mucus: 15%</li>
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Parts with no data are left out and the rest are rescaled. A day with no movements is not counted as a good day. Bands:
                Good 80 and up, Okay 60-79, Rough 35-59, Severe under 35. Your own Good, Okay, Flare or Sick mark is shown next to the
                score, and neither one overrides the other.
              </Typography>
            </CardContent>
          </Card>
        </Box>
      </Box>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete trigger tag"
        message={`Delete "${deleteTarget?.name}"? It is removed from ${deleteTarget?.mealCount ?? 0} meal(s); the meals stay. To keep the history, archive it instead.`}
        onConfirm={async () => {
          if (deleteTarget) await deleteTrigger(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
}
