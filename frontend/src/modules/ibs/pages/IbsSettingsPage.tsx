import { useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { Disclaimer } from '../components/Notes';
import { HABIT_AUTO_LABEL } from '../utils/ibsStyle';
import {
  useCreateHabitMutation,
  useCreateTriggerMutation,
  useDeleteHabitMutation,
  useDeleteTriggerMutation,
  useGetHabitsQuery,
  useGetTriggersQuery,
  useImportIbsMutation,
  useUpdateHabitMutation,
  useUpdateTriggerMutation,
} from '../store/ibsApi';
import type { Habit, HabitAuto, IbsImportResult, TriggerCategory, TriggerTag } from '../types/ibs.types';

const CATEGORIES: TriggerCategory[] = ['FOOD', 'DRINK', 'OTHER'];
const CATEGORY_LABEL: Record<TriggerCategory, string> = { FOOD: 'Food', DRINK: 'Drink', OTHER: 'Other' };

const errorText = (e: unknown, fallback: string) => (e as { data?: { error?: string } }).data?.error || fallback;

export function IbsSettingsPage() {
  const { data: triggers } = useGetTriggersQuery();
  const { data: habits } = useGetHabitsQuery();
  const [createHabit] = useCreateHabitMutation();
  const [updateHabit] = useUpdateHabitMutation();
  const [deleteHabit] = useDeleteHabitMutation();
  // Spreadsheet export (optional date range)
  const [sheetFrom, setSheetFrom] = useState('');
  const [sheetTo, setSheetTo] = useState('');
  const sheetBad = !!sheetFrom && !!sheetTo && sheetFrom > sheetTo;
  const sheetHref = (format: 'xlsx' | 'csv') => {
    const q = new URLSearchParams({ format });
    if (sheetFrom) q.set('from', sheetFrom);
    if (sheetTo) q.set('to', sheetTo);
    return `/api/v1/ibs/data/export-sheet?${q.toString()}`;
  };
  const [newHabit, setNewHabit] = useState('');
  const [newHabitAuto, setNewHabitAuto] = useState<HabitAuto | ''>('');
  const [editingHabit, setEditingHabit] = useState<{ id: number; name: string } | null>(null);
  const [deleteHabitTarget, setDeleteHabitTarget] = useState<Habit | null>(null);
  const [habitError, setHabitError] = useState<string | null>(null);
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
  const [previewResult, setPreviewResult] = useState<IbsImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!triggers || !habits) return <LoadingSpinner />;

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

  const addHabit = async () => {
    if (!newHabit.trim()) return;
    setHabitError(null);
    try {
      await createHabit({ name: newHabit.trim(), auto: newHabitAuto || null }).unwrap();
      setNewHabit('');
      setNewHabitAuto('');
    } catch (e) {
      setHabitError(errorText(e, 'Could not add the habit.'));
    }
  };

  const saveHabitName = async () => {
    if (!editingHabit) return;
    setHabitError(null);
    try {
      await updateHabit({ id: editingHabit.id, data: { name: editingHabit.name.trim() } }).unwrap();
      setEditingHabit(null);
    } catch (e) {
      setHabitError(errorText(e, 'Could not rename the habit.'));
    }
  };

  // Swaps sort order with the neighbour; the list is already in order.
  const moveHabit = async (index: number, delta: -1 | 1) => {
    const other = habits[index + delta];
    const mine = habits[index];
    if (!other) return;
    await Promise.all([
      updateHabit({ id: mine.id, data: { sortOrder: other.sortOrder === mine.sortOrder ? other.sortOrder + delta : other.sortOrder } }),
      updateHabit({ id: other.id, data: { sortOrder: mine.sortOrder } }),
    ]);
  };

  // Step 1: a dry run that saves nothing and shows what the import would do. Step 2 (confirmImport) saves it.
  const runImport = async () => {
    if (!file) return;
    setResult(null);
    setImportError(null);
    try {
      setPreviewResult(await importIbs({ file, preview: true }).unwrap());
    } catch (e) {
      setImportError(errorText(e, 'Could not read the file'));
    }
  };

  const confirmImport = async () => {
    if (!file) return;
    setPreviewResult(null);
    try {
      setResult(await importIbs({ file }).unwrap());
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      setImportError(errorText(e, 'Import failed'));
    }
  };

  return (
    <Box>
      <PageHeader title="IBS Settings" subtitle="Trigger tags, food habits, backup and how the gut score works" />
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
              <Typography variant="h6" fontWeight={700}>Food habits</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                The daily checklist on the Today page. Tick what you did; more ticks is better. Habits marked Auto tick themselves from your meal log, and you can still change any day by hand. Archive a habit to hide it from the
                checklist without losing its history.
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                <TextField
                  size="small"
                  label="New habit"
                  value={newHabit}
                  onChange={(e) => setNewHabit(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addHabit()}
                  sx={{ flex: 1, minWidth: 180 }}
                />
                <TextField
                  select
                  size="small"
                  label="Ticked"
                  value={newHabitAuto}
                  onChange={(e) => setNewHabitAuto(e.target.value as HabitAuto | '')}
                  sx={{ minWidth: 190 }}
                >
                  <MenuItem value="">By hand</MenuItem>
                  {(Object.keys(HABIT_AUTO_LABEL) as HabitAuto[]).map((k) => (
                    <MenuItem key={k} value={k}>Automatic: {HABIT_AUTO_LABEL[k].replace('Ticked when ', '')}</MenuItem>
                  ))}
                </TextField>
                <Button variant="contained" startIcon={<AddIcon />} onClick={addHabit} disabled={!newHabit.trim()}>Add</Button>
              </Box>
              {habitError && <Alert severity="error" sx={{ mb: 1 }}>{habitError}</Alert>}
              <List dense>
                {habits.map((h, i) => (
                  <ListItem
                    key={h.id}
                    divider
                    sx={{ opacity: h.archived ? 0.55 : 1 }}
                    secondaryAction={
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <IconButton size="small" aria-label="Move up" disabled={i === 0} onClick={() => moveHabit(i, -1)}><ArrowUpwardIcon fontSize="small" /></IconButton>
                        <IconButton size="small" aria-label="Move down" disabled={i === habits.length - 1} onClick={() => moveHabit(i, 1)}><ArrowDownwardIcon fontSize="small" /></IconButton>
                        <Tooltip title={h.archived ? 'Archived: hidden from the checklist' : 'Active'}>
                          <Switch size="small" checked={!h.archived} onChange={(e) => updateHabit({ id: h.id, data: { archived: !e.target.checked } })} />
                        </Tooltip>
                        <IconButton size="small" aria-label="Rename" onClick={() => setEditingHabit({ id: h.id, name: h.name })}><EditIcon fontSize="small" /></IconButton>
                        <IconButton size="small" aria-label="Delete" onClick={() => setDeleteHabitTarget(h)}><DeleteIcon fontSize="small" /></IconButton>
                      </Box>
                    }
                  >
                    {editingHabit?.id === h.id ? (
                      <TextField
                        size="small"
                        autoFocus
                        value={editingHabit.name}
                        onChange={(e) => setEditingHabit({ id: h.id, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveHabitName();
                          if (e.key === 'Escape') setEditingHabit(null);
                        }}
                        onBlur={saveHabitName}
                        sx={{ mr: 24 }}
                      />
                    ) : (
                      <ListItemText
                        sx={{ pr: 22 }}
                        primary={
                          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                            {h.name}
                            {h.auto && (
                              <Tooltip title={HABIT_AUTO_LABEL[h.auto]}>
                                <Chip size="small" variant="outlined" label="Auto" sx={{ height: 20 }} />
                              </Tooltip>
                            )}
                          </Box>
                        }
                        secondary={`${h.last7} of the last 7 days · ${h.last30} of the last 30`}
                      />
                    )}
                  </ListItem>
                ))}
              </List>
            </CardContent>
          </Card>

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
                  Preview import
                </Button>
                <Button variant="outlined" startIcon={<FileDownloadIcon />} component="a" href="/api/v1/ibs/data/export">
                  Export to JSON
                </Button>
              </Box>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mt: 2 }}>
                <Typography variant="body2" fontWeight={600}>Spreadsheet export</Typography>
                <TextField type="date" size="small" label="From" InputLabelProps={{ shrink: true }} value={sheetFrom} onChange={(e) => setSheetFrom(e.target.value)} />
                <TextField type="date" size="small" label="To" InputLabelProps={{ shrink: true }} value={sheetTo} onChange={(e) => setSheetTo(e.target.value)} />
                <Button variant="outlined" startIcon={<FileDownloadIcon />} component="a" href={sheetHref('xlsx')} disabled={sheetBad}>
                  Excel
                </Button>
                <Button variant="outlined" startIcon={<FileDownloadIcon />} component="a" href={sheetHref('csv')} disabled={sheetBad}>
                  CSV (days)
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{ flexBasis: '100%' }}>
                  Excel has three sheets (Days with the computed gut score, Movements, Meals with their tags). Leave the dates empty for everything. JSON above is the complete backup.
                </Typography>
              </Box>
              {sheetBad && <Alert severity="warning" sx={{ mt: 1 }}>From must be on or before To.</Alert>}
              {result && (
                <Alert severity="success" sx={{ mt: 2 }}>
                  Added {result.movementsAdded} movements, {result.mealsAdded} meals, {result.medicationsAdded} medication doses, {result.daysAdded} new days and {result.habitChecksAdded} habit ticks
                  {result.daysMerged > 0 ? `, and filled in empty fields on ${result.daysMerged} existing days` : ''}
                  {result.triggersCreated > 0 ? `, and ${result.triggersCreated} new trigger tags` : ''}.
                  {result.movementsDuplicate + result.mealsDuplicate + result.medicationsDuplicate > 0
                    ? ` ${result.movementsDuplicate + result.mealsDuplicate + result.medicationsDuplicate} entries already existed.`
                    : ''}
                  {result.daysSkipped > 0 ? ` ${result.daysSkipped} existing days had nothing to fill in.` : ''}
                  {result.conflictsTotal > 0 ? ` ${result.conflictsTotal} values differed from yours and your versions were kept.` : ''}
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

      <Dialog open={!!previewResult} onClose={() => setPreviewResult(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Import preview</DialogTitle>
        <DialogContent>
          {previewResult && (
            <Box data-testid="import-preview">
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Nothing has been saved yet. Importing will:
              </Typography>
              <Typography component="ul" variant="body2" sx={{ pl: 3, my: 0 }}>
                <li>add {previewResult.daysAdded} new days, {previewResult.movementsAdded} movements, {previewResult.mealsAdded} meals, {previewResult.medicationsAdded} medication doses and {previewResult.habitChecksAdded} habit ticks</li>
                <li>fill in empty fields on {previewResult.daysMerged} existing days (status, bloating, pain, notes, flags)</li>
                <li>leave {previewResult.daysSkipped} existing days as they are (nothing to fill in)</li>
                {previewResult.triggersCreated + previewResult.habitsCreated > 0 && (
                  <li>create {previewResult.triggersCreated} trigger tags and {previewResult.habitsCreated} food habits</li>
                )}
                <li>skip {previewResult.movementsDuplicate + previewResult.mealsDuplicate + previewResult.medicationsDuplicate} entries you already have</li>
              </Typography>
              {previewResult.conflictsTotal > 0 && (
                <Alert severity="info" sx={{ mt: 2 }}>
                  {previewResult.conflictsTotal} values differ from what you have. Yours are kept:
                  <Box component="ul" sx={{ pl: 2, my: 0.5 }}>
                    {previewResult.conflicts.map((c, i) => (
                      <li key={i}>
                        {c.date} {c.field}: yours "{c.existing}", file "{c.incoming}"
                      </li>
                    ))}
                  </Box>
                  {previewResult.conflictsTotal > previewResult.conflicts.length && `...and ${previewResult.conflictsTotal - previewResult.conflicts.length} more.`}
                </Alert>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewResult(null)}>Cancel</Button>
          <Button variant="contained" onClick={confirmImport} disabled={importing} data-testid="import-confirm">
            Import
          </Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={!!deleteHabitTarget}
        title="Delete food habit"
        message={`Delete "${deleteHabitTarget?.name}"? Its ${deleteHabitTarget?.total ?? 0} tick(s) are deleted with it. To keep the history, archive it instead.`}
        onConfirm={async () => {
          if (deleteHabitTarget) await deleteHabit(deleteHabitTarget.id);
          setDeleteHabitTarget(null);
        }}
        onCancel={() => setDeleteHabitTarget(null)}
      />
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
