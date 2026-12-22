import { useRef, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Checkbox, CircularProgress, FormControlLabel, Typography } from '@mui/material';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import { useImportStreaksMutation, usePreviewJsonImportMutation, useRestoreStreaksBackupMutation } from '../store/streaksApi';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { JsonImportDialog } from './JsonImportDialog';
import type { JsonImportResult, JsonPreviewHabit, StreaksImportResult } from '../types/streaks.types';

export function StreaksDataCard() {
  const [importStreaks, { isLoading }] = useImportStreaksMutation();
  const [file, setFile] = useState<File | null>(null);
  const [overwriteSettings, setOverwriteSettings] = useState(true);
  const [result, setResult] = useState<StreaksImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // JSON import (habit app export): preview the habits, then match them in a dialog
  const [previewJson, { isLoading: isPreviewing }] = usePreviewJsonImportMutation();
  const [jsonFile, setJsonFile] = useState<File | null>(null);
  const [jsonHabits, setJsonHabits] = useState<JsonPreviewHabit[]>([]);
  const [jsonResult, setJsonResult] = useState<JsonImportResult | null>(null);
  const jsonRef = useRef<HTMLInputElement>(null);

  // Full backup (lossless): download one file, restore replaces everything after a confirmation
  const [restoreBackup, { isLoading: isRestoring }] = useRestoreStreaksBackupMutation();
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const backupRef = useRef<HTMLInputElement>(null);
  const clearBackupFile = () => {
    setBackupFile(null);
    if (backupRef.current) backupRef.current.value = '';
  };
  const doRestore = async () => {
    if (!backupFile) return;
    setError(null);
    setRestoreMsg(null);
    try {
      const r = await restoreBackup(backupFile).unwrap();
      setRestoreMsg(`Restored ${r.days} days (${r.entries} habit entries), ${r.habits} habits and ${r.leetcode} LeetCode problems.${r.snapshot ? ' Your previous data was saved first as a file in the backups folder.' : ''}`);
    } catch (e) {
      const data = (e as { data?: { error?: string } }).data;
      setError(data?.error || 'Restore failed');
    } finally {
      clearBackupFile();
    }
  };

  const closeJson = () => {
    setJsonFile(null);
    setJsonHabits([]);
    if (jsonRef.current) jsonRef.current.value = '';
  };

  const handleJsonChosen = async (picked: File | undefined) => {
    if (!picked) return;
    setJsonResult(null);
    setError(null);
    try {
      setJsonHabits(await previewJson(picked).unwrap());
      setJsonFile(picked);
    } catch (e) {
      const data = (e as { data?: { error?: string } }).data;
      setError(data?.error || 'Could not read that JSON file');
      closeJson();
    }
  };

  const handleImport = async () => {
    if (!file) return;
    setResult(null);
    setError(null);
    try {
      setResult(await importStreaks({ file, overwriteSettings }).unwrap());
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      const data = (e as { data?: { error?: string } }).data;
      setError(data?.error || 'Import failed');
    }
  };

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" fontWeight={700}>Import / Export</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Works with the habit tracker workbook (Settings, Tracker and LeetCode log sheets). Importing the same file
          again updates those days instead of duplicating them.
        </Typography>

        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setResult(null);
              setError(null);
            }}
          />
          <Button variant="outlined" startIcon={<FileUploadIcon />} onClick={() => fileRef.current?.click()}>
            {file ? file.name : 'Choose Excel file'}
          </Button>
          <Button
            variant="contained"
            onClick={handleImport}
            disabled={!file || isLoading}
            startIcon={isLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            Import
          </Button>
          <Button variant="outlined" startIcon={<FileDownloadIcon />} component="a" href="/api/v1/streaks/data/export">
            Export to Excel
          </Button>
        </Box>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mt: 1, mb: 1 }}>
          <input
            ref={jsonRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => handleJsonChosen(e.target.files?.[0])}
          />
          <Button
            variant="outlined"
            startIcon={isPreviewing ? <CircularProgress size={16} /> : <FileUploadIcon />}
            onClick={() => jsonRef.current?.click()}
            disabled={isPreviewing}
          >
            Import habits JSON
          </Button>
          <Button variant="outlined" startIcon={<FileDownloadIcon />} component="a" href="/api/v1/streaks/data/export-json">
            Export to JSON
          </Button>
          <Typography variant="caption" color="text.secondary">
            JSON lists each habit with its completed dates, as exported by other habit apps.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', mt: 1, mb: 1 }}>
          <input
            ref={backupRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => { setBackupFile(e.target.files?.[0] ?? null); setRestoreMsg(null); setError(null); }}
          />
          <Button variant="outlined" color="secondary" startIcon={<FileDownloadIcon />} component="a" href="/api/v1/streaks/data/backup">
            Download full backup
          </Button>
          <Button
            variant="outlined"
            color="secondary"
            startIcon={isRestoring ? <CircularProgress size={16} /> : <FileUploadIcon />}
            onClick={() => backupRef.current?.click()}
            disabled={isRestoring}
          >
            Restore from backup
          </Button>
          <Typography variant="caption" color="text.secondary">
            The full backup keeps everything (schedules, weekly targets, archived habits, well-spent marks, notes, LeetCode). Excel and the
            other JSON export drop some of it.
          </Typography>
        </Box>
        <FormControlLabel
          control={<Checkbox checked={overwriteSettings} onChange={(e) => setOverwriteSettings(e.target.checked)} />}
          label="Also import the start date, thresholds, phases and habit list from the file (replaces what is set here)"
        />

        {result && (
          <Alert severity={result.warnings.length > 0 ? 'warning' : 'success'} sx={{ mt: 2 }}>
            Imported {result.daysImported} days ({result.entriesImported} habit entries)
            {result.leetCodeImported > 0 ? `, ${result.leetCodeImported} LeetCode problems` : ''}
            {result.settingsImported ? ', and the plan settings' : ''}.
            {result.habitsCreated > 0 ? ` ${result.habitsCreated} new habits added.` : ''}
            {result.leetCodeSkipped > 0 ? ` ${result.leetCodeSkipped} LeetCode rows skipped (duplicates or the example row).` : ''}
            {result.warnings.map((w) => ` ${w}.`)}
          </Alert>
        )}
        {jsonResult && (
          <Alert severity={jsonResult.warnings.length > 0 ? 'warning' : 'success'} sx={{ mt: 2 }}>
            Added {jsonResult.entriesAdded} completions across {jsonResult.daysCreated} new days
            {jsonResult.entriesAlreadyDone > 0 ? ` (${jsonResult.entriesAlreadyDone} were already recorded)` : ''}.
            {jsonResult.daysMarkedWellSpent > 0 ? ` ${jsonResult.daysMarkedWellSpent} days marked well spent.` : ''}
            {jsonResult.habitsCreated > 0 ? ` ${jsonResult.habitsCreated} new habits created.` : ''}
            {jsonResult.warnings.map((w) => ` ${w}.`)}
          </Alert>
        )}
        {restoreMsg && <Alert severity="success" sx={{ mt: 2 }}>{restoreMsg}</Alert>}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        <ConfirmDialog
          open={backupFile !== null}
          title="Restore from backup"
          message={`Replace ALL Streaks data (habits, days, settings, LeetCode) with the contents of "${backupFile?.name ?? ''}"? Anything saved since that backup is lost. A copy of the current data is saved first.`}
          confirmLabel="Replace everything"
          onConfirm={doRestore}
          onCancel={clearBackupFile}
        />
        <JsonImportDialog
          file={jsonFile}
          habits={jsonHabits}
          onClose={closeJson}
          onDone={(r) => {
            setJsonResult(r);
            closeJson();
          }}
        />
      </CardContent>
    </Card>
  );
}
